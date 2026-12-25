-- Use plain numeric strings for invoice and daily order numbers.
-- Keep existing/printed invoices untouched; this applies to newly created invoices.
-- Delivery and nutrition retain independent daily counters.

create or replace function public.assign_daily_invoice_numbers()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next integer;
  v_date date;
begin
  v_date := coalesce(new.issue_date, timezone('Asia/Aden', now())::date);

  perform pg_advisory_xact_lock(
    hashtext(new.branch_id::text || ':' || new.invoice_type),
    hashtext(v_date::text)
  );

  select coalesce(max(invoice_sequence), 0) + 1
    into v_next
  from public.invoices
  where branch_id = new.branch_id
    and issue_date = v_date
    and invoice_type = new.invoice_type;

  new.invoice_sequence := v_next;
  new.daily_order_number := v_next::text;
  new.global_invoice_sequence := nextval('public.invoice_global_number_seq');
  new.invoice_number := new.global_invoice_sequence::text;

  return new;
end;
$$;
