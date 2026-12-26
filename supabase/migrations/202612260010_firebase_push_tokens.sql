-- Device tokens used by Firebase Cloud Messaging for background notifications.
create table if not exists public.user_push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  token text not null unique,
  platform text not null default 'android' check (platform in ('android','ios','web')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_push_tokens_user_id_idx
  on public.user_push_tokens(user_id);

alter table public.user_push_tokens enable row level security;

drop policy if exists user_push_tokens_read_own on public.user_push_tokens;
create policy user_push_tokens_read_own on public.user_push_tokens
  for select to authenticated using (user_id = auth.uid());

drop policy if exists user_push_tokens_insert_own on public.user_push_tokens;
create policy user_push_tokens_insert_own on public.user_push_tokens
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists user_push_tokens_update_own on public.user_push_tokens;
create policy user_push_tokens_update_own on public.user_push_tokens
  for update to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists user_push_tokens_delete_own on public.user_push_tokens;
create policy user_push_tokens_delete_own on public.user_push_tokens
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.user_push_tokens to authenticated;

notify pgrst, 'reload schema';
