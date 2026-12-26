-- Per-user ownership for daily stock records, shared branch-wide reading,
-- violation fine amounts, and secure purchase receipt-path updates.

alter table public.stock_daily_statements
  drop constraint if exists stock_daily_statements_branch_id_statement_date_category_key;
alter table public.stock_daily_statements
  add constraint stock_daily_statements_branch_date_category_owner_key
  unique (branch_id, statement_date, category, created_by);

alter table public.stock_daily_receipts
  drop constraint if exists stock_daily_receipts_branch_id_receipt_date_category_key;
alter table public.stock_daily_receipts
  add constraint stock_daily_receipts_branch_date_category_owner_key
  unique (branch_id, receipt_date, category, created_by);

-- All active users in the same branch may read every daily stock statement.
drop policy if exists "read daily stock statements by permission" on public.stock_daily_statements;
create policy "read daily stock statements in own branch"
on public.stock_daily_statements for select to authenticated
using (branch_id = (select branch_id from public.my_profile()));

drop policy if exists "read daily stock statement items by permission" on public.stock_daily_statement_items;
create policy "read daily stock statement items in own branch"
on public.stock_daily_statement_items for select to authenticated
using (exists (
  select 1 from public.stock_daily_statements s
  where s.id = stock_daily_statement_items.statement_id
    and s.branch_id = (select branch_id from public.my_profile())
));

drop policy if exists "read daily stock receipts by permission" on public.stock_daily_receipts;
create policy "read daily stock receipts in own branch"
on public.stock_daily_receipts for select to authenticated
using (branch_id = (select branch_id from public.my_profile()));

drop policy if exists "read daily stock receipt items by permission" on public.stock_daily_receipt_items;
create policy "read daily stock receipt items in own branch"
on public.stock_daily_receipt_items for select to authenticated
using (exists (
  select 1 from public.stock_daily_receipts r
  where r.id = stock_daily_receipt_items.receipt_id
    and r.branch_id = (select branch_id from public.my_profile())
));

-- Each user's requested stock statement is separate, even on the same day/category.
create or replace function public.add_daily_stock_request(
  p_category text, p_statement_date date, p_items jsonb
) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare
  v_profile public.profiles;
  v_statement_id uuid;
  v_item jsonb;
  v_existing public.stock_daily_statement_items;
begin
  select * into v_profile from public.profiles
  where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;
  if not public.has_item_permission('warehouse','requests','create',v_profile.id) then
    raise exception 'ليس لديك صلاحية إضافة طلبات البضاعة';
  end if;
  if p_category not in ('vegetables','fruits','dry_goods') then
    raise exception 'قسم البضاعة غير صحيح';
  end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then
    raise exception 'أضف صنفاً واحداً على الأقل';
  end if;

  insert into public.stock_daily_statements(branch_id,statement_date,category,created_by)
  values(v_profile.branch_id,coalesce(p_statement_date,timezone('Asia/Aden',now())::date),p_category,v_profile.id)
  on conflict(branch_id,statement_date,category,created_by) do update set status='open'
  returning id into v_statement_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(trim(v_item->>'item_name'),'')='' or coalesce((v_item->>'quantity')::numeric,0)<=0 then
      raise exception 'اسم الصنف والكمية الصحيحة مطلوبان';
    end if;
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
end $$;

-- Each user's received-stock statement is separate as well.
create or replace function public.add_daily_stock_receipt(
  p_category text,p_receipt_date date,p_items jsonb
) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare
  v_profile public.profiles;
  v_receipt_id uuid;
  v_item jsonb;
  v_existing public.stock_daily_receipt_items;
