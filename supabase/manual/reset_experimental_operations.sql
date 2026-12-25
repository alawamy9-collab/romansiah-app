-- MANUAL, DESTRUCTIVE RESET — run only after the owner confirms.
-- Removes operational/test transactions across ALL branches.
-- Preserves branches, user accounts, departments, cash boxes, inventory/menu catalogs,
-- chart of accounts, receipt settings, and permission settings.
-- Missing optional tables are skipped safely.
begin;

do $reset$
declare
  t text;
  tables_to_clear text[] := array[
    'user_notifications',
    'activity_logs',
    'stock_daily_receipt_items',
    'stock_daily_receipts',
    'stock_daily_statement_items',
    'stock_daily_statements',
    'stock_receipt_items',
    'stock_receipts',
    'stock_request_items',
    'stock_requests',
    'invoice_items',
    'invoices',
    'financial_voucher_lines',
    'financial_vouchers',
    'violations',
    'customers'
  ];
begin
  foreach t in array tables_to_clear loop
    if to_regclass('public.' || t) is not null then
      execute format('delete from %I.%I', 'public', t);
      raise notice 'Cleared public.%', t;
    else
      raise notice 'Skipped missing table public.%', t;
    end if;
  end loop;
end
$reset$;

do $sequences$
declare
  s text;
  sequences_to_reset text[] := array[
    'invoice_number_seq',
    'invoice_global_number_seq',
    'activity_logs_id_seq'
  ];
begin
  foreach s in array sequences_to_reset loop
    if to_regclass('public.' || s) is not null then
      execute format('alter sequence %I.%I restart with 1', 'public', s);
    end if;
  end loop;
end
$sequences$;

commit;
