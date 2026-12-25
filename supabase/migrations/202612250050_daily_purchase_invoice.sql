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
 if v_invoice.created_by<>v_profile.id and v_profile.role not in ('owner','manager') then raise exception 'لا تملك صلاحية تعديل هذه الفاتورة'; end if;
 if coalesce(trim(p_item_name),'')='' or p_quantity<=0 or p_unit_price<0 then raise exception 'بيانات الصنف غير صحيحة'; end if;
 insert into public.invoice_items(invoice_id,item_name,quantity,unit,unit_price)
 values(p_invoice_id,trim(p_item_name),p_quantity,nullif(trim(p_unit),''),p_unit_price);
 update public.invoices set total=(select coalesce(sum(line_total),0) from public.invoice_items where invoice_id=p_invoice_id),
 notes=nullif(trim(coalesce(p_notes,'')),''),payment_method=coalesce(p_payment_method,'cash'),updated_at=now()
 where id=p_invoice_id;
 return jsonb_build_object('id',p_invoice_id,'total',(select total from public.invoices where id=p_invoice_id));
end; $$;

create or replace function public.edit_daily_purchase_item(
 p_line_id uuid,p_item_name text,p_quantity numeric,p_unit text,p_unit_price numeric
) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_profile public.profiles; v_invoice public.invoices; v_invoice_id uuid;
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 select i.* into v_invoice from public.invoices i join public.invoice_items l on l.invoice_id=i.id
 where l.id=p_line_id and i.branch_id=v_profile.branch_id and i.invoice_type='purchase' for update of i;
 if not found then raise exception 'الصنف غير موجود'; end if;
 if v_invoice.created_by<>v_profile.id and v_profile.role not in ('owner','manager') then raise exception 'لا تملك صلاحية تعديل هذه الفاتورة'; end if;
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
 select i.* into v_invoice from public.invoices i join public.invoice_items l on l.invoice_id=i.id
 where l.id=p_line_id and i.branch_id=v_profile.branch_id and i.invoice_type='purchase' for update of i;
 if not found then raise exception 'الصنف غير موجود'; end if;
 if v_invoice.created_by<>v_profile.id and v_profile.role not in ('owner','manager') then raise exception 'لا تملك صلاحية تعديل هذه الفاتورة'; end if;
 delete from public.invoice_items where id=p_line_id;
 select count(*) into v_count from public.invoice_items where invoice_id=v_invoice.id;
 if v_count=0 then delete from public.invoices where id=v_invoice.id;
 else update public.invoices set total=(select coalesce(sum(line_total),0) from public.invoice_items where invoice_id=v_invoice.id),updated_at=now() where id=v_invoice.id; end if;
 return jsonb_build_object('deleted',true,'invoice_empty',v_count=0);
end; $$;
grant execute on function public.add_daily_purchase_item(uuid,text,numeric,text,numeric,text,text) to authenticated;
grant execute on function public.edit_daily_purchase_item(uuid,text,numeric,text,numeric) to authenticated;
grant execute on function public.delete_daily_purchase_item(uuid) to authenticated;

create or replace function public.append_or_create_daily_purchase_invoice(
 p_issue_date date,p_payment_method text,p_notes text,p_items jsonb
) returns jsonb language plpgsql security definer set search_path=public as $$
declare
 v_profile public.profiles; v_invoice public.invoices; v_item jsonb; v_total numeric(12,2);
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 if not found then raise exception 'الحساب غير مفعل'; end if;
 if v_profile.branch_id is null then raise exception 'يجب ربط المستخدم بفرع'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'أضف صنفاً واحداً على الأقل'; end if;
 perform pg_advisory_xact_lock(hashtext(v_profile.branch_id::text||coalesce(p_issue_date,current_date)::text));
 select * into v_invoice from public.invoices
 where branch_id=v_profile.branch_id and invoice_type='purchase' and issue_date=coalesce(p_issue_date,current_date)
 order by created_at asc limit 1 for update;
 if not found then
  insert into public.invoices(branch_id,department_id,cash_box_id,created_by,invoice_type,status,customer_name,notes,total,invoice_number,issue_date,payment_method)
  values(v_profile.branch_id,v_profile.department_id,v_profile.cash_box_id,v_profile.id,'purchase','pending',null,
   nullif(trim(coalesce(p_notes,'')),''),0,
   'PUR-'||to_char(coalesce(p_issue_date,current_date),'YYMMDD')||'-'||lpad(nextval('public.invoice_number_seq')::text,5,'0'),
   coalesce(p_issue_date,current_date),coalesce(p_payment_method,'cash'))
  returning * into v_invoice;
 end if;
 if v_invoice.created_by<>v_profile.id and v_profile.role not in ('owner','manager') then raise exception 'لا تملك صلاحية تعديل فاتورة اليوم'; end if;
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
grant execute on function public.append_or_create_daily_purchase_invoice(date,text,text,jsonb) to authenticated;
