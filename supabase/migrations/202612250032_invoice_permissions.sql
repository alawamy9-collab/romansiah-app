-- Controlled mutability for printed invoices and granular user permissions.
-- This migration removes the database-level printed-invoice lock. App permissions
-- will govern who may edit/delete/reprint each invoice.

drop trigger if exists invoices_immutable_after_print on public.invoices;
drop trigger if exists invoice_items_immutable_after_print on public.invoice_items;

create or replace function public.guard_printed_invoice()
returns trigger language plpgsql set search_path=public
as $$
begin
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;

create or replace function public.guard_printed_invoice_item()
returns trigger language plpgsql set search_path=public
as $$
begin
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;

create or replace function public.save_draft_operational_invoice_items(
  p_invoice_id uuid,
  p_items jsonb
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_invoice public.invoices; v_item jsonb; v_total numeric(12,2);
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  select * into v_invoice from public.invoices
  where id=p_invoice_id and branch_id=v_profile.branch_id and created_by=v_profile.id
    and invoice_type in ('delivery','nutrition') for update;
  if not found then raise exception 'الفاتورة غير موجودة أو لا تملك صلاحية تعديلها'; end if;
  if not public.has_item_permission(v_invoice.invoice_type,'invoices','edit',v_invoice.created_by) then raise exception 'ليس لديك صلاحية تعديل هذه الفاتورة'; end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'يجب أن تحتوي الفاتورة على صنف واحد على الأقل'; end if;
  select coalesce(sum((x->>'quantity')::numeric*coalesce((x->>'unit_price')::numeric,0)),0)
    into v_total from jsonb_array_elements(p_items) x;
  if v_total<=0 then raise exception 'إجمالي الفاتورة يجب أن يكون أكبر من صفر'; end if;
  delete from public.invoice_items where invoice_id=p_invoice_id;
  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(trim(v_item->>'item_name'),'')='' or coalesce((v_item->>'quantity')::numeric,0)<=0 then
      raise exception 'اسم الصنف والكمية الصحيحة مطلوبان';
    end if;
    insert into public.invoice_items(invoice_id,item_name,quantity,unit,unit_price,notes)
    values(p_invoice_id,trim(v_item->>'item_name'),(v_item->>'quantity')::numeric,
      coalesce(nullif(trim(v_item->>'unit'),''),'حبة'),coalesce((v_item->>'unit_price')::numeric,0),
      nullif(trim(v_item->>'notes'),''));
  end loop;
  update public.invoices set total=v_total,updated_at=now() where id=p_invoice_id;
  return jsonb_build_object('id',p_invoice_id,'total',v_total,'invoice_sequence',v_invoice.invoice_sequence,
    'daily_order_number',v_invoice.daily_order_number,'invoice_number',v_invoice.invoice_number);
end $$;
grant execute on function public.save_draft_operational_invoice_items(uuid,jsonb) to authenticated;

create or replace function public.create_operational_invoice(
  p_invoice_type text,p_customer_name text,p_phone text,p_address text,p_map_url text,p_meal text,p_items jsonb
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_id uuid; v_number text; v_sequence integer; v_order text; v_total numeric(12,2); v_item jsonb;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  if p_invoice_type not in ('delivery','nutrition') then raise exception 'نوع الفاتورة غير صحيح'; end if;
  if not public.has_item_permission(p_invoice_type,'invoices','create',v_profile.id) then raise exception 'ليس لديك صلاحية إنشاء هذه الفاتورة'; end if;
  if p_invoice_type='delivery' and (coalesce(trim(p_phone),'')='' or coalesce(trim(p_address),'')='') then raise exception 'رقم الهاتف والعنوان إجباريان'; end if;
  if p_invoice_type='nutrition' and (coalesce(trim(p_customer_name),'')='' or p_meal not in ('breakfast','lunch','dinner')) then raise exception 'اسم العامل ونوع الوجبة مطلوبان'; end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'أضف صنفاً واحداً على الأقل'; end if;
  select coalesce(sum((x->>'quantity')::numeric*coalesce((x->>'unit_price')::numeric,0)),0) into v_total from jsonb_array_elements(p_items) x;
  if v_total<=0 then raise exception 'قيمة الفاتورة غير صحيحة'; end if;
  insert into public.invoices(branch_id,department_id,cash_box_id,created_by,invoice_type,status,customer_name,total,issue_date,payment_method,delivery_phone,delivery_address,delivery_map_url,nutrition_employee,nutrition_meal)
  values(v_profile.branch_id,v_profile.department_id,v_profile.cash_box_id,v_profile.id,p_invoice_type,'draft',nullif(trim(p_customer_name),''),v_total,timezone('Asia/Aden',now())::date,'cash',nullif(trim(p_phone),''),nullif(trim(p_address),''),nullif(trim(p_map_url),''),case when p_invoice_type='nutrition' then nullif(trim(p_customer_name),'') end,p_meal)
  returning id,invoice_number,invoice_sequence,daily_order_number into v_id,v_number,v_sequence,v_order;
  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(trim(v_item->>'item_name'),'')='' or coalesce((v_item->>'quantity')::numeric,0)<=0 then raise exception 'اسم الصنف والكمية الصحيحة مطلوبان'; end if;
    insert into public.invoice_items(invoice_id,item_name,quantity,unit,unit_price,notes)
    values(v_id,trim(v_item->>'item_name'),(v_item->>'quantity')::numeric,coalesce(nullif(trim(v_item->>'unit'),''),'حبة'),coalesce((v_item->>'unit_price')::numeric,0),nullif(trim(v_item->>'notes'),''));
  end loop;
  return jsonb_build_object('id',v_id,'invoice_number',v_number,'invoice_sequence',v_sequence,'daily_order_number',v_order,'total',v_total,'status','draft');
end $$;
grant execute on function public.create_operational_invoice(text,text,text,text,text,text,jsonb) to authenticated;

create or replace function public.mark_operational_invoice_printed(p_invoice_id uuid)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_invoice public.invoices; v_action text;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  select * into v_invoice from public.invoices where id=p_invoice_id and branch_id=v_profile.branch_id
    and created_by=v_profile.id and invoice_type in ('delivery','nutrition') for update;
  if not found then raise exception 'الفاتورة غير موجودة أو لا تملك صلاحية طباعتها'; end if;
  v_action:=case when v_invoice.status='printed' then 'reprint' else 'print' end;
  if not public.has_item_permission(v_invoice.invoice_type,'invoices',v_action,v_invoice.created_by) then
    raise exception 'ليس لديك صلاحية هذه العملية';
  end if;
  if v_invoice.status<>'printed' then
    update public.invoices set status='printed',updated_at=now() where id=p_invoice_id;
  end if;
  insert into public.activity_logs(branch_id,user_id,action,entity_type,entity_id,details)
  values(v_profile.branch_id,v_profile.id,case when v_action='reprint' then 'invoice_reprinted' else 'invoice_printed' end,'invoice',p_invoice_id,
    jsonb_build_object('invoice_number',v_invoice.invoice_number));
  return jsonb_build_object('id',p_invoice_id,'status','printed','action',v_action);
end $$;
grant execute on function public.mark_operational_invoice_printed(uuid) to authenticated;

create or replace function public.admin_update_invoice(
  p_invoice_id uuid,
  p_customer_name text,
  p_phone text,
  p_address text,
  p_employee text,
  p_meal text,
  p_notes text,
  p_items jsonb
) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare
  v_profile public.profiles;
  v_invoice public.invoices;
  v_item jsonb;
  v_total numeric(12,2);
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found then raise exception 'الحساب غير مفعل'; end if;
  select * into v_invoice from public.invoices where id=p_invoice_id and branch_id=v_profile.branch_id for update;
  if not found then raise exception 'الفاتورة غير موجودة في هذا الفرع'; end if;
  if not public.has_item_permission(case when v_invoice.invoice_type='purchase' then 'documents' else v_invoice.invoice_type end,case when v_invoice.invoice_type='purchase' then 'purchase_invoices' else 'invoices' end,'edit',v_invoice.created_by) then raise exception 'ليس لديك صلاحية تعديل هذه الفاتورة'; end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then
    raise exception 'يجب أن تحتوي الفاتورة على صنف واحد على الأقل';
  end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(trim(v_item->>'item_name'),'')='' or
       coalesce((v_item->>'quantity')::numeric,0)<=0 or
       coalesce((v_item->>'unit_price')::numeric,-1)<0 then
      raise exception 'تحقق من اسم الصنف والكمية والسعر';
    end if;
  end loop;
  select coalesce(sum((x->>'quantity')::numeric*(x->>'unit_price')::numeric),0)
    into v_total from jsonb_array_elements(p_items) x;
  update public.invoices set
    customer_name=nullif(trim(p_customer_name),''),
    delivery_phone=nullif(trim(p_phone),''),
    delivery_address=nullif(trim(p_address),''),
    nutrition_employee=case when invoice_type='nutrition' then nullif(trim(p_employee),'') else nutrition_employee end,
    nutrition_meal=case when invoice_type='nutrition' then nullif(trim(p_meal),'') else nutrition_meal end,
    notes=nullif(trim(p_notes),''),
    total=v_total,
    updated_at=now()
  where id=p_invoice_id;
  delete from public.invoice_items where invoice_id=p_invoice_id;
  for v_item in select * from jsonb_array_elements(p_items) loop
    insert into public.invoice_items(invoice_id,item_name,quantity,unit,unit_price,notes)
    values(p_invoice_id,trim(v_item->>'item_name'),(v_item->>'quantity')::numeric,
      nullif(trim(v_item->>'unit'),''),(v_item->>'unit_price')::numeric,
      nullif(trim(v_item->>'notes'),''));
  end loop;
  insert into public.activity_logs(branch_id,user_id,action,entity_type,entity_id,details)
  values(v_profile.branch_id,v_profile.id,'invoice_admin_updated','invoice',p_invoice_id,
    jsonb_build_object('invoice_number',v_invoice.invoice_number,'new_total',v_total));
  return jsonb_build_object('id',p_invoice_id,'total',v_total,'updated',true);
end $$;
grant execute on function public.admin_update_invoice(uuid,text,text,text,text,text,text,jsonb) to authenticated;

create or replace function public.admin_delete_invoice(p_invoice_id uuid)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_invoice public.invoices;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found then raise exception 'الحساب غير مفعل'; end if;
  select * into v_invoice from public.invoices where id=p_invoice_id and branch_id=v_profile.branch_id for update;
  if not found then raise exception 'الفاتورة غير موجودة في هذا الفرع'; end if;
  if not public.has_item_permission(case when v_invoice.invoice_type='purchase' then 'documents' else v_invoice.invoice_type end,case when v_invoice.invoice_type='purchase' then 'purchase_invoices' else 'invoices' end,'delete',v_invoice.created_by) then raise exception 'ليس لديك صلاحية حذف هذه الفاتورة'; end if;
  delete from public.invoices where id=p_invoice_id;
  insert into public.activity_logs(branch_id,user_id,action,entity_type,entity_id,details)
  values(v_profile.branch_id,v_profile.id,'invoice_admin_deleted','invoice',p_invoice_id,
    jsonb_build_object('invoice_number',v_invoice.invoice_number));
  return jsonb_build_object('id',p_invoice_id,'deleted',true);
end $$;
grant execute on function public.admin_delete_invoice(uuid) to authenticated;

-- Granular permissions: section -> item -> action -> data scope.
create table if not exists public.user_item_permissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  section_key text not null,
  item_key text not null,
  action_key text not null check(action_key in ('create','edit','delete','print','reprint','view')),
  scope_key text not null default 'all' check(scope_key in ('all','own','others')),
  allowed boolean not null default false,
  updated_at timestamptz not null default now(),
  unique(user_id,section_key,item_key,action_key,scope_key)
);
alter table public.user_item_permissions enable row level security;
drop policy if exists "users read own item permissions" on public.user_item_permissions;
create policy "users read own item permissions" on public.user_item_permissions
for select to authenticated using(user_id=auth.uid());
drop policy if exists "managers manage item permissions" on public.user_item_permissions;
create policy "managers manage item permissions" on public.user_item_permissions
for all to authenticated
using(branch_id=(select branch_id from public.my_profile())
  and exists(select 1 from public.my_profile() p where p.role in ('owner','manager')))
with check(branch_id=(select branch_id from public.my_profile())
  and exists(select 1 from public.my_profile() p where p.role in ('owner','manager')));
grant select,insert,update,delete on public.user_item_permissions to authenticated;

create or replace function public.save_user_item_permissions(p_user_id uuid,p_permissions jsonb)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_manager public.profiles; v_target public.profiles; v_item jsonb;
begin
  select * into v_manager from public.profiles where id=auth.uid() and is_active=true
    and role in ('owner','manager');
  if not found then raise exception 'هذه العملية متاحة للمدير فقط'; end if;
  select * into v_target from public.profiles where id=p_user_id and branch_id=v_manager.branch_id;
  if not found then raise exception 'المستخدم غير موجود في الفرع'; end if;
  if jsonb_typeof(p_permissions)<>'array' then raise exception 'بيانات الصلاحيات غير صحيحة'; end if;
  delete from public.user_item_permissions where user_id=p_user_id and branch_id=v_manager.branch_id;
  for v_item in select * from jsonb_array_elements(p_permissions) loop
    if coalesce(v_item->>'action_key','') not in ('create','edit','delete','print','reprint','view')
      or coalesce(v_item->>'scope_key','all') not in ('all','own','others') then
      raise exception 'نوع صلاحية أو نطاق غير صحيح';
    end if;
    insert into public.user_item_permissions(user_id,branch_id,section_key,item_key,action_key,scope_key,allowed)
    values(p_user_id,v_manager.branch_id,v_item->>'section_key',v_item->>'item_key',
      v_item->>'action_key',coalesce(v_item->>'scope_key','all'),coalesce((v_item->>'allowed')::boolean,false));
  end loop;
  return jsonb_build_object('success',true,'saved',jsonb_array_length(p_permissions));
end $$;
grant execute on function public.save_user_item_permissions(uuid,jsonb) to authenticated;

create or replace function public.has_item_permission(
  p_section_key text,p_item_key text,p_action_key text,p_owner_user_id uuid default null
) returns boolean
language plpgsql stable security definer set search_path=public
as $$
declare v_profile public.profiles; v_scope text; v_section_allowed boolean;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found then return false; end if;
  if v_profile.role in ('owner','manager') then return true; end if;
  select can_access into v_section_allowed from public.user_section_permissions
    where user_id=v_profile.id and section_key=p_section_key;
  if v_section_allowed is false then return false; end if;
  v_scope:=case when p_action_key in ('view','edit','delete') and p_owner_user_id is not null
    then case when p_owner_user_id=v_profile.id then 'own' else 'others' end else 'all' end;
  return coalesce((
    select allowed from public.user_item_permissions
    where user_id=v_profile.id and section_key=p_section_key and item_key=p_item_key
      and action_key=p_action_key and scope_key=v_scope
    limit 1
  ),true);
end $$;
grant execute on function public.has_item_permission(text,text,text,uuid) to authenticated;

-- Enforce granular permissions on financial vouchers, stock workflows and record visibility.

create or replace function public.append_daily_financial_voucher(
  p_voucher_type text,p_voucher_date date,p_party_name text,p_amount numeric,
  p_description text,p_payment_method text default 'cash'
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare
 v_profile public.profiles; v_id uuid; v_number text; v_line_no integer;
 v_day date:=coalesce(p_voucher_date,timezone('Asia/Aden',now())::date);
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
 if p_voucher_type not in ('payment','receipt') then raise exception 'نوع السند غير صحيح'; end if;
 if not public.has_item_permission('documents',case when p_voucher_type='payment' then 'payment_vouchers' else 'receipt_vouchers' end,'create',v_profile.id) then raise exception 'ليس لديك صلاحية إنشاء هذا السند'; end if;
 if coalesce(trim(p_party_name),'')='' then raise exception 'اسم المستفيد مطلوب'; end if;
 if p_amount is null or p_amount<=0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
 if coalesce(trim(p_description),'')='' then raise exception 'البيان مطلوب'; end if;
 perform pg_advisory_xact_lock(hashtext(v_profile.branch_id::text||':'||coalesce(v_profile.cash_box_id::text,'no-box')||':'||v_day::text||':'||p_voucher_type));
 select id,voucher_number into v_id,v_number from public.financial_vouchers
 where branch_id=v_profile.branch_id and voucher_type=p_voucher_type and voucher_date=v_day
   and status='pending' and cash_box_id is not distinct from v_profile.cash_box_id
 order by created_at asc limit 1 for update;
 if v_id is null then
   v_number:=(case when p_voucher_type='receipt' then 'REC-' else 'PAY-' end)
     ||to_char(v_day,'YYMMDD')||'-'||lpad(nextval('public.invoice_number_seq')::text,7,'0');
   insert into public.financial_vouchers(voucher_number,branch_id,voucher_type,voucher_date,cash_box_id,
      party_name,amount,payment_method,description,created_by,status)
   values(v_number,v_profile.branch_id,p_voucher_type,v_day,v_profile.cash_box_id,
      case when p_voucher_type='receipt' then 'سند قبض يومي' else 'سند صرف يومي' end,
      p_amount,coalesce(p_payment_method,'cash'),
      case when p_voucher_type='receipt' then 'سند قبض يومي متعدد المستفيدين' else 'سند صرف يومي متعدد المستفيدين' end,
      v_profile.id,'pending') returning id into v_id;
   v_line_no:=0;
 else
   select coalesce(max(line_number),0) into v_line_no from public.financial_voucher_lines where voucher_id=v_id;
   update public.financial_vouchers set amount=amount+p_amount where id=v_id;
 end if;
 insert into public.financial_voucher_lines(voucher_id,line_number,party_name,amount,description,payment_method)
 values(v_id,v_line_no+1,trim(p_party_name),p_amount,trim(p_description),coalesce(p_payment_method,'cash'));
 return jsonb_build_object('id',v_id,'voucher_number',v_number,'voucher_type',p_voucher_type,'voucher_date',v_day,'amount',p_amount);
end $$;
grant execute on function public.append_daily_financial_voucher(text,date,text,numeric,text,text) to authenticated;

create or replace function public.append_daily_multi_payment_voucher(
 p_voucher_date date,p_payment_method text,p_lines jsonb
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare
 v_profile public.profiles; v_id uuid; v_number text; v_total numeric(12,2); v_line jsonb;
 v_count integer:=0; v_idx integer; v_day date:=coalesce(p_voucher_date,timezone('Asia/Aden',now())::date);
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
 if not public.has_item_permission('documents','payment_vouchers','create',v_profile.id) then raise exception 'ليس لديك صلاحية إنشاء سندات الصرف'; end if;
 if jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines)=0 then raise exception 'أضف مستفيداً واحداً على الأقل'; end if;
 select coalesce(sum((x->>'amount')::numeric),0),count(*) into v_total,v_count from jsonb_array_elements(p_lines) x;
 if v_total<=0 then raise exception 'إجمالي السند يجب أن يكون أكبر من صفر'; end if;
 for v_line in select * from jsonb_array_elements(p_lines) loop
  if coalesce(trim(v_line->>'party_name'),'')='' or coalesce((v_line->>'amount')::numeric,0)<=0 then raise exception 'اسم المستفيد والمبلغ مطلوبان'; end if;
 end loop;
 perform pg_advisory_xact_lock(hashtext(v_profile.branch_id::text||':'||coalesce(v_profile.cash_box_id::text,'no-box')||':'||v_day::text||':daily-payment'));
 select id,voucher_number into v_id,v_number from public.financial_vouchers
 where branch_id=v_profile.branch_id and voucher_type='payment' and voucher_date=v_day
  and status='pending' and cash_box_id is not distinct from v_profile.cash_box_id
 order by created_at asc limit 1 for update;
 if v_id is null then
  v_number:='PAY-'||to_char(v_day,'YYMMDD')||'-'||lpad(nextval('public.invoice_number_seq')::text,7,'0');
  insert into public.financial_vouchers(voucher_number,branch_id,voucher_type,voucher_date,cash_box_id,party_name,amount,payment_method,description,created_by,status)
  values(v_number,v_profile.branch_id,'payment',v_day,v_profile.cash_box_id,'سند صرف يومي متعدد',v_total,coalesce(p_payment_method,'cash'),'سند صرف يومي متعدد المستفيدين',v_profile.id,'pending') returning id into v_id;
  v_idx:=0;
 else
  select coalesce(max(line_number),0) into v_idx from public.financial_voucher_lines where voucher_id=v_id;
  update public.financial_vouchers set amount=amount+v_total where id=v_id;
 end if;
 for v_line in select value from jsonb_array_elements(p_lines) with ordinality as t(value,ord) loop
  v_idx:=v_idx+1;
  insert into public.financial_voucher_lines(voucher_id,line_number,party_name,amount,description,payment_method)
  values(v_id,v_idx,trim(v_line->>'party_name'),(v_line->>'amount')::numeric,coalesce(nullif(trim(v_line->>'description'),''),'—'),coalesce(nullif(trim(v_line->>'payment_method'),''),p_payment_method,'cash'));
 end loop;
 return jsonb_build_object('id',v_id,'voucher_number',v_number,'amount',v_total,'daily_total',(select amount from public.financial_vouchers where id=v_id),'lines_added',v_count,'status','pending');
end $$;
grant execute on function public.append_daily_multi_payment_voucher(date,text,jsonb) to authenticated;

create or replace function public.edit_daily_voucher_line(
 p_line_id uuid,p_party_name text,p_amount numeric,p_description text,p_payment_method text
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_voucher public.financial_vouchers; v_line public.financial_voucher_lines;
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 select l.* into v_line from public.financial_voucher_lines l where l.id=p_line_id;
 if not found then raise exception 'بند السند غير موجود'; end if;
 select * into v_voucher from public.financial_vouchers where id=v_line.voucher_id;
 if v_profile.branch_id is distinct from v_voucher.branch_id then raise exception 'لا تملك صلاحية تعديل هذا السند'; end if;
 if not public.has_item_permission('documents',case when v_voucher.voucher_type='payment' then 'payment_vouchers' else 'receipt_vouchers' end,'edit',v_voucher.created_by) then raise exception 'ليس لديك صلاحية تعديل هذا السند'; end if;
 if v_voucher.status<>'pending' then raise exception 'السند المعتمد أو المرحل لا يمكن تعديله'; end if;
 if v_voucher.created_by<>auth.uid() and v_profile.role not in ('owner','manager') then raise exception 'التعديل متاح لمنشئ السند أو المدير فقط'; end if;
 if coalesce(trim(p_party_name),'')='' or coalesce(trim(p_description),'')='' or coalesce(p_amount,0)<=0 then raise exception 'أدخل اسم المستفيد والبيان ومبلغاً صحيحاً'; end if;
 update public.financial_voucher_lines set party_name=trim(p_party_name),amount=p_amount,description=trim(p_description),payment_method=coalesce(p_payment_method,'cash') where id=p_line_id;
 update public.financial_vouchers set amount=(select coalesce(sum(amount),0) from public.financial_voucher_lines where voucher_id=v_voucher.id) where id=v_voucher.id;
 return jsonb_build_object('success',true);
end $$;
grant execute on function public.edit_daily_voucher_line(uuid,text,numeric,text,text) to authenticated;

create or replace function public.delete_daily_voucher_line(p_line_id uuid)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_voucher public.financial_vouchers; v_line public.financial_voucher_lines;
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 select * into v_line from public.financial_voucher_lines where id=p_line_id;
 if not found then raise exception 'بند السند غير موجود'; end if;
 select * into v_voucher from public.financial_vouchers where id=v_line.voucher_id;
 if v_profile.branch_id is distinct from v_voucher.branch_id then raise exception 'لا تملك صلاحية حذف هذا السند'; end if;
 if not public.has_item_permission('documents',case when v_voucher.voucher_type='payment' then 'payment_vouchers' else 'receipt_vouchers' end,'delete',v_voucher.created_by) then raise exception 'ليس لديك صلاحية حذف هذا السند'; end if;
 if v_voucher.status<>'pending' then raise exception 'السند المعتمد أو المرحل لا يمكن حذفه'; end if;
 if v_voucher.created_by<>auth.uid() and v_profile.role not in ('owner','manager') then raise exception 'الحذف متاح لمنشئ السند أو المدير فقط'; end if;
 delete from public.financial_voucher_lines where id=p_line_id;
 if not exists(select 1 from public.financial_voucher_lines where voucher_id=v_voucher.id) then
  delete from public.financial_vouchers where id=v_voucher.id;
 else
  update public.financial_vouchers set amount=(select sum(amount) from public.financial_voucher_lines where voucher_id=v_voucher.id) where id=v_voucher.id;
 end if;
 return jsonb_build_object('success',true);
end $$;
grant execute on function public.delete_daily_voucher_line(uuid) to authenticated;

create or replace function public.add_daily_stock_request(
  p_category text,p_statement_date date,p_items jsonb
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_statement_id uuid; v_item jsonb; v_existing public.stock_daily_statement_items;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  if not public.has_item_permission('warehouse','requests','create',v_profile.id) then raise exception 'ليس لديك صلاحية إضافة طلبات البضاعة'; end if;
  if p_category not in ('vegetables','fruits','dry_goods') then raise exception 'قسم البضاعة غير صحيح'; end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'أضف صنفاً واحداً على الأقل'; end if;
  insert into public.stock_daily_statements(branch_id,statement_date,category,created_by)
  values(v_profile.branch_id,coalesce(p_statement_date,timezone('Asia/Aden',now())::date),p_category,v_profile.id)
  on conflict(branch_id,statement_date,category) do update set status='open'
  returning id into v_statement_id;
  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(trim(v_item->>'item_name'),'')='' or coalesce((v_item->>'quantity')::numeric,0)<=0 then
      raise exception 'اسم الصنف والكمية الصحيحة مطلوبان'; end if;
    select * into v_existing from public.stock_daily_statement_items
      where statement_id=v_statement_id and item_name=trim(v_item->>'item_name') for update;
    if found then
      update public.stock_daily_statement_items
      set requested_quantity=requested_quantity+(v_item->>'quantity')::numeric,
          requested_notes=coalesce(nullif(trim(v_item->>'notes'),''),requested_notes)
      where id=v_existing.id;
    else
      insert into public.stock_daily_statement_items(statement_id,inventory_item_id,item_name,unit,requested_quantity,requested_notes)
      values(v_statement_id,nullif(v_item->>'inventory_item_id','')::uuid,trim(v_item->>'item_name'),
        coalesce(nullif(trim(v_item->>'unit'),''),'حبة'),(v_item->>'quantity')::numeric,nullif(trim(v_item->>'notes'),''));
    end if;
  end loop;
  return jsonb_build_object('id',v_statement_id,'status','open');
end $$;;

create or replace function public.receive_daily_stock_items(
  p_statement_id uuid,p_items jsonb
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_item jsonb; v_line public.stock_daily_statement_items; v_remaining numeric;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  if not exists(select 1 from public.stock_daily_statements where id=p_statement_id and branch_id=v_profile.branch_id) then
    raise exception 'بيان البضاعة غير موجود'; end if;
  if not public.has_item_permission('warehouse','receipts','create',(select created_by from public.stock_daily_statements where id=p_statement_id)) then raise exception 'ليس لديك صلاحية تسجيل استلام البضاعة'; end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    select i.* into v_line from public.stock_daily_statement_items i
    join public.stock_daily_statements s on s.id=i.statement_id
    where i.id=(v_item->>'item_id')::uuid and s.id=p_statement_id and s.branch_id=v_profile.branch_id for update of i;
    if not found then raise exception 'الصنف غير موجود في هذا البيان'; end if;
    v_remaining:=v_line.requested_quantity-v_line.received_quantity;
    if (v_item->>'quantity')::numeric<=0 or (v_item->>'quantity')::numeric>v_remaining then
      raise exception 'الكمية الواصلة أكبر من الكمية المتبقية للصنف: %',v_line.item_name; end if;
    update public.stock_daily_statement_items
      set received_quantity=received_quantity+(v_item->>'quantity')::numeric,
          received_notes=coalesce(nullif(trim(v_item->>'notes'),''),received_notes)
      where id=v_line.id;
  end loop;
  update public.stock_daily_statements s set status=case
    when not exists(select 1 from public.stock_daily_statement_items i where i.statement_id=s.id and i.received_quantity<i.requested_quantity) then 'received'
    when exists(select 1 from public.stock_daily_statement_items i where i.statement_id=s.id and i.received_quantity>0) then 'partially_received'
    else 'open' end
  where s.id=p_statement_id;
  return jsonb_build_object('id',p_statement_id,'status','updated');
end $$;;

create or replace function public.edit_daily_stock_statement_item(
  p_item_id uuid,p_item_name text,p_unit text,p_requested_quantity numeric,
  p_requested_notes text default null,p_received_quantity numeric default null,p_received_notes text default null
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_line public.stock_daily_statement_items; v_status text;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  select i.* into v_line from public.stock_daily_statement_items i
  join public.stock_daily_statements s on s.id=i.statement_id
  where i.id=p_item_id and s.branch_id=v_profile.branch_id for update of i;
  if not found then raise exception 'الصنف غير موجود'; end if;
  if not public.has_item_permission('warehouse','requests','edit',(select created_by from public.stock_daily_statements where id=v_line.statement_id)) then raise exception 'ليس لديك صلاحية تعديل هذا الطلب'; end if;
  if coalesce(trim(p_item_name),'')='' or coalesce(p_requested_quantity,0)<=0 then raise exception 'اسم الصنف والكمية المطلوبة إلزاميان'; end if;
  if coalesce(p_received_quantity,v_line.received_quantity)<0 or coalesce(p_received_quantity,v_line.received_quantity)>p_requested_quantity then
    raise exception 'الكمية الواصلة لا يمكن أن تتجاوز الكمية المطلوبة'; end if;
  update public.stock_daily_statement_items set item_name=trim(p_item_name),unit=coalesce(nullif(trim(p_unit),''),'حبة'),
    requested_quantity=p_requested_quantity,requested_notes=nullif(trim(p_requested_notes),''),
    received_quantity=coalesce(p_received_quantity,received_quantity),received_notes=nullif(trim(p_received_notes),'')
  where id=p_item_id;
  update public.stock_daily_statements s set status=case
    when not exists(select 1 from public.stock_daily_statement_items i where i.statement_id=s.id and i.received_quantity<i.requested_quantity) then 'received'
    when exists(select 1 from public.stock_daily_statement_items i where i.statement_id=s.id and i.received_quantity>0) then 'partially_received'
    else 'open' end where s.id=v_line.statement_id;
  return jsonb_build_object('id',p_item_id,'success',true);
end $$;;

create or replace function public.delete_daily_stock_statement_item(p_item_id uuid)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_statement_id uuid;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  select i.statement_id into v_statement_id from public.stock_daily_statement_items i
  join public.stock_daily_statements s on s.id=i.statement_id
  where i.id=p_item_id and s.branch_id=v_profile.branch_id for update of i;
  if not found then raise exception 'الصنف غير موجود'; end if;
  if not public.has_item_permission('warehouse','requests','delete',(select created_by from public.stock_daily_statements where id=v_statement_id)) then raise exception 'ليس لديك صلاحية حذف هذا الطلب'; end if;
  delete from public.stock_daily_statement_items where id=p_item_id;
  if not exists(select 1 from public.stock_daily_statement_items where statement_id=v_statement_id) then
    delete from public.stock_daily_statements where id=v_statement_id;
  else
    update public.stock_daily_statements s set status=case
      when not exists(select 1 from public.stock_daily_statement_items i where i.statement_id=s.id and i.received_quantity<i.requested_quantity) then 'received'
      when exists(select 1 from public.stock_daily_statement_items i where i.statement_id=s.id and i.received_quantity>0) then 'partially_received'
      else 'open' end where s.id=v_statement_id;
  end if;
  return jsonb_build_object('id',p_item_id,'deleted',true);
end $$;;

create or replace function public.add_daily_stock_receipt(
  p_category text,p_receipt_date date,p_items jsonb
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_receipt_id uuid; v_item jsonb; v_existing public.stock_daily_receipt_items;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  if not public.has_item_permission('warehouse','receipts','create',v_profile.id) then raise exception 'ليس لديك صلاحية إضافة بيان البضاعة الواصلة'; end if;
  if p_category not in ('vegetables','fruits','dry_goods') then raise exception 'قسم البضاعة غير صحيح'; end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'أضف صنفاً واحداً على الأقل'; end if;
  insert into public.stock_daily_receipts(branch_id,receipt_date,category,created_by)
  values(v_profile.branch_id,coalesce(p_receipt_date,timezone('Asia/Aden',now())::date),p_category,v_profile.id)
  on conflict(branch_id,receipt_date,category) do nothing returning id into v_receipt_id;
  if v_receipt_id is null then
    select id into v_receipt_id from public.stock_daily_receipts
    where branch_id=v_profile.branch_id and receipt_date=coalesce(p_receipt_date,timezone('Asia/Aden',now())::date)
      and category=p_category for update;
  end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(trim(v_item->>'item_name'),'')='' or coalesce((v_item->>'quantity')::numeric,0)<=0 then
      raise exception 'اسم الصنف والكمية الصحيحة مطلوبان'; end if;
    select * into v_existing from public.stock_daily_receipt_items
      where receipt_id=v_receipt_id and item_name=trim(v_item->>'item_name') for update;
    if found then
      update public.stock_daily_receipt_items set quantity=quantity+(v_item->>'quantity')::numeric,
        notes=coalesce(nullif(trim(v_item->>'notes'),''),notes) where id=v_existing.id;
    else
      insert into public.stock_daily_receipt_items(receipt_id,inventory_item_id,item_name,unit,quantity,notes)
      values(v_receipt_id,nullif(v_item->>'inventory_item_id','')::uuid,trim(v_item->>'item_name'),
        coalesce(nullif(trim(v_item->>'unit'),''),'حبة'),(v_item->>'quantity')::numeric,nullif(trim(v_item->>'notes'),''));
    end if;
  end loop;
  return jsonb_build_object('id',v_receipt_id,'status','saved');
end $$;;

create or replace function public.edit_daily_stock_receipt_item(
  p_item_id uuid,p_item_name text,p_unit text,p_quantity numeric,p_notes text default null
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  if coalesce(trim(p_item_name),'')='' or coalesce(p_quantity,0)<=0 then raise exception 'اسم الصنف والكمية إلزاميان'; end if;
  if not public.has_item_permission('warehouse','receipts','edit',(select r.created_by from public.stock_daily_receipts r join public.stock_daily_receipt_items i on i.receipt_id=r.id where i.id=p_item_id)) then raise exception 'ليس لديك صلاحية تعديل هذا البيان'; end if;
  update public.stock_daily_receipt_items i set item_name=trim(p_item_name),unit=coalesce(nullif(trim(p_unit),''),'حبة'),
    quantity=p_quantity,notes=nullif(trim(p_notes),'')
  from public.stock_daily_receipts r
  where i.id=p_item_id and r.id=i.receipt_id and r.branch_id=v_profile.branch_id;
  if not found then raise exception 'الصنف غير موجود في بيان البضاعة الواصلة'; end if;
  return jsonb_build_object('id',p_item_id,'success',true);
end $$;;

create or replace function public.delete_daily_stock_receipt_item(p_item_id uuid)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_receipt_id uuid;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  select i.receipt_id into v_receipt_id from public.stock_daily_receipt_items i
  join public.stock_daily_receipts r on r.id=i.receipt_id
  where i.id=p_item_id and r.branch_id=v_profile.branch_id for update of i;
  if not found then raise exception 'الصنف غير موجود'; end if;
  if not public.has_item_permission('warehouse','receipts','delete',(select created_by from public.stock_daily_receipts where id=v_receipt_id)) then raise exception 'ليس لديك صلاحية حذف هذا البيان'; end if;
  delete from public.stock_daily_receipt_items where id=p_item_id;
  if not exists(select 1 from public.stock_daily_receipt_items where receipt_id=v_receipt_id) then
    delete from public.stock_daily_receipts where id=v_receipt_id;
  end if;
  return jsonb_build_object('id',p_item_id,'deleted',true);
end $$;;

-- Replace branch-wide reads with per-item view scopes.
drop policy if exists "read invoices in own branch" on public.invoices;
create policy "read invoices by item permission" on public.invoices for select to authenticated
using(branch_id=(select branch_id from public.my_profile()) and public.has_item_permission(
  case when invoice_type='purchase' then 'documents' else invoice_type end,
  case when invoice_type='purchase' then 'purchase_invoices' else 'invoices' end,
  'view',created_by));

drop policy if exists "read invoice items in own branch" on public.invoice_items;
create policy "read invoice items by invoice permission" on public.invoice_items for select to authenticated
using(exists(select 1 from public.invoices i where i.id=invoice_id
  and i.branch_id=(select branch_id from public.my_profile())
  and public.has_item_permission(case when i.invoice_type='purchase' then 'documents' else i.invoice_type end,
    case when i.invoice_type='purchase' then 'purchase_invoices' else 'invoices' end,'view',i.created_by)));

drop policy if exists "read financial vouchers in own branch" on public.financial_vouchers;
create policy "read financial vouchers by item permission" on public.financial_vouchers for select to authenticated
using(branch_id=(select branch_id from public.my_profile())
  and public.has_item_permission('documents',case when voucher_type='payment' then 'payment_vouchers' else 'receipt_vouchers' end,'view',created_by));

drop policy if exists "read voucher lines in own branch" on public.financial_voucher_lines;
create policy "read voucher lines by voucher permission" on public.financial_voucher_lines for select to authenticated
using(exists(select 1 from public.financial_vouchers v where v.id=voucher_id
  and v.branch_id=(select branch_id from public.my_profile())
  and public.has_item_permission('documents',case when v.voucher_type='payment' then 'payment_vouchers' else 'receipt_vouchers' end,'view',v.created_by)));

drop policy if exists "read daily stock statements in own branch" on public.stock_daily_statements;
create policy "read daily stock statements by permission" on public.stock_daily_statements for select to authenticated
using(branch_id=(select branch_id from public.my_profile())
  and public.has_item_permission('warehouse','requests','view',created_by));

drop policy if exists "read daily stock statement items in own branch" on public.stock_daily_statement_items;
create policy "read daily stock statement items by permission" on public.stock_daily_statement_items for select to authenticated
using(exists(select 1 from public.stock_daily_statements s where s.id=statement_id
  and s.branch_id=(select branch_id from public.my_profile())
  and public.has_item_permission('warehouse','requests','view',s.created_by)));

drop policy if exists "read daily stock receipts in own branch" on public.stock_daily_receipts;
create policy "read daily stock receipts by permission" on public.stock_daily_receipts for select to authenticated
using(branch_id=(select branch_id from public.my_profile())
  and public.has_item_permission('warehouse','receipts','view',created_by));

drop policy if exists "read daily stock receipt items in own branch" on public.stock_daily_receipt_items;
create policy "read daily stock receipt items by permission" on public.stock_daily_receipt_items for select to authenticated
using(exists(select 1 from public.stock_daily_receipts r where r.id=receipt_id
  and r.branch_id=(select branch_id from public.my_profile())
  and public.has_item_permission('warehouse','receipts','view',r.created_by)));

drop policy if exists "branch users read violations" on public.violations;
create policy "branch users read violations" on public.violations for select to authenticated
using(branch_id=(select branch_id from public.my_profile())
  and public.has_item_permission('violations','records','view',reported_by));
drop policy if exists "branch users create violations" on public.violations;
create policy "branch users create violations" on public.violations for insert to authenticated
with check(branch_id=(select branch_id from public.my_profile()) and reported_by=auth.uid()
  and public.has_item_permission('violations','records','create',reported_by));
drop policy if exists "branch users update violations" on public.violations;
create policy "branch users update violations" on public.violations for update to authenticated
using(branch_id=(select branch_id from public.my_profile())
  and public.has_item_permission('violations','records','edit',reported_by))
with check(branch_id=(select branch_id from public.my_profile())
  and public.has_item_permission('violations','records','edit',reported_by));
drop policy if exists "branch users delete violations" on public.violations;
create policy "branch users delete violations" on public.violations for delete to authenticated
using(branch_id=(select branch_id from public.my_profile())
  and public.has_item_permission('violations','records','delete',reported_by));


-- Require request-edit permission before receipt reconciliation changes a request.
create or replace function public.add_daily_stock_receipt_and_reconcile(
  p_category text,p_receipt_date date,p_items jsonb
) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare
  v_profile public.profiles;
  v_result jsonb;
  v_item jsonb;
  v_statement_id uuid;
  v_requested public.stock_daily_statement_items;
  v_qty numeric;
begin
  select * into v_profile
  from public.profiles
  where id=auth.uid() and is_active=true;

  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;

  if p_category not in ('vegetables','fruits','dry_goods') then
    raise exception 'قسم البضاعة غير صحيح';
  end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then
    raise exception 'أضف صنفاً واحداً على الأقل';
  end if;

  -- Save the received statement first; any failure below rolls back the whole transaction.
  v_result := public.add_daily_stock_receipt(p_category,p_receipt_date,p_items);

  select id into v_statement_id
  from public.stock_daily_statements
  where branch_id=v_profile.branch_id
    and statement_date=coalesce(p_receipt_date,timezone('Asia/Aden',now())::date)
    and category=p_category
  for update;

  if v_statement_id is not null and not public.has_item_permission('warehouse','requests','edit',(select created_by from public.stock_daily_statements where id=v_statement_id)) then
    raise exception 'ليس لديك صلاحية تعديل طلب البضاعة المرتبط بالاستلام';
  end if;

  if v_statement_id is not null then
    for v_item in select * from jsonb_array_elements(p_items) loop
      v_qty := (v_item->>'quantity')::numeric;
      select i.* into v_requested
      from public.stock_daily_statement_items i
      where i.statement_id=v_statement_id
        and (
          (nullif(v_item->>'inventory_item_id','') is not null
            and i.inventory_item_id=(v_item->>'inventory_item_id')::uuid)
          or
          (nullif(v_item->>'inventory_item_id','') is null
            and lower(trim(i.item_name))=lower(trim(v_item->>'item_name')))
        )
      for update;

      if found then
        if v_qty >= v_requested.requested_quantity then
          delete from public.stock_daily_statement_items where id=v_requested.id;
        else
          update public.stock_daily_statement_items
          set requested_quantity=requested_quantity-v_qty
          where id=v_requested.id;
        end if;
      end if;
    end loop;

    if not exists(
      select 1 from public.stock_daily_statement_items
      where statement_id=v_statement_id
    ) then
      delete from public.stock_daily_statements where id=v_statement_id;
    else
      update public.stock_daily_statements
      set status='open'
      where id=v_statement_id;
    end if;
  end if;

  return v_result || jsonb_build_object('requested_statement_reconciled',true);
end $$;
grant execute on function public.add_daily_stock_receipt_and_reconcile(text,date,jsonb) to authenticated;
