-- Receipt numbering, editable draft lines, branch receipt details and immutable printed invoices.
alter table public.invoices
  add column if not exists invoice_sequence integer,
  add column if not exists daily_order_number text;
alter table public.invoice_items
  add column if not exists notes text;

create table if not exists public.branch_receipt_settings (
  branch_id uuid primary key references public.branches(id) on delete cascade,
  restaurant_name text not null default 'الرومانسية',
  restaurant_phone text,
  restaurant_address text,
  paper_width text not null default '80mm' check (paper_width in ('58mm','80mm')),
  updated_at timestamptz not null default now()
);
alter table public.branch_receipt_settings enable row level security;
drop policy if exists "read receipt settings in own branch" on public.branch_receipt_settings;
create policy "read receipt settings in own branch" on public.branch_receipt_settings
for select to authenticated using (branch_id=(select branch_id from public.my_profile()));
grant select on public.branch_receipt_settings to authenticated;

create or replace function public.save_branch_receipt_settings(
  p_restaurant_name text,
  p_restaurant_phone text,
  p_restaurant_address text,
  p_paper_width text default '80mm'
) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  if v_profile.role not in ('owner','manager') then raise exception 'ليس لديك صلاحية تعديل بيانات الفاتورة'; end if;
  if coalesce(trim(p_restaurant_name),'')='' then raise exception 'اسم المطعم مطلوب'; end if;
  if p_paper_width not in ('58mm','80mm') then raise exception 'عرض الورق غير صحيح'; end if;
  insert into public.branch_receipt_settings(branch_id,restaurant_name,restaurant_phone,restaurant_address,paper_width)
  values(v_profile.branch_id,trim(p_restaurant_name),nullif(trim(p_restaurant_phone),''),nullif(trim(p_restaurant_address),''),p_paper_width)
  on conflict(branch_id) do update set restaurant_name=excluded.restaurant_name,
    restaurant_phone=excluded.restaurant_phone,restaurant_address=excluded.restaurant_address,
    paper_width=excluded.paper_width,updated_at=now();
  return jsonb_build_object('success',true);
end $$;
grant execute on function public.save_branch_receipt_settings(text,text,text,text) to authenticated;

create or replace function public.guard_printed_invoice()
returns trigger language plpgsql set search_path=public
as $$
begin
  if tg_op='DELETE' then
    if old.status='printed' then raise exception 'الفاتورة المطبوعة نهائية ولا يمكن حذفها'; end if;
    return old;
  end if;
  if old.status='printed' then raise exception 'الفاتورة المطبوعة نهائية ولا يمكن تعديلها'; end if;
  return new;
end $$;
drop trigger if exists invoices_immutable_after_print on public.invoices;
create trigger invoices_immutable_after_print before update or delete on public.invoices
for each row execute function public.guard_printed_invoice();

create or replace function public.guard_printed_invoice_item()
returns trigger language plpgsql set search_path=public
as $$
declare v_invoice_id uuid; v_status text;
begin
  v_invoice_id:=case when tg_op='DELETE' then old.invoice_id else new.invoice_id end;
  select status into v_status from public.invoices where id=v_invoice_id;
  if v_status='printed' then raise exception 'أصناف الفاتورة المطبوعة لا يمكن تعديلها أو حذفها'; end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists invoice_items_immutable_after_print on public.invoice_items;
create trigger invoice_items_immutable_after_print before insert or update or delete on public.invoice_items
for each row execute function public.guard_printed_invoice_item();

create or replace function public.assign_daily_invoice_numbers()
returns trigger language plpgsql security definer set search_path=public
as $$
declare v_next integer; v_date date;
begin
  v_date:=coalesce(new.issue_date,current_date);
  perform pg_advisory_xact_lock(hashtext(new.branch_id::text),hashtext(v_date::text));
  select coalesce(max(invoice_sequence),0)+1 into v_next
  from public.invoices
  where branch_id=new.branch_id and issue_date=v_date;
  new.invoice_sequence:=v_next;
  new.daily_order_number:='ORD-'||to_char(v_date,'YYYYMMDD')||'-'||lpad(v_next::text,4,'0');
  new.invoice_number:=(case new.invoice_type when 'delivery' then 'DEL-' when 'nutrition' then 'NUT-' when 'purchase' then 'PUR-' else 'INV-' end)
    ||to_char(v_date,'YYYYMMDD')||'-'||lpad(v_next::text,4,'0');
  return new;
