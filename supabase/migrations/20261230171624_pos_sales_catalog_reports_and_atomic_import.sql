create table public.pos_sales_catalog (
 id uuid primary key default gen_random_uuid(),
 branch_id uuid not null references public.branches(id),
 group_key text not null check(length(group_key) between 1 and 250),
 item_key text not null check(length(item_key) between 1 and 500),
 unit_key text not null check(length(unit_key) between 1 and 150),
 group_name text not null,
 product_name text not null,
 unit text not null,
 has_standard boolean not null default false,
 last_seen date not null,
 created_by uuid not null references public.profiles(id),
 unique(branch_id,group_key,item_key,unit_key)
);
create table public.pos_sales_daily (
 id uuid primary key default gen_random_uuid(),
 branch_id uuid not null references public.branches(id),
 sale_date date not null,
 group_key text not null,
 item_key text not null,
 unit_key text not null,
 group_name text not null,
 product_name text not null,
 unit text not null,
 actual_quantity numeric(18,6) not null check(actual_quantity>=0),
 gross_quantity numeric(18,6) check(gross_quantity>=0),
 returned_quantity numeric(18,6) check(returned_quantity>=0),
 unit_price numeric(18,4) check(unit_price>=0),
 line_total numeric(20,4) check(line_total>=0),
 has_standard boolean not null default false,
 mapped_department text,
 mapped_product text,
 mapped_unit text,
 mapped_quantity numeric(18,6) check(mapped_quantity>=0),
 details jsonb not null check(jsonb_typeof(details)='array'),
 created_by uuid not null references public.profiles(id),
 updated_at timestamptz not null default now(),
 unique(branch_id,sale_date,group_key,item_key,unit_key),
 foreign key(branch_id,group_key,item_key,unit_key) references public.pos_sales_catalog(branch_id,group_key,item_key,unit_key),
 check((mapped_department is null and mapped_product is null and mapped_unit is null and mapped_quantity is null and not has_standard) or (mapped_department is not null and mapped_product is not null and mapped_unit is not null and mapped_quantity is not null))
);
create index pos_sales_daily_branch_date_idx on public.pos_sales_daily(branch_id,sale_date);
create index pos_sales_daily_mapping_idx on public.pos_sales_daily(branch_id,sale_date,mapped_department,mapped_product) where mapped_department is not null;
alter table public.pos_sales_catalog enable row level security;
alter table public.pos_sales_daily enable row level security;
revoke all on public.pos_sales_catalog,public.pos_sales_daily from anon,public;
grant select,insert,update on public.pos_sales_catalog,public.pos_sales_daily to authenticated;
create policy pos_catalog_read on public.pos_sales_catalog for select to authenticated using(
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=pos_sales_catalog.branch_id)
 and (public.has_item_permission('stocktake_reports','department_reports','view',(select auth.uid())) or public.has_item_permission('stocktake_reports','create_report','create',(select auth.uid())))
);
create policy pos_catalog_insert on public.pos_sales_catalog for insert to authenticated with check(
 created_by=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=pos_sales_catalog.branch_id)
 and public.has_item_permission('stocktake_reports','create_report','create',(select auth.uid()))
);
create policy pos_catalog_update on public.pos_sales_catalog for update to authenticated using(
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=pos_sales_catalog.branch_id)
 and public.has_item_permission('stocktake_reports','create_report','create',(select auth.uid()))
) with check(
 created_by=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=pos_sales_catalog.branch_id)
 and public.has_item_permission('stocktake_reports','create_report','create',(select auth.uid()))
);
create policy pos_daily_read on public.pos_sales_daily for select to authenticated using(
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=pos_sales_daily.branch_id)
 and (public.has_item_permission('stocktake_reports','department_reports','view',(select auth.uid())) or public.has_item_permission('stocktake_reports','create_report','create',(select auth.uid())))
);
create policy pos_daily_insert on public.pos_sales_daily for insert to authenticated with check(
 created_by=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=pos_sales_daily.branch_id)
 and public.has_item_permission('stocktake_reports','create_report','create',(select auth.uid()))
);
create policy pos_daily_update on public.pos_sales_daily for update to authenticated using(
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=pos_sales_daily.branch_id)
 and public.has_item_permission('stocktake_reports','create_report','create',(select auth.uid()))
) with check(
 created_by=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=pos_sales_daily.branch_id)
 and public.has_item_permission('stocktake_reports','create_report','create',(select auth.uid()))
);
-- One transaction saves the commercial report and refreshes only its affected manual consumption entries.
-- Source POS counts and price breakdowns remain separate from converted recipe quantities.
create function public.import_pos_sales(p_date date,p_rows jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare v_branch uuid; v_user uuid:=auth.uid(); affected jsonb; target record; total_quantity numeric; target_unit text;
begin
 if v_user is null or p_date is null or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 5000 then raise exception 'بيان المبيعات غير صالح'; end if;
 select branch_id into v_branch from public.profiles where id=v_user and is_active;
 if v_branch is null or not coalesce(public.has_item_permission('stocktake_reports','create_report','create',v_user),false) then raise exception 'لا تملك صلاحية حفظ المبيعات'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_branch::text||':'||p_date::text,0));
 if exists(select 1 from jsonb_to_recordset(p_rows) as x(group_key text,item_key text,unit_key text,group_name text,product_name text,unit text)
   where coalesce(btrim(group_key),'')='' or coalesce(btrim(item_key),'')='' or coalesce(btrim(unit_key),'')='' or coalesce(btrim(group_name),'')='' or coalesce(btrim(product_name),'')='' or coalesce(btrim(unit),'')='') then raise exception 'اسم المجموعة أو الصنف أو الوحدة غير صالح'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('department',d,'product',p)),'[]'::jsonb) into affected from (
  select distinct old.mapped_department d,old.mapped_product p from public.pos_sales_daily old join jsonb_to_recordset(p_rows) as x(group_key text,item_key text,unit_key text) using(group_key,item_key,unit_key)
   where old.branch_id=v_branch and old.sale_date=p_date and old.mapped_department is not null
  union select x.mapped_department,x.mapped_product from jsonb_to_recordset(p_rows) as x(mapped_department text,mapped_product text) where x.mapped_department is not null
 ) s;
 insert into public.pos_sales_catalog(branch_id,group_key,item_key,unit_key,group_name,product_name,unit,has_standard,last_seen,created_by)
 select v_branch,x.group_key,x.item_key,x.unit_key,x.group_name,x.product_name,x.unit,x.has_standard,p_date,v_user
 from jsonb_to_recordset(p_rows) as x(group_key text,item_key text,unit_key text,group_name text,product_name text,unit text,has_standard boolean)
 on conflict(branch_id,group_key,item_key,unit_key) do update set group_name=excluded.group_name,product_name=excluded.product_name,unit=excluded.unit,has_standard=excluded.has_standard,last_seen=greatest(pos_sales_catalog.last_seen,excluded.last_seen),created_by=v_user;
 insert into public.pos_sales_daily(branch_id,sale_date,group_key,item_key,unit_key,group_name,product_name,unit,actual_quantity,gross_quantity,returned_quantity,unit_price,line_total,has_standard,mapped_department,mapped_product,mapped_unit,mapped_quantity,details,created_by)
 select v_branch,p_date,x.group_key,x.item_key,x.unit_key,x.group_name,x.product_name,x.unit,x.actual_quantity,x.gross_quantity,x.returned_quantity,x.unit_price,x.line_total,x.has_standard,x.mapped_department,x.mapped_product,x.mapped_unit,x.mapped_quantity,x.details,v_user
 from jsonb_to_recordset(p_rows) as x(group_key text,item_key text,unit_key text,group_name text,product_name text,unit text,actual_quantity numeric,gross_quantity numeric,returned_quantity numeric,unit_price numeric,line_total numeric,has_standard boolean,mapped_department text,mapped_product text,mapped_unit text,mapped_quantity numeric,details jsonb)
 on conflict(branch_id,sale_date,group_key,item_key,unit_key) do update set group_name=excluded.group_name,product_name=excluded.product_name,unit=excluded.unit,actual_quantity=excluded.actual_quantity,gross_quantity=excluded.gross_quantity,returned_quantity=excluded.returned_quantity,unit_price=excluded.unit_price,line_total=excluded.line_total,has_standard=excluded.has_standard,mapped_department=excluded.mapped_department,mapped_product=excluded.mapped_product,mapped_unit=excluded.mapped_unit,mapped_quantity=excluded.mapped_quantity,details=excluded.details,created_by=v_user,updated_at=now();
 for target in select * from jsonb_to_recordset(affected) as x(department text,product text) loop
  select coalesce(sum(mapped_quantity),0),min(mapped_unit) into total_quantity,target_unit from public.pos_sales_daily where branch_id=v_branch and sale_date=p_date and mapped_department=target.department and mapped_product=target.product;
  if total_quantity>0 then
   insert into public.consumption_daily_sales(branch_id,sale_date,department,product_name,quantity,unit,source_kind,created_by)
   values(v_branch,p_date,target.department,target.product,total_quantity,target_unit,'manual',v_user)
   on conflict(branch_id,sale_date,department,product_name,source_kind) do update set quantity=excluded.quantity,unit=excluded.unit;
  else
   delete from public.consumption_daily_sales where branch_id=v_branch and sale_date=p_date and department=target.department and product_name=target.product and source_kind='manual';
  end if;
 end loop;
 return jsonb_build_object('success',true,'count',jsonb_array_length(p_rows));
end;
$$;
revoke all on function public.import_pos_sales(date,jsonb) from public,anon;
grant execute on function public.import_pos_sales(date,jsonb) to authenticated;
