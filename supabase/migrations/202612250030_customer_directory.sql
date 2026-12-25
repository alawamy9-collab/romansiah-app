-- Customer directory for each restaurant branch.
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  customer_name text not null,
  phone text,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists customers_branch_phone_unique
  on public.customers(branch_id, phone) where phone is not null and phone <> '';
create index if not exists customers_branch_name_idx on public.customers(branch_id, customer_name);
alter table public.customers enable row level security;
drop policy if exists "branch users read customers" on public.customers;
create policy "branch users read customers" on public.customers
for select to authenticated using(branch_id=(select branch_id from public.my_profile()));
drop policy if exists "branch managers manage customers" on public.customers;
create policy "branch managers manage customers" on public.customers
for all to authenticated
using(branch_id=(select branch_id from public.my_profile())
  and exists(select 1 from public.my_profile() p where p.role in ('owner','manager')))
with check(branch_id=(select branch_id from public.my_profile())
  and exists(select 1 from public.my_profile() p where p.role in ('owner','manager')));
grant select,insert,update,delete on public.customers to authenticated;

-- Seed the directory from existing delivery invoices without changing invoices.
insert into public.customers(branch_id,customer_name,phone,address)
select distinct on (branch_id,delivery_phone)
  branch_id,coalesce(nullif(trim(customer_name),''),'عميل بدون اسم'),
  nullif(trim(delivery_phone),''),nullif(trim(delivery_address),'')
from public.invoices
where invoice_type='delivery' and nullif(trim(delivery_phone),'') is not null
order by branch_id,delivery_phone,created_at desc
on conflict (branch_id,phone) where phone is not null and phone <> ''
do update set customer_name=excluded.customer_name,address=excluded.address,updated_at=now();

insert into public.customers(branch_id,customer_name,phone,address)
select distinct on (branch_id,customer_name)
  branch_id,trim(customer_name),null,nullif(trim(delivery_address),'')
from public.invoices
where invoice_type='delivery' and nullif(trim(customer_name),'') is not null
  and nullif(trim(delivery_phone),'') is null
order by branch_id,customer_name,created_at desc;

create or replace function public.sync_delivery_customer_directory()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
  if new.invoice_type='delivery' and nullif(trim(new.delivery_phone),'') is not null then
    insert into public.customers(branch_id,customer_name,phone,address)
    values(new.branch_id,coalesce(nullif(trim(new.customer_name),''),'عميل بدون اسم'),
      nullif(trim(new.delivery_phone),''),nullif(trim(new.delivery_address),''))
    on conflict (branch_id,phone) where phone is not null and phone <> ''
    do update set customer_name=excluded.customer_name,address=excluded.address,updated_at=now();
  elsif new.invoice_type='delivery' and nullif(trim(new.customer_name),'') is not null then
    insert into public.customers(branch_id,customer_name,address)
    select new.branch_id,trim(new.customer_name),nullif(trim(new.delivery_address),'')
    where not exists(select 1 from public.customers c where c.branch_id=new.branch_id
      and c.phone is null and lower(c.customer_name)=lower(trim(new.customer_name)));
  end if;
  return new;
end $$;
drop trigger if exists sync_delivery_customer_directory_trigger on public.invoices;
create trigger sync_delivery_customer_directory_trigger
after insert or update of customer_name,delivery_phone,delivery_address on public.invoices
for each row execute function public.sync_delivery_customer_directory();

-- Manager-only editing for unprinted invoices, including their line items.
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
  select * into v_profile from public.profiles
  where id=auth.uid() and is_active=true;
  if not found or v_profile.role not in ('owner','manager') then
    raise exception 'هذه العملية متاحة للمدير فقط';
  end if;
  select * into v_invoice from public.invoices
  where id=p_invoice_id and branch_id=v_profile.branch_id
  for update;
  if not found then raise exception 'الفاتورة غير موجودة في هذا الفرع'; end if;
  if v_invoice.status='printed' then
    raise exception 'الفاتورة المطبوعة نهائية ولا يمكن تعديلها';
  end if;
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
  if not found or v_profile.role not in ('owner','manager') then
    raise exception 'حذف الفواتير متاح للمدير فقط';
  end if;
  select * into v_invoice from public.invoices
  where id=p_invoice_id and branch_id=v_profile.branch_id for update;
  if not found then raise exception 'الفاتورة غير موجودة في هذا الفرع'; end if;
  if v_invoice.status='printed' then raise exception 'الفاتورة المطبوعة نهائية ولا يمكن حذفها'; end if;
  delete from public.invoices where id=p_invoice_id;
  insert into public.activity_logs(branch_id,user_id,action,entity_type,entity_id,details)
  values(v_profile.branch_id,v_profile.id,'invoice_admin_deleted','invoice',p_invoice_id,
    jsonb_build_object('invoice_number',v_invoice.invoice_number));
  return jsonb_build_object('id',p_invoice_id,'deleted',true);
end $$;
grant execute on function public.admin_delete_invoice(uuid) to authenticated;
