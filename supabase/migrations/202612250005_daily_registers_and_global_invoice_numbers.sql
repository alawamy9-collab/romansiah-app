alter table public.user_section_permissions drop constraint if exists user_section_permissions_section_key_check;
alter table public.user_section_permissions add constraint user_section_permissions_section_key_check
 check(section_key in ('delivery','nutrition','warehouse','violations','documents','settings','reports'));

-- Persistent invoice number and daily receipt/payment voucher registers.
alter table public.invoices add column if not exists global_invoice_sequence bigint;
with numbered as (
  select id,row_number() over(order by created_at nulls first,id) as n
  from public.invoices where global_invoice_sequence is null
)
update public.invoices i set global_invoice_sequence=numbered.n from numbered where i.id=numbered.id;
create sequence if not exists public.invoice_global_number_seq;
select setval('public.invoice_global_number_seq',
  greatest(coalesce((select max(global_invoice_sequence) from public.invoices),0),1),
  coalesce((select max(global_invoice_sequence) from public.invoices),0)>0);

create or replace function public.assign_daily_invoice_numbers()
returns trigger language plpgsql security definer set search_path=public
as $$
declare v_next integer; v_date date;
begin
  v_date:=coalesce(new.issue_date,timezone('Asia/Aden',now())::date);
  perform pg_advisory_xact_lock(hashtext(new.branch_id::text),hashtext(v_date::text));
  select coalesce(max(invoice_sequence),0)+1 into v_next
  from public.invoices where branch_id=new.branch_id and issue_date=v_date;
  new.invoice_sequence:=v_next;
  new.daily_order_number:=lpad(v_next::text,4,'0');
  new.global_invoice_sequence:=nextval('public.invoice_global_number_seq');
  new.invoice_number:='INV-'||lpad(new.global_invoice_sequence::text,9,'0');
  return new;
end $$;
drop trigger if exists invoices_daily_numbering on public.invoices;
create trigger invoices_daily_numbering before insert on public.invoices
for each row execute function public.assign_daily_invoice_numbers();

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
 perform pg_advisory_xact_lock(hashtext(v_profile.branch_id::text||':'||v_day::text||':'||p_voucher_type));
 select id,voucher_number into v_id,v_number from public.financial_vouchers
 where branch_id=v_profile.branch_id and voucher_type=p_voucher_type
   and voucher_date=v_day and status='pending'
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
