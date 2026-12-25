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
as $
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
end $;
grant execute on function public.create_operational_invoice(text,text,text,text,text,text,jsonb) to authenticated;

create or replace function public.mark_operational_invoice_printed(p_invoice_id uuid)
returns jsonb language plpgsql security definer set search_path=public
as $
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
end $;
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
