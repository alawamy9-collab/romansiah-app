-- Isolate purchase invoices by creator. Managers retain full access.
create unique index if not exists invoices_purchase_owner_day_uidx
on public.invoices(branch_id, issue_date, created_by)
where invoice_type='purchase';

create or replace function public.append_or_create_daily_purchase_invoice(
 p_issue_date date,p_payment_method text,p_notes text,p_items jsonb
) returns jsonb language plpgsql security definer set search_path=public as $$
declare
 v_profile public.profiles; v_invoice public.invoices; v_item jsonb;
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
 if not public.has_item_permission('documents','purchase_invoices','create',v_profile.id) then raise exception 'ليس لديك صلاحية إنشاء فواتير الشراء'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'أضف صنفاً واحداً على الأقل'; end if;
 perform pg_advisory_xact_lock(hashtext(v_profile.branch_id::text),hashtext(coalesce(p_issue_date,current_date)::text||':'||v_profile.id::text));
 select * into v_invoice from public.invoices
 where branch_id=v_profile.branch_id and invoice_type='purchase'
   and issue_date=coalesce(p_issue_date,current_date) and created_by=v_profile.id
 for update;
 if not found then
  insert into public.invoices(branch_id,department_id,cash_box_id,created_by,invoice_type,status,customer_name,notes,total,invoice_number,issue_date,payment_method)
  values(v_profile.branch_id,v_profile.department_id,v_profile.cash_box_id,v_profile.id,'purchase','pending',null,
   nullif(trim(coalesce(p_notes,'')),''),0,
   'PUR-'||to_char(coalesce(p_issue_date,current_date),'YYMMDD')||'-'||lpad(nextval('public.invoice_number_seq')::text,5,'0'),
   coalesce(p_issue_date,current_date),coalesce(p_payment_method,'cash'))
  returning * into v_invoice;
 end if;
 for v_item in select * from jsonb_array_elements(p_items) loop
  if coalesce(trim(v_item->>'item_name'),'')='' or coalesce((v_item->>'quantity')::numeric,0)<=0 or coalesce((v_item->>'unit_price')::numeric,-1)<0 then
   raise exception 'بيانات الصنف غير صحيحة';
  end if;
  insert into public.invoice_items(invoice_id,item_name,quantity,unit,unit_price)
  values(v_invoice.id,trim(v_item->>'item_name'),(v_item->>'quantity')::numeric,nullif(trim(v_item->>'unit'),''),(v_item->>'unit_price')::numeric);
 end loop;
 update public.invoices set notes=nullif(trim(coalesce(p_notes,'')),''),payment_method=coalesce(p_payment_method,'cash'),
 total=(select coalesce(sum(line_total),0) from public.invoice_items where invoice_id=v_invoice.id),updated_at=now()
 where id=v_invoice.id returning * into v_invoice;
 return jsonb_build_object('id',v_invoice.id,'invoice_number',v_invoice.invoice_number,'total',v_invoice.total);
end; $$;

create or replace function public.add_daily_purchase_item(
 p_invoice_id uuid,p_item_name text,p_quantity numeric,p_unit text,p_unit_price numeric,
 p_notes text default null,p_payment_method text default 'cash'
) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_profile public.profiles; v_invoice public.invoices;
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 if not found then raise exception 'الحساب غير مفعل'; end if;
 select * into v_invoice from public.invoices where id=p_invoice_id and branch_id=v_profile.branch_id and invoice_type='purchase' for update;
 if not found then raise exception 'فاتورة الشراء غير موجودة'; end if;
 if v_invoice.created_by<>v_profile.id and v_profile.role not in ('owner','manager','admin','administrator','مدير','المدير') then raise exception 'لا يمكنك إضافة أصناف إلى فاتورة مستخدم آخر'; end if;
 if not public.has_item_permission('documents','purchase_invoices','edit',v_invoice.created_by) then raise exception 'ليس لديك صلاحية تعديل هذه الفاتورة'; end if;
 if coalesce(trim(p_item_name),'')='' or p_quantity<=0 or p_unit_price<0 then raise exception 'بيانات الصنف غير صحيحة'; end if;
 insert into public.invoice_items(invoice_id,item_name,quantity,unit,unit_price)
 values(p_invoice_id,trim(p_item_name),p_quantity,nullif(trim(p_unit),''),p_unit_price);
 update public.invoices set total=(select coalesce(sum(line_total),0) from public.invoice_items where invoice_id=p_invoice_id),
 notes=nullif(trim(coalesce(p_notes,'')),''),payment_method=coalesce(p_payment_method,'cash'),updated_at=now() where id=p_invoice_id;
 return jsonb_build_object('id',p_invoice_id,'total',(select total from public.invoices where id=p_invoice_id));
end; $$;

