alter table public.invoices
  add column if not exists delivery_status text not null default 'preparing',
  add column if not exists delivered_location_url text,
  add column if not exists delivered_latitude double precision,
  add column if not exists delivered_longitude double precision,
  add column if not exists delivered_at timestamptz;

alter table public.invoices drop constraint if exists invoices_delivery_status_check;
alter table public.invoices add constraint invoices_delivery_status_check
  check (delivery_status in ('preparing','on_the_way','delivered'));

alter table public.customers
  add column if not exists google_location_url text,
  add column if not exists google_latitude double precision,
  add column if not exists google_longitude double precision,
  add column if not exists google_location_updated_at timestamptz;

update public.invoices set delivery_status = 'preparing'
where invoice_type = 'delivery' and status = 'printed'
  and delivery_status is distinct from 'preparing';

create or replace function public.update_delivery_order_status(
  p_invoice_id uuid,
  p_delivery_status text,
  p_latitude double precision default null,
  p_longitude double precision default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_profile public.profiles;
  v_invoice public.invoices;
  v_location_url text;
  v_updated_at timestamptz := now();
  v_customer_rows integer := 0;
begin
  select * into v_profile from public.profiles
  where id = auth.uid() and is_active = true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  if p_delivery_status not in ('preparing','on_the_way','delivered') then raise exception 'حالة الطلب غير صحيحة'; end if;

  select * into v_invoice from public.invoices
  where id = p_invoice_id and branch_id = v_profile.branch_id
    and invoice_type = 'delivery' and status = 'printed'
  for update;
  if not found then raise exception 'طلب التوصيل غير موجود أو لم يتم اعتماده وطباعته'; end if;

  if not (
    lower(coalesce(v_profile.role,'')) in ('owner','manager','admin','administrator','مدير','المدير')
    or public.has_item_permission('delivery','invoices','edit',v_invoice.created_by)
  ) then raise exception 'ليس لديك صلاحية تحديث حالة طلب التوصيل'; end if;

  if p_delivery_status = 'delivered' then
    if p_latitude is null or p_longitude is null
      or p_latitude < -90 or p_latitude > 90
      or p_longitude < -180 or p_longitude > 180 then
      raise exception 'يلزم تحديد موقع صحيح عند اعتماد حالة تم التوصيل';
    end if;
    v_location_url := 'https://www.google.com/maps?q=' || p_latitude::text || ',' || p_longitude::text;
    update public.invoices set delivery_status=p_delivery_status,
      delivered_latitude=p_latitude,delivered_longitude=p_longitude,
      delivered_location_url=v_location_url,delivered_at=v_updated_at,updated_at=v_updated_at
    where id=p_invoice_id;

    if nullif(trim(coalesce(v_invoice.delivery_phone,'')),'') is not null then
      update public.customers set google_location_url=v_location_url,
        google_latitude=p_latitude,google_longitude=p_longitude,
        google_location_updated_at=v_updated_at,updated_at=v_updated_at
      where branch_id=v_profile.branch_id and phone=v_invoice.delivery_phone;
      get diagnostics v_customer_rows = row_count;
      if v_customer_rows=0 then
        insert into public.customers(branch_id,customer_name,phone,address,
          google_location_url,google_latitude,google_longitude,google_location_updated_at)
        values(v_profile.branch_id,
          coalesce(nullif(trim(v_invoice.customer_name),''),v_invoice.delivery_phone),
          v_invoice.delivery_phone,v_invoice.delivery_address,
          v_location_url,p_latitude,p_longitude,v_updated_at);
      end if;
    end if;
  else
    update public.invoices set delivery_status=p_delivery_status,updated_at=v_updated_at
    where id=p_invoice_id;
  end if;

  return jsonb_build_object('invoice_id',p_invoice_id,'delivery_status',p_delivery_status,
    'google_location_url',v_location_url,
    'delivered_at',case when p_delivery_status='delivered' then v_updated_at else null end);
end;
$function$;

revoke all on function public.update_delivery_order_status(uuid,text,double precision,double precision) from public,anon;
grant execute on function public.update_delivery_order_status(uuid,text,double precision,double precision) to authenticated;
