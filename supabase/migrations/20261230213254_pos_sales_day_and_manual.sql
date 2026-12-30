-- Delete the selected branch/day as a single transaction, only after checking the exact preview.
create function public.delete_pos_sales_day(p_date date,p_expected_rows jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare v_user uuid:=auth.uid(); v_branch uuid; v_count integer; target record; v_id uuid; v_quantity numeric; v_deleted integer;
begin
 select branch_id into v_branch from public.profiles where id=v_user and is_active;
 if v_branch is null or not coalesce(public.has_item_permission('stocktake_reports','create_report','create',v_user),false) then raise exception 'لا تملك صلاحية حذف المبيعات'; end if;
 if p_date is null or jsonb_typeof(p_expected_rows) is distinct from 'array' or jsonb_array_length(p_expected_rows)=0 then raise exception 'حدد يوماً يحتوي على مبيعات منسوخة'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_branch::text||':'||p_date::text,0));
 perform id from public.pos_sales_daily where branch_id=v_branch and sale_date=p_date for update;
 select count(*) into v_count from public.pos_sales_daily where branch_id=v_branch and sale_date=p_date;
 if v_count<>jsonb_array_length(p_expected_rows) or exists(
  select 1 from public.pos_sales_daily d where d.branch_id=v_branch and d.sale_date=p_date and not exists(
   select 1 from jsonb_to_recordset(p_expected_rows) x(id uuid,updated_at timestamptz) where x.id=d.id and x.updated_at=d.updated_at
  )
 ) then raise exception 'تغيرت مبيعات اليوم؛ حدّث البيان ثم أعد تأكيد الحذف'; end if;
 -- Only linked consumption entries are affected. A manually changed linked total aborts the entire operation.
 for target in select mapped_department as department,mapped_product as product,sum(mapped_quantity) as quantity
  from public.pos_sales_daily where branch_id=v_branch and sale_date=p_date and mapped_department is not null group by 1,2
 loop
  select id,quantity into v_id,v_quantity from public.consumption_daily_sales where branch_id=v_branch and sale_date=p_date and department=target.department and product_name=target.product and source_kind='manual' for update;
  if (v_id is null and round(target.quantity,3)<>0) or (v_id is not null and abs(v_quantity-round(target.quantity,3))>0.000001) then raise exception 'كمية التصنيع للصنف % تغيرت يدوياً؛ راجع بيان القسم قبل حذف اليوم',target.product;end if;
 end loop;
 delete from public.consumption_daily_sales c using (
  select distinct mapped_department,mapped_product from public.pos_sales_daily where branch_id=v_branch and sale_date=p_date and mapped_department is not null
 ) m where c.branch_id=v_branch and c.sale_date=p_date and c.source_kind='manual' and c.department=m.mapped_department and c.product_name=m.mapped_product;
 delete from public.pos_sales_daily where branch_id=v_branch and sale_date=p_date;
 get diagnostics v_deleted=row_count;
 if v_deleted<>v_count then raise exception 'تعذر إكمال حذف اليوم'; end if;
 return jsonb_build_object('success',true,'count',v_deleted);
end;$$;
revoke all on function public.delete_pos_sales_day(date,jsonb) from public,anon;
grant execute on function public.delete_pos_sales_day(date,jsonb) to authenticated;

-- Central manual sales retains the pre-existing manual manufacturing sales ledger.
-- Do not overwrite a sale already linked to a copied POS record.
create function public.save_central_manual_sale(p_date date,p_department text,p_product text,p_unit text,p_quantity numeric,p_existing_id uuid,p_expected_quantity numeric)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_user uuid:=auth.uid();v_branch uuid;old public.consumption_daily_sales%rowtype;
begin
 select branch_id into v_branch from public.profiles where id=v_user and is_active;
 if v_branch is null or not coalesce(public.has_item_permission('stocktake_reports','create_report','create',v_user),false) then raise exception 'لا تملك صلاحية تسجيل المبيعات';end if;
 if p_date is null or coalesce(btrim(p_department),'')='' or coalesce(btrim(p_product),'')='' or coalesce(btrim(p_unit),'')='' or (p_quantity is not null and p_quantity<=0) then raise exception 'بيانات المبيعات غير صالحة';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_branch::text||':'||p_date::text,0));
 if exists(select 1 from public.pos_sales_daily where branch_id=v_branch and sale_date=p_date and mapped_department=p_department and mapped_product=p_product) then raise exception 'هذا الصنف مرتبط بمبيعات منسوخة؛ عدله في البيان التفصيلي';end if;
 if p_existing_id is not null then
  select * into old from public.consumption_daily_sales where id=p_existing_id and branch_id=v_branch and sale_date=p_date and department=p_department and product_name=p_product and source_kind='manual' for update;
  if not found or old.quantity is distinct from p_expected_quantity then raise exception 'تغير السجل؛ حدّث البيان وحاول مرة أخرى';end if;
  if p_quantity is null then delete from public.consumption_daily_sales where id=old.id;
  else update public.consumption_daily_sales set quantity=p_quantity,unit=p_unit where id=old.id;end if;
 else
  if p_quantity is null then raise exception 'حدد سجل المبيعات المراد حذفه';end if;
  insert into public.consumption_daily_sales(branch_id,sale_date,department,product_name,quantity,unit,source_kind,created_by)
  values(v_branch,p_date,p_department,p_product,p_quantity,p_unit,'manual',v_user);
 end if;
 return jsonb_build_object('success',true);
end;$$;
revoke all on function public.save_central_manual_sale(date,text,text,text,numeric,uuid,numeric) from public,anon;
grant execute on function public.save_central_manual_sale(date,text,text,text,numeric,uuid,numeric) to authenticated;
