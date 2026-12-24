-- Separate sellable meal catalog from raw inventory materials.
create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  name text not null,
  unit text not null,
  unit_price numeric(12,2) not null default 0 check (unit_price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(branch_id, name, unit)
);

alter table public.menu_items enable row level security;
drop policy if exists "read menu items in own branch" on public.menu_items;
create policy "read menu items in own branch"
on public.menu_items for select to authenticated
using (branch_id = (select branch_id from public.my_profile()));
grant select on public.menu_items to authenticated;

-- Seed the user's confirmed menu in every existing branch. Safe to rerun.
insert into public.menu_items(branch_id,name,unit,unit_price)
select b.id, x.name, x.unit, x.unit_price
from public.branches b
cross join (values
 ('بروست','ربع',1000::numeric),
 ('عصير ليم','قلاص',100::numeric),
 ('دجاج شواية','ربع',500::numeric),
 ('دجاج شواية','نصف',1000::numeric),
 ('دجاج شواية','حبة كامل',2000::numeric),
 ('رز مضغوط','نصف نفر',200::numeric),
 ('رز مضغوط','نفر',400::numeric)
) as x(name,unit,unit_price)
on conflict (branch_id,name,unit)
do update set unit_price=excluded.unit_price,is_active=true;
