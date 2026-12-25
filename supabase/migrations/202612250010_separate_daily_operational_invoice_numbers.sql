-- Keep delivery and nutrition daily order registers independent.
-- Each branch and issue date starts at 1 for each operational invoice type.

with numbered as (
  select
    id,
    row_number() over (
      partition by branch_id, issue_date, invoice_type
      order by created_at, id
    ) as daily_no
  from public.invoices
  where invoice_type in ('delivery', 'nutrition')
)
update public.invoices i
set
  invoice_sequence = numbered.daily_no,
  daily_order_number = lpad(numbered.daily_no::text, 4, '0')
from numbered
where i.id = numbered.id;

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
