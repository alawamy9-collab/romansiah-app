-- Operational workflows: delivery, nutrition and daily stock statements
-- Run after 202612240002_documents_vouchers.sql.

alter table public.invoices
  add column if not exists delivery_phone text,
  add column if not exists delivery_address text,
  add column if not exists delivery_map_url text,
  add column if not exists nutrition_employee text,
  add column if not exists nutrition_meal text;

alter table public.invoices drop constraint if exists invoices_status_check;
alter table public.invoices add constraint invoices_status_check
  check (status in ('draft','pending','approved','completed','cancelled','printed'));

create index if not exists invoices_branch_type_status_date_idx
  on public.invoices(branch_id, invoice_type, status, created_at desc);

drop policy if exists "read inventory items in own branch" on public.inventory_items;
create policy "read inventory items in own branch"
on public.inventory_items for select to authenticated
using (branch_id = (select branch_id from public.my_profile()));
grant select on public.inventory_items to authenticated;

create table if not exists public.stock_daily_statements (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  statement_date date not null default current_date,
  category text not null check (category in ('vegetables','fruits','dry_goods')),
  status text not null default 'open' check (status in ('open','partially_received','received')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique(branch_id, statement_date, category)
);

create table if not exists public.stock_daily_statement_items (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null references public.stock_daily_statements(id) on delete cascade,
  inventory_item_id uuid references public.inventory_items(id),
  item_name text not null,
  unit text not null default 'حبة',
  requested_quantity numeric(12,3) not null check (requested_quantity > 0),
  received_quantity numeric(12,3) not null default 0 check (received_quantity >= 0 and received_quantity <= requested_quantity),
  created_at timestamptz not null default now(),
  unique(statement_id, item_name)
);

alter table public.stock_daily_statements enable row level security;
alter table public.stock_daily_statement_items enable row level security;

drop policy if exists "read daily stock statements in own branch" on public.stock_daily_statements;
create policy "read daily stock statements in own branch"
on public.stock_daily_statements for select to authenticated
using (branch_id = (select branch_id from public.my_profile()));

drop policy if exists "read daily stock statement items in own branch" on public.stock_daily_statement_items;
create policy "read daily stock statement items in own branch"
on public.stock_daily_statement_items for select to authenticated
using (exists (
  select 1 from public.stock_daily_statements s
  where s.id = statement_id and s.branch_id = (select branch_id from public.my_profile())
));
grant select on public.stock_daily_statements, public.stock_daily_statement_items to authenticated;

create or replace function public.create_operational_invoice(
  p_invoice_type text,
  p_customer_name text,
  p_phone text,
  p_address text,
  p_map_url text,
  p_meal text,
  p_items jsonb
) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare
  v_profile public.profiles;
  v_id uuid;
  v_number text;
  v_total numeric(12,2);
  v_item jsonb;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found then raise exception 'الحساب غير مفعل أو لا يوجد ملف وظيفي'; end if;
  if v_profile.branch_id is null then raise exception 'اربط حسابك بفرع أولاً'; end if;
  if p_invoice_type not in ('delivery','nutrition') then raise exception 'نوع الفاتورة غير صحيح'; end if;
  if p_invoice_type='delivery' and (coalesce(trim(p_phone),'')='' or coalesce(trim(p_address),'')='') then
    raise exception 'رقم الهاتف والعنوان إجباريان';
  end if;
  if p_invoice_type='nutrition' and (coalesce(trim(p_customer_name),'')='' or p_meal not in ('breakfast','lunch','dinner')) then
    raise exception 'اسم العامل ونوع الوجبة مطلوبان';
  end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'أضف صنفاً واحداً على الأقل'; end if;
  select coalesce(sum((x->>'quantity')::numeric * coalesce((x->>'unit_price')::numeric,0)),0)
    into v_total from jsonb_array_elements(p_items) x;
  if v_total<0 then raise exception 'قيمة الفاتورة غير صحيحة'; end if;
  v_number := (case when p_invoice_type='delivery' then 'DEL-' else 'NUT-' end)
    ||to_char(current_date,'YYMMDD')||'-'||lpad(nextval('public.invoice_number_seq')::text,5,'0');
  insert into public.invoices(branch_id,department_id,cash_box_id,created_by,invoice_type,status,
    customer_name,notes,total,invoice_number,issue_date,payment_method,delivery_phone,delivery_address,
    delivery_map_url,nutrition_employee,nutrition_meal)
  values(v_profile.branch_id,v_profile.department_id,v_profile.cash_box_id,v_profile.id,p_invoice_type,'draft',
    nullif(trim(p_customer_name),''),null,v_total,v_number,current_date,'cash',
    nullif(trim(p_phone),''),nullif(trim(p_address),''),nullif(trim(p_map_url),''),
    case when p_invoice_type='nutrition' then nullif(trim(p_customer_name),'') end,p_meal)
  returning id into v_id;
  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(trim(v_item->>'item_name'),'')='' or coalesce((v_item->>'quantity')::numeric,0)<=0 then
      raise exception 'اسم الصنف والكمية الصحيحة مطلوبان';
    end if;
    insert into public.invoice_items(invoice_id,item_name,quantity,unit,unit_price)
    values(v_id,trim(v_item->>'item_name'),(v_item->>'quantity')::numeric,
      coalesce(nullif(trim(v_item->>'unit'),''),'حبة'),coalesce((v_item->>'unit_price')::numeric,0));
  end loop;
  return jsonb_build_object('id',v_id,'invoice_number',v_number,'total',v_total,'status','draft');
end;
$$;

create or replace function public.mark_operational_invoice_printed(p_invoice_id uuid)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_invoice public.invoices;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  select * into v_invoice from public.invoices
    where id=p_invoice_id and branch_id=v_profile.branch_id and created_by=v_profile.id
      and invoice_type in ('delivery','nutrition') for update;
  if not found then raise exception 'الفاتورة غير موجودة أو لا تملك صلاحية اعتمادها'; end if;
  if v_invoice.status<>'draft' then raise exception 'حالة الفاتورة لا تسمح بالاعتماد'; end if;
  update public.invoices set status='printed',updated_at=now() where id=p_invoice_id;
  insert into public.activity_logs(branch_id,user_id,action,entity_type,entity_id,details)
  values(v_profile.branch_id,v_profile.id,'invoice_printed','invoice',p_invoice_id,
    jsonb_build_object('invoice_number',v_invoice.invoice_number));
  return jsonb_build_object('id',p_invoice_id,'status','printed');
end;
$$;

create or replace function public.add_daily_stock_request(
  p_category text,
  p_statement_date date,
  p_items jsonb
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_statement_id uuid; v_item jsonb; v_existing public.stock_daily_statement_items;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  if p_category not in ('vegetables','fruits','dry_goods') then raise exception 'قسم البضاعة غير صحيح'; end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'أضف صنفاً واحداً على الأقل'; end if;
  insert into public.stock_daily_statements(branch_id,statement_date,category,created_by)
  values(v_profile.branch_id,coalesce(p_statement_date,current_date),p_category,v_profile.id)
  on conflict(branch_id,statement_date,category) do update set status='open'
  returning id into v_statement_id;
  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(trim(v_item->>'item_name'),'')='' or coalesce((v_item->>'quantity')::numeric,0)<=0 then
      raise exception 'اسم الصنف والكمية الصحيحة مطلوبان';
    end if;
    select * into v_existing from public.stock_daily_statement_items
      where statement_id=v_statement_id and item_name=trim(v_item->>'item_name') for update;
    if found then
      update public.stock_daily_statement_items
      set requested_quantity=requested_quantity+(v_item->>'quantity')::numeric
      where id=v_existing.id;
    else
      insert into public.stock_daily_statement_items(statement_id,inventory_item_id,item_name,unit,requested_quantity)
      values(v_statement_id,nullif(v_item->>'inventory_item_id','')::uuid,trim(v_item->>'item_name'),
        coalesce(nullif(trim(v_item->>'unit'),''),'حبة'),(v_item->>'quantity')::numeric);
    end if;
  end loop;
  return jsonb_build_object('id',v_statement_id,'status','open');
end;
$$;

create or replace function public.receive_daily_stock_items(
  p_statement_id uuid,
  p_items jsonb
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_item jsonb; v_line public.stock_daily_statement_items; v_remaining numeric;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  if not exists(select 1 from public.stock_daily_statements where id=p_statement_id and branch_id=v_profile.branch_id) then
    raise exception 'بيان البضاعة غير موجود';
  end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    select i.* into v_line from public.stock_daily_statement_items i
    join public.stock_daily_statements s on s.id=i.statement_id
    where i.id=(v_item->>'item_id')::uuid and s.id=p_statement_id and s.branch_id=v_profile.branch_id for update of i;
    if not found then raise exception 'الصنف غير موجود في هذا البيان'; end if;
    v_remaining:=v_line.requested_quantity-v_line.received_quantity;
    if (v_item->>'quantity')::numeric<=0 or (v_item->>'quantity')::numeric>v_remaining then
      raise exception 'الكمية الواصلة أكبر من الكمية المتبقية للصنف: %',v_line.item_name;
    end if;
    update public.stock_daily_statement_items
      set received_quantity=received_quantity+(v_item->>'quantity')::numeric where id=v_line.id;
  end loop;
  update public.stock_daily_statements s set status=case
    when not exists(select 1 from public.stock_daily_statement_items i where i.statement_id=s.id and i.received_quantity<i.requested_quantity) then 'received'
    when exists(select 1 from public.stock_daily_statement_items i where i.statement_id=s.id and i.received_quantity>0) then 'partially_received'
    else 'open' end
  where s.id=p_statement_id;
  return jsonb_build_object('id',p_statement_id,'status','updated');
end;
$$;

grant execute on function public.create_operational_invoice(text,text,text,text,text,text,jsonb) to authenticated;
grant execute on function public.mark_operational_invoice_printed(uuid) to authenticated;
grant execute on function public.add_daily_stock_request(text,date,jsonb) to authenticated;
grant execute on function public.receive_daily_stock_items(uuid,jsonb) to authenticated;
