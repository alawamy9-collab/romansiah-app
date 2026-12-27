alter table public.invoices
  add column if not exists purchase_kind text not null default 'daily';

alter table public.invoices
  drop constraint if exists invoices_purchase_kind_check;

alter table public.invoices
  add constraint invoices_purchase_kind_check
  check (purchase_kind in ('daily','individual'));

drop index if exists public.invoices_purchase_owner_day_uidx;

create unique index invoices_purchase_owner_day_uidx
  on public.invoices(branch_id, issue_date, created_by)
  where invoice_type = 'purchase' and purchase_kind = 'daily';

create index if not exists invoices_purchase_owner_kind_date_idx
  on public.invoices(branch_id, created_by, purchase_kind, issue_date desc)
  where invoice_type = 'purchase';

create or replace function public.create_individual_purchase_invoice(
  p_issue_date date,
  p_payment_method text,
  p_notes text,
  p_items jsonb,
  p_supplier_name text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_profile public.profiles;
  v_invoice public.invoices;
  v_item jsonb;
begin
  select * into v_profile
  from public.profiles
  where id = auth.uid() and is_active = true;

  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;

  if not public.has_item_permission('documents','purchase_invoices','create',v_profile.id) then
    raise exception 'ليس لديك صلاحية إنشاء فواتير الشراء';
  end if;

  if coalesce(trim(p_supplier_name),'') = '' then
    raise exception 'اسم المورد مطلوب';
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'أضف صنفاً واحداً على الأقل';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(trim(v_item->>'item_name'),'') = ''
       or coalesce((v_item->>'quantity')::numeric,0) <= 0
       or coalesce((v_item->>'unit_price')::numeric,-1) < 0 then
      raise exception 'بيانات الصنف غير صحيحة';
    end if;
  end loop;

  insert into public.invoices(
    branch_id, department_id, cash_box_id, created_by, invoice_type,
    purchase_kind, status, customer_name, notes, total, invoice_number,
    issue_date, payment_method
  )
  values (
    v_profile.branch_id, v_profile.department_id, v_profile.cash_box_id,
    v_profile.id, 'purchase', 'individual', 'pending',
    trim(p_supplier_name), nullif(trim(coalesce(p_notes,'')),''),
    0,
    'PUR-' || to_char(coalesce(p_issue_date,current_date),'YYMMDD') || '-' ||
      lpad(nextval('public.invoice_number_seq')::text,5,'0'),
    coalesce(p_issue_date,current_date), coalesce(p_payment_method,'cash')
  )
  returning * into v_invoice;

  for v_item in select * from jsonb_array_elements(p_items) loop
    insert into public.invoice_items(invoice_id,item_name,quantity,unit,unit_price)
    values (
      v_invoice.id,
      trim(v_item->>'item_name'),
      (v_item->>'quantity')::numeric,
      nullif(trim(v_item->>'unit'),''),
      (v_item->>'unit_price')::numeric
    );
  end loop;

  update public.invoices
  set total = (select coalesce(sum(line_total),0)
               from public.invoice_items where invoice_id = v_invoice.id),
      updated_at = now()
  where id = v_invoice.id
  returning * into v_invoice;

  return jsonb_build_object(
    'id',v_invoice.id,
    'invoice_number',v_invoice.invoice_number,
    'total',v_invoice.total,
    'supplier_name',v_invoice.customer_name
  );
end;
$function$;

revoke all on function public.create_individual_purchase_invoice(date,text,text,jsonb,text) from public;
grant execute on function public.create_individual_purchase_invoice(date,text,text,jsonb,text) to authenticated;