-- Atomic paired cashbox transfer: debit sender cashbox and credit recipient cashbox.
create or replace function public.transfer_between_user_cashboxes(
  p_voucher_date date,
  p_target_cash_box_id uuid,
  p_amount numeric,
  p_description text,
  p_payment_method text default 'cash'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_profile public.profiles;
  v_sender_box public.cash_boxes;
  v_receiver_box public.cash_boxes;
  v_receiver public.profiles;
  v_day date := coalesce(p_voucher_date, timezone('Asia/Aden', now())::date);
  v_transfer_id uuid := gen_random_uuid();
  v_payment_id uuid;
  v_receipt_id uuid;
  v_payment_number text;
  v_receipt_number text;
  v_method text := coalesce(nullif(trim(p_payment_method), ''), 'cash');
  v_description text := trim(coalesce(p_description, ''));
begin
  select * into v_profile from public.profiles where id = auth.uid() and is_active = true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  if not public.has_item_permission('documents', 'payment_vouchers', 'create', v_profile.id) then raise exception 'ليس لديك صلاحية إنشاء سندات الصرف'; end if;
  if v_profile.cash_box_id is null then raise exception 'لا يوجد صندوق مرتبط بحسابك'; end if;
  if p_target_cash_box_id is null or p_target_cash_box_id = v_profile.cash_box_id then raise exception 'اختر صندوق مستخدم آخر لإجراء التحويل'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
  if v_description = '' then raise exception 'البيان مطلوب'; end if;

  select * into v_sender_box from public.cash_boxes
   where id = v_profile.cash_box_id and branch_id = v_profile.branch_id and is_active = true for update;
  if not found then raise exception 'صندوقك غير موجود أو غير مفعل'; end if;

  select cb into v_receiver_box
    from public.cash_boxes cb
   where cb.id = p_target_cash_box_id and cb.branch_id = v_profile.branch_id and cb.is_active = true
     and exists (select 1 from public.profiles p where p.cash_box_id = cb.id and p.branch_id = v_profile.branch_id and p.is_active = true)
   for update;
  if not found then raise exception 'صندوق المستخدم المستفيد غير موجود أو غير مفعل في هذا الفرع'; end if;

  select p into v_receiver from public.profiles p
   where p.cash_box_id = v_receiver_box.id and p.branch_id = v_profile.branch_id and p.is_active = true
   order by p.created_at nulls last limit 1;
  if not found then raise exception 'لا يوجد مستخدم نشط مرتبط بالصندوق المستفيد'; end if;

  perform pg_advisory_xact_lock(hashtext(v_profile.branch_id::text || ':cashbox-transfer:' ||
    least(v_sender_box.id::text, v_receiver_box.id::text) || ':' ||
    greatest(v_sender_box.id::text, v_receiver_box.id::text) || ':' || v_day::text));

  v_payment_number := 'PAY-' || to_char(v_day, 'YYMMDD') || '-' || lpad(nextval('public.invoice_number_seq')::text, 7, '0');
  v_receipt_number := 'REC-' || to_char(v_day, 'YYMMDD') || '-' || lpad(nextval('public.invoice_number_seq')::text, 7, '0');

  insert into public.financial_vouchers(voucher_number,branch_id,voucher_type,voucher_date,cash_box_id,party_name,amount,payment_method,reference_number,description,created_by,status)
  values(v_payment_number,v_profile.branch_id,'payment',v_day,v_sender_box.id,
    coalesce(nullif(trim(v_receiver.full_name),''),v_receiver_box.name),p_amount,v_method,'TRANSFER:'||v_transfer_id::text,
    'تحويل إلى صندوق '||coalesce(nullif(trim(v_receiver.full_name),''),v_receiver_box.name)||' - '||v_description,
    v_profile.id,'pending') returning id into v_payment_id;

  insert into public.financial_voucher_lines(voucher_id,line_number,party_name,amount,description,payment_method)
  values(v_payment_id,1,coalesce(nullif(trim(v_receiver.full_name),''),v_receiver_box.name),p_amount,v_description,v_method);

  insert into public.financial_vouchers(voucher_number,branch_id,voucher_type,voucher_date,cash_box_id,party_name,amount,payment_method,reference_number,description,created_by,status)
  values(v_receipt_number,v_profile.branch_id,'receipt',v_day,v_receiver_box.id,
    coalesce(nullif(trim(v_profile.full_name),''),v_sender_box.name),p_amount,v_method,'TRANSFER:'||v_transfer_id::text,
    'تحويل وارد من صندوق '||coalesce(nullif(trim(v_profile.full_name),''),v_sender_box.name)||' - '||v_description,
    v_profile.id,'pending') returning id into v_receipt_id;

  insert into public.financial_voucher_lines(voucher_id,line_number,party_name,amount,description,payment_method)
  values(v_receipt_id,1,coalesce(nullif(trim(v_profile.full_name),''),v_sender_box.name),p_amount,v_description,v_method);

  return jsonb_build_object('transfer_id',v_transfer_id,'payment_voucher_id',v_payment_id,'payment_voucher_number',v_payment_number,
    'receipt_voucher_id',v_receipt_id,'receipt_voucher_number',v_receipt_number,'amount',p_amount,
    'source_cash_box_id',v_sender_box.id,'target_cash_box_id',v_receiver_box.id,'status','pending');
end;
$function$;
revoke all on function public.transfer_between_user_cashboxes(date, uuid, numeric, text, text) from public, anon;
grant execute on function public.transfer_between_user_cashboxes(date, uuid, numeric, text, text) to authenticated;
