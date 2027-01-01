-- Per-participant reactions; no direct write grants. Existing conversations and attachments stay unchanged.
create table public.team_message_reactions (
 message_id uuid not null references public.team_messages(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 emoji text not null check (emoji in ('👍','❤️','😂','😮','😢','🙏','🔥','👏','✅','😍','💯','🤝')),
 updated_at timestamptz not null default now(),
 primary key (message_id,user_id)
);
alter table public.team_message_reactions enable row level security;
revoke all on public.team_message_reactions from public,anon,authenticated;
grant select on public.team_message_reactions to authenticated;
create policy team_reactions_read on public.team_message_reactions for select to authenticated using (
 exists(select 1 from public.team_messages m where m.id=message_id)
);
create or replace function public.set_team_reaction(p_message_id uuid,p_emoji text)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or not romansiah_private.section_allowed('team_messages') or not exists(
 select 1 from public.team_messages m join public.profiles p on p.id=u and p.is_active
 where m.id=p_message_id and m.branch_id=p.branch_id and u in (m.sender_id,m.recipient_id)
 ) then raise exception 'لا تملك صلاحية التفاعل مع هذه الرسالة'; end if;
 if p_emoji is null then
   delete from public.team_message_reactions where message_id=p_message_id and user_id=u;
 elsif p_emoji in ('👍','❤️','😂','😮','😢','🙏','🔥','👏','✅','😍','💯','🤝') then
   insert into public.team_message_reactions(message_id,user_id,emoji) values(p_message_id,u,p_emoji)
   on conflict(message_id,user_id) do update set emoji=excluded.emoji,updated_at=now();
 else raise exception 'التفاعل غير صالح'; end if;
end; $$;
revoke all on function public.set_team_reaction(uuid,text) from public,anon,authenticated;
grant execute on function public.set_team_reaction(uuid,text) to authenticated;
