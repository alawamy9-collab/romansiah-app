-- One shared conversation per branch. Membership follows active profiles and Team access.
create table public.team_group_messages (
 id uuid primary key default gen_random_uuid(),
 branch_id uuid not null,
 sender_id uuid references public.profiles(id) on delete set null,
 sender_name text not null,
 body text not null,
 reply_to uuid references public.team_group_messages(id) on delete set null,
 created_at timestamptz not null default now()
);
create index team_group_messages_branch_date on public.team_group_messages(branch_id,created_at desc,id);
create table public.team_group_receipts (
 message_id uuid not null references public.team_group_messages(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 delivered_at timestamptz,
 read_at timestamptz,
 primary key(message_id,user_id)
);
create index team_group_receipts_unread on public.team_group_receipts(user_id,message_id) where read_at is null;
create table public.team_group_attachments (
 id uuid primary key default gen_random_uuid(),
 message_id uuid not null references public.team_group_messages(id) on delete cascade,
 file_name text not null,
 mime text not null,
 content_base64 text not null
);
create index team_group_attachments_message on public.team_group_attachments(message_id);
create table public.team_group_reactions (
 message_id uuid not null references public.team_group_messages(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 emoji text not null check(emoji in ('👍','❤️','😂','😮','😢','🙏','🔥','👏','✅','😍','💯','🤝')),
 updated_at timestamptz not null default now(),
 primary key(message_id,user_id)
);

create or replace function romansiah_private.team_group_access(p_branch uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select romansiah_private.section_allowed('team_messages') and exists(
  select 1 from public.profiles p where p.id=auth.uid() and p.is_active and p.branch_id=p_branch
 )
$$;
revoke all on function romansiah_private.team_group_access(uuid) from public,anon,authenticated;
grant execute on function romansiah_private.team_group_access(uuid) to authenticated;

do $$
declare t text;
begin
 foreach t in array array['team_group_messages','team_group_receipts','team_group_attachments','team_group_reactions'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  if t='team_group_messages' then
   execute format('create policy group_message_read on public.%I for select to authenticated using (romansiah_private.team_group_access(branch_id))',t);
  else
   execute format('create policy group_child_read on public.%I for select to authenticated using (exists(select 1 from public.team_group_messages m where m.id=message_id))',t);
  end if;
 end loop;
end $$;

create or replace function public.send_team_group_chat(p_id uuid,p_body text,p_reply_to uuid,p_files jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 u public.profiles; f jsonb; body text:=trim(coalesce(p_body,'')); files jsonb:=coalesce(p_files,'[]'::jsonb);
begin
 select * into u from public.profiles where id=auth.uid() and is_active;
 if not found or not romansiah_private.team_group_access(u.branch_id) or not public.has_item_permission('team_messages','messages','create',u.id) then
  raise exception 'لا تملك صلاحية الإرسال إلى مجموعة الفريق';
 end if;
 if p_id is null or jsonb_typeof(files)<>'array' or jsonb_array_length(files)>5 or length(files::text)>7000000 or length(body)>10000 or (body='' and jsonb_array_length(files)=0) then
  raise exception 'تحقق من محتوى الرسالة وحجم المرفقات';
 end if;
 if p_reply_to is not null and not exists(select 1 from public.team_group_messages m where m.id=p_reply_to and m.branch_id=u.branch_id) then
  raise exception 'الرد يجب أن يكون على رسالة في المجموعة نفسها';
 end if;
 -- Idempotency: duplicate retries must not create duplicate notification rows.
 insert into public.team_group_messages(id,branch_id,sender_id,sender_name,body,reply_to)
 values(p_id,u.branch_id,u.id,u.full_name,body,p_reply_to) on conflict(id) do nothing;
 if not found then
  if exists(select 1 from public.team_group_messages m where m.id=p_id and m.branch_id=u.branch_id and m.sender_id=u.id) then return p_id; end if;
  raise exception 'معرّف الرسالة غير صالح';
 end if;
 for f in select * from jsonb_array_elements(files) loop
  if coalesce(length(f->>'name'),0) not between 1 and 255 or coalesce(length(f->>'data'),0) not between 1 and 2800000 or (f->>'data') !~ '^[A-Za-z0-9+/]*={0,2}$' then raise exception 'مرفق غير صالح';end if;
  insert into public.team_group_attachments(message_id,file_name,mime,content_base64)
  values(p_id,f->>'name',left(coalesce(f->>'mime','application/octet-stream'),120),f->>'data');
 end loop;
 insert into public.team_group_receipts(message_id,user_id)
 select p_id,id from public.team_message_users();
 insert into public.user_notifications(recipient_id,title,body,operation_type,sound_enabled,target_table,target_id,section_key)
 select user_id,'فريق العمل — '||u.full_name,left(coalesce(nullif(body,''),'مرفق جديد'),180),'INSERT',true,'team_group_messages',p_id,'team_messages'
 from public.team_group_receipts where message_id=p_id;
 return p_id;
end $$;

create or replace function public.ack_team_group_messages(p_ids uuid[],p_read boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not romansiah_private.section_allowed('team_messages') then raise exception 'لا تملك صلاحية الرسائل';end if;
 update public.team_group_receipts r set
 delivered_at=coalesce(r.delivered_at,now()),
 read_at=case when p_read then coalesce(r.read_at,now()) else r.read_at end
 from public.team_group_messages m where r.message_id=m.id and r.user_id=auth.uid()
 and (p_ids is null or r.message_id=any(p_ids)) and romansiah_private.team_group_access(m.branch_id)
 and (r.delivered_at is null or (p_read and r.read_at is null));
 if p_read then
  update public.user_notifications n set read_at=coalesce(n.read_at,now())
  from public.team_group_messages m where n.recipient_id=auth.uid() and n.target_table='team_group_messages' and n.target_id=m.id
  and (p_ids is null or n.target_id=any(p_ids)) and romansiah_private.team_group_access(m.branch_id);
 end if;
end $$;

create or replace function public.set_team_group_reaction(p_message_id uuid,p_emoji text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.team_group_messages m where m.id=p_message_id and romansiah_private.team_group_access(m.branch_id)) then
  raise exception 'لا تملك صلاحية التفاعل مع هذه الرسالة';
 end if;
 if p_emoji is null then
  delete from public.team_group_reactions where message_id=p_message_id and user_id=auth.uid();
 elsif p_emoji in ('👍','❤️','😂','😮','😢','🙏','🔥','👏','✅','😍','💯','🤝') then
  insert into public.team_group_reactions(message_id,user_id,emoji) values(p_message_id,auth.uid(),p_emoji)
  on conflict(message_id,user_id) do update set emoji=excluded.emoji,updated_at=now();
 else raise exception 'التفاعل غير صالح';
 end if;
end $$;

-- Keep the existing private-message count and include group messages once per message,
-- with the existing general-manager visibility of all unread messages.
create or replace function public.team_unread_count()
returns bigint language sql stable security definer set search_path='' as $$
 select
 (select count(*) from public.team_messages m join public.profiles p on p.id=auth.uid() and p.is_active
  where m.branch_id=p.branch_id and romansiah_private.section_allowed('team_messages') and m.read_at is null
    and (m.recipient_id=p.id or lower(trim(p.role)) in ('owner','مالك','المدير العام')))
 +
 (select count(*) from public.team_group_messages m join public.profiles p on p.id=auth.uid() and p.is_active
  where romansiah_private.team_group_access(m.branch_id) and exists(
   select 1 from public.team_group_receipts r join public.profiles member on member.id=r.user_id and member.is_active and member.branch_id=m.branch_id
   where r.message_id=m.id and r.read_at is null and (r.user_id=p.id or lower(trim(p.role)) in ('owner','مالك','المدير العام'))
  ))
$$;

do $$
declare f text;
begin
 foreach f in array array['send_team_group_chat(uuid,text,uuid,jsonb)','ack_team_group_messages(uuid[],boolean)','set_team_group_reaction(uuid,text)','team_unread_count()'] loop
  execute 'revoke all on function public.'||f||' from public,anon,authenticated';
  execute 'grant execute on function public.'||f||' to authenticated';
 end loop;
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
  alter publication supabase_realtime add table public.team_group_messages;
 end if;
end $$;
