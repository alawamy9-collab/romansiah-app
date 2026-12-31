-- Additive changes only. Apply after 20261231210000_cashier_team_dashboard.sql.
alter table public.team_messages add column if not exists delivered_at timestamptz;
alter table public.team_messages add column if not exists sms_state text check(sms_state in ('claimed','submitted','failed'));
alter table public.team_messages add column if not exists sms_at timestamptz;
create table public.team_message_attachments(
 id uuid primary key default gen_random_uuid(), message_id uuid not null references public.team_messages(id) on delete cascade,
 file_name text not null, mime text not null, content_base64 text not null,
 check(length(file_name) between 1 and 255), check(length(content_base64)<=2800000)
);
alter table public.team_message_attachments enable row level security;
revoke all on public.team_message_attachments from public,anon,authenticated;
grant select on public.team_message_attachments to authenticated;
create policy team_attachment_read on public.team_message_attachments for select to authenticated using
 (exists(select 1 from public.team_messages m where m.id=message_id));
-- Return only branch contacts authorized for team communication; include all management role variants.
create or replace function public.team_message_users()
returns table(id uuid,full_name text) language sql stable security definer set search_path='' as $$
 select p.id,p.full_name from public.profiles p where p.is_active and p.id<>auth.uid() and romansiah_private.section_allowed('team_messages')
 and p.branch_id=(select u.branch_id from public.profiles u where u.id=auth.uid() and u.is_active)
 and (lower(trim(p.role)) in ('owner','manager','admin','administrator','مدير','المدير','مالك','المدير العام') or exists(select 1 from public.user_section_permissions s where s.user_id=p.id and s.branch_id=p.branch_id and s.section_key='team_messages' and s.can_access)) order by p.full_name;
