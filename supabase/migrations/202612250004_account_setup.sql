-- Chart of accounts, branch cash-box setup and per-user section permissions.
create table if not exists public.chart_of_accounts (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  account_code text not null,
  account_name text not null,
  account_type text not null check(account_type in ('assets','liabilities','equity','revenue','expenses')),
  parent_id uuid references public.chart_of_accounts(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(branch_id,account_code)
);
alter table public.chart_of_accounts enable row level security;
drop policy if exists "branch users read chart accounts" on public.chart_of_accounts;
create policy "branch users read chart accounts" on public.chart_of_accounts
for select to authenticated using(branch_id=(select branch_id from public.my_profile()));
drop policy if exists "branch managers manage chart accounts" on public.chart_of_accounts;
create policy "branch managers manage chart accounts" on public.chart_of_accounts
for all to authenticated
using(branch_id=(select branch_id from public.my_profile())
  and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('owner','manager')))
with check(branch_id=(select branch_id from public.my_profile())
  and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('owner','manager')));
grant select,insert,update,delete on public.chart_of_accounts to authenticated;

drop policy if exists "branch users read cash boxes" on public.cash_boxes;
create policy "branch users read cash boxes" on public.cash_boxes
for select to authenticated using(branch_id=(select branch_id from public.my_profile()));
drop policy if exists "branch managers manage cash boxes" on public.cash_boxes;
create policy "branch managers manage cash boxes" on public.cash_boxes
for all to authenticated
using(branch_id=(select branch_id from public.my_profile())
  and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('owner','manager')))
with check(branch_id=(select branch_id from public.my_profile())
  and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('owner','manager')));
grant select,insert,update,delete on public.cash_boxes to authenticated;

drop policy if exists "branch managers read profiles" on public.profiles;
create policy "branch managers read profiles" on public.profiles
for select to authenticated using(
  branch_id=(select branch_id from public.my_profile())
  and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('owner','manager'))
);
drop policy if exists "branch managers update profiles" on public.profiles;
create policy "branch managers update profiles" on public.profiles
for update to authenticated
using(branch_id=(select branch_id from public.my_profile())
  and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('owner','manager')))
with check(branch_id=(select branch_id from public.my_profile()));
grant update on public.profiles to authenticated;

create table if not exists public.user_section_permissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  section_key text not null check(section_key in ('delivery','nutrition','warehouse','violations','documents','settings')),
  can_access boolean not null default true,
  updated_at timestamptz not null default now(),
  unique(user_id,section_key)
);
alter table public.user_section_permissions enable row level security;
drop policy if exists "users read own section permissions" on public.user_section_permissions;
create policy "users read own section permissions" on public.user_section_permissions
for select to authenticated using(user_id=auth.uid());
drop policy if exists "managers manage section permissions" on public.user_section_permissions;
create policy "managers manage section permissions" on public.user_section_permissions
for all to authenticated
using(branch_id=(select branch_id from public.my_profile())
  and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('owner','manager')))
with check(branch_id=(select branch_id from public.my_profile())
  and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('owner','manager')));
grant select,insert,update,delete on public.user_section_permissions to authenticated;

create or replace function public.save_user_section_permissions(p_user_id uuid,p_permissions jsonb)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_manager public.profiles; v_target public.profiles; v_item jsonb;
begin
  select * into v_manager from public.profiles where id=auth.uid() and is_active=true
    and role in ('owner','manager');
  if not found then raise exception 'هذه العملية متاحة للمدير فقط'; end if;
  select * into v_target from public.profiles where id=p_user_id and branch_id=v_manager.branch_id;
  if not found then raise exception 'المستخدم غير موجود في الفرع'; end if;
  if jsonb_typeof(p_permissions)<>'array' then raise exception 'بيانات الصلاحيات غير صحيحة'; end if;
  for v_item in select * from jsonb_array_elements(p_permissions) loop
    insert into public.user_section_permissions(user_id,branch_id,section_key,can_access,updated_at)
    values(p_user_id,v_manager.branch_id,v_item->>'section_key',coalesce((v_item->>'can_access')::boolean,false),now())
    on conflict(user_id,section_key) do update set can_access=excluded.can_access,updated_at=now();
  end loop;
  return jsonb_build_object('success',true);
end $$;
grant execute on function public.save_user_section_permissions(uuid,jsonb) to authenticated;