begin
  select * into v_profile from public.profiles
  where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;
  if not public.has_item_permission('warehouse','receipts','create',v_profile.id) then
    raise exception 'ليس لديك صلاحية إضافة بيان البضاعة الواصلة';
  end if;
  if p_category not in ('vegetables','fruits','dry_goods') then
    raise exception 'قسم البضاعة غير صحيح';
  end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then
    raise exception 'أضف صنفاً واحداً على الأقل';
  end if;

  insert into public.stock_daily_receipts(branch_id,receipt_date,category,created_by)
  values(v_profile.branch_id,coalesce(p_receipt_date,timezone('Asia/Aden',now())::date),p_category,v_profile.id)
  on conflict(branch_id,receipt_date,category,created_by) do nothing
  returning id into v_receipt_id;
  if v_receipt_id is null then
    select id into v_receipt_id from public.stock_daily_receipts
    where branch_id=v_profile.branch_id
      and receipt_date=coalesce(p_receipt_date,timezone('Asia/Aden',now())::date)
      and category=p_category and created_by=v_profile.id
    for update;
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(trim(v_item->>'item_name'),'')='' or coalesce((v_item->>'quantity')::numeric,0)<=0 then
      raise exception 'اسم الصنف والكمية الصحيحة مطلوبان';
    end if;
    select * into v_existing from public.stock_daily_receipt_items
    where receipt_id=v_receipt_id and item_name=trim(v_item->>'item_name') for update;
    if found then
      update public.stock_daily_receipt_items
      set quantity=quantity+(v_item->>'quantity')::numeric,
          notes=coalesce(nullif(trim(v_item->>'notes'),''),notes)
      where id=v_existing.id;
    else
      insert into public.stock_daily_receipt_items(receipt_id,inventory_item_id,item_name,unit,quantity,notes)
      values(v_receipt_id,nullif(v_item->>'inventory_item_id','')::uuid,trim(v_item->>'item_name'),
        coalesce(nullif(trim(v_item->>'unit'),''),'حبة'),(v_item->>'quantity')::numeric,nullif(trim(v_item->>'notes'),''));
    end if;
  end loop;
  return jsonb_build_object('id',v_receipt_id,'status','saved');
end $$;

-- Reconcile received quantities only against the same user's requested statement.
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
  select * into v_profile from public.profiles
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

  v_result := public.add_daily_stock_receipt(p_category,p_receipt_date,p_items);
  select id into v_statement_id
  from public.stock_daily_statements
  where branch_id=v_profile.branch_id
    and statement_date=coalesce(p_receipt_date,timezone('Asia/Aden',now())::date)
    and category=p_category and created_by=v_profile.id
  for update;

  if v_statement_id is not null and not public.has_item_permission('warehouse','requests','edit',v_profile.id) then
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
    if not exists(select 1 from public.stock_daily_statement_items where statement_id=v_statement_id) then
      delete from public.stock_daily_statements where id=v_statement_id;
    else
      update public.stock_daily_statements set status='open' where id=v_statement_id;
    end if;
  end if;
  return v_result || jsonb_build_object('requested_statement_reconciled',true);
end $$;

-- Receiving, editing and deleting a request is restricted to its creator.
create or replace function public.receive_daily_stock_items(p_statement_id uuid,p_items jsonb)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare
  v_profile public.profiles;
  v_owner uuid;
  v_item jsonb;
  v_line public.stock_daily_statement_items;
  v_remaining numeric;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;
  select created_by into v_owner from public.stock_daily_statements
  where id=p_statement_id and branch_id=v_profile.branch_id;
  if v_owner is null then raise exception 'بيان البضاعة غير موجود'; end if;
  if v_owner<>v_profile.id then raise exception 'يمكنك استلام الأصناف في بياناتك أنت فقط'; end if;
  if not public.has_item_permission('warehouse','receipts','create',v_profile.id) then
    raise exception 'ليس لديك صلاحية تسجيل استلام البضاعة';
  end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    select i.* into v_line from public.stock_daily_statement_items i
    join public.stock_daily_statements s on s.id=i.statement_id
    where i.id=(v_item->>'item_id')::uuid and s.id=p_statement_id
      and s.branch_id=v_profile.branch_id and s.created_by=v_profile.id
    for update of i;
    if not found then raise exception 'الصنف غير موجود في هذا البيان'; end if;
    v_remaining:=v_line.requested_quantity-v_line.received_quantity;
    if (v_item->>'quantity')::numeric<=0 or (v_item->>'quantity')::numeric>v_remaining then
      raise exception 'الكمية الواصلة أكبر من الكمية المتبقية للصنف: %',v_line.item_name;
    end if;
    update public.stock_daily_statement_items
    set received_quantity=received_quantity+(v_item->>'quantity')::numeric,
        received_notes=coalesce(nullif(trim(v_item->>'notes'),''),received_notes)
    where id=v_line.id;
  end loop;
  update public.stock_daily_statements s set status=case
    when not exists(select 1 from public.stock_daily_statement_items i where i.statement_id=s.id and i.received_quantity<i.requested_quantity) then 'received'
    when exists(select 1 from public.stock_daily_statement_items i where i.statement_id=s.id and i.received_quantity>0) then 'partially_received'
    else 'open' end
  where s.id=p_statement_id and s.created_by=v_profile.id;
  return jsonb_build_object('id',p_statement_id,'status','updated');
