-- MANUAL, DESTRUCTIVE RESET — run only after the owner confirms.
-- Removes operational/test transactions across ALL branches.
-- Preserves: branches, user accounts, departments, cash boxes, inventory/menu catalogs,
-- chart of accounts, customer directory, receipt settings, and permission settings.
-- Also resets document numbering sequences so new operations start cleanly.
begin;

delete from public.user_notifications;
delete from public.activity_logs;

delete from public.stock_daily_receipt_items;
delete from public.stock_daily_receipts;
delete from public.stock_daily_statement_items;
delete from public.stock_daily_statements;

delete from public.stock_receipt_items;
delete from public.stock_receipts;
delete from public.stock_request_items;
delete from public.stock_requests;

delete from public.invoice_items;
delete from public.invoices;

delete from public.financial_voucher_lines;
delete from public.financial_vouchers;

delete from public.violations;

alter sequence if exists public.invoice_number_seq restart with 1;
alter sequence if exists public.invoice_global_number_seq restart with 1;
alter sequence if exists public.activity_logs_id_seq restart with 1;

commit;
