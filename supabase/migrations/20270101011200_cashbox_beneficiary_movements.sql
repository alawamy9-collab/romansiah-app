-- Expose only the counterparty line to the receiving cashbox; never relax
-- financial_vouchers or financial_voucher_lines row-level security.
create or replace function public.cashbox_counter_movements(p_end date,p_cash_box_id uuid default null)
returns table (
 line_id uuid, cash_box_id uuid, source_cash_box_name text, voucher_number text,
 voucher_date date, created_at timestamptz, voucher_type text, amount numeric,
 description text, payment_method text, created_by uuid
)
language sql stable security definer set search_path='' as $$
 select l.id,target.id,source.name,v.voucher_number,v.voucher_date,v.created_at,
        case when v.voucher_type='payment' then 'receipt' else 'payment' end,
        l.amount,l.description,l.payment_method,v.created_by
 from public.profiles me
 join public.cash_boxes target on target.branch_id=me.branch_id
 join public.chart_of_accounts a on a.cash_box_id=target.id and a.branch_id=me.branch_id
 join public.financial_voucher_lines l on l.account_id=a.id
 join public.financial_vouchers v on v.id=l.voucher_id and v.branch_id=me.branch_id
 join public.cash_boxes source on source.id=v.cash_box_id and source.branch_id=me.branch_id
 where me.id=auth.uid() and me.is_active
 and (target.id=me.cash_box_id or romansiah_private.manager())
 and (p_cash_box_id is null or target.id=p_cash_box_id)
 and v.voucher_date<=p_end and v.status<>'cancelled'
 and v.voucher_type in ('payment','receipt') and source.id<>target.id
 -- A paired transfer already has a real opposite voucher; do not add a
 -- second virtual movement when its original line also has an account link.
 and not (coalesce(v.reference_number,'') like 'TRANSFER:%' and exists(
  select 1 from public.financial_vouchers paired
  where paired.branch_id=v.branch_id and paired.reference_number=v.reference_number
   and paired.cash_box_id=target.id and paired.voucher_type<>v.voucher_type
   and paired.status<>'cancelled'
 ))
 order by v.voucher_date,v.created_at,l.id;
$$;
revoke all on function public.cashbox_counter_movements(date,uuid) from public,anon,authenticated;
grant execute on function public.cashbox_counter_movements(date,uuid) to authenticated;
