alter table public.profiles add column if not exists phone text;
create unique index if not exists profiles_branch_phone_uidx on public.profiles(branch_id,phone) where phone is not null;

-- Daily vouchers are scoped to the signed-in user's cash box and can be edited while pending.
create or replace function public.append_daily_financial_voucher(
  p_voucher_type text,p_voucher_date date,p_party_name text,p_amount numeric,
  p_description text,p_payment_method text default 'cash'
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare
 v_profile public.profiles; v_id uuid; v_number text; v_line_no integer;
 v_day date:=coalesce(p_voucher_date,timezone('Asia/Aden',now())::date);
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
 if p_voucher_type not in ('payment','receipt') then raise exception 'نوع السند غير صحيح'; end if;
 if coalesce(trim(p_party_name),'')='' then raise exception 'اسم المستفيد مطلوب'; end if;
 if p_amount is null or p_amount<=0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
 if coalesce(trim(p_description),'')='' then raise exception 'البيان مطلوب'; end if;
 perform pg_advisory_xact_lock(hashtext(v_profile.branch_id::text||':'||coalesce(v_profile.cash_box_id::text,'no-box')||':'||v_day::text||':'||p_voucher_type));
 select id,voucher_number into v_id,v_number from public.financial_vouchers
 where branch_id=v_profile.branch_id and voucher_type=p_voucher_type and voucher_date=v_day
   and status='pending' and cash_box_id is not distinct from v_profile.cash_box_id
 order by created_at asc limit 1 for update;
 if v_id is null then
   v_number:=(case when p_voucher_type='receipt' then 'REC-' else 'PAY-' end)
     ||to_char(v_day,'YYMMDD')||'-'||lpad(nextval('public.invoice_number_seq')::text,7,'0');
   insert into public.financial_vouchers(voucher_number,branch_id,voucher_type,voucher_date,cash_box_id,
      party_name,amount,payment_method,description,created_by,status)
   values(v_number,v_profile.branch_id,p_voucher_type,v_day,v_profile.cash_box_id,
      case when p_voucher_type='receipt' then 'سند قبض يومي' else 'سند صرف يومي' end,
      p_amount,coalesce(p_payment_method,'cash'),
      case when p_voucher_type='receipt' then 'سند قبض يومي متعدد المستفيدين' else 'سند صرف يومي متعدد المستفيدين' end,
      v_profile.id,'pending') returning id into v_id;
   v_line_no:=0;
 else
   select coalesce(max(line_number),0) into v_line_no from public.financial_voucher_lines where voucher_id=v_id;
   update public.financial_vouchers set amount=amount+p_amount where id=v_id;
 end if;
 insert into public.financial_voucher_lines(voucher_id,line_number,party_name,amount,description,payment_method)
 values(v_id,v_line_no+1,trim(p_party_name),p_amount,trim(p_description),coalesce(p_payment_method,'cash'));
 return jsonb_build_object('id',v_id,'voucher_number',v_number,'voucher_type',p_voucher_type,'voucher_date',v_day,'amount',p_amount);
end $$;
grant execute on function public.append_daily_financial_voucher(text,date,text,numeric,text,text) to authenticated;

create or replace function public.append_daily_multi_payment_voucher(
 p_voucher_date date,p_payment_method text,p_lines jsonb
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare
 v_profile public.profiles; v_id uuid; v_number text; v_total numeric(12,2); v_line jsonb;
 v_count integer:=0; v_idx integer; v_day date:=coalesce(p_voucher_date,timezone('Asia/Aden',now())::date);
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
 if jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines)=0 then raise exception 'أضف مستفيداً واحداً على الأقل'; end if;
 select coalesce(sum((x->>'amount')::numeric),0),count(*) into v_total,v_count from jsonb_array_elements(p_lines) x;
 if v_total<=0 then raise exception 'إجمالي السند يجب أن يكون أكبر من صفر'; end if;
 for v_line in select * from jsonb_array_elements(p_lines) loop
  if coalesce(trim(v_line->>'party_name'),'')='' or coalesce((v_line->>'amount')::numeric,0)<=0 then raise exception 'اسم المستفيد والمبلغ مطلوبان'; end if;
 end loop;
 perform pg_advisory_xact_lock(hashtext(v_profile.branch_id::text||':'||coalesce(v_profile.cash_box_id::text,'no-box')||':'||v_day::text||':daily-payment'));
 select id,voucher_number into v_id,v_number from public.financial_vouchers
 where branch_id=v_profile.branch_id and voucher_type='payment' and voucher_date=v_day
  and status='pending' and cash_box_id is not distinct from v_profile.cash_box_id
 order by created_at asc limit 1 for update;
 if v_id is null then
  v_number:='PAY-'||to_char(v_day,'YYMMDD')||'-'||lpad(nextval('public.invoice_number_seq')::text,7,'0');
  insert into public.financial_vouchers(voucher_number,branch_id,voucher_type,voucher_date,cash_box_id,party_name,amount,payment_method,description,created_by,status)
  values(v_number,v_profile.branch_id,'payment',v_day,v_profile.cash_box_id,'سند صرف يومي متعدد',v_total,coalesce(p_payment_method,'cash'),'سند صرف يومي متعدد المستفيدين',v_profile.id,'pending') returning id into v_id;
  v_idx:=0;
 else
  select coalesce(max(line_number),0) into v_idx from public.financial_voucher_lines where voucher_id=v_id;
  update public.financial_vouchers set amount=amount+v_total where id=v_id;
 end if;
 for v_line in select value from jsonb_array_elements(p_lines) with ordinality as t(value,ord) loop
  v_idx:=v_idx+1;
  insert into public.financial_voucher_lines(voucher_id,line_number,party_name,amount,description,payment_method)
  values(v_id,v_idx,trim(v_line->>'party_name'),(v_line->>'amount')::numeric,coalesce(nullif(trim(v_line->>'description'),''),'—'),coalesce(nullif(trim(v_line->>'payment_method'),''),p_payment_method,'cash'));
 end loop;
 return jsonb_build_object('id',v_id,'voucher_number',v_number,'amount',v_total,'daily_total',(select amount from public.financial_vouchers where id=v_id),'lines_added',v_count,'status','pending');
end $$;
grant execute on function public.append_daily_multi_payment_voucher(date,text,jsonb) to authenticated;

create or replace function public.edit_daily_voucher_line(
 p_line_id uuid,p_party_name text,p_amount numeric,p_description text,p_payment_method text
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_voucher public.financial_vouchers; v_line public.financial_voucher_lines;
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 select l.* into v_line from public.financial_voucher_lines l where l.id=p_line_id;
 if not found then raise exception 'بند السند غير موجود'; end if;
 select * into v_voucher from public.financial_vouchers where id=v_line.voucher_id;
 if v_profile.branch_id is distinct from v_voucher.branch_id then raise exception 'لا تملك صلاحية تعديل هذا السند'; end if;
 if v_voucher.status<>'pending' then raise exception 'السند المعتمد أو المرحل لا يمكن تعديله'; end if;
 if v_voucher.created_by<>auth.uid() and v_profile.role not in ('owner','manager') then raise exception 'التعديل متاح لمنشئ السند أو المدير فقط'; end if;
 if coalesce(trim(p_party_name),'')='' or coalesce(trim(p_description),'')='' or coalesce(p_amount,0)<=0 then raise exception 'أدخل اسم المستفيد والبيان ومبلغاً صحيحاً'; end if;
 update public.financial_voucher_lines set party_name=trim(p_party_name),amount=p_amount,description=trim(p_description),payment_method=coalesce(p_payment_method,'cash') where id=p_line_id;
 update public.financial_vouchers set amount=(select coalesce(sum(amount),0) from public.financial_voucher_lines where voucher_id=v_voucher.id) where id=v_voucher.id;
 return jsonb_build_object('success',true);
end $$;
grant execute on function public.edit_daily_voucher_line(uuid,text,numeric,text,text) to authenticated;

create or replace function public.delete_daily_voucher_line(p_line_id uuid)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_voucher public.financial_vouchers; v_line public.financial_voucher_lines;
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 select * into v_line from public.financial_voucher_lines where id=p_line_id;
 if not found then raise exception 'بند السند غير موجود'; end if;
 select * into v_voucher from public.financial_vouchers where id=v_line.voucher_id;
 if v_profile.branch_id is distinct from v_voucher.branch_id then raise exception 'لا تملك صلاحية حذف هذا السند'; end if;
 if v_voucher.status<>'pending' then raise exception 'السند المعتمد أو المرحل لا يمكن حذفه'; end if;
 if v_voucher.created_by<>auth.uid() and v_profile.role not in ('owner','manager') then raise exception 'الحذف متاح لمنشئ السند أو المدير فقط'; end if;
 delete from public.financial_voucher_lines where id=p_line_id;
 if not exists(select 1 from public.financial_voucher_lines where voucher_id=v_voucher.id) then
  delete from public.financial_vouchers where id=v_voucher.id;
 else
  update public.financial_vouchers set amount=(select sum(amount) from public.financial_voucher_lines where voucher_id=v_voucher.id) where id=v_voucher.id;
 end if;
 return jsonb_build_object('success',true);
end $$;
grant execute on function public.delete_daily_voucher_line(uuid) to authenticated;

-- Invoice and order references are numeric-only, with no prefixes or padding.
create or replace function public.assign_daily_invoice_numbers()
returns trigger language plpgsql security definer set search_path=public
as $$
declare v_next integer; v_date date;
begin
 v_date:=coalesce(new.issue_date,timezone('Asia/Aden',now())::date);
 perform pg_advisory_xact_lock(hashtext(new.branch_id::text),hashtext(v_date::text));
 select coalesce(max(invoice_sequence),0)+1 into v_next from public.invoices where branch_id=new.branch_id and issue_date=v_date;
 new.invoice_sequence:=v_next;
 new.daily_order_number:=v_next::text;
 new.global_invoice_sequence:=nextval('public.invoice_global_number_seq');
 new.invoice_number:=new.global_invoice_sequence::text;
 return new;
end $$;

update public.invoices
set invoice_number=global_invoice_sequence::text,
    daily_order_number=invoice_sequence::text
where global_invoice_sequence is not null and invoice_sequence is not null;