$$;
-- Single private conversation, transactional attachment and quote checks.
create or replace function public.send_team_chat(p_id uuid,p_recipient uuid,p_body text,p_reply_to uuid,p_files jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare u public.profiles; r record; f jsonb; body text:=trim(coalesce(p_body,'')); files jsonb:=coalesce(p_files,'[]'::jsonb);
begin
 select * into u from public.profiles where id=auth.uid() and is_active;
 if not found or not romansiah_private.section_allowed('team_messages') or not public.has_item_permission('team_messages','messages','create',u.id) then raise exception 'لا تملك صلاحية الإرسال';end if;
 select * into r from public.team_message_users() where id=p_recipient;
 if not found then raise exception 'المستلم غير متاح';end if;
 if jsonb_typeof(files)<>'array' or jsonb_array_length(files)>5 or length(files::text)>7000000 or length(body)>10000 or (body='' and jsonb_array_length(files)=0) then raise exception 'تحقق من محتوى الرسالة وحجم المرفقات';end if;
 if p_reply_to is not null and not exists(select 1 from public.team_messages m where m.id=p_reply_to and m.branch_id=u.branch_id and ((m.sender_id=u.id and m.recipient_id=p_recipient) or (m.sender_id=p_recipient and m.recipient_id=u.id))) then raise exception 'الرد يجب أن يكون على رسالة في المحادثة نفسها';end if;
 if exists(select 1 from public.team_messages where id=p_id and sender_id=u.id and recipient_id=p_recipient) then return p_id;end if;
 insert into public.team_messages(id,branch_id,sender_id,recipient_id,sender_name,recipient_name,subject,body,category,priority,reply_to)
 values(p_id,u.branch_id,u.id,r.id,u.full_name,r.full_name,'رسالة تواصل الفريق',body,'عادية','normal',p_reply_to);
 for f in select * from jsonb_array_elements(files) loop
  if coalesce(length(f->>'name'),0) not between 1 and 255 or coalesce(length(f->>'data'),0) not between 1 and 2800000 or (f->>'data') !~ '^[A-Za-z0-9+/]*={0,2}$' then raise exception 'مرفق غير صالح';end if;
  insert into public.team_message_attachments(message_id,file_name,mime,content_base64) values(p_id,f->>'name',left(coalesce(f->>'mime','application/octet-stream'),120),f->>'data');
 end loop;
 insert into public.user_notifications(recipient_id,title,body,operation_type,sound_enabled,target_table,target_id,section_key)
 values(r.id,'رسالة من '||u.full_name,left(coalesce(nullif(body,''),'مرفق جديد'),180),'INSERT',true,'team_messages',p_id,'team_messages');
 return p_id;
end; $$;
create or replace function public.ack_team_messages(p_ids uuid[],p_read boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not romansiah_private.section_allowed('team_messages') then raise exception 'لا تملك الصلاحية';end if;
 update public.team_messages set delivered_at=coalesce(delivered_at,now()),read_at=case when p_read then coalesce(read_at,now()) else read_at end
 where recipient_id=auth.uid() and id=any(p_ids) and branch_id=(select branch_id from public.profiles where id=auth.uid() and is_active);
if p_read then update public.user_notifications set read_at=coalesce(read_at,now()) where recipient_id=auth.uid() and target_table='team_messages' and target_id=any(p_ids);end if;
end; $$;
create or replace function public.team_unread_count()
returns bigint language sql stable security definer set search_path='' as $$
 select count(*) from public.team_messages m join public.profiles p on p.id=auth.uid() and p.is_active
 where m.branch_id=p.branch_id and romansiah_private.section_allowed('team_messages') and m.read_at is null
 and (m.recipient_id=p.id or lower(trim(p.role)) in ('owner','مالك','المدير العام'));
$$;
-- Presence is a connection observation, not proof that an inactive device lost Internet.
create table public.team_presence(user_id uuid primary key references public.profiles(id) on delete cascade, checked_at timestamptz not null default now(), online boolean not null, signed_in boolean not null default true);
alter table public.team_presence enable row level security;
revoke all on public.team_presence from public,anon,authenticated;
create or replace function public.team_presence_ping(p_online boolean,p_signed_in boolean default true)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and is_active) then raise exception 'الحساب غير نشط';end if;
 insert into public.team_presence values(auth.uid(),now(),p_online,p_signed_in)
 on conflict(user_id) do update set checked_at=excluded.checked_at,online=excluded.online,signed_in=excluded.signed_in;
end; $$;
create or replace function public.team_contacts()
returns table(id uuid,full_name text,phone text,connection text,last_seen timestamptz) language sql stable security definer set search_path='' as $$
 select p.id,p.full_name,null::text,
 case when s.signed_in is false then 'signed_out' when s.checked_at>now()-interval '90 seconds' then case when s.online then 'online' else 'offline' end else 'unknown' end,s.checked_at
 from public.team_message_users() u join public.profiles p on p.id=u.id left join public.team_presence s on s.user_id=p.id;
$$;
-- One atomic SMS claim per message. Unknown connectivity must never trigger an automatic SMS.
create or replace function public.claim_team_sms(p_id uuid)
returns text language plpgsql security definer set search_path='' as $$
declare phone text;
begin
 update public.team_messages m set sms_state='claimed',sms_at=now() from public.team_presence s,public.profiles p
 where m.id=p_id and m.sender_id=auth.uid() and romansiah_private.section_allowed('team_messages') and m.sms_state is null and m.delivered_at is null and m.read_at is null
 and s.user_id=m.recipient_id and s.signed_in and not s.online and s.checked_at>now()-interval '90 seconds'
 and p.id=m.recipient_id and p.phone is not null and p.is_active returning p.phone::text into phone;
 return phone;
end; $$;
create or replace function public.finish_team_sms(p_id uuid,p_success boolean)
returns void language sql security definer set search_path='' as $$
 update public.team_messages set sms_state=case when p_success then 'submitted' else 'failed' end,sms_at=now() where id=p_id and sender_id=auth.uid() and sms_state='claimed';
$$;
-- Explicit deletion only after cancellation and only with delete permission.
create or replace function public.delete_cancelled_cashier_reconciliation(p_id uuid,p_revision integer)
returns void language plpgsql security definer set search_path='' as $$
declare r public.cashier_reconciliations; u public.profiles;
begin
 select * into u from public.profiles where id=auth.uid() and is_active;
 select * into r from public.cashier_reconciliations where id=p_id for update;
 if u.id is null or r.id is null or r.branch_id<>u.branch_id or not romansiah_private.section_allowed('cashier_reconciliation') or (r.created_by<>u.id and not romansiah_private.manager()) or not public.has_item_permission('cashier_reconciliation','settlements','delete',r.created_by) then raise exception 'لا تملك صلاحية الحذف';end if;
 if r.status<>'cancelled' or r.revision<>p_revision or exists(select 1 from public.financial_vouchers where cashier_reconciliation_id=p_id) then raise exception 'لا يمكن حذف هذه المطابقة';end if;
 delete from public.cashier_reconciliations where id=p_id;
end; $$;
-- Per-user approved phones, explicit manager permission. Never displace an existing phone automatically.
create table public.user_mobile_access(user_id uuid primary key references public.profiles(id) on delete cascade, allow_multiple boolean not null default false, devices text[] not null default '{}');
alter table public.user_mobile_access enable row level security;
revoke all on public.user_mobile_access from public,anon,authenticated;
create or replace function public.register_mobile_device(p_device text)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.user_mobile_access;
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and is_active) or coalesce(length(p_device),0) not between 16 and 128 then return false;end if;
 insert into public.user_mobile_access(user_id) values(auth.uid()) on conflict do nothing;
 select * into r from public.user_mobile_access where user_id=auth.uid() for update;
 if p_device=any(r.devices) then return true;end if;
 if cardinality(r.devices)>0 and not r.allow_multiple then return false;end if;
 update public.user_mobile_access set devices=array_append(devices,p_device) where user_id=auth.uid();return true;
