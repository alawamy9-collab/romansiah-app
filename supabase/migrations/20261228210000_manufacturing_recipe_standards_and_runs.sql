create table if not exists public.manufacturing_recipes (
 id uuid primary key default gen_random_uuid(), branch_id uuid not null references public.branches(id) on delete cascade,
 department text not null, product_name text not null, output_quantity numeric(14,3) not null check(output_quantity>0),
 output_unit text not null, is_active boolean not null default true, created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(branch_id,department,product_name)
);
create table if not exists public.manufacturing_recipe_materials (
 id uuid primary key default gen_random_uuid(), recipe_id uuid not null references public.manufacturing_recipes(id) on delete cascade,
 material_name text not null, standard_quantity numeric(14,3) not null check(standard_quantity>0),
 standard_unit text not null, is_yield_basis boolean not null default false, created_at timestamptz not null default now()
);
create unique index if not exists manufacturing_recipe_one_basis_idx on public.manufacturing_recipe_materials(recipe_id) where is_yield_basis;
create table if not exists public.manufacturing_runs (
 id uuid primary key default gen_random_uuid(), branch_id uuid not null references public.branches(id) on delete cascade,
 recipe_id uuid not null references public.manufacturing_recipes(id) on delete restrict, department text not null,
 product_name text not null, run_date date not null default current_date, expected_output numeric(14,3) not null,
 actual_output numeric(14,3), output_unit text not null, notes text,
 created_by uuid not null references public.profiles(id), created_at timestamptz not null default now()
);
create table if not exists public.manufacturing_run_materials (
 id uuid primary key default gen_random_uuid(), run_id uuid not null references public.manufacturing_runs(id) on delete cascade,
 material_name text not null, consumed_quantity numeric(14,3) not null check(consumed_quantity>=0),
 consumed_unit text not null, standard_quantity numeric(14,3) not null, standard_unit text not null,
 is_yield_basis boolean not null default false
);
create index if not exists manufacturing_recipes_branch_department_idx on public.manufacturing_recipes(branch_id,department,is_active);
create index if not exists manufacturing_runs_branch_date_idx on public.manufacturing_runs(branch_id,run_date desc);
alter table public.manufacturing_recipes enable row level security;
alter table public.manufacturing_recipe_materials enable row level security;
alter table public.manufacturing_runs enable row level security;
alter table public.manufacturing_run_materials enable row level security;
revoke all on public.manufacturing_recipes,public.manufacturing_recipe_materials,public.manufacturing_runs,public.manufacturing_run_materials from anon;
grant select,insert,update,delete on public.manufacturing_recipes,public.manufacturing_recipe_materials to authenticated;
grant select,insert on public.manufacturing_runs,public.manufacturing_run_materials to authenticated;
create policy manufacturing_recipes_select on public.manufacturing_recipes for select to authenticated using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=manufacturing_recipes.branch_id));
create policy manufacturing_recipes_insert on public.manufacturing_recipes for insert to authenticated with check(created_by=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=manufacturing_recipes.branch_id and lower(trim(coalesce(p.role,'')))=any(array['owner','manager','admin','administrator','مدير','المدير'])));
create policy manufacturing_recipes_update on public.manufacturing_recipes for update to authenticated using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=manufacturing_recipes.branch_id and lower(trim(coalesce(p.role,'')))=any(array['owner','manager','admin','administrator','مدير','المدير']))) with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=manufacturing_recipes.branch_id and lower(trim(coalesce(p.role,'')))=any(array['owner','manager','admin','administrator','مدير','المدير'])));
create policy manufacturing_recipes_delete on public.manufacturing_recipes for delete to authenticated using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=manufacturing_recipes.branch_id and lower(trim(coalesce(p.role,'')))=any(array['owner','manager','admin','administrator','مدير','المدير'])));
create policy manufacturing_recipe_materials_select on public.manufacturing_recipe_materials for select to authenticated using(exists(select 1 from public.manufacturing_recipes r join public.profiles p on p.branch_id=r.branch_id where r.id=manufacturing_recipe_materials.recipe_id and p.id=(select auth.uid()) and p.is_active));
create policy manufacturing_recipe_materials_insert on public.manufacturing_recipe_materials for insert to authenticated with check(exists(select 1 from public.manufacturing_recipes r join public.profiles p on p.branch_id=r.branch_id where r.id=manufacturing_recipe_materials.recipe_id and p.id=(select auth.uid()) and p.is_active and lower(trim(coalesce(p.role,'')))=any(array['owner','manager','admin','administrator','مدير','المدير'])));
create policy manufacturing_recipe_materials_update on public.manufacturing_recipe_materials for update to authenticated using(exists(select 1 from public.manufacturing_recipes r join public.profiles p on p.branch_id=r.branch_id where r.id=manufacturing_recipe_materials.recipe_id and p.id=(select auth.uid()) and p.is_active and lower(trim(coalesce(p.role,'')))=any(array['owner','manager','admin','administrator','مدير','المدير']))) with check(exists(select 1 from public.manufacturing_recipes r join public.profiles p on p.branch_id=r.branch_id where r.id=manufacturing_recipe_materials.recipe_id and p.id=(select auth.uid()) and p.is_active and lower(trim(coalesce(p.role,'')))=any(array['owner','manager','admin','administrator','مدير','المدير'])));
create policy manufacturing_recipe_materials_delete on public.manufacturing_recipe_materials for delete to authenticated using(exists(select 1 from public.manufacturing_recipes r join public.profiles p on p.branch_id=r.branch_id where r.id=manufacturing_recipe_materials.recipe_id and p.id=(select auth.uid()) and p.is_active and lower(trim(coalesce(p.role,'')))=any(array['owner','manager','admin','administrator','مدير','المدير'])));
create policy manufacturing_runs_select on public.manufacturing_runs for select to authenticated using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=manufacturing_runs.branch_id and (manufacturing_runs.created_by=p.id or lower(trim(coalesce(p.role,'')))=any(array['owner','manager','admin','administrator','مدير','المدير']))));
create policy manufacturing_runs_insert on public.manufacturing_runs for insert to authenticated with check(created_by=(select auth.uid()) and exists(select 1 from public.profiles p join public.manufacturing_recipes mr on mr.branch_id=p.branch_id where p.id=(select auth.uid()) and p.is_active and p.branch_id=manufacturing_runs.branch_id and mr.id=manufacturing_runs.recipe_id));
create policy manufacturing_run_materials_select on public.manufacturing_run_materials for select to authenticated using(exists(select 1 from public.manufacturing_runs r where r.id=manufacturing_run_materials.run_id and (r.created_by=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=r.branch_id and lower(trim(coalesce(p.role,'')))=any(array['owner','manager','admin','administrator','مدير','المدير'])))));
create policy manufacturing_run_materials_insert on public.manufacturing_run_materials for insert to authenticated with check(exists(select 1 from public.manufacturing_runs r where r.id=manufacturing_run_materials.run_id and r.created_by=(select auth.uid())));

-- Initial editable example: 1 kg of Al-Diwan rice yields 5.5 portions of white rice.
insert into public.manufacturing_recipes(branch_id,department,product_name,output_quantity,output_unit,created_by)
select p.branch_id,'الرز الأبيض','رز أبيض',5.5,'نفر',p.id
from public.profiles p
where p.is_active and lower(trim(coalesce(p.role,'')))='owner'
on conflict(branch_id,department,product_name) do nothing;
insert into public.manufacturing_recipe_materials(recipe_id,material_name,standard_quantity,standard_unit,is_yield_basis)
select r.id,'أرز الديوان 4*10كجم',1,'كيلو',true
from public.manufacturing_recipes r
where r.department='الرز الأبيض' and r.product_name='رز أبيض'
and not exists(select 1 from public.manufacturing_recipe_materials m where m.recipe_id=r.id and m.is_yield_basis);
