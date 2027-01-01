-- Only a client currently holding the call id may renew its own heartbeat.
create or replace function public.poll_team_call(p_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u public.profiles; c public.team_calls;
begin
 select * into u from public.profiles where id=auth.uid() and is_active;
 if not found or not romansiah_private.section_allowed('team_messages') then raise exception 'لا تملك صلاحية الاتصال';end if;
 perform romansiah_private.expire_team_calls(u.id);
 if p_id is null then
  select * into c from public.team_calls where branch_id=u.branch_id and u.id in (caller_id,recipient_id) and status in ('ringing','accepted') order by created_at desc limit 1;
 else
  select * into c from public.team_calls where id=p_id and branch_id=u.branch_id and u.id in (caller_id,recipient_id);
 end if;
 if not found then return null;end if;
 -- Active heartbeat only; keep polling read-only when value is recent.
 if p_id is not null and c.status='accepted' and (case when c.caller_id=u.id then c.caller_seen_at else c.recipient_seen_at end)<now()-interval '10 seconds' then
  update public.team_calls set caller_seen_at=case when caller_id=u.id then now() else caller_seen_at end,recipient_seen_at=case when recipient_id=u.id then now() else recipient_seen_at end where id=c.id and status='accepted' returning * into c;
  if not found then select * into c from public.team_calls where id=p_id and u.id in (caller_id,recipient_id) and branch_id=u.branch_id;end if;
 end if;
 return to_jsonb(c);
end; $$;
