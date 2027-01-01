-- Manual journals are existing balanced records. Project their cashbox lines,
-- never create another voucher or count automatic voucher journals twice.
create or replace function public.cashbox_journal_movements(p_end date,p_cash_box_id uuid default null)
returns table(line_id uuid,cash_box_id uuid,source_cash_box_name text,voucher_number text,voucher_date date,created_at timestamptz,voucher_type text,amount numeric,description text,payment_method text,created_by uuid)
language sql stable security definer set search_path='' as $$
 select l.id,b.id,coalesce(other.names,'حساب مقابل'),j.entry_number::text,j.entry_date,j.created_at,
 case when l.entry_side='debit' then 'receipt' else 'payment' end,l.amount,j.description,'journal',j.created_by
 from public.profiles me
 join public.journal_entries j on j.branch_id=me.branch_id and j.source_voucher_line_id is null
 join public.journal_entry_lines l on l.journal_entry_id=j.id
 join public.chart_of_accounts a on a.id=l.account_id and a.branch_id=me.branch_id
 join public.cash_boxes b on b.id=a.cash_box_id and b.branch_id=me.branch_id
 left join lateral(select string_agg(distinct x.account_name,'، ' order by x.account_name) names from public.journal_entry_lines y join public.chart_of_accounts x on x.id=y.account_id and x.branch_id=j.branch_id where y.journal_entry_id=j.id and y.entry_side<>l.entry_side) other on true
 where me.id=auth.uid() and me.is_active and (b.id=me.cash_box_id or romansiah_private.manager())
 and (p_cash_box_id is null or b.id=p_cash_box_id) and j.entry_date<=p_end and l.entry_side in ('debit','credit')
 order by j.entry_date,j.created_at,l.id;
$$;
revoke all on function public.cashbox_journal_movements(date,uuid) from public,anon,authenticated;
grant execute on function public.cashbox_journal_movements(date,uuid) to authenticated;

-- General-ledger account statement for management. Includes both manual entries
-- and voucher-generated entries once; excludes cancelled source vouchers.
create or replace function public.journal_account_movements(p_account_id uuid,p_end date)
returns table(line_id uuid,entry_number text,entry_date date,created_at timestamptz,entry_side text,amount numeric,description text,counterparty text,source_kind text)
language sql stable security definer set search_path='' as $$
 select l.id,j.entry_number::text,j.entry_date,j.created_at,l.entry_side,l.amount,j.description,coalesce(other.names,'—'),case when j.source_voucher_line_id is null then 'manual' else 'voucher' end
 from public.profiles me
 join public.chart_of_accounts a on a.branch_id=me.branch_id and a.id=p_account_id
 join public.journal_entry_lines l on l.account_id=a.id
 join public.journal_entries j on j.id=l.journal_entry_id and j.branch_id=me.branch_id
 left join lateral(select string_agg(distinct x.account_name,'، ' order by x.account_name) names from public.journal_entry_lines y join public.chart_of_accounts x on x.id=y.account_id and x.branch_id=j.branch_id where y.journal_entry_id=j.id and y.entry_side<>l.entry_side) other on true
 where me.id=auth.uid() and me.is_active and romansiah_private.manager() and j.entry_date<=p_end and l.entry_side in ('debit','credit')
 and (j.source_voucher_line_id is null or exists(select 1 from public.financial_voucher_lines vl join public.financial_vouchers v on v.id=vl.voucher_id and v.branch_id=j.branch_id where vl.id=j.source_voucher_line_id and v.status<>'cancelled'))
 order by j.entry_date,j.created_at,l.id;
$$;
revoke all on function public.journal_account_movements(uuid,date) from public,anon,authenticated;
grant execute on function public.journal_account_movements(uuid,date) to authenticated;