end $$;
drop trigger if exists invoices_daily_numbering on public.invoices;
create trigger invoices_daily_numbering before insert on public.invoices
for each row execute function public.assign_daily_invoice_numbers();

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
  if v_invoice.status<>'draft' then raise exception 'لا يمكن تعديل الفاتورة بعد اعتماد طباعتها'; end if;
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
declare v_profile public.profiles; v_id uuid; v_number text; v_sequence integer; v_order text;
  v_total numeric(12,2); v_item jsonb;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found then raise exception 'الحساب غير مفعل أو لا يوجد ملف وظيفي'; end if;
  if v_profile.branch_id is null then raise exception 'اربط حسابك بفرع أولاً'; end if;
  if p_invoice_type not in ('delivery','nutrition') then raise exception 'نوع الفاتورة غير صحيح'; end if;
  if p_invoice_type='delivery' and (coalesce(trim(p_phone),'')='' or coalesce(trim(p_address),'')='') then
    raise exception 'رقم الهاتف والعنوان إجباريان'; end if;
  if p_invoice_type='nutrition' and (coalesce(trim(p_customer_name),'')='' or p_meal not in ('breakfast','lunch','dinner')) then
    raise exception 'اسم العامل ونوع الوجبة مطلوبان'; end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'أضف صنفاً واحداً على الأقل'; end if;
  select coalesce(sum((x->>'quantity')::numeric*coalesce((x->>'unit_price')::numeric,0)),0)
  into v_total from jsonb_array_elements(p_items) x;
  if v_total<=0 then raise exception 'قيمة الفاتورة يجب أن تكون أكبر من صفر'; end if;
  insert into public.invoices(branch_id,department_id,cash_box_id,created_by,invoice_type,status,customer_name,total,
    issue_date,payment_method,delivery_phone,delivery_address,delivery_map_url,nutrition_employee,nutrition_meal)
  values(v_profile.branch_id,v_profile.department_id,v_profile.cash_box_id,v_profile.id,p_invoice_type,'draft',
    nullif(trim(p_customer_name),''),v_total,timezone('Asia/Aden',now())::date,'cash',nullif(trim(p_phone),''),nullif(trim(p_address),''),
    nullif(trim(p_map_url),''),case when p_invoice_type='nutrition' then nullif(trim(p_customer_name),'') end,p_meal)
  returning id,invoice_number,invoice_sequence,daily_order_number into v_id,v_number,v_sequence,v_order;
  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(trim(v_item->>'item_name'),'')='' or coalesce((v_item->>'quantity')::numeric,0)<=0 then
      raise exception 'اسم الصنف والكمية الصحيحة مطلوبان'; end if;
    insert into public.invoice_items(invoice_id,item_name,quantity,unit,unit_price,notes)
    values(v_id,trim(v_item->>'item_name'),(v_item->>'quantity')::numeric,
      coalesce(nullif(trim(v_item->>'unit'),''),'حبة'),coalesce((v_item->>'unit_price')::numeric,0),nullif(trim(v_item->>'notes'),''));
  end loop;
  return jsonb_build_object('id',v_id,'invoice_number',v_number,'invoice_sequence',v_sequence,
    'daily_order_number',v_order,'total',v_total,'status','draft');
end $$;
grant execute on function public.create_operational_invoice(text,text,text,text,text,text,jsonb) to authenticated;

alter table public.stock_daily_statement_items
  add column if not exists requested_notes text,
  add column if not exists received_notes text;



