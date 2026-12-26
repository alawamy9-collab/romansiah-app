-- Full item master-data foundation for Romansiah.
-- Preserves existing inventory and menu rows; source-system codes and units can be migrated without loss.

create table if not exists public.item_categories (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  name text not null,
  parent_id uuid references public.item_categories(id) on delete restrict,
  category_type text not null default 'inventory'
    check (category_type in ('inventory','menu','supplies','cleaning','packaging')),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(branch_id, name, category_type)
);

alter table public.item_categories enable row level security;
drop policy if exists "read item categories in own branch" on public.item_categories;
create policy "read item categories in own branch"
on public.item_categories for select to authenticated
using (branch_id = (select branch_id from public.my_profile()));
grant select on public.item_categories to authenticated;

-- Inventory item master data.
alter table public.inventory_items
  add column if not exists item_code text,
  add column if not exists small_unit text,
  add column if not exists large_unit text,
  add column if not exists conversion_factor numeric(18,6),
  add column if not exists barcode text,
  add column if not exists category_id uuid references public.item_categories(id) on delete set null,
  add column if not exists notes text;

-- Keep legacy unit populated while new records can store both units.
update public.inventory_items
set small_unit = coalesce(small_unit, unit, 'حبة')
where small_unit is null;

create unique index if not exists inventory_items_branch_code_uidx
  on public.inventory_items(branch_id, item_code)
  where item_code is not null and item_code <> '';

create index if not exists inventory_items_branch_category_idx
  on public.inventory_items(branch_id, category_id, is_active);

-- Sellable menu item master data.
alter table public.menu_items
  add column if not exists item_code text,
  add column if not exists barcode text,
  add column if not exists category_id uuid references public.item_categories(id) on delete set null,
  add column if not exists is_suspended boolean not null default false,
  add column if not exists source_name text;

create unique index if not exists menu_items_branch_code_uidx
  on public.menu_items(branch_id, item_code)
  where item_code is not null and item_code <> '';

create unique index if not exists menu_items_branch_barcode_uidx
  on public.menu_items(branch_id, barcode)
  where barcode is not null and barcode <> '';

create index if not exists menu_items_branch_category_idx
  on public.menu_items(branch_id, category_id, is_active);

-- Conversion factor is the number of small units in one large unit.
alter table public.inventory_items
  drop constraint if exists inventory_items_conversion_factor_positive;
alter table public.inventory_items
  add constraint inventory_items_conversion_factor_positive
  check (conversion_factor is null or conversion_factor > 0);

-- Branch-scoped category writes are intentionally reserved for trusted admin/service roles.

-- Catalog maintenance is restricted to active managers in their own branch.
drop policy if exists "managers manage item categories in own branch" on public.item_categories;
create policy "managers manage item categories in own branch"
on public.item_categories for all to authenticated
using (
  branch_id = (select branch_id from public.my_profile())
  and exists (select 1 from public.my_profile() p where lower(p.role) in ('owner','manager','admin','administrator','مدير','المدير'))
)
with check (
  branch_id = (select branch_id from public.my_profile())
  and exists (select 1 from public.my_profile() p where lower(p.role) in ('owner','manager','admin','administrator','مدير','المدير'))
);

drop policy if exists "managers manage inventory items in own branch" on public.inventory_items;
create policy "managers manage inventory items in own branch"
on public.inventory_items for all to authenticated
using (
  branch_id = (select branch_id from public.my_profile())
  and exists (select 1 from public.my_profile() p where lower(p.role) in ('owner','manager','admin','administrator','مدير','المدير'))
)
with check (
  branch_id = (select branch_id from public.my_profile())
  and exists (select 1 from public.my_profile() p where lower(p.role) in ('owner','manager','admin','administrator','مدير','المدير'))
);

drop policy if exists "managers manage menu items in own branch" on public.menu_items;
create policy "managers manage menu items in own branch"
on public.menu_items for all to authenticated
using (
  branch_id = (select branch_id from public.my_profile())
  and exists (select 1 from public.my_profile() p where lower(p.role) in ('owner','manager','admin','administrator','مدير','المدير'))
)
with check (
  branch_id = (select branch_id from public.my_profile())
  and exists (select 1 from public.my_profile() p where lower(p.role) in ('owner','manager','admin','administrator','مدير','المدير'))
);

grant insert, update, delete on public.item_categories, public.inventory_items, public.menu_items to authenticated;