create or replace function public.edit_daily_purchase_item(
 p_line_id uuid,p_item_name text,p_quantity numeric,p_unit text,p_unit_price numeric
) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_profile public.profiles; v_invoice public.invoices;
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 if not found then raise exception 'الحساب غير مفعل'; end if;
 select i.* into v_invoice from public.invoices i join public.invoice_items l on l.invoice_id=i.id
 where l.id=p_line_id and i.branch_id=v_profile.branch_id and i.invoice_type='purchase' for update of i;
 if not found then raise exception 'الصنف غير موجود'; end if;
 if v_invoice.created_by<>v_profile.id and v_profile.role not in ('owner','manager','admin','administrator','مدير','المدير') then raise exception 'لا يمكنك تعديل فاتورة مستخدم آخر'; end if;
 if not public.has_item_permission('documents','purchase_invoices','edit',v_invoice.created_by) then raise exception 'ليس لديك صلاحية تعديل هذه الفاتورة'; end if;
 if coalesce(trim(p_item_name),'')='' or p_quantity<=0 or p_unit_price<0 then raise exception 'بيانات الصنف غير صحيحة'; end if;
 update public.invoice_items set item_name=trim(p_item_name),quantity=p_quantity,unit=nullif(trim(p_unit),''),unit_price=p_unit_price where id=p_line_id;
 update public.invoices set total=(select coalesce(sum(line_total),0) from public.invoice_items where invoice_id=v_invoice.id),updated_at=now() where id=v_invoice.id;
 return jsonb_build_object('id',v_invoice.id,'total',(select total from public.invoices where id=v_invoice.id));
end; $$;

