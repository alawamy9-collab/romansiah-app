
create or replace function public.sync_voucher_line_journal()
returns trigger language plpgsql security definer set search_path=public as $$
declare
  v_voucher public.financial_vouchers;
  v_cash_account public.chart_of_accounts;
  v_counter_account public.chart_of_accounts;
  v_entry_id uuid;
  v_amount numeric(12,2);
  v_debit uuid;
  v_credit uuid;
  v_other_voucher_id uuid;
  v_other_cash_box_id uuid;
  v_current_cash_account_id uuid;
begin
  if tg_op='DELETE' then
    delete from public.journal_entries where source_voucher_line_id=old.id;
    return old;
  end if;
  select * into v_voucher from public.financial_vouchers where id=new.voucher_id;
  if not found then raise exception 'السند المالي المرتبط بالبند غير موجود'; end if;
  select * into v_cash_account from public.chart_of_accounts
   where branch_id=v_voucher.branch_id and cash_box_id=v_voucher.cash_box_id and is_active=true limit 1;
  if not found then raise exception 'لا يوجد حساب محاسبي مرتبط بصندوق السند'; end if;
  if new.account_id is null and coalesce(v_voucher.reference_number,'') like 'TRANSFER:%' then
    select id,cash_box_id into v_other_voucher_id,v_other_cash_box_id from public.financial_vouchers
     where reference_number=v_voucher.reference_number and id<>v_voucher.id limit 1;
    if v_other_voucher_id is null then return new; end if;
    select id into v_current_cash_account_id from public.chart_of_accounts
     where branch_id=v_voucher.branch_id and cash_box_id=v_voucher.cash_box_id and is_active=true limit 1;
    select id into v_counter_account.id from public.chart_of_accounts
     where branch_id=v_voucher.branch_id and cash_box_id=v_other_cash_box_id and is_active=true limit 1;
    if v_current_cash_account_id is null or v_counter_account.id is null then raise exception 'تعذر العثور على الحساب المحاسبي لأحد صندوقي التحويل'; end if;
    update public.financial_voucher_lines set account_id=v_counter_account.id where id=new.id and account_id is null;
    update public.financial_voucher_lines set account_id=v_current_cash_account_id where voucher_id=v_other_voucher_id and account_id is null;
    return new;
  end if;
  if new.account_id is null then
    delete from public.journal_entries where source_voucher_line_id=new.id;
    return new;
  end if;
  select * into v_counter_account from public.chart_of_accounts
   where id=new.account_id and branch_id=v_voucher.branch_id and is_active=true;
  if not found then raise exception 'الحساب المقابل غير موجود أو غير نشط في هذا الفرع'; end if;
  if v_counter_account.id=v_cash_account.id then raise exception 'لا يمكن اختيار صندوق السند كحسابه المقابل'; end if;
  if exists(select 1 from public.chart_of_accounts c where c.parent_id=v_counter_account.id and c.is_active=true) then raise exception 'اختر حساباً فرعياً وليس حساباً رئيسياً تجميعياً'; end if;
  v_amount:=round(new.amount,2);
  if v_voucher.voucher_type='receipt' then v_debit:=v_cash_account.id;v_credit:=v_counter_account.id;
  elsif v_voucher.voucher_type='payment' then v_debit:=v_counter_account.id;v_credit:=v_cash_account.id;
  else raise exception 'نوع السند غير مدعوم للترحيل المحاسبي'; end if;
  delete from public.journal_entries where source_voucher_line_id=new.id;
  insert into public.journal_entries(branch_id,entry_date,description,total_amount,created_by,source_voucher_line_id)
  values(v_voucher.branch_id,v_voucher.voucher_date,coalesce(nullif(trim(new.description),''),v_voucher.description),v_amount,v_voucher.created_by,new.id)
  returning id into v_entry_id;
  insert into public.journal_entry_lines(journal_entry_id,account_id,entry_side,amount)
  values(v_entry_id,v_debit,'debit',v_amount),(v_entry_id,v_credit,'credit',v_amount);
  return new;
end;
$$;