end $$;

create or replace function public.edit_daily_stock_statement_item(
  p_item_id uuid,p_item_name text,p_unit text,p_requested_quantity numeric,
  p_requested_notes text default null,p_received_quantity numeric default null,p_received_notes text default null
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare
  v_profile public.profiles;
  v_line public.stock_daily_statement_items;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;
  select i.* into v_line from public.stock_daily_statement_items i
  join public.stock_daily_statements s on s.id=i.statement_id
  where i.id=p_item_id and s.branch_id=v_profile.branch_id and s.created_by=v_profile.id
  for update of i;
  if not found then raise exception 'لا يمكنك تعديل إلا أصناف بياناتك'; end if;
  if not public.has_item_permission('warehouse','requests','edit',v_profile.id) then raise exception 'ليس لديك صلاحية تعديل طلبات البضاعة'; end if;
  if coalesce(trim(p_item_name),'')='' or coalesce(p_requested_quantity,0)<=0 then
    raise exception 'اسم الصنف والكمية المطلوبة إلزاميان';
  end if;
  if coalesce(p_received_quantity,v_line.received_quantity)<0 or coalesce(p_received_quantity,v_line.received_quantity)>p_requested_quantity then
    raise exception 'الكمية الواصلة لا يمكن أن تتجاوز الكمية المطلوبة';
  end if;
  update public.stock_daily_statement_items
  set item_name=trim(p_item_name),unit=coalesce(nullif(trim(p_unit),''),'حبة'),
      requested_quantity=p_requested_quantity,requested_notes=nullif(trim(p_requested_notes),''),
      received_quantity=coalesce(p_received_quantity,received_quantity),
      received_notes=nullif(trim(p_received_notes),'')
  where id=p_item_id;
  update public.stock_daily_statements s set status=case
    when not exists(select 1 from public.stock_daily_statement_items i where i.statement_id=s.id and i.received_quantity<i.requested_quantity) then 'received'
    when exists(select 1 from public.stock_daily_statement_items i where i.statement_id=s.id and i.received_quantity>0) then 'partially_received'
    else 'open' end
  where s.id=v_line.statement_id and s.created_by=v_profile.id;
  return jsonb_build_object('id',p_item_id,'success',true);
end $$;

create or replace function public.delete_daily_stock_statement_item(p_item_id uuid)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare
  v_profile public.profiles;
  v_statement_id uuid;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;
  select i.statement_id into v_statement_id
  from public.stock_daily_statement_items i
  join public.stock_daily_statements s on s.id=i.statement_id
  where i.id=p_item_id and s.branch_id=v_profile.branch_id and s.created_by=v_profile.id
  for update of i;
  if not found then raise exception 'لا يمكنك حذف إلا أصناف بياناتك'; end if;
  if not public.has_item_permission('warehouse','requests','delete',v_profile.id) then raise exception 'ليس لديك صلاحية حذف طلبات البضاعة'; end if;
  delete from public.stock_daily_statement_items where id=p_item_id;
  if not exists(select 1 from public.stock_daily_statement_items where statement_id=v_statement_id) then
    delete from public.stock_daily_statements where id=v_statement_id and created_by=v_profile.id;
  else
    update public.stock_daily_statements s set status=case
      when not exists(select 1 from public.stock_daily_statement_items i where i.statement_id=s.id and i.received_quantity<i.requested_quantity) then 'received'
      when exists(select 1 from public.stock_daily_statement_items i where i.statement_id=s.id and i.received_quantity>0) then 'partially_received'
      else 'open' end
    where s.id=v_statement_id and s.created_by=v_profile.id;
  end if;
  return jsonb_build_object('id',p_item_id,'deleted',true);
end $$;

create or replace function public.edit_daily_stock_receipt_item(
  p_item_id uuid,p_item_name text,p_unit text,p_quantity numeric,p_notes text default null
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;
  if coalesce(trim(p_item_name),'')='' or coalesce(p_quantity,0)<=0 then
    raise exception 'اسم الصنف والكمية إلزاميان';
  end if;
  update public.stock_daily_receipt_items i
  set item_name=trim(p_item_name),unit=coalesce(nullif(trim(p_unit),''),'حبة'),
      quantity=p_quantity,notes=nullif(trim(p_notes),'')
  from public.stock_daily_receipts r
  where i.id=p_item_id and r.id=i.receipt_id and r.branch_id=v_profile.branch_id
    and r.created_by=v_profile.id;
  if not found then raise exception 'لا يمكنك تعديل إلا بيانات البضاعة الواصلة الخاصة بك'; end if;
  if not public.has_item_permission('warehouse','receipts','edit',v_profile.id) then raise exception 'ليس لديك صلاحية تعديل بيانات البضاعة الواصلة'; end if;
  return jsonb_build_object('id',p_item_id,'success',true);
end $$;

create or replace function public.delete_daily_stock_receipt_item(p_item_id uuid)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare
  v_profile public.profiles;
  v_receipt_id uuid;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;
  select i.receipt_id into v_receipt_id
  from public.stock_daily_receipt_items i
  join public.stock_daily_receipts r on r.id=i.receipt_id
  where i.id=p_item_id and r.branch_id=v_profile.branch_id and r.created_by=v_profile.id
  for update of i;
  if not found then raise exception 'لا يمكنك حذف إلا بيانات البضاعة الواصلة الخاصة بك'; end if;
  if not public.has_item_permission('warehouse','receipts','delete',v_profile.id) then raise exception 'ليس لديك صلاحية حذف بيانات البضاعة الواصلة'; end if;
  delete from public.stock_daily_receipt_items where id=p_item_id;
  if not exists(select 1 from public.stock_daily_receipt_items where receipt_id=v_receipt_id) then
    delete from public.stock_daily_receipts where id=v_receipt_id and created_by=v_profile.id;
  end if;
  return jsonb_build_object('id',p_item_id,'deleted',true);
end $$;

-- All active branch users can mark any requested item as purchased.
create or replace function public.set_stock_daily_item_purchased(p_item_id uuid,p_purchased boolean)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare
  v_profile public.profiles;
  v_item public.stock_daily_statement_items;
begin
  select * into v_profile from public.profiles
  where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;
  select i.* into v_item
  from public.stock_daily_statement_items i
  join public.stock_daily_statements s on s.id=i.statement_id
  where i.id=p_item_id and s.branch_id=v_profile.branch_id
  for update of i;
  if not found then raise exception 'الصنف غير موجود'; end if;
  update public.stock_daily_statement_items
  set purchased=coalesce(p_purchased,false),
      purchased_at=case when coalesce(p_purchased,false) then now() else null end,
      purchased_by=case when coalesce(p_purchased,false) then v_profile.id else null end
  where id=p_item_id;
  return jsonb_build_object('id',p_item_id,'purchased',coalesce(p_purchased,false));
end $$;

-- The client uses this narrow RPC instead of a direct UPDATE on invoices.
create or replace function public.set_purchase_invoice_receipt_path(p_invoice_id uuid,p_path text)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare
  v_profile public.profiles;
  v_invoice public.invoices;
begin
  select * into v_profile from public.profiles
  where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;
  select * into v_invoice from public.invoices
  where id=p_invoice_id and branch_id=v_profile.branch_id and invoice_type='purchase'
  for update;
  if not found then raise exception 'فاتورة الشراء غير موجودة'; end if;
  if not public.has_item_permission('documents','purchase_invoices','edit',v_invoice.created_by) then
    raise exception 'ليس لديك صلاحية تحديث صورة فاتورة الشراء';
  end if;
  if coalesce(trim(p_path),'')='' or p_path not like v_profile.branch_id::text||'/'||p_invoice_id::text||'/%' then
    raise exception 'مسار صورة الفاتورة غير صحيح';
  end if;
  update public.invoices set purchase_receipt_path=p_path,updated_at=now()
  where id=p_invoice_id;
  return jsonb_build_object('id',p_invoice_id,'purchase_receipt_path',p_path);
end $$;
grant execute on function public.set_purchase_invoice_receipt_path(uuid,text) to authenticated;

-- Store the monetary value of each violation.
alter table public.violations
  add column if not exists fine_amount numeric(12,2) not null default 0;
alter table public.violations
  drop constraint if exists violations_fine_amount_nonnegative;
alter table public.violations
  add constraint violations_fine_amount_nonnegative check (fine_amount >= 0);

notify pgrst, 'reload schema';