create or replace function public.delete_daily_purchase_item(p_line_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_profile public.profiles; v_invoice public.invoices; v_count int;
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 if not found then raise exception 'الحساب غير مفعل'; end if;
 select i.* into v_invoice from public.invoices i join public.invoice_items l on l.invoice_id=i.id
 where l.id=p_line_id and i.branch_id=v_profile.branch_id and i.invoice_type='purchase' for update of i;
 if not found then raise exception 'الصنف غير موجود'; end if;
 if v_invoice.created_by<>v_profile.id and v_profile.role not in ('owner','manager','admin','administrator','مدير','المدير') then raise exception 'لا يمكنك حذف أصناف من فاتورة مستخدم آخر'; end if;
 if not public.has_item_permission('documents','purchase_invoices','delete',v_invoice.created_by) then raise exception 'ليس لديك صلاحية حذف هذا الصنف'; end if;
 delete from public.invoice_items where id=p_line_id;
 select count(*) into v_count from public.invoice_items where invoice_id=v_invoice.id;
 if v_count=0 then delete from public.invoices where id=v_invoice.id;
 else update public.invoices set total=(select coalesce(sum(line_total),0) from public.invoice_items where invoice_id=v_invoice.id),updated_at=now() where id=v_invoice.id; end if;
 return jsonb_build_object('deleted',true,'invoice_empty',v_count=0);
end; $$;

create or replace function public.set_purchase_invoice_receipt_path(p_invoice_id uuid,p_path text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_profile public.profiles; v_invoice public.invoices;
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
 select * into v_invoice from public.invoices where id=p_invoice_id and branch_id=v_profile.branch_id and invoice_type='purchase' for update;
 if not found then raise exception 'فاتورة الشراء غير موجودة'; end if;
 if v_invoice.created_by<>v_profile.id and v_profile.role not in ('owner','manager','admin','administrator','مدير','المدير') then raise exception 'لا يمكنك تعديل مرفقات فاتورة مستخدم آخر'; end if;
 if not public.has_item_permission('documents','purchase_invoices','edit',v_invoice.created_by) then raise exception 'ليس لديك صلاحية تحديث صورة فاتورة الشراء'; end if;
 if coalesce(trim(p_path),'')='' or p_path not like v_profile.branch_id::text||'/'||p_invoice_id::text||'/%' then raise exception 'مسار صورة الفاتورة غير صحيح'; end if;
 update public.invoices set purchase_receipt_path=p_path,updated_at=now() where id=p_invoice_id;
 return jsonb_build_object('id',p_invoice_id,'purchase_receipt_path',p_path);
end; $$;

-- Keep report-level edit/delete RPCs from bypassing purchase ownership.
create or replace function public.admin_update_invoice(
 p_invoice_id uuid,p_customer_name text,p_phone text,p_address text,p_employee text,p_meal text,p_notes text,p_items jsonb
) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_profile public.profiles; v_invoice public.invoices; v_item jsonb; v_total numeric(12,2);
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 if not found then raise exception 'الحساب غير مفعل'; end if;
 select * into v_invoice from public.invoices where id=p_invoice_id and branch_id=v_profile.branch_id for update;
 if not found then raise exception 'الفاتورة غير موجودة في هذا الفرع'; end if;
 if v_invoice.invoice_type='purchase' and v_invoice.created_by<>v_profile.id
   and v_profile.role not in ('owner','manager','admin','administrator','مدير','المدير') then raise exception 'لا يمكنك تعديل فاتورة شراء تخص مستخدماً آخر'; end if;
 if not public.has_item_permission(case when v_invoice.invoice_type='purchase' then 'documents' else v_invoice.invoice_type end,case when v_invoice.invoice_type='purchase' then 'purchase_invoices' else 'invoices' end,'edit',v_invoice.created_by) then raise exception 'ليس لديك صلاحية تعديل هذه الفاتورة'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'يجب أن تحتوي الفاتورة على صنف واحد على الأقل'; end if;
 for v_item in select * from jsonb_array_elements(p_items) loop
  if coalesce(trim(v_item->>'item_name'),'')='' or coalesce((v_item->>'quantity')::numeric,0)<=0 or coalesce((v_item->>'unit_price')::numeric,-1)<0 then raise exception 'تحقق من اسم الصنف والكمية والسعر'; end if;
 end loop;
 select coalesce(sum((x->>'quantity')::numeric*(x->>'unit_price')::numeric),0) into v_total from jsonb_array_elements(p_items) x;
 update public.invoices set customer_name=nullif(trim(p_customer_name),''),delivery_phone=nullif(trim(p_phone),''),delivery_address=nullif(trim(p_address),''),
 nutrition_employee=case when invoice_type='nutrition' then nullif(trim(p_employee),'') else nutrition_employee end,
 nutrition_meal=case when invoice_type='nutrition' then nullif(trim(p_meal),'') else nutrition_meal end,
 notes=nullif(trim(p_notes),''),total=v_total,updated_at=now() where id=p_invoice_id;
 delete from public.invoice_items where invoice_id=p_invoice_id;
 for v_item in select * from jsonb_array_elements(p_items) loop
  insert into public.invoice_items(invoice_id,item_name,quantity,unit,unit_price,notes)
  values(p_invoice_id,trim(v_item->>'item_name'),(v_item->>'quantity')::numeric,nullif(trim(v_item->>'unit'),''),(v_item->>'unit_price')::numeric,nullif(trim(v_item->>'notes'),''));
 end loop;
 insert into public.activity_logs(branch_id,user_id,action,entity_type,entity_id,details)
 values(v_profile.branch_id,v_profile.id,'invoice_admin_updated','invoice',p_invoice_id,jsonb_build_object('invoice_number',v_invoice.invoice_number,'new_total',v_total));
 return jsonb_build_object('id',p_invoice_id,'total',v_total,'updated',true);
end; $$;

create or replace function public.admin_delete_invoice(p_invoice_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_profile public.profiles; v_invoice public.invoices;
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 if not found then raise exception 'الحساب غير مفعل'; end if;
 select * into v_invoice from public.invoices where id=p_invoice_id and branch_id=v_profile.branch_id for update;
 if not found then raise exception 'الفاتورة غير موجودة في هذا الفرع'; end if;
 if v_invoice.invoice_type='purchase' and v_invoice.created_by<>v_profile.id
   and v_profile.role not in ('owner','manager','admin','administrator','مدير','المدير') then raise exception 'لا يمكنك حذف فاتورة شراء تخص مستخدماً آخر'; end if;
 if not public.has_item_permission(case when v_invoice.invoice_type='purchase' then 'documents' else v_invoice.invoice_type end,case when v_invoice.invoice_type='purchase' then 'purchase_invoices' else 'invoices' end,'delete',v_invoice.created_by) then raise exception 'ليس لديك صلاحية حذف هذه الفاتورة'; end if;
 delete from public.invoices where id=p_invoice_id;
 insert into public.activity_logs(branch_id,user_id,action,entity_type,entity_id,details)
 values(v_profile.branch_id,v_profile.id,'invoice_admin_deleted','invoice',p_invoice_id,jsonb_build_object('invoice_number',v_invoice.invoice_number));
 return jsonb_build_object('id',p_invoice_id,'deleted',true);
end; $$;

grant execute on function public.append_or_create_daily_purchase_invoice(date,text,text,jsonb) to authenticated;
grant execute on function public.add_daily_purchase_item(uuid,text,numeric,text,numeric,text,text) to authenticated;
grant execute on function public.edit_daily_purchase_item(uuid,text,numeric,text,numeric) to authenticated;
grant execute on function public.delete_daily_purchase_item(uuid) to authenticated;
grant execute on function public.set_purchase_invoice_receipt_path(uuid,text) to authenticated;
grant execute on function public.admin_update_invoice(uuid,text,text,text,text,text,text,jsonb) to authenticated;
grant execute on function public.admin_delete_invoice(uuid) to authenticated;
