alter table public.consumption_material_issues
  add column if not exists entered_gross_quantity numeric check (entered_gross_quantity >= 0);
comment on column public.consumption_material_issues.entered_gross_quantity is 'Explicit newly issued amount; null for historical rows. Allows a closing balance with no new issue.';
