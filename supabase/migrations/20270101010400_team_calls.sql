-- Participant-only WebRTC signaling. No recording/media is stored.
create table public.team_calls (
 id uuid primary key,
 branch_id uuid not null,
 caller_id uuid not null references public.profiles(id),
 recipient_id uuid not null references public.profiles(id),
 caller_name text not null, recipient_name text not null,
 kind text not null check(kind in ('audio','video')),
 status text not null default 'ringing' check(status in ('ringing','accepted','declined','cancelled','ended','missed','failed')),
 offer text, answer text,
 created_at timestamptz not null default now(),
 answered_at timestamptz, ended_at timestamptz,
 caller_seen_at timestamptz not null default now(), recipient_seen_at timestamptz,
 check (caller_id<>recipient_id),
 check (offer is null or length(offer) between 1 and 65536),
 check (answer is null or length(answer) between 1 and 65536)
);
create index team_calls_caller_active on public.team_calls(caller_id,status,created_at desc);
create index team_calls_recipient_active on public.team_calls(recipient_id,status,created_at desc);
alter table public.team_calls enable row level security;
revoke all on public.team_calls from public,anon,authenticated;
-- Access is only via authenticated, participant-checked RPCs; no direct table reads/writes.
create or replace function romansiah_private.expire_team_calls(p_user uuid)
returns void language sql security definer set search_path='' as $$
 update public.team_calls set status=case when status='ringing' then 'missed' else 'ended' end,
 ended_at=now(),offer=null,answer=null
 where p_user in (caller_id,recipient_id) and
 ((status='ringing' and created_at<now()-interval '75 seconds') or
 (status='accepted' and (caller_seen_at<now()-interval '90 seconds' or recipient_seen_at<now()-interval '90 seconds')));
$$;
revoke all on function romansiah_private.expire_team_calls(uuid) from public,anon,authenticated;

create or replace function public.start_team_call(p_id uuid,p_recipient uuid,p_kind text,p_offer text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u public.profiles; r record; c public.team_calls;
begin
 select * into u from public.profiles where id=auth.uid() and is_active;
 if not found or not romansiah_private.section_allowed('team_messages') or not public.has_item_permission('team_messages','messages','create',u.id) then raise exception 'لا تملك صلاحية الاتصال';end if;
 if p_id is null or p_recipient is null or p_recipient=u.id or p_kind is null or p_kind not in ('audio','video') or coalesce(length(p_offer),0) not between 1 and 65536 or left(p_offer,3)<>'v=0' then raise exception 'بيانات الاتصال غير صحيحة';end if;
 select * into r from public.team_message_users() where id=p_recipient;
 if not found then raise exception 'المستلم غير متاح';end if;
 -- Serialize reservations for both users in stable order to prevent simultaneous calls.
 perform pg_advisory_xact_lock(hashtextextended('team-call:'||least(u.id,p_recipient)::text,0));
 perform pg_advisory_xact_lock(hashtextextended('team-call:'||greatest(u.id,p_recipient)::text,0));
 perform romansiah_private.expire_team_calls(u.id);perform romansiah_private.expire_team_calls(p_recipient);
 if exists(select 1 from public.team_calls where status in ('ringing','accepted') and (u.id in (caller_id,recipient_id) or p_recipient in (caller_id,recipient_id))) then raise exception 'أحد المستخدمين مشغول بمكالمة أخرى';end if;
 insert into public.team_calls(id,branch_id,caller_id,recipient_id,caller_name,recipient_name,kind,offer) values(p_id,u.branch_id,u.id,p_recipient,u.full_name,r.full_name,p_kind,p_offer) returning * into c;
 insert into public.user_notifications(recipient_id,title,body,operation_type,sound_enabled,target_table,target_id,section_key)
 values(p_recipient,case when p_kind='video' then 'مكالمة فيديو واردة' else 'مكالمة صوتية واردة' end,'اتصال من '||u.full_name,'INSERT',true,'team_calls',p_id,'team_messages');
 return to_jsonb(c);
end; $$;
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
 if c.status='accepted' and (case when c.caller_id=u.id then c.caller_seen_at else c.recipient_seen_at end)<now()-interval '10 seconds' then
  update public.team_calls set caller_seen_at=case when caller_id=u.id then now() else caller_seen_at end,recipient_seen_at=case when recipient_id=u.id then now() else recipient_seen_at end where id=c.id and status='accepted' returning * into c;
  if not found then select * into c from public.team_calls where id=p_id and u.id in (caller_id,recipient_id) and branch_id=u.branch_id;end if;
 end if;
 return to_jsonb(c);
end; $$;
create or replace function public.answer_team_call(p_id uuid,p_answer text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();c public.team_calls;
begin
 if u is null or not romansiah_private.section_allowed('team_messages') then raise exception 'لا تملك صلاحية الاتصال';end if;
 if coalesce(length(p_answer),0) not between 1 and 65536 or left(p_answer,3)<>'v=0' then raise exception 'رد الاتصال غير صالح';end if;
 perform romansiah_private.expire_team_calls(u);
 update public.team_calls set status='accepted',answer=p_answer,answered_at=now(),caller_seen_at=now(),recipient_seen_at=now()
 where id=p_id and recipient_id=u and status='ringing' and branch_id=(select branch_id from public.profiles where id=u and is_active) returning * into c;
 if not found then raise exception 'انتهت المكالمة أو ليست موجهة إليك';end if;
 update public.user_notifications set read_at=coalesce(read_at,now()) where recipient_id=u and target_table='team_calls' and target_id=p_id;
 return to_jsonb(c);
end; $$;
create or replace function public.finish_team_call(p_id uuid,p_reason text default 'ended')
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();c public.team_calls; final_status text;
begin
 if u is null or not romansiah_private.section_allowed('team_messages') then raise exception 'لا تملك صلاحية الاتصال';end if;
 select * into c from public.team_calls where id=p_id and u in (caller_id,recipient_id) and branch_id=(select branch_id from public.profiles where id=u and is_active) for update;
 if not found then raise exception 'المكالمة غير متاحة';end if;
 if c.status not in ('ringing','accepted') then return;end if;
 final_status:=case when p_reason='failed' then 'failed' when c.status='accepted' then 'ended' when c.caller_id=u then 'cancelled' else 'declined' end;
 update public.team_calls set status=final_status,ended_at=now(),offer=null,answer=null where id=p_id;
 update public.user_notifications set read_at=coalesce(read_at,now()) where recipient_id=u and target_table='team_calls' and target_id=p_id;
end; $$;
revoke all on function public.start_team_call(uuid,uuid,text,text),public.poll_team_call(uuid),public.answer_team_call(uuid,text),public.finish_team_call(uuid,text) from public,anon,authenticated;
grant execute on function public.start_team_call(uuid,uuid,text,text),public.poll_team_call(uuid),public.answer_team_call(uuid,text),public.finish_team_call(uuid,text) to authenticated;
