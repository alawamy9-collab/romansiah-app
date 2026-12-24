-- One shared pending payment voucher per branch and business day.
create or replace function public.append_daily_multi_payment_voucher(
  p_voucher_date date,p_payment_method text,p_lines jsonb
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare
  v_profile public.profiles;
  v_id uuid;
  v_number text;
  v_total numeric(12,2);
  v_line jsonb;
  v_count integer:=0;
  v_idx integer;
  v_day date:=coalesce(p_voucher_date,timezone('Asia/Aden',now())::date);
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;
  if jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines)=0 then
    raise exception 'أضف مستفيداً واحداً على الأقل';
  end if;
  select coalesce(sum((x->>'amount')::numeric),0),count(*)
    into v_total,v_count from jsonb_array_elements(p_lines) x;
  if v_total<=0 then raise exception 'إجمالي السند يجب أن يكون أكبر من صفر'; end if;
  for v_line in select * from jsonb_array_elements(p_lines) loop
    if coalesce(trim(v_line->>'party_name'),'')='' or coalesce((v_line->>'amount')::numeric,0)<=0 then
      raise exception 'اسم المستفيد والمبلغ مطلوبان';
    end if;
  end loop;

  perform pg_advisory_xact_lock(hashtext(v_profile.branch_id::text||':'||v_day::text||':daily-payment'));
  select id,voucher_number into v_id,v_number
  from public.financial_vouchers
  where branch_id=v_profile.branch_id and voucher_type='payment'
    and voucher_date=v_day and status='pending'
  order by created_at asc limit 1 for update;

  if v_id is null then
    v_number:='PAY-'||to_char(v_day,'YYMMDD')||'-'||lpad(nextval('public.invoice_number_seq')::text,5,'0');
    insert into public.financial_vouchers(
      voucher_number,branch_id,voucher_type,voucher_date,cash_box_id,
      party_name,amount,payment_method,description,created_by,status
    ) values(
      v_number,v_profile.branch_id,'payment',v_day,v_profile.cash_box_id,
      'سند صرف يومي متعدد',v_total,coalesce(p_payment_method,'cash'),
      'سند صرف يومي متعدد المستفيدين',v_profile.id,'pending'
    ) returning id into v_id;
    v_idx:=0;
  else
    select coalesce(max(line_number),0) into v_idx
    from public.financial_voucher_lines where voucher_id=v_id;
    update public.financial_vouchers
      set amount=amount+v_total,party_name='سند صرف يومي متعدد',
          description='سند صرف يومي متعدد المستفيدين'
    where id=v_id;
  end if;

  for v_line in select value from jsonb_array_elements(p_lines) with ordinality as t(value,ord) loop
    v_idx:=v_idx+1;
    insert into public.financial_voucher_lines(
      voucher_id,line_number,party_name,amount,description,payment_method
    ) values(
      v_id,v_idx,trim(v_line->>'party_name'),(v_line->>'amount')::numeric,
      coalesce(nullif(trim(v_line->>'description'),''),'—'),
      coalesce(nullif(trim(v_line->>'payment_method'),''),p_payment_method,'cash')
    );
  end loop;
  return jsonb_build_object('id',v_id,'voucher_number',v_number,'amount',v_total,
    'daily_total',(select amount from public.financial_vouchers where id=v_id),
    'lines_added',v_count,'status','pending');
end $$;
grant execute on function public.append_daily_multi_payment_voucher(date,text,jsonb) to authenticated;

-- Violation evidence metadata and private upload bucket.
alter table public.violations add column if not exists violator_name text;
alter table public.violations add column if not exists attachment_path text;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('violation-evidence','violation-evidence',false,52428800,
  array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','application/pdf'])
on conflict(id) do update set public=false,file_size_limit=52428800,
  allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "branch users upload violation evidence" on storage.objects;
create policy "branch users upload violation evidence" on storage.objects
for insert to authenticated with check (
  bucket_id='violation-evidence'
  and (storage.foldername(name))[1]=(select branch_id::text from public.my_profile())
);
drop policy if exists "branch users read violation evidence" on storage.objects;
create policy "branch users read violation evidence" on storage.objects
for select to authenticated using (
  bucket_id='violation-evidence'
  and (storage.foldername(name))[1]=(select branch_id::text from public.my_profile())
);
drop policy if exists "branch users delete violation evidence" on storage.objects;
create policy "branch users delete violation evidence" on storage.objects
for delete to authenticated using (
  bucket_id='violation-evidence'
  and (storage.foldername(name))[1]=(select branch_id::text from public.my_profile())
);
