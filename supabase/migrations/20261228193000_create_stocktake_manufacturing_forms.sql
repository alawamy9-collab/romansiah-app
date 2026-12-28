create table if not exists public.stocktake_manufacturing_forms (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null,
  created_by uuid not null references public.profiles(id) on delete restrict,
  department text not null,
  form_date date not null default current_date,
  product_name text not null,
  output_quantity numeric(14,3),
  output_unit text,
  raw_materials text,
  manufacturing_steps text,
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists stocktake_manufacturing_forms_branch_department_date_idx
  on public.stocktake_manufacturing_forms (branch_id, department, form_date desc, created_at desc);
alter table public.stocktake_manufacturing_forms enable row level security;
grant select, insert on public.stocktake_manufacturing_forms to authenticated;
drop policy if exists stocktake_manufacturing_forms_select on public.stocktake_manufacturing_forms;
create policy stocktake_manufacturing_forms_select
on public.stocktake_manufacturing_forms for select to authenticated
using (
  exists (
    select 1 from public.profiles me
    where me.id = (select auth.uid())
      and me.is_active = true
      and me.branch_id = stocktake_manufacturing_forms.branch_id
      and (
        stocktake_manufacturing_forms.created_by = me.id
        or lower(trim(coalesce(me.role,''))) = any(array['owner','manager','admin','administrator','مدير','المدير'])
      )
  )
);
drop policy if exists stocktake_manufacturing_forms_insert on public.stocktake_manufacturing_forms;
create policy stocktake_manufacturing_forms_insert
on public.stocktake_manufacturing_forms for insert to authenticated
with check (
  created_by = (select auth.uid())
  and exists (
    select 1 from public.profiles me
    where me.id = (select auth.uid())
      and me.is_active = true
      and me.branch_id = stocktake_manufacturing_forms.branch_id
  )
);
