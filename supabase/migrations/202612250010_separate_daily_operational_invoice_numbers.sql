-- Keep future delivery and nutrition daily order registers independent.
-- Existing invoices are intentionally left untouched because printed invoices are immutable.
-- For each type, the next number continues from that type's existing maximum on the same day.
-- On a new business date, each type naturally starts at 1.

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

  -- Lock separately for each branch, invoice type, and business date.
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
  new.daily_order_number := lpad(v_next::text, 4, '0');
  new.global_invoice_sequence := nextval('public.invoice_global_number_seq');
  new.invoice_number := 'INV-' || lpad(new.global_invoice_sequence::text, 9, '0');

  return new;
end;
$$;
