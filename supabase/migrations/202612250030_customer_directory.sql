-- Customer directory for each restaurant branch.
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  customer_name text not null,
  phone text,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists customers_branch_phone_unique
  on public.customers(branch_id, phone) where phone is not null and phone <> '';
create index if not exists customers_branch_name_idx on public.customers(branch_id, customer_name);
alter table public.customers enable row level security;
drop policy if exists "branch users read customers" on public.customers;
create policy "branch users read customers" on public.customers
for select to authenticated using(branch_id=(select branch_id from public.my_profile()));
drop policy if exists "branch managers manage customers" on public.customers;
create policy "branch managers manage customers" on public.customers
for all to authenticated
using(branch_id=(select branch_id from public.my_profile())
  and exists(select 1 from public.my_profile() p where p.role in ('owner','manager')))
with check(branch_id=(select branch_id from public.my_profile())
  and exists(select 1 from public.my_profile() p where p.role in ('owner','manager')));
grant select,insert,update,delete on public.customers to authenticated;

-- Seed the directory from existing delivery invoices without changing invoices.
insert into public.customers(branch_id,customer_name,phone,address)
select distinct on (branch_id,delivery_phone)
  branch_id,coalesce(nullif(trim(customer_name),''),'عميل بدون اسم'),
  nullif(trim(delivery_phone),''),nullif(trim(delivery_address),'')
from public.invoices
where invoice_type='delivery' and nullif(trim(delivery_phone),'') is not null
order by branch_id,delivery_phone,created_at desc
on conflict (branch_id,phone) where phone is not null and phone <> ''
do update set customer_name=excluded.customer_name,address=excluded.address,updated_at=now();

create or replace function public.sync_delivery_customer_directory()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
  if new.invoice_type='delivery' and nullif(trim(new.delivery_phone),'') is not null then
    insert into public.customers(branch_id,customer_name,phone,address)
    values(new.branch_id,coalesce(nullif(trim(new.customer_name),''),'عميل بدون اسم'),
      nullif(trim(new.delivery_phone),''),nullif(trim(new.delivery_address),''))
    on conflict (branch_id,phone) where phone is not null and phone <> ''
    do update set customer_name=excluded.customer_name,address=excluded.address,updated_at=now();
  end if;
  return new;
end $$;
drop trigger if exists sync_delivery_customer_directory_trigger on public.invoices;
create trigger sync_delivery_customer_directory_trigger
after insert on public.invoices
for each row execute function public.sync_delivery_customer_directory();
