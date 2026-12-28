create index if not exists financial_voucher_lines_account_id_idx on public.financial_voucher_lines(account_id);
revoke all on function public.sync_voucher_line_journal() from public, anon;
revoke all on function public.append_cashbox_receipt_voucher(date,text,numeric,text,text,uuid,uuid) from public, anon;
revoke all on function public.append_cashbox_payment_voucher(date,text,jsonb,uuid) from public, anon;
grant execute on function public.append_cashbox_receipt_voucher(date,text,numeric,text,text,uuid,uuid) to authenticated;
grant execute on function public.append_cashbox_payment_voucher(date,text,jsonb,uuid) to authenticated;