-- Save notes on requested and received stock lines.
create or replace function public.add_daily_stock_request(
  p_category text,p_statement_date date,p_items jsonb
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_statement_id uuid; v_item jsonb; v_existing public.stock_daily_statement_items;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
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
end $$;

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
end $$;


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
end $$;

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
end $$;

grant execute on function public.edit_daily_stock_statement_item(uuid,text,text,numeric,text,numeric,text) to authenticated;
grant execute on function public.delete_daily_stock_statement_item(uuid) to authenticated;


-- Multi-line general-ledger vouchers.
create table if not exists public.financial_voucher_lines (
  id uuid primary key default gen_random_uuid(),
  voucher_id uuid not null references public.financial_vouchers(id) on delete cascade,
  line_number integer not null,
  party_name text not null,
  amount numeric(12,2) not null check (amount>0),
  description text not null,
  payment_method text not null default 'cash',
  created_at timestamptz not null default now(),
  unique(voucher_id,line_number)
);
alter table public.financial_voucher_lines enable row level security;
drop policy if exists "read voucher lines in own branch" on public.financial_voucher_lines;
create policy "read voucher lines in own branch" on public.financial_voucher_lines
for select to authenticated using (
  exists(select 1 from public.financial_vouchers v where v.id=voucher_id
    and v.branch_id=(select branch_id from public.my_profile()))
);
grant select on public.financial_voucher_lines to authenticated;

create or replace function public.create_multi_financial_voucher(
  p_voucher_type text,p_voucher_date date,p_payment_method text,p_lines jsonb
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_id uuid; v_number text; v_total numeric(12,2);
  v_line jsonb; v_count integer; v_first_party text; v_idx integer:=0;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  if p_voucher_type not in ('receipt','payment') then raise exception 'نوع السند غير صحيح'; end if;
  if jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines)=0 then raise exception 'أضف بنداً واحداً على الأقل'; end if;
  select count(*),coalesce(sum((x->>'amount')::numeric),0),min(x->>'party_name')
  into v_count,v_total,v_first_party from jsonb_array_elements(p_lines) x;
  if v_total<=0 then raise exception 'إجمالي السند يجب أن يكون أكبر من صفر'; end if;
  for v_line in select * from jsonb_array_elements(p_lines) loop
    if coalesce(trim(v_line->>'party_name'),'')='' or coalesce((v_line->>'amount')::numeric,0)<=0
      or coalesce(trim(v_line->>'description'),'')='' then raise exception 'كل بند يحتاج الطرف والمبلغ والبيان'; end if;
  end loop;
  v_number:=(case when p_voucher_type='receipt' then 'REC-' else 'PAY-' end)
    ||to_char(coalesce(p_voucher_date,timezone('Asia/Aden',now())::date),'YYMMDD')||'-'
    ||lpad(nextval('public.invoice_number_seq')::text,5,'0');
  insert into public.financial_vouchers(voucher_number,branch_id,voucher_type,voucher_date,cash_box_id,
    party_name,amount,payment_method,description,created_by)
  values(v_number,v_profile.branch_id,p_voucher_type,coalesce(p_voucher_date,timezone('Asia/Aden',now())::date),
    v_profile.cash_box_id,case when v_count=1 then v_first_party else 'سند متعدد' end,v_total,
    coalesce(p_payment_method,'cash'),case when v_count=1 then (p_lines->0->>'description') else 'سند متعدد البنود ('||v_count||')' end,v_profile.id)
  returning id into v_id;
  for v_line in select value from jsonb_array_elements(p_lines) with ordinality as t(value,ord) loop
    v_idx:=v_idx+1;
    insert into public.financial_voucher_lines(voucher_id,line_number,party_name,amount,description,payment_method)
    values(v_id,v_idx,trim(v_line->>'party_name'),(v_line->>'amount')::numeric,
      trim(v_line->>'description'),coalesce(nullif(trim(v_line->>'payment_method'),''),p_payment_method,'cash'));
  end loop;
  return jsonb_build_object('id',v_id,'voucher_number',v_number,'amount',v_total,'lines_count',v_count,'status','pending');
end $$;
grant execute on function public.create_multi_financial_voucher(text,date,text,jsonb) to authenticated;


-- Return the actual daily number assigned by the insert trigger for general-ledger invoices too.
create or replace function public.create_invoice_with_items(
  p_invoice_type text,p_customer_name text,p_issue_date date,p_payment_method text,p_notes text,p_items jsonb
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_invoice_id uuid; v_number text; v_sequence integer; v_order text;
  v_total numeric(12,2); v_item jsonb;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found then raise exception 'الحساب غير مفعل أو لا يوجد ملف وظيفي'; end if;
  if v_profile.branch_id is null then raise exception 'يجب ربط المستخدم بفرع قبل إنشاء الفاتورة'; end if;
  if p_invoice_type not in ('delivery','nutrition','purchase') then raise exception 'نوع الفاتورة غير صحيح'; end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'أضف صنفاً واحداً على الأقل'; end if;
  select coalesce(sum((x->>'quantity')::numeric*(x->>'unit_price')::numeric),0)
    into v_total from jsonb_array_elements(p_items) x;
  if v_total<=0 then raise exception 'إجمالي الفاتورة يجب أن يكون أكبر من صفر'; end if;
  insert into public.invoices(branch_id,department_id,cash_box_id,created_by,invoice_type,status,customer_name,
    notes,total,issue_date,payment_method)
  values(v_profile.branch_id,v_profile.department_id,v_profile.cash_box_id,v_profile.id,p_invoice_type,'pending',
    nullif(trim(p_customer_name),''),nullif(trim(p_notes),''),v_total,
    coalesce(p_issue_date,timezone('Asia/Aden',now())::date),coalesce(p_payment_method,'cash'))
  returning id,invoice_number,invoice_sequence,daily_order_number into v_invoice_id,v_number,v_sequence,v_order;
  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(trim(v_item->>'item_name'),'')='' or coalesce((v_item->>'quantity')::numeric,0)<=0
      or coalesce((v_item->>'unit_price')::numeric,-1)<0 then raise exception 'بيانات الصنف أو السعر غير صحيحة'; end if;
    insert into public.invoice_items(invoice_id,item_name,quantity,unit,unit_price,notes)
    values(v_invoice_id,trim(v_item->>'item_name'),(v_item->>'quantity')::numeric,
      nullif(trim(v_item->>'unit'),''),(v_item->>'unit_price')::numeric,nullif(trim(v_item->>'notes'),''));
  end loop;
  return jsonb_build_object('id',v_invoice_id,'invoice_number',v_number,'invoice_sequence',v_sequence,
    'daily_order_number',v_order,'total',v_total);
end $$;
grant execute on function public.create_invoice_with_items(text,text,date,text,text,jsonb) to authenticated;


-- Independent received-stock statements, organized by the same three inventory categories.
create table if not exists public.stock_daily_receipts (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  receipt_date date not null default (timezone('Asia/Aden',now())::date),
  category text not null check(category in ('vegetables','fruits','dry_goods')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique(branch_id,receipt_date,category)
);
create table if not exists public.stock_daily_receipt_items (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.stock_daily_receipts(id) on delete cascade,
  inventory_item_id uuid references public.inventory_items(id),
  item_name text not null,
  unit text not null default 'حبة',
  quantity numeric(12,3) not null check(quantity>0),
  notes text,
  created_at timestamptz not null default now(),
  unique(receipt_id,item_name)
);
alter table public.stock_daily_receipts enable row level security;
alter table public.stock_daily_receipt_items enable row level security;
drop policy if exists "read daily stock receipts in own branch" on public.stock_daily_receipts;
create policy "read daily stock receipts in own branch" on public.stock_daily_receipts
for select to authenticated using(branch_id=(select branch_id from public.my_profile()));
drop policy if exists "read daily stock receipt items in own branch" on public.stock_daily_receipt_items;
create policy "read daily stock receipt items in own branch" on public.stock_daily_receipt_items
for select to authenticated using(exists(
  select 1 from public.stock_daily_receipts r where r.id=receipt_id
  and r.branch_id=(select branch_id from public.my_profile())
));
grant select on public.stock_daily_receipts,public.stock_daily_receipt_items to authenticated;

create or replace function public.add_daily_stock_receipt(
  p_category text,p_receipt_date date,p_items jsonb
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_receipt_id uuid; v_item jsonb; v_existing public.stock_daily_receipt_items;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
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
end $$;

create or replace function public.edit_daily_stock_receipt_item(
  p_item_id uuid,p_item_name text,p_unit text,p_quantity numeric,p_notes text default null
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  if coalesce(trim(p_item_name),'')='' or coalesce(p_quantity,0)<=0 then raise exception 'اسم الصنف والكمية إلزاميان'; end if;
  update public.stock_daily_receipt_items i set item_name=trim(p_item_name),unit=coalesce(nullif(trim(p_unit),''),'حبة'),
    quantity=p_quantity,notes=nullif(trim(p_notes),'')
  from public.stock_daily_receipts r
  where i.id=p_item_id and r.id=i.receipt_id and r.branch_id=v_profile.branch_id;
  if not found then raise exception 'الصنف غير موجود في بيان البضاعة الواصلة'; end if;
  return jsonb_build_object('id',p_item_id,'success',true);
end $$;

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
  delete from public.stock_daily_receipt_items where id=p_item_id;
  if not exists(select 1 from public.stock_daily_receipt_items where receipt_id=v_receipt_id) then
    delete from public.stock_daily_receipts where id=v_receipt_id;
  end if;
  return jsonb_build_object('id',p_item_id,'deleted',true);
end $$;
grant execute on function public.add_daily_stock_receipt(text,date,jsonb) to authenticated;
grant execute on function public.edit_daily_stock_receipt_item(uuid,text,text,numeric,text) to authenticated;
grant execute on function public.delete_daily_stock_receipt_item(uuid) to authenticated;
