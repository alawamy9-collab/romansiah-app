-- Cashier settlement, private team messages and durable entry tracking.
-- Existing transactions and permissions are not deleted.
create schema if not exists romansiah_private;
revoke all on schema romansiah_private from public, anon, authenticated;
grant usage on schema romansiah_private to authenticated;
create or replace function romansiah_private.section_allowed(p_section text)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select case when lower(trim(role)) in ('owner','manager','admin','administrator','مدير','المدير') then true
 else exists(select 1 from public.user_section_permissions s where s.user_id=p.id and s.branch_id=p.branch_id and s.section_key=p_section and s.can_access) end
 from public.profiles p where p.id=auth.uid() and p.is_active),false);
$$;
create or replace function romansiah_private.manager()
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_active and lower(trim(role)) in ('owner','manager','admin','administrator','مدير','المدير'));
$$;
revoke all on function romansiah_private.section_allowed(text), romansiah_private.manager() from public,anon;
grant execute on function romansiah_private.section_allowed(text), romansiah_private.manager() to authenticated;

create table public.cashier_settings (
 branch_id uuid not null, cashier_key text not null check(cashier_key in ('abdullah','anwar','yaqoub')),
 display_name text not null check(length(trim(display_name)) between 1 and 100),
 photo_data text check(photo_data is null or (length(photo_data)<=400000 and photo_data ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$')),
 updated_at timestamptz not null default now(), primary key(branch_id,cashier_key)
);
create table public.cashier_reconciliations (
 id uuid primary key, branch_id uuid not null, cashier_key text not null check(cashier_key in ('abdullah','anwar','yaqoub')),
 cashier_name text not null, reconciliation_date date not null,
 created_by uuid not null references public.profiles(id), creator_name text not null,
 cash_box_id uuid references public.cash_boxes(id), sales numeric(12,2) not null check(sales>=0),
 amounts jsonb not null, extras jsonb not null default '[]',
 total_credits numeric(12,2) not null, difference numeric(12,2) not null,
 status text not null default 'approved' check(status in ('approved','cancelled')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 cancelled_at timestamptz, cancelled_by uuid references public.profiles(id),
 revision integer not null default 1
);
create index cashier_recon_by_branch_date on public.cashier_reconciliations(branch_id,reconciliation_date desc);
alter table public.financial_vouchers add column cashier_reconciliation_id uuid unique references public.cashier_reconciliations(id);
alter table public.cashier_settings enable row level security;
alter table public.cashier_reconciliations enable row level security;
revoke all on public.cashier_settings,public.cashier_reconciliations from public,anon,authenticated;
grant select on public.cashier_settings,public.cashier_reconciliations to authenticated;
create policy cashier_settings_read on public.cashier_settings for select to authenticated using
 (branch_id=(select branch_id from public.profiles where id=auth.uid() and is_active) and romansiah_private.section_allowed('cashier_reconciliation'));
create policy cashier_recons_read on public.cashier_reconciliations for select to authenticated using
 (branch_id=(select branch_id from public.profiles where id=auth.uid() and is_active) and romansiah_private.section_allowed('cashier_reconciliation')
 and (created_by=auth.uid() or romansiah_private.manager()) and public.has_item_permission('cashier_reconciliation','settlements','view',created_by));

-- Linked financial data can only be changed by the reconciliation routine.
-- Marking a voucher line as entered is still allowed.
create or replace function romansiah_private.protect_cashier_voucher()
returns trigger language plpgsql set search_path='' as $$
begin
 if old.cashier_reconciliation_id is not null and current_setting('romansiah.cashier_write',true) is distinct from old.cashier_reconciliation_id::text then
  raise exception 'عدّل سند النقدية من مطابقة صندوق الكاشير';
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end; $$;
create trigger protect_cashier_voucher before update or delete on public.financial_vouchers
for each row execute function romansiah_private.protect_cashier_voucher();
create or replace function romansiah_private.protect_cashier_line()
returns trigger language plpgsql set search_path='' as $$
declare rid uuid;
begin
 select cashier_reconciliation_id into rid from public.financial_vouchers where id=case when tg_op='INSERT' then new.voucher_id else old.voucher_id end;
 if rid is not null and current_setting('romansiah.cashier_write',true) is distinct from rid::text then
  if tg_op<>'UPDATE' then raise exception 'عدّل بند النقدية من مطابقة صندوق الكاشير'; end if;
  if (to_jsonb(new)-'entered'-'entered_at'-'entered_by') is distinct from (to_jsonb(old)-'entered'-'entered_at'-'entered_by') then
   raise exception 'عدّل بند النقدية من مطابقة صندوق الكاشير';
  end if;
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end; $$;
create trigger protect_cashier_line before insert or update or delete on public.financial_voucher_lines
for each row execute function romansiah_private.protect_cashier_line();

create or replace function public.save_cashier_reconciliation(p_id uuid,p_cashier_key text,p_date date,p_sales numeric,p_amounts jsonb,p_extras jsonb,p_revision integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u public.profiles; old_row public.cashier_reconciliations; v public.financial_vouchers;
 b public.cash_boxes; counter_id uuid; cash_account uuid; cashier_label text; code text;
 total numeric:=0; cash numeric; a jsonb; k text; n numeric; extras_clean jsonb:='[]'; box_id uuid; owner_id uuid; author_name text; rev integer;
 normalized jsonb:='{}'; current_id uuid; v_description text;
begin
 select * into u from public.profiles where id=auth.uid() and is_active;
 if not found or not romansiah_private.section_allowed('cashier_reconciliation') then raise exception 'ليست لديك صلاحية المطابقة'; end if;
 if p_id is null or p_cashier_key not in ('abdullah','anwar','yaqoub') or p_cashier_key is null or p_date is null or p_date>timezone('Asia/Aden',now())::date or p_sales is null or p_sales<0 or p_sales>9999999999.99 or p_sales<>round(p_sales,2) then raise exception 'راجع بيانات المبيعات والتاريخ'; end if;
 if jsonb_typeof(p_amounts) is distinct from 'object' or jsonb_typeof(p_extras) is distinct from 'array' or jsonb_array_length(p_extras)>100 then raise exception 'بيانات المطابقة غير صحيحة'; end if;
 foreach k in array array['cash','jeeb','jawali','flousak','haseb','onecash','returns'] loop
  a:=p_amounts->k; if jsonb_typeof(a) is distinct from 'number' then raise exception 'أكمل مبالغ البنود الثابتة'; end if;
  n:=(a#>>'{}')::numeric; if n<0 or n>9999999999.99 or n<>round(n,2) then raise exception 'المبلغ غير صحيح'; end if;
  normalized:=normalized||jsonb_build_object(k,n); total:=total+n;
 end loop;
 cash:=(normalized->>'cash')::numeric;
 for a in select value from jsonb_array_elements(p_extras) loop
  if jsonb_typeof(a->'amount') is distinct from 'number' or coalesce(length(trim(a->>'description')),0) not between 1 and 300 then raise exception 'أكمل بيان ومبلغ البند الإضافي'; end if;
  n:=(a->>'amount')::numeric; if n<0 or n>9999999999.99 or n<>round(n,2) then raise exception 'مبلغ البند الإضافي غير صحيح'; end if;
  extras_clean:=extras_clean||jsonb_build_array(jsonb_build_object('description',trim(a->>'description'),'amount',n));total:=total+n;
 end loop;
 if total>9999999999.99 then raise exception 'إجمالي المطابقة أكبر من الحد المسموح'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 select * into old_row from public.cashier_reconciliations where id=p_id for update;
 if found then
  if old_row.branch_id<>u.branch_id or (old_row.created_by<>u.id and not romansiah_private.manager()) then raise exception 'ليس لديك صلاحية تعديل هذه المطابقة'; end if;
  if old_row.status='cancelled' then raise exception 'المطابقة ملغاة'; end if;
  if old_row.cashier_key<>p_cashier_key then raise exception 'لا يمكن تغيير الكاشير بعد الحفظ'; end if;
  if old_row.reconciliation_date=p_date and old_row.sales=p_sales and old_row.amounts=normalized and old_row.extras=extras_clean then
   return jsonb_build_object('id',p_id,'revision',old_row.revision,'difference',old_row.difference);
  end if;
  if p_revision<>old_row.revision then raise exception 'تم تعديل السجل، حدّث البيانات أولاً'; end if;
  if not public.has_item_permission('cashier_reconciliation','settlements','edit',old_row.created_by) then raise exception 'لا تملك صلاحية التعديل'; end if;
  box_id:=old_row.cash_box_id;owner_id:=old_row.created_by;author_name:=old_row.creator_name;rev:=old_row.revision+1;
 else
  if p_revision<>0 or not public.has_item_permission('cashier_reconciliation','settlements','create',u.id) then raise exception 'لا تملك صلاحية الإضافة'; end if;
  box_id:=u.cash_box_id;owner_id:=u.id;author_name:=u.full_name;rev:=1;
 end if;
 cashier_label:=case p_cashier_key when 'abdullah' then 'عبدالله' when 'anwar' then 'أنور' else 'يعقوب' end;
 code:=case p_cashier_key when 'abdullah' then 'AST-NET-SALES-003' when 'anwar' then 'AST-NET-SALES-002' else 'AST-NET-SALES-001' end;
 select coalesce((select display_name from public.cashier_settings where branch_id=u.branch_id and cashier_key=p_cashier_key),cashier_label) into cashier_label;
 if cash>0 then
  select * into b from public.cash_boxes where id=box_id and branch_id=u.branch_id and is_active;
  if not found then raise exception 'لا يوجد صندوق نشط مرتبط بالمستخدم الذي أدخل النقدية'; end if;
  select id into counter_id from public.chart_of_accounts where branch_id=u.branch_id and account_code=code and is_active and cash_box_id is null;
  select id into cash_account from public.chart_of_accounts where branch_id=u.branch_id and cash_box_id=box_id and is_active limit 1;
  if counter_id is null or cash_account is null then raise exception 'الحساب المحاسبي للكاشير أو الصندوق غير مربوط'; end if;
 end if;
 insert into public.cashier_reconciliations(id,branch_id,cashier_key,cashier_name,reconciliation_date,created_by,creator_name,cash_box_id,sales,amounts,extras,total_credits,difference,revision)
 values(p_id,u.branch_id,p_cashier_key,cashier_label,p_date,owner_id,author_name,box_id,p_sales,normalized,extras_clean,total,total-p_sales,rev)
 on conflict(id) do update set reconciliation_date=excluded.reconciliation_date,sales=excluded.sales,amounts=excluded.amounts,extras=excluded.extras,total_credits=excluded.total_credits,difference=excluded.difference,revision=excluded.revision,updated_at=now();
 perform set_config('romansiah.cashier_write',p_id::text,true);
 select * into v from public.financial_vouchers where cashier_reconciliation_id=p_id for update;
 if v.id is not null and cash=v.amount and p_date=v.voucher_date then
  perform set_config('romansiah.cashier_write','',true);
  return jsonb_build_object('id',p_id,'revision',rev,'difference',total-p_sales,'voucher_id',v.id);
 end if;
 if v.id is not null then
  delete from public.financial_voucher_lines where voucher_id=v.id;
  if cash=0 then delete from public.financial_vouchers where id=v.id; end if;
 end if;
 if cash>0 then
  v_description:='استلام نقدية الكاشير '||cashier_label||' - مطابقة '||p_date::text;
  if v.id is null then
   insert into public.financial_vouchers(voucher_number,branch_id,voucher_type,voucher_date,cash_box_id,party_name,amount,payment_method,reference_number,description,created_by,status,cashier_reconciliation_id)
   values('REC-'||to_char(p_date,'YYMMDD')||'-'||lpad(nextval('public.invoice_number_seq')::text,7,'0'),u.branch_id,'receipt',p_date,box_id,cashier_label,cash,'cash','CASHIER:'||p_id,v_description,owner_id,'approved',p_id) returning id into current_id;
  else
   current_id:=v.id;
   update public.financial_vouchers set voucher_date=p_date,party_name=cashier_label,amount=cash,description=v_description where id=current_id;
  end if;
  insert into public.financial_voucher_lines(voucher_id,line_number,party_name,amount,description,payment_method,account_id)
  values(current_id,1,cashier_label,cash,v_description,'cash',counter_id);
 end if;
 perform set_config('romansiah.cashier_write','',true);
 return jsonb_build_object('id',p_id,'revision',rev,'difference',total-p_sales,'voucher_id',current_id);
end; $$;

create or replace function public.cancel_cashier_reconciliation(p_id uuid,p_revision integer)
returns void language plpgsql security definer set search_path='' as $$
declare u public.profiles;r public.cashier_reconciliations;v_id uuid;
begin
 select * into u from public.profiles where id=auth.uid() and is_active;
 if not found or not romansiah_private.section_allowed('cashier_reconciliation') then raise exception 'لا تملك صلاحية المطابقة'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 select * into r from public.cashier_reconciliations where id=p_id for update;
 if not found or r.branch_id<>u.branch_id or (r.created_by<>u.id and not romansiah_private.manager()) or not public.has_item_permission('cashier_reconciliation','settlements','delete',r.created_by) then raise exception 'لا تملك صلاحية الإلغاء'; end if;
 if r.status='cancelled' then return; end if;
 if r.revision<>p_revision then raise exception 'تم تعديل المطابقة؛ حدّث البيانات'; end if;
 perform set_config('romansiah.cashier_write',p_id::text,true);
 select id into v_id from public.financial_vouchers where cashier_reconciliation_id=p_id;
 delete from public.financial_voucher_lines where voucher_id=v_id;
 delete from public.financial_vouchers where id=v_id;
 update public.cashier_reconciliations set status='cancelled',cancelled_at=now(),cancelled_by=u.id,revision=revision+1,updated_at=now() where id=p_id;
 perform set_config('romansiah.cashier_write','',true);
end; $$;

create or replace function public.save_cashier_settings(p_key text,p_name text,p_photo text)
returns void language plpgsql security definer set search_path='' as $$
declare b uuid;
begin
 if not romansiah_private.manager() then raise exception 'هذه الصلاحية للمدير فقط'; end if;
 select branch_id into b from public.profiles where id=auth.uid() and is_active;
 insert into public.cashier_settings(branch_id,cashier_key,display_name,photo_data)
 values(b,p_key,trim(p_name),p_photo) on conflict(branch_id,cashier_key) do update set display_name=excluded.display_name,photo_data=excluded.photo_data,updated_at=now();
end; $$;
revoke all on function public.save_cashier_reconciliation(uuid,text,date,numeric,jsonb,jsonb,integer),public.cancel_cashier_reconciliation(uuid,integer),public.save_cashier_settings(text,text,text) from public,anon,authenticated;
grant execute on function public.save_cashier_reconciliation(uuid,text,date,numeric,jsonb,jsonb,integer),public.cancel_cashier_reconciliation(uuid,integer),public.save_cashier_settings(text,text,text) to authenticated;

-- One row per recipient, with independent read/archive state.
create table public.team_messages (
 id uuid primary key default gen_random_uuid(), branch_id uuid not null,
 sender_id uuid not null references public.profiles(id), recipient_id uuid not null references public.profiles(id),
 sender_name text not null, recipient_name text not null, subject text not null, body text not null,
 category text not null check(category in ('عادية','مشكلة','حل','ملاحظة','طلب','تعميم')),
 priority text not null check(priority in ('normal','urgent')),
 reply_to uuid references public.team_messages(id), read_at timestamptz,
 sender_archived boolean not null default false, recipient_archived boolean not null default false,
 created_at timestamptz not null default now()
);
create index team_messages_recipient on public.team_messages(recipient_id,created_at desc);
create index team_messages_sender on public.team_messages(sender_id,created_at desc);
alter table public.team_messages enable row level security;
revoke all on public.team_messages from public,anon,authenticated;
grant select on public.team_messages to authenticated;
create policy team_messages_read on public.team_messages for select to authenticated using
 (branch_id=(select branch_id from public.profiles where id=auth.uid() and is_active) and romansiah_private.section_allowed('team_messages') and auth.uid() in (sender_id,recipient_id));
create or replace function public.team_message_users()
returns table(id uuid,full_name text) language sql stable security definer set search_path='' as $$
 select p.id,p.full_name from public.profiles p where p.is_active and p.id<>auth.uid() and romansiah_private.section_allowed('team_messages')
 and p.branch_id=(select u.branch_id from public.profiles u where u.id=auth.uid() and u.is_active)
 and (lower(trim(p.role)) in ('owner','manager','admin','administrator','مدير','المدير') or exists(select 1 from public.user_section_permissions s where s.user_id=p.id and s.branch_id=p.branch_id and s.section_key='team_messages' and s.can_access)) order by p.full_name;
$$;
create or replace function public.send_team_message(p_recipients uuid[],p_subject text,p_body text,p_category text,p_priority text,p_reply_to uuid default null)
returns integer language plpgsql security definer set search_path='' as $$
declare u public.profiles;r record; sent integer:=0; msg_id uuid;
begin
 select * into u from public.profiles where id=auth.uid() and is_active;
 if not found or not romansiah_private.section_allowed('team_messages') or not public.has_item_permission('team_messages','messages','create',u.id) then raise exception 'لا تملك صلاحية الإرسال'; end if;
 if coalesce(cardinality(p_recipients),0)<1 or cardinality(p_recipients)>100 or (cardinality(p_recipients)>1 and not romansiah_private.manager()) then raise exception 'حدد المستلم؛ الإرسال الجماعي للمدير فقط'; end if;
 if coalesce(length(trim(p_subject)),0) not between 1 and 180 or coalesce(length(trim(p_body)),0) not between 1 and 10000 then raise exception 'أكمل العنوان والرسالة'; end if;
 if p_reply_to is not null and not exists(select 1 from public.team_messages m where m.id=p_reply_to and m.branch_id=u.branch_id and u.id in (m.sender_id,m.recipient_id)) then raise exception 'الرسالة الأصلية غير متاحة'; end if;
 for r in select p.id,p.full_name from public.team_message_users() p where p.id=any(p_recipients) loop
  insert into public.team_messages(branch_id,sender_id,recipient_id,sender_name,recipient_name,subject,body,category,priority,reply_to)
  values(u.branch_id,u.id,r.id,u.full_name,r.full_name,trim(p_subject),trim(p_body),p_category,p_priority,p_reply_to) returning id into msg_id;
  insert into public.user_notifications(recipient_id,title,body,operation_type,sound_enabled,target_table,target_id,section_key)
  values(r.id,'رسالة من '||u.full_name,trim(p_subject),'insert',true,'team_messages',msg_id,'team_messages');
  sent:=sent+1;
 end loop;
 if sent<>(select count(distinct x) from unnest(p_recipients) as x) then raise exception 'أحد المستلمين غير متاح'; end if;return sent;
end; $$;
create or replace function public.update_team_message_state(p_id uuid,p_read boolean,p_archive boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not romansiah_private.section_allowed('team_messages') then raise exception 'لا تملك صلاحية الرسائل'; end if;
 update public.team_messages set
 read_at=case when recipient_id=auth.uid() and p_read then coalesce(read_at,now()) else read_at end,
 recipient_archived=case when recipient_id=auth.uid() and p_archive is not null then p_archive else recipient_archived end,
 sender_archived=case when sender_id=auth.uid() and p_archive is not null then p_archive else sender_archived end
 where id=p_id and auth.uid() in (sender_id,recipient_id) and branch_id=(select branch_id from public.profiles where id=auth.uid() and is_active);
end; $$;
revoke all on function public.team_message_users(),public.send_team_message(uuid[],text,text,text,text,uuid),public.update_team_message_state(uuid,boolean,boolean) from public,anon,authenticated;
grant execute on function public.team_message_users(),public.send_team_message(uuid[],text,text,text,text,uuid),public.update_team_message_state(uuid,boolean,boolean) to authenticated;

-- Durable entry marker for delivery and nutrition invoices.
alter table public.invoices add column if not exists entered boolean not null default false,
 add column if not exists entered_at timestamptz, add column if not exists entered_by uuid references public.profiles(id);
create or replace function public.set_operation_invoice_entered(p_invoice_id uuid,p_entered boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not romansiah_private.manager() then raise exception 'هذه الصلاحية للمدير فقط'; end if;
 update public.invoices set entered=coalesce(p_entered,false),entered_at=case when p_entered then now() else null end,entered_by=case when p_entered then auth.uid() else null end
 where id=p_invoice_id and branch_id=(select branch_id from public.profiles where id=auth.uid() and is_active) and invoice_type in ('delivery','nutrition') and status='printed';
 if not found then raise exception 'الفاتورة غير موجودة أو لم تعتمد'; end if;
end; $$;
revoke all on function public.set_operation_invoice_entered(uuid,boolean) from public,anon,authenticated;
grant execute on function public.set_operation_invoice_entered(uuid,boolean) to authenticated;

-- Exact, cumulative and manager-only counts. Do not depend on client page size.
create or replace function public.romansiah_pending_counts()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare b uuid; day date:=timezone('Asia/Aden',now())::date;
begin
 if not romansiah_private.manager() then raise exception 'هذه الصلاحية للمدير فقط'; end if;
 select branch_id into b from public.profiles where id=auth.uid() and is_active;
 return jsonb_build_object(
 'deliveryPending',(select count(*) from public.invoices where branch_id=b and invoice_type='delivery' and status='printed' and not entered),
 'nutritionPending',(select count(*) from public.invoices where branch_id=b and invoice_type='nutrition' and status='printed' and not entered),
 'purchasePending',(select count(*) from public.invoice_items l join public.invoices i on i.id=l.invoice_id where i.branch_id=b and i.invoice_type='purchase' and i.status not in ('draft','cancelled') and not coalesce(l.entered,false)),
 'goodsPending',(select count(*) from public.stock_daily_receipt_items l join public.stock_daily_receipts i on i.id=l.receipt_id where i.branch_id=b and not coalesce(l.entered,false)),
 'requestedPending',(select count(*) from public.stock_daily_statement_items l join public.stock_daily_statements i on i.id=l.statement_id where i.branch_id=b and i.status<>'cancelled' and coalesce(l.requested_quantity,0)>coalesce(l.received_quantity,0)),
 'receiptPending',(select count(distinct v.id) from public.financial_vouchers v join public.financial_voucher_lines l on l.voucher_id=v.id where v.branch_id=b and v.voucher_type='receipt' and v.status<>'cancelled' and not coalesce(l.entered,false)),
 'paymentPending',(select count(distinct v.id) from public.financial_vouchers v join public.financial_voucher_lines l on l.voucher_id=v.id where v.branch_id=b and v.voucher_type='payment' and v.status<>'cancelled' and not coalesce(l.entered,false))
 );
end; $$;
revoke all on function public.romansiah_pending_counts() from public,anon,authenticated;
grant execute on function public.romansiah_pending_counts() to authenticated;
-- Restrictive policies preserve item rights and constrain employee reads to their
-- own records (financial operations also include the user's receiving cash box).
create policy own_invoice_records on public.invoices as restrictive for select to authenticated using (romansiah_private.manager() or created_by=auth.uid() or cash_box_id=(select cash_box_id from public.profiles where id=auth.uid()));
create policy own_voucher_records on public.financial_vouchers as restrictive for select to authenticated using
 (romansiah_private.manager() or created_by=auth.uid() or cash_box_id=(select cash_box_id from public.profiles where id=auth.uid()));
create policy recipient_voucher_lines on public.financial_voucher_lines for select to authenticated using
 (exists(select 1 from public.financial_vouchers v where v.id=voucher_id and v.cash_box_id=(select cash_box_id from public.profiles where id=auth.uid()) and v.branch_id=(select branch_id from public.profiles where id=auth.uid())));
-- New permissions are opt-in for non-managers.
alter table public.user_section_permissions drop constraint if exists user_section_permissions_section_key_check;
alter table public.user_section_permissions add constraint user_section_permissions_section_key_check
 check(section_key in ('delivery','nutrition','warehouse','violations','problems','documents','reports','stocktake_reports','settings','team_messages','cashier_reconciliation','purchases','sales','warehouse_management','wallets','catalog'));
insert into public.user_section_permissions(user_id,branch_id,section_key,can_access)
 select user_id,branch_id,'team_messages',can_access from public.user_section_permissions where section_key='problems'
 on conflict(user_id,section_key) do nothing;
-- Enable realtime when the publication exists (local tests may not have it).
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='team_messages') then
  alter publication supabase_realtime add table public.team_messages;
 end if;
end $$;
alter table public.user_section_notification_preferences drop constraint if exists user_section_notification_preferences_section_key_check;
alter table public.user_section_notification_preferences add constraint user_section_notification_preferences_section_key_check
 check(section_key in ('delivery','nutrition','warehouse','violations','problems','documents','reports','stocktake_reports','settings','wallets','team_messages','cashier_reconciliation','purchases','sales','warehouse_management','catalog'));
