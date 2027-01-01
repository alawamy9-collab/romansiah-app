-- A short foreground-view lease, private to the database. Old clients never
-- acquire a lease, so their existing notification behavior is unchanged.
alter table public.user_notifications add column if not exists conversation_key text;
create table romansiah_private.team_conversation_presence (
 user_id uuid not null references public.profiles(id) on delete cascade,
 session_id uuid not null,
 branch_id uuid not null,
 conversation_key text,
 sequence_no bigint not null,
 checked_at timestamptz not null,
 primary key(user_id,session_id)
);
alter table romansiah_private.team_conversation_presence enable row level security;
revoke all on romansiah_private.team_conversation_presence from public,anon,authenticated;
create index team_conversation_presence_lookup on romansiah_private.team_conversation_presence(user_id,branch_id,conversation_key,checked_at);

create or replace function public.set_team_conversation_presence(p_session uuid,p_conversation text,p_sequence bigint)
returns void language plpgsql security definer set search_path='' as $$
declare u public.profiles; k text:=p_conversation;
begin
 if auth.uid() is null or p_session is null or p_sequence is null or p_sequence<1 then raise exception 'جلسة غير صالحة'; end if;
 select * into u from public.profiles where id=auth.uid();
 if not found then raise exception 'الحساب غير متاح'; end if;
 if k is not null then
  if not u.is_active or not romansiah_private.section_allowed('team_messages') then raise exception 'لا تملك صلاحية الرسائل'; end if;
  if k<>'team-group' and not exists(select 1 from public.team_message_users() c where c.id::text=k) then
   -- Historical conversations can still be viewed; only real branch peers are accepted.
   if not exists(select 1 from public.team_messages m where m.branch_id=u.branch_id and ((m.sender_id=u.id and m.recipient_id::text=k) or (m.recipient_id=u.id and m.sender_id::text=k))) then raise exception 'المحادثة غير متاحة'; end if;
  end if;
 end if;
 delete from romansiah_private.team_conversation_presence where user_id=u.id and checked_at<clock_timestamp()-interval '1 day';
 insert into romansiah_private.team_conversation_presence(user_id,session_id,branch_id,conversation_key,sequence_no,checked_at)
 values(u.id,p_session,u.branch_id,k,p_sequence,clock_timestamp())
 on conflict(user_id,session_id) do update set branch_id=excluded.branch_id,conversation_key=excluded.conversation_key,sequence_no=excluded.sequence_no,checked_at=excluded.checked_at
 where team_conversation_presence.sequence_no<excluded.sequence_no;
end $$;
revoke all on function public.set_team_conversation_presence(uuid,text,bigint) from public,anon,authenticated;
grant execute on function public.set_team_conversation_presence(uuid,text,bigint) to authenticated;

create or replace function romansiah_private.filter_open_team_notifications()
returns trigger language plpgsql security definer set search_path='' as $$
declare branch uuid; k text;
begin
 if new.section_key is distinct from 'team_messages' or upper(coalesce(new.operation_type,''))<>'INSERT' then return new; end if;
 if new.target_table='team_messages' then
  select m.branch_id,m.sender_id::text into branch,k from public.team_messages m where m.id=new.target_id and m.recipient_id=new.recipient_id;
 elsif new.target_table='team_group_messages' then
  select m.branch_id,'team-group' into branch,k from public.team_group_messages m join public.team_group_receipts r on r.message_id=m.id where m.id=new.target_id and r.user_id=new.recipient_id;
 else return new; -- Calls and other notifications must retain their behavior.
 end if;
 new.conversation_key:=k;
 if k is not null and exists(select 1 from romansiah_private.team_conversation_presence p where p.user_id=new.recipient_id and p.branch_id=branch and p.conversation_key=k and p.checked_at>clock_timestamp()-interval '15 seconds') then
  return null; -- The message/receipt still exists; skip the notification and its AFTER INSERT push webhook.
 end if;
 return new;
end $$;
revoke all on function romansiah_private.filter_open_team_notifications() from public,anon,authenticated;
create trigger filter_open_team_notifications before insert on public.user_notifications
for each row execute function romansiah_private.filter_open_team_notifications();
