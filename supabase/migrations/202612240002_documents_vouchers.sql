-- Documents and vouchers foundation for Romansiah
-- Run once in Supabase SQL Editor after the initial schema.

create sequence if not exists public.invoice_number_seq;

alter table public.invoices drop constraint if exists invoices_invoice_type_check;
alter table public.invoices add constraint invoices_invoice_type_check check (invoice_type in ('delivery','nutrition','purchase','other'));

alter table public.invoices
  add column if not exists invoice_number text,
  add column if not exists issue_date date not null default current_date,
  add column if not exists payment_method text not null default 'cash',
  add column if not exists reference_number text;

create unique index if not exists invoices_branch_number_uidx
  on public.invoices(branch_id, invoice_number)
  where invoice_number is not null;

create table if not exists public.financial_vouchers (
  id uuid primary key default gen_random_uuid(),
  voucher_number text not null,
  branch_id uuid not null references public.branches(id),
  voucher_type text not null check (voucher_type in ('receipt','payment')),
  voucher_date date not null default current_date,
  cash_box_id uuid references public.cash_boxes(id),
  party_name text not null,
  amount numeric(12,2) not null check (amount > 0),
  payment_method text not null default 'cash',
  reference_number text,
  description text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  created_by uuid not null references public.profiles(id),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique(branch_id, voucher_number)
);

create index if not exists financial_vouchers_branch_date_idx
  on public.financial_vouchers(branch_id, voucher_date desc);

alter table public.financial_vouchers enable row level security;

create or replace function public.my_profile()
returns public.profiles
language sql stable security definer
set search_path = public
as $$
  select p from public.profiles p
  where p.id = auth.uid() and p.is_active = true
  limit 1
$$;

create or replace function public.create_invoice_with_items(
  p_invoice_type text,
  p_customer_name text,
  p_issue_date date,
  p_payment_method text,
  p_notes text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_invoice_id uuid;
  v_number text;
  v_total numeric(12,2);
  v_item jsonb;
begin
  select * into v_profile from public.profiles
  where id = auth.uid() and is_active = true;
  if not found then raise exception 'الحساب غير مفعل أو لا يوجد ملف وظيفي'; end if;
  if v_profile.branch_id is null then raise exception 'يجب ربط المستخدم بفرع قبل إنشاء الفاتورة'; end if;
  if p_invoice_type not in ('delivery','nutrition','purchase') then raise exception 'نوع الفاتورة غير صحيح'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'أضف صنفاً واحداً على الأقل';
  end if;

  select coalesce(sum((x->>'quantity')::numeric * (x->>'unit_price')::numeric),0)
    into v_total from jsonb_array_elements(p_items) x;
  if v_total <= 0 then raise exception 'إجمالي الفاتورة يجب أن يكون أكبر من صفر'; end if;

  v_number := case when p_invoice_type='delivery' then 'DEL-' when p_invoice_type='nutrition' then 'NUT-' else 'PUR-' end
    || to_char(current_date,'YYMMDD') || '-' || lpad(nextval('public.invoice_number_seq')::text,5,'0');

  insert into public.invoices
    (branch_id,department_id,cash_box_id,created_by,invoice_type,status,customer_name,notes,total,invoice_number,issue_date,payment_method)
  values
    (v_profile.branch_id,v_profile.department_id,v_profile.cash_box_id,v_profile.id,p_invoice_type,'pending',
     nullif(trim(p_customer_name),''),nullif(trim(p_notes),''),v_total,v_number,coalesce(p_issue_date,current_date),coalesce(p_payment_method,'cash'))
  returning id into v_invoice_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(trim(v_item->>'item_name'),'') = '' then raise exception 'اسم الصنف مطلوب'; end if;
    if coalesce((v_item->>'quantity')::numeric,0) <= 0 then raise exception 'الكمية يجب أن تكون أكبر من صفر'; end if;
    if coalesce((v_item->>'unit_price')::numeric,-1) < 0 then raise exception 'السعر غير صحيح'; end if;
    insert into public.invoice_items(invoice_id,item_name,quantity,unit,unit_price)
    values(v_invoice_id,trim(v_item->>'item_name'),(v_item->>'quantity')::numeric,
      nullif(trim(v_item->>'unit'),''),(v_item->>'unit_price')::numeric);
  end loop;

  return jsonb_build_object('id',v_invoice_id,'invoice_number',v_number,'total',v_total);
end;
$$;

create or replace function public.create_financial_voucher(
  p_voucher_type text,
  p_party_name text,
  p_amount numeric,
  p_description text,
  p_voucher_date date default current_date,
  p_payment_method text default 'cash',
  p_reference_number text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_id uuid;
  v_number text;
begin
  select * into v_profile from public.profiles
  where id = auth.uid() and is_active = true;
  if not found then raise exception 'الحساب غير مفعل أو لا يوجد ملف وظيفي'; end if;
  if v_profile.branch_id is null then raise exception 'يجب ربط المستخدم بفرع قبل إنشاء السند'; end if;
  if p_voucher_type not in ('receipt','payment') then raise exception 'نوع السند غير صحيح'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
  if coalesce(trim(p_party_name),'') = '' or coalesce(trim(p_description),'') = '' then
    raise exception 'اسم الطرف والبيان مطلوبان';
  end if;

  v_number := case when p_voucher_type='receipt' then 'REC-' else 'PAY-' end
    || to_char(coalesce(p_voucher_date,current_date),'YYMMDD') || '-'
    || lpad(nextval('public.invoice_number_seq')::text,5,'0');

  insert into public.financial_vouchers
    (voucher_number,branch_id,voucher_type,voucher_date,cash_box_id,party_name,amount,payment_method,reference_number,description,created_by)
  values
    (v_number,v_profile.branch_id,p_voucher_type,coalesce(p_voucher_date,current_date),v_profile.cash_box_id,
     trim(p_party_name),p_amount,coalesce(p_payment_method,'cash'),nullif(trim(p_reference_number),''),trim(p_description),v_profile.id)
  returning id into v_id;

  return jsonb_build_object('id',v_id,'voucher_number',v_number,'status','pending');
end;
$$;

grant execute on function public.create_invoice_with_items(text,text,date,text,text,jsonb) to authenticated;
grant execute on function public.create_financial_voucher(text,text,numeric,text,date,text,text) to authenticated;
grant select on public.financial_vouchers to authenticated;

drop policy if exists "read financial vouchers in own branch" on public.financial_vouchers;
create policy "read financial vouchers in own branch"
on public.financial_vouchers for select to authenticated
using (branch_id = (select branch_id from public.my_profile()));

-- Read access is limited to the signed-in user's active branch.
drop policy if exists "read invoices in own branch" on public.invoices;
create policy "read invoices in own branch" on public.invoices
for select to authenticated using (branch_id = (select branch_id from public.my_profile()));

drop policy if exists "read invoice items in own branch" on public.invoice_items;
create policy "read invoice items in own branch" on public.invoice_items
for select to authenticated using (
  exists (select 1 from public.invoices i
    where i.id = invoice_id and i.branch_id = (select branch_id from public.my_profile()))
);

grant select on public.invoices, public.invoice_items to authenticated;