end; $$;
create or replace function public.get_mobile_access(p_user uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.user_mobile_access;
begin
 if not romansiah_private.manager() or not exists(select 1 from public.profiles p join public.profiles m on m.id=auth.uid() and m.branch_id=p.branch_id where p.id=p_user) then raise exception 'لا تملك الصلاحية';end if;
 select * into r from public.user_mobile_access where user_id=p_user;
 return jsonb_build_object('allow_multiple',coalesce(r.allow_multiple,false),'devices',coalesce(r.devices,'{}'));
end; $$;
create or replace function public.set_mobile_access(p_user uuid,p_multiple boolean,p_reset boolean default false)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.get_mobile_access(p_user);
 insert into public.user_mobile_access(user_id,allow_multiple) values(p_user,p_multiple)
 on conflict(user_id) do update set allow_multiple=p_multiple,devices=case when p_reset then '{}'::text[] when not p_multiple then public.user_mobile_access.devices[1:1] else public.user_mobile_access.devices end;
end; $$;
-- Daily comparison record: no writes to sales, inventory or cash balances.
create table public.department_invoice_matches(
 id uuid primary key default gen_random_uuid(), branch_id uuid not null, department text not null, match_date date not null,
 expected jsonb not null default '[]', actual jsonb not null default '[]', notes text not null default '', manager_name text not null default '',
 status text not null default 'draft' check(status in ('draft','approved','cancelled')), created_by uuid not null references public.profiles(id), updated_at timestamptz not null default now(), approved_at timestamptz, approved_by uuid,
 unique(branch_id,department,match_date)
);
alter table public.department_invoice_matches enable row level security;
revoke all on public.department_invoice_matches from public,anon,authenticated;
grant select on public.department_invoice_matches to authenticated;
create policy department_matches_read on public.department_invoice_matches for select to authenticated using(branch_id=(select branch_id from public.profiles where id=auth.uid() and is_active) and romansiah_private.section_allowed('department_invoice_matches') and public.has_item_permission('department_invoice_matches','matches','view',created_by));
create or replace function public.save_department_invoice_match(p_department text,p_date date,p_expected jsonb,p_actual jsonb,p_notes text,p_manager text,p_status text,p_updated_at timestamptz default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare u public.profiles;r public.department_invoice_matches; rid uuid;
begin
 select * into u from public.profiles where id=auth.uid() and is_active;
 if not found or not romansiah_private.section_allowed('department_invoice_matches') then raise exception 'لا تملك الصلاحية';end if;
 if coalesce(length(trim(p_department)),0) not between 1 and 100 or p_date is null or p_date>current_date or p_status not in ('draft','approved','cancelled') or jsonb_typeof(p_expected)<>'array' or jsonb_typeof(p_actual)<>'array' or length(p_expected::text)+length(p_actual::text)>2000000 then raise exception 'بيانات المطابقة غير صالحة';end if;
 perform pg_advisory_xact_lock(hashtextextended(u.branch_id::text||p_department||p_date::text,0));
 select * into r from public.department_invoice_matches where branch_id=u.branch_id and department=p_department and match_date=p_date for update;
 if r.id is not null then
  if r.updated_at is distinct from p_updated_at or r.status='cancelled' or (r.status='approved' and p_status<>'cancelled') then raise exception 'حدّث المطابقة أو ألغ اعتمادها أولاً';end if;
  if not public.has_item_permission('department_invoice_matches','matches',case when p_status='cancelled' then 'delete' else 'edit' end,r.created_by) then raise exception 'لا تملك صلاحية التعديل';end if;
 else
  if p_status='cancelled' or not public.has_item_permission('department_invoice_matches','matches','create',u.id) then raise exception 'لا تملك صلاحية الإضافة';end if;
 end if;
 insert into public.department_invoice_matches(branch_id,department,match_date,expected,actual,notes,manager_name,status,created_by,approved_at,approved_by)
 values(u.branch_id,p_department,p_date,p_expected,p_actual,left(coalesce(p_notes,''),10000),left(coalesce(p_manager,''),150),p_status,u.id,case when p_status='approved' then now() end,case when p_status='approved' then u.id end)
 on conflict(branch_id,department,match_date) do update set expected=case when p_status='cancelled' then department_invoice_matches.expected else excluded.expected end,actual=case when p_status='cancelled' then department_invoice_matches.actual else excluded.actual end,notes=excluded.notes,manager_name=excluded.manager_name,status=excluded.status,updated_at=now(),approved_at=coalesce(department_invoice_matches.approved_at,excluded.approved_at),approved_by=coalesce(department_invoice_matches.approved_by,excluded.approved_by) returning id into rid;
 return rid;
end; $$;
create or replace function public.delete_cancelled_department_match(p_id uuid)
returns void language sql security definer set search_path='' as $$
 delete from public.department_invoice_matches where id=p_id and status='cancelled' and branch_id=(select branch_id from public.profiles where id=auth.uid() and is_active) and romansiah_private.section_allowed('department_invoice_matches') and public.has_item_permission('department_invoice_matches','matches','delete',created_by);
$$;
alter table public.user_section_permissions drop constraint if exists user_section_permissions_section_key_check;
alter table public.user_section_permissions add constraint user_section_permissions_section_key_check check(section_key in ('delivery','nutrition','warehouse','violations','problems','documents','reports','stocktake_reports','settings','team_messages','cashier_reconciliation','purchases','sales','warehouse_management','wallets','catalog','department_invoice_matches'));
alter table public.user_section_notification_preferences drop constraint if exists user_section_notification_preferences_section_key_check;
alter table public.user_section_notification_preferences add constraint user_section_notification_preferences_section_key_check check(section_key in ('delivery','nutrition','warehouse','violations','problems','documents','reports','stocktake_reports','settings','team_messages','cashier_reconciliation','purchases','sales','warehouse_management','wallets','catalog','department_invoice_matches'));
-- Do not implicitly grant newly introduced RPCs to public or anonymous sessions.
do $$ declare f text; begin foreach f in array array['send_team_chat(uuid,uuid,text,uuid,jsonb)','ack_team_messages(uuid[],boolean)','team_unread_count()','team_presence_ping(boolean,boolean)','team_contacts()','claim_team_sms(uuid)','finish_team_sms(uuid,boolean)','delete_cancelled_cashier_reconciliation(uuid,integer)','register_mobile_device(text)','get_mobile_access(uuid)','set_mobile_access(uuid,boolean,boolean)','save_department_invoice_match(text,date,jsonb,jsonb,text,text,text,timestamptz)','delete_cancelled_department_match(uuid)'] loop execute 'revoke all on function public.'||f||' from public,anon,authenticated'; execute 'grant execute on function public.'||f||' to authenticated';end loop;end $$;
-- Cashier notification phone is private branch data, not embedded in public source.
alter table public.cashier_settings add column if not exists phone text check(phone is null or phone ~ '^\+?[0-9]{7,15}$');
create table public.cashier_sms_log(
 id uuid primary key default gen_random_uuid(), reconciliation_id uuid not null, branch_id uuid not null, revision integer not null, sent_by uuid not null references public.profiles(id), sent_at timestamptz not null default now(), state text not null check(state in ('submitted','failed'))
);
alter table public.cashier_sms_log enable row level security;
revoke all on public.cashier_sms_log from public,anon,authenticated;
grant select on public.cashier_sms_log to authenticated;
create policy cashier_sms_log_read on public.cashier_sms_log for select to authenticated using(branch_id=(select branch_id from public.profiles where id=auth.uid() and is_active) and romansiah_private.section_allowed('cashier_reconciliation') and (sent_by=auth.uid() or romansiah_private.manager()));
create or replace function public.save_cashier_phone(p_key text,p_name text,p_phone text)
returns void language plpgsql security definer set search_path='' as $$
declare b uuid;
begin
 if not romansiah_private.manager() then raise exception 'هذه الصلاحية للمدير فقط';end if;
 select branch_id into b from public.profiles where id=auth.uid() and is_active;
 insert into public.cashier_settings(branch_id,cashier_key,display_name,phone) values(b,p_key,p_name,nullif(trim(p_phone),''))
 on conflict(branch_id,cashier_key) do update set phone=excluded.phone;
end; $$;
create or replace function public.cashier_sms_phone(p_id uuid)
returns text language plpgsql security definer set search_path='' as $$
declare r public.cashier_reconciliations; n text;
begin
 select * into r from public.cashier_reconciliations where id=p_id and status='approved' and branch_id=(select branch_id from public.profiles where id=auth.uid() and is_active);
 if not found or not romansiah_private.section_allowed('cashier_reconciliation') or not public.has_item_permission('cashier_reconciliation','settlements','view',r.created_by) or (r.created_by<>auth.uid() and not romansiah_private.manager()) then raise exception 'المطابقة غير متاحة';end if;
 select phone into n from public.cashier_settings where branch_id=r.branch_id and cashier_key=r.cashier_key;
 if n is null then
  select case when count(*)=1 then min(phone::text) else null end into n from public.profiles where branch_id=r.branch_id and is_active and phone is not null and (full_name=r.cashier_name or full_name like r.cashier_name||' %' or full_name='الكاشير '||r.cashier_name);
 end if;
 return n;
end; $$;
create or replace function public.record_cashier_sms(p_id uuid,p_success boolean)
returns void language plpgsql security definer set search_path='' as $$
declare r public.cashier_reconciliations;
begin
 perform public.cashier_sms_phone(p_id);
 select * into r from public.cashier_reconciliations where id=p_id and status='approved';
 insert into public.cashier_sms_log(reconciliation_id,branch_id,revision,sent_by,state) values(p_id,r.branch_id,r.revision,auth.uid(),case when p_success then 'submitted' else 'failed' end);
end; $$;
revoke all on function public.save_cashier_phone(text,text,text),public.cashier_sms_phone(uuid),public.record_cashier_sms(uuid,boolean) from public,anon,authenticated;
grant execute on function public.save_cashier_phone(text,text,text),public.cashier_sms_phone(uuid),public.record_cashier_sms(uuid,boolean) to authenticated;
