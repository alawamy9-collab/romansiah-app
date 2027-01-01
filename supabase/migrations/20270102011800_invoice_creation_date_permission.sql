create schema if not exists romansiah_private;
create or replace function romansiah_private.authorized_invoice_issue_date(p_issue_date date)
returns date language plpgsql stable security definer set search_path = ''
as $$
declare
  v_today date := timezone('Asia/Aden', now())::date;
  v_role text;
  v_date date := coalesce(p_issue_date,v_today);
begin
  select lower(trim(role::text)) into v_role from public.profiles where id=auth.uid() and is_active=true;
  if not found then raise exception 'الحساب غير مفعل'; end if;
  if v_date > v_today then raise exception 'لا يمكن إنشاء فاتورة بتاريخ مستقبلي'; end if;
  if v_date <> v_today and v_role is distinct from 'owner' then raise exception 'اختيار تاريخ الفاتورة من صلاحيات المدير العام فقط'; end if;
  return v_date;
end;
$$;
revoke all on function romansiah_private.authorized_invoice_issue_date(date) from public, anon, authenticated;

create or replace function romansiah_private.guard_invoice_issue_date()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op='UPDATE' then
    if new.issue_date is not distinct from old.issue_date then return new; end if;
  end if;
  if new.invoice_type in ('delivery','nutrition','purchase') then
    new.issue_date := romansiah_private.authorized_invoice_issue_date(new.issue_date);
  end if;
  return new;
end;
$$;
revoke all on function romansiah_private.guard_invoice_issue_date() from public, anon, authenticated;
drop trigger if exists invoice_creation_date_guard on public.invoices;
create trigger invoice_creation_date_guard before insert or update of issue_date on public.invoices
for each row execute function romansiah_private.guard_invoice_issue_date();

