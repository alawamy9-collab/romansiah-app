-- Romansiah shared database foundation
-- Access is intentionally closed by RLS until role-specific policies are added.
create extension if not exists pgcrypto;

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null default 'employee' check (role in ('owner','manager','supervisor','employee')),
  branch_id uuid references public.branches(id),
  department_id uuid,
  cash_box_id uuid,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  name text not null,
  code text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(branch_id, name)
);

create table if not exists public.cash_boxes (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  department_id uuid references public.departments(id),
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(branch_id, name)
);

do $
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_department_fk'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_department_fk foreign key (department_id)
      references public.departments(id) on delete set null;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_cash_box_fk'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_cash_box_fk foreign key (cash_box_id)
      references public.cash_boxes(id) on delete set null;
  end if;
end $;

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  name text not null,
  unit text not null default 'حبة',
  category text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(branch_id, name)
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id),
  department_id uuid references public.departments(id),
  cash_box_id uuid references public.cash_boxes(id),
  created_by uuid not null references public.profiles(id),
  invoice_type text not null check (invoice_type in ('delivery','nutrition','other')),
  status text not null default 'draft' check (status in ('draft','pending','approved','completed','cancelled')),
  customer_name text,
  notes text,
  total numeric(12,2) not null default 0 check (total >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  item_name text not null,
  quantity numeric(12,3) not null default 1 check (quantity > 0),
  unit text,
  unit_price numeric(12,2) not null default 0 check (unit_price >= 0),
  line_total numeric(12,2) generated always as (quantity * unit_price) stored
);

create table if not exists public.stock_requests (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id),
  requested_by uuid not null references public.profiles(id),
  status text not null default 'pending' check (status in ('pending','partially_received','received','rejected')),
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.stock_request_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.stock_requests(id) on delete cascade,
  inventory_item_id uuid references public.inventory_items(id),
  item_name text not null,
  requested_quantity numeric(12,3) not null check (requested_quantity > 0),
  received_quantity numeric(12,3) not null default 0 check (received_quantity >= 0)
);

create table if not exists public.stock_receipts (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id),
  request_id uuid references public.stock_requests(id),
  received_by uuid not null references public.profiles(id),
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.stock_receipt_items (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.stock_receipts(id) on delete cascade,
  inventory_item_id uuid references public.inventory_items(id),
  item_name text not null,
  quantity numeric(12,3) not null check (quantity > 0),
  unit text
);

create table if not exists public.violations (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id),
  reported_by uuid not null references public.profiles(id),
  subject text not null,
  description text not null,
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id bigint generated always as identity primary key,
  branch_id uuid references public.branches(id),
  user_id uuid references public.profiles(id),
  action text not null,
  entity_type text,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists invoices_branch_created_idx on public.invoices(branch_id, created_at desc);
create index if not exists stock_requests_branch_created_idx on public.stock_requests(branch_id, created_at desc);
create index if not exists violations_branch_created_idx on public.violations(branch_id, created_at desc);

-- Enable RLS for every table exposed through the Data API.
alter table public.branches enable row level security;
alter table public.profiles enable row level security;
alter table public.departments enable row level security;
alter table public.cash_boxes enable row level security;
alter table public.inventory_items enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.stock_requests enable row level security;
alter table public.stock_request_items enable row level security;
alter table public.stock_receipts enable row level security;
alter table public.stock_receipt_items enable row level security;
alter table public.violations enable row level security;
alter table public.activity_logs enable row level security;

-- Minimal self-profile read policy; all operational table policies are added
-- after the exact employee/manager permission matrix is confirmed.
do $
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'profiles'
      and policyname = 'users can read their own profile'
  ) then
    create policy "users can read their own profile"
    on public.profiles for select
    to authenticated
    using (id = (select auth.uid()));
  end if;
end $;

grant usage on schema public to authenticated;
grant select on public.profiles to authenticated;
