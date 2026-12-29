-- Net issue remains the existing source for all reports. Preserve all historical net quantities.
alter table public.consumption_material_issues
  add column if not exists remaining_quantity numeric not null default 0 check (remaining_quantity >= 0),
  add column if not exists gross_issued_quantity numeric generated always as (issued_quantity + remaining_quantity) stored;
alter table public.stocktake_chicken_reconciliation
  add column if not exists chicken_opening_manual boolean not null default true,
  add column if not exists breasts_opening numeric check (breasts_opening >= 0),
  add column if not exists breasts_purchases_today numeric not null default 0 check (breasts_purchases_today >= 0),
  add column if not exists cheese_opening numeric check (cheese_opening >= 0),
  add column if not exists cheese_purchases_today numeric not null default 0 check (cheese_purchases_today >= 0);
create table if not exists public.stocktake_opening_balances (
  branch_id uuid not null references public.branches(id) on delete cascade,
  balance_date date not null,
  department text not null,
  material_name text not null,
  quantity numeric not null check (quantity >= 0),
  unit text not null,
  created_at timestamptz not null default now(),
  primary key (branch_id,balance_date,department,material_name)
);
alter table public.stocktake_opening_balances enable row level security;
revoke all on public.stocktake_opening_balances from anon, authenticated;
grant select on public.stocktake_opening_balances to authenticated;
create policy "active branch members read opening balances" on public.stocktake_opening_balances
  for select to authenticated using (exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active and p.branch_id = stocktake_opening_balances.branch_id
  ));
