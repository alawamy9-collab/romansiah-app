-- Permit authorized same-branch deletion; changes from the app use the atomic RPC below.
grant delete on public.pos_sales_daily to authenticated;
create policy pos_daily_delete on public.pos_sales_daily for delete to authenticated using (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=pos_sales_daily.branch_id)
 and public.has_item_permission('stocktake_reports','create_report','create',(select auth.uid()))
);
create function public.edit_pos_sales_detail(p_id uuid,p_expected_updated_at timestamptz,p_detail_index integer,p_detail jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 v_user uuid:=auth.uid(); v_branch uuid; v_date date; old public.pos_sales_daily%rowtype;
 v_details jsonb; v_previous numeric; v_current numeric; v_total numeric; v_unit text;
 v_actual numeric; v_gross numeric; v_return numeric; v_price numeric; v_line numeric;
 v_mapped numeric; v_count integer; v_existing_id uuid; v_updated integer;
begin
 select branch_id into v_branch from public.profiles where id=v_user and is_active;
 if v_branch is null or not coalesce(public.has_item_permission('stocktake_reports','create_report','create',v_user),false) then raise exception 'لا تملك صلاحية تعديل المبيعات'; end if;
 select sale_date into v_date from public.pos_sales_daily where id=p_id and branch_id=v_branch;
 if not found then raise exception 'السجل غير موجود أو ليس ضمن فرعك'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_branch::text||':'||v_date::text,0));
 select * into old from public.pos_sales_daily where id=p_id and branch_id=v_branch for update;
 if not found or old.updated_at is distinct from p_expected_updated_at then raise exception 'تغير السجل؛ حدّث البيان وحاول مرة أخرى'; end if;
 v_details:=case when jsonb_array_length(old.details)>0 then old.details else jsonb_build_array(jsonb_build_object('product_name',old.product_name,'unit',old.unit,'actual_quantity',old.actual_quantity,'gross_quantity',old.gross_quantity,'returned_quantity',old.returned_quantity,'unit_price',old.unit_price,'line_total',old.line_total)) end;
 if p_detail_index is null or p_detail_index<0 or p_detail_index>=jsonb_array_length(v_details) then raise exception 'سطر المبيعات غير صالح'; end if;
 -- Check for manual changes since import before touching any linked manufacturing quantity.
 if old.mapped_department is not null then
  select coalesce(sum(mapped_quantity),0) into v_previous from public.pos_sales_daily where branch_id=v_branch and sale_date=v_date and mapped_department=old.mapped_department and mapped_product=old.mapped_product;
  select id,quantity into v_existing_id,v_current from public.consumption_daily_sales where branch_id=v_branch and sale_date=v_date and department=old.mapped_department and product_name=old.mapped_product and source_kind='manual' for update;
  if (v_existing_id is null and v_previous<>0) or (v_existing_id is not null and abs(v_current-v_previous)>0.000001) then
   raise exception 'كمية التصنيع تغيرت يدوياً بعد الاستيراد؛ راجع بيان القسم أولاً حتى لا يتم حذف تعديل يدوي';
  end if;
 end if;
 if p_detail is null or p_detail='null'::jsonb then
  v_details:=v_details-p_detail_index;
 else
  if jsonb_typeof(p_detail)<>'object' then raise exception 'بيانات التعديل غير صالحة'; end if;
  select actual_quantity,gross_quantity,returned_quantity,unit_price,line_total into v_actual,v_gross,v_return,v_price,v_line
  from jsonb_to_record(p_detail) as x(actual_quantity numeric,gross_quantity numeric,returned_quantity numeric,unit_price numeric,line_total numeric);
  if v_actual is null or v_actual<0 or v_gross<0 or v_return<0 or v_price<0 or v_line<0 or (v_gross is not null and v_return is not null and v_gross-v_return<>v_actual) then raise exception 'تحقق من الكميات والأسعار وصافي البيع'; end if;
  v_details:=jsonb_set(v_details,array[p_detail_index::text],jsonb_build_object('product_name',coalesce(v_details->p_detail_index->>'product_name',old.product_name),'unit',coalesce(v_details->p_detail_index->>'unit',old.unit),'actual_quantity',v_actual,'gross_quantity',v_gross,'returned_quantity',v_return,'unit_price',v_price,'line_total',v_line));
 end if;
 v_count:=jsonb_array_length(v_details);
 if v_count=0 then
  delete from public.pos_sales_daily where id=p_id and branch_id=v_branch;
  if not found then raise exception 'تعذر حذف السجل'; end if;
 else
  select sum(actual_quantity),case when count(gross_quantity)=count(*) then sum(gross_quantity) end,
   case when count(returned_quantity)=count(*) then sum(returned_quantity) end,
   case when count(unit_price)=count(*) and min(unit_price)=max(unit_price) then min(unit_price) end,
   case when count(line_total)=count(*) then sum(line_total) end
  into v_actual,v_gross,v_return,v_price,v_line
  from jsonb_to_recordset(v_details) as x(actual_quantity numeric,gross_quantity numeric,returned_quantity numeric,unit_price numeric,line_total numeric);
  if old.mapped_department is not null then
   if old.actual_quantity=0 and v_actual>0 then raise exception 'أعد استيراد هذا الصنف الصفري لتحديد معامل الاستهلاك'; end if;
   v_mapped:=case when old.actual_quantity=0 then 0 else round(v_actual*old.mapped_quantity/old.actual_quantity,6) end;
  end if;
  update public.pos_sales_daily set details=v_details,actual_quantity=v_actual,gross_quantity=v_gross,returned_quantity=v_return,unit_price=v_price,line_total=v_line,mapped_quantity=v_mapped,updated_at=clock_timestamp(),created_by=v_user
  where id=p_id and branch_id=v_branch;
  if not found then raise exception 'تعذر تعديل السجل'; end if;
 end if;
 if old.mapped_department is not null then
  select coalesce(sum(mapped_quantity),0),min(mapped_unit) into v_total,v_unit from public.pos_sales_daily where branch_id=v_branch and sale_date=v_date and mapped_department=old.mapped_department and mapped_product=old.mapped_product;
  if v_total>0 then
   insert into public.consumption_daily_sales(branch_id,sale_date,department,product_name,quantity,unit,source_kind,created_by)
   values(v_branch,v_date,old.mapped_department,old.mapped_product,v_total,v_unit,'manual',v_user)
   on conflict(branch_id,sale_date,department,product_name,source_kind) do update set quantity=excluded.quantity,unit=excluded.unit;
  elsif v_existing_id is not null then
   delete from public.consumption_daily_sales where id=v_existing_id and branch_id=v_branch and source_kind='manual';
   if not found then raise exception 'تعذر تحديث بيان الاستهلاك'; end if;
  end if;
 end if;
 return jsonb_build_object('success',true,'deleted',v_count=0);
end;
$$;
revoke all on function public.edit_pos_sales_detail(uuid,timestamptz,integer,jsonb) from public,anon;
grant execute on function public.edit_pos_sales_detail(uuid,timestamptz,integer,jsonb) to authenticated;
