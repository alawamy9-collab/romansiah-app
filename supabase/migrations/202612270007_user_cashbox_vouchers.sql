-- Allow a user to create receipt/payment voucher entries against any active user cashbox in their branch.
-- The caller's own create permission is still required; target boxes are validated server-side.
create or replace function public.append_cashbox_receipt_voucher(
  p_voucher_date date,
  p_party_name text,
  p_amount numeric,
  p_description text,
  p_payment_method text,
  p_target_cash_box_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_profile public.profiles;
  v_box public.cash_boxes;
  v_id uuid;
  v_number text;
  v_line_no integer;
  v_day date := coalesce(p_voucher_date, timezone('Asia/Aden', now())::date);
begin
  select * into v_profile from public.profiles where id = auth.uid() and is_active = true;
  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;
  if not public.has_item_permission('documents', 'receipt_vouchers', 'create', v_profile.id) then
    raise exception 'ليس لديك صلاحية إنشاء سندات القبض';
  end if;
  if p_target_cash_box_id is null then
    raise exception 'اختر صندوق المستخدم المستفيد';
  end if;
  select * into v_box from public.cash_boxes
   where id = p_target_cash_box_id and branch_id = v_profile.branch_id and is_active = true;
  if not found then raise exception 'صندوق المستفيد غير موجود أو غير مفعل في هذا الفرع'; end if;
  if coalesce(trim(p_party_name), '') = '' then raise exception 'اسم المستفيد مطلوب'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
  if coalesce(trim(p_description), '') = '' then raise exception 'البيان مطلوب'; end if;

  perform pg_advisory_xact_lock(hashtext(v_profile.branch_id::text || ':' || v_box.id::text || ':' || v_day::text || ':receipt:' || v_profile.id::text));
  select id, voucher_number into v_id, v_number
    from public.financial_vouchers
   where branch_id = v_profile.branch_id and voucher_type = 'receipt'
     and voucher_date = v_day and status = 'pending'
     and cash_box_id = v_box.id and created_by = v_profile.id
   order by created_at asc limit 1 for update;

  if v_id is null then
    v_number := 'REC-' || to_char(v_day, 'YYMMDD') || '-' || lpad(nextval('public.invoice_number_seq')::text, 7, '0');
    insert into public.financial_vouchers(
      voucher_number, branch_id, voucher_type, voucher_date, cash_box_id,
      party_name, amount, payment_method, description, created_by, status
    ) values (
      v_number, v_profile.branch_id, 'receipt', v_day, v_box.id,
      'سند قبض يومي متعدد المستفيدين', p_amount, coalesce(p_payment_method, 'cash'),
      'سند قبض مرتبط بصندوق ' || v_box.name, v_profile.id, 'pending'
    ) returning id into v_id;
    v_line_no := 0;
  else
    select coalesce(max(line_number), 0) into v_line_no
      from public.financial_voucher_lines where voucher_id = v_id;
    update public.financial_vouchers set amount = amount + p_amount where id = v_id;
  end if;

  insert into public.financial_voucher_lines(voucher_id, line_number, party_name, amount, description, payment_method)
  values(v_id, v_line_no + 1, trim(p_party_name), p_amount, trim(p_description), coalesce(p_payment_method, 'cash'));

  return jsonb_build_object('id', v_id, 'voucher_number', v_number, 'voucher_type', 'receipt',
    'voucher_date', v_day, 'cash_box_id', v_box.id, 'cash_box_name', v_box.name, 'amount', p_amount);
end;
$function$;

create or replace function public.append_cashbox_payment_voucher(
  p_voucher_date date,
  p_payment_method text,
  p_lines jsonb,
  p_target_cash_box_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_profile public.profiles;
  v_box public.cash_boxes;
  v_id uuid;
  v_number text;
  v_total numeric(12,2);
  v_line jsonb;
  v_count integer := 0;
  v_idx integer;
  v_day date := coalesce(p_voucher_date, timezone('Asia/Aden', now())::date);
begin
  select * into v_profile from public.profiles where id = auth.uid() and is_active = true;
  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;
  if not public.has_item_permission('documents', 'payment_vouchers', 'create', v_profile.id) then
    raise exception 'ليس لديك صلاحية إنشاء سندات الصرف';
  end if;
  if p_target_cash_box_id is null then raise exception 'اختر صندوق المستخدم المستفيد'; end if;
  select * into v_box from public.cash_boxes
   where id = p_target_cash_box_id and branch_id = v_profile.branch_id and is_active = true;
  if not found then raise exception 'صندوق المستفيد غير موجود أو غير مفعل في هذا الفرع'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'أضف مستفيداً واحداً على الأقل';
  end if;
  select coalesce(sum((x->>'amount')::numeric), 0), count(*)
    into v_total, v_count from jsonb_array_elements(p_lines) x;
  if v_total <= 0 then raise exception 'إجمالي السند يجب أن يكون أكبر من صفر'; end if;
  for v_line in select * from jsonb_array_elements(p_lines) loop
    if coalesce(trim(v_line->>'party_name'), '') = '' or coalesce((v_line->>'amount')::numeric, 0) <= 0 then
      raise exception 'اسم المستفيد والمبلغ مطلوبان';
    end if;
  end loop;

  perform pg_advisory_xact_lock(hashtext(v_profile.branch_id::text || ':' || v_box.id::text || ':' || v_day::text || ':payment:' || v_profile.id::text));
  select id, voucher_number into v_id, v_number
    from public.financial_vouchers
   where branch_id = v_profile.branch_id and voucher_type = 'payment'
     and voucher_date = v_day and status = 'pending'
     and cash_box_id = v_box.id and created_by = v_profile.id
   order by created_at asc limit 1 for update;

  if v_id is null then
    v_number := 'PAY-' || to_char(v_day, 'YYMMDD') || '-' || lpad(nextval('public.invoice_number_seq')::text, 7, '0');
    insert into public.financial_vouchers(
      voucher_number, branch_id, voucher_type, voucher_date, cash_box_id,
      party_name, amount, payment_method, description, created_by, status
    ) values (
      v_number, v_profile.branch_id, 'payment', v_day, v_box.id,
      'سند صرف يومي متعدد', v_total, coalesce(p_payment_method, 'cash'),
      'سند صرف مرتبط بصندوق ' || v_box.name, v_profile.id, 'pending'
    ) returning id into v_id;
    v_idx := 0;
  else
    select coalesce(max(line_number), 0) into v_idx
      from public.financial_voucher_lines where voucher_id = v_id;
    update public.financial_vouchers set amount = amount + v_total where id = v_id;
  end if;

  for v_line in select value from jsonb_array_elements(p_lines) with ordinality as t(value, ord) loop
    v_idx := v_idx + 1;
    insert into public.financial_voucher_lines(voucher_id, line_number, party_name, amount, description, payment_method)
    values(v_id, v_idx, trim(v_line->>'party_name'), (v_line->>'amount')::numeric,
      coalesce(nullif(trim(v_line->>'description'), ''), '—'),
      coalesce(nullif(trim(v_line->>'payment_method'), ''), p_payment_method, 'cash'));
  end loop;

  return jsonb_build_object('id', v_id, 'voucher_number', v_number, 'voucher_type', 'payment',
    'voucher_date', v_day, 'cash_box_id', v_box.id, 'cash_box_name', v_box.name,
    'amount', v_total, 'daily_total', (select amount from public.financial_vouchers where id = v_id),
    'lines_added', v_count, 'status', 'pending');
end;
$function$;

revoke all on function public.append_cashbox_receipt_voucher(date, text, numeric, text, text, uuid) from public, anon;
revoke all on function public.append_cashbox_payment_voucher(date, text, jsonb, uuid) from public, anon;
grant execute on function public.append_cashbox_receipt_voucher(date, text, numeric, text, text, uuid) to authenticated;
grant execute on function public.append_cashbox_payment_voucher(date, text, jsonb, uuid) to authenticated;