CREATE OR REPLACE FUNCTION public.append_or_create_daily_purchase_invoice(p_issue_date date, p_payment_method text, p_notes text, p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_profile public.profiles; v_invoice public.invoices; v_item jsonb;
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
 p_issue_date := romansiah_private.authorized_invoice_issue_date(p_issue_date);
 if not public.has_item_permission('documents','purchase_invoices','create',v_profile.id) then raise exception 'ليس لديك صلاحية إنشاء فواتير الشراء'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'أضف صنفاً واحداً على الأقل'; end if;
 perform pg_advisory_xact_lock(hashtext(v_profile.branch_id::text),hashtext(coalesce(p_issue_date,current_date)::text||':'||v_profile.id::text));
 select * into v_invoice from public.invoices where branch_id=v_profile.branch_id and invoice_type='purchase'
 and purchase_kind='daily' and issue_date=coalesce(p_issue_date,current_date) and created_by=v_profile.id for update;
 if not found then
  insert into public.invoices(branch_id,department_id,cash_box_id,created_by,invoice_type,purchase_kind,status,customer_name,notes,total,invoice_number,issue_date,payment_method)
  values(v_profile.branch_id,v_profile.department_id,v_profile.cash_box_id,v_profile.id,'purchase','daily','pending',null,
   nullif(trim(coalesce(p_notes,'')),''),0,
   'PUR-'||to_char(coalesce(p_issue_date,current_date),'YYMMDD')||'-'||lpad(nextval('public.invoice_number_seq')::text,5,'0'),
   coalesce(p_issue_date,current_date),coalesce(p_payment_method,'cash')) returning * into v_invoice;
 end if;
 for v_item in select * from jsonb_array_elements(p_items) loop
  if coalesce(trim(v_item->>'item_name'),'')='' or coalesce((v_item->>'quantity')::numeric,0)<=0 or coalesce((v_item->>'unit_price')::numeric,-1)<0 then raise exception 'بيانات الصنف غير صحيحة'; end if;
  insert into public.invoice_items(invoice_id,item_name,quantity,unit,unit_price)
  values(v_invoice.id,trim(v_item->>'item_name'),(v_item->>'quantity')::numeric,nullif(trim(v_item->>'unit'),''),(v_item->>'unit_price')::numeric);
 end loop;
 update public.invoices set notes=nullif(trim(coalesce(p_notes,'')),''),payment_method=coalesce(p_payment_method,'cash'),
 total=(select coalesce(sum(line_total),0) from public.invoice_items where invoice_id=v_invoice.id),updated_at=now()
 where id=v_invoice.id returning * into v_invoice;
 return jsonb_build_object('id',v_invoice.id,'invoice_number',v_invoice.invoice_number,'total',v_invoice.total,'purchase_kind',v_invoice.purchase_kind);
end; $function$;

CREATE OR REPLACE FUNCTION public.create_individual_purchase_invoice(p_issue_date date, p_payment_method text, p_notes text, p_items jsonb, p_supplier_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_profile public.profiles; v_invoice public.invoices; v_item jsonb;
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
 p_issue_date := romansiah_private.authorized_invoice_issue_date(p_issue_date);
 if not public.has_item_permission('documents','purchase_invoices','create',v_profile.id) then raise exception 'ليس لديك صلاحية إنشاء فواتير الشراء'; end if;
 if coalesce(trim(p_supplier_name),'')='' then raise exception 'أدخل اسم المورد'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'أضف صنفاً واحداً على الأقل'; end if;
 for v_item in select * from jsonb_array_elements(p_items) loop
  if coalesce(trim(v_item->>'item_name'),'')='' or coalesce((v_item->>'quantity')::numeric,0)<=0 or coalesce((v_item->>'unit_price')::numeric,-1)<0 then raise exception 'بيانات الصنف غير صحيحة'; end if;
 end loop;
 insert into public.invoices(branch_id,department_id,cash_box_id,created_by,invoice_type,purchase_kind,status,customer_name,notes,total,invoice_number,issue_date,payment_method)
 values(v_profile.branch_id,v_profile.department_id,v_profile.cash_box_id,v_profile.id,'purchase','individual','pending',trim(p_supplier_name),
 nullif(trim(coalesce(p_notes,'')),''),0,
 'PUR-'||to_char(coalesce(p_issue_date,current_date),'YYMMDD')||'-'||lpad(nextval('public.invoice_number_seq')::text,5,'0'),
 coalesce(p_issue_date,current_date),coalesce(nullif(p_payment_method,''),'cash'))
 returning * into v_invoice;
 for v_item in select * from jsonb_array_elements(p_items) loop
  insert into public.invoice_items(invoice_id,item_name,quantity,unit,unit_price)
  values(v_invoice.id,trim(v_item->>'item_name'),(v_item->>'quantity')::numeric,nullif(trim(v_item->>'unit'),''),(v_item->>'unit_price')::numeric);
 end loop;
 update public.invoices set total=(select coalesce(sum(line_total),0) from public.invoice_items where invoice_id=v_invoice.id),updated_at=now()
 where id=v_invoice.id returning * into v_invoice;
 return jsonb_build_object('id',v_invoice.id,'invoice_number',v_invoice.invoice_number,'total',v_invoice.total,'purchase_kind',v_invoice.purchase_kind);
end; $function$;

CREATE OR REPLACE FUNCTION public.create_operational_invoice_dated(p_invoice_type text, p_customer_name text, p_phone text, p_address text, p_map_url text, p_meal text, p_items jsonb, p_issue_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_profile public.profiles; v_id uuid; v_number text; v_sequence integer; v_order text; v_total numeric(12,2); v_item jsonb; v_issue_date date;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  v_issue_date := romansiah_private.authorized_invoice_issue_date(p_issue_date);
  if p_invoice_type not in ('delivery','nutrition') then raise exception 'نوع الفاتورة غير صحيح'; end if;
  if not public.has_item_permission(p_invoice_type,'invoices','create',v_profile.id) then raise exception 'ليس لديك صلاحية إنشاء هذه الفاتورة'; end if;
  if p_invoice_type='delivery' and (coalesce(trim(p_phone),'')='' or coalesce(trim(p_address),'')='') then raise exception 'رقم الهاتف والعنوان إجباريان'; end if;
  if p_invoice_type='nutrition' and (coalesce(trim(p_customer_name),'')='' or p_meal not in ('breakfast','lunch','dinner')) then raise exception 'اسم العامل ونوع الوجبة مطلوبان'; end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'أضف صنفاً واحداً على الأقل'; end if;
  select coalesce(sum((x->>'quantity')::numeric*coalesce((x->>'unit_price')::numeric,0)),0) into v_total from jsonb_array_elements(p_items) x;
  if v_total<=0 then raise exception 'قيمة الفاتورة غير صحيحة'; end if;
  insert into public.invoices(branch_id,department_id,cash_box_id,created_by,invoice_type,status,customer_name,total,issue_date,payment_method,delivery_phone,delivery_address,delivery_map_url,nutrition_employee,nutrition_meal)
  values(v_profile.branch_id,v_profile.department_id,v_profile.cash_box_id,v_profile.id,p_invoice_type,'draft',nullif(trim(p_customer_name),''),v_total,v_issue_date,'cash',nullif(trim(p_phone),''),nullif(trim(p_address),''),nullif(trim(p_map_url),''),case when p_invoice_type='nutrition' then nullif(trim(p_customer_name),'') end,p_meal)
  returning id,invoice_number,invoice_sequence,daily_order_number into v_id,v_number,v_sequence,v_order;
  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(trim(v_item->>'item_name'),'')='' or coalesce((v_item->>'quantity')::numeric,0)<=0 then raise exception 'اسم الصنف والكمية الصحيحة مطلوبان'; end if;
    insert into public.invoice_items(invoice_id,item_name,quantity,unit,unit_price,notes)
    values(v_id,trim(v_item->>'item_name'),(v_item->>'quantity')::numeric,coalesce(nullif(trim(v_item->>'unit'),''),'حبة'),coalesce((v_item->>'unit_price')::numeric,0),nullif(trim(v_item->>'notes'),''));
  end loop;
  return jsonb_build_object('id',v_id,'invoice_number',v_number,'invoice_sequence',v_sequence,'daily_order_number',v_order,'total',v_total,'status','draft','issue_date',v_issue_date);
end $function$;

revoke all on function public.create_operational_invoice_dated(text,text,text,text,text,text,jsonb,date) from public, anon;
grant execute on function public.create_operational_invoice_dated(text,text,text,text,text,text,jsonb,date) to authenticated;
