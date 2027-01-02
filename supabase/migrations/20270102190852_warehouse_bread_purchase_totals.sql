-- Read only date and quantity for the signed-in branch, not invoice prices or supplier details.
create schema if not exists warehouse_stock_private;
revoke all on schema warehouse_stock_private from public, anon;
grant usage on schema warehouse_stock_private to authenticated;

create or replace function warehouse_stock_private.bread_purchase_totals(p_to date)
returns table(purchase_date date,quantity numeric)
language sql stable security definer set search_path = ''
as $$
 select i.issue_date, sum(l.quantity)::numeric
 from public.profiles p
 join public.invoices i on i.branch_id=p.branch_id
 join public.invoice_items l on l.invoice_id=i.id
 join public.inventory_items item on item.branch_id=p.branch_id and item.item_code='1604095'
 where p.id=auth.uid() and p.is_active
   and p_to is not null and i.issue_date<=p_to
   and i.invoice_type='purchase' and i.status in ('pending','approved','completed','printed')
   and public.warehouse_unit_key(l.unit)='كيس'
   and (
      regexp_replace(translate(trim(l.item_name),'أإآىة','ااايه'),'[[:space:]]+',' ','g') in ('الخبز العيش','خبز عيش','خبز العيش','الخبز عيش')
      or lower(trim(l.item_name))=lower(trim(item.name))
      or exists (select 1 from unnest(coalesce(item.warehouse_aliases,array[]::text[])) alias where lower(trim(alias))=lower(trim(l.item_name)))
   )
 group by i.issue_date
$$;
revoke all on function warehouse_stock_private.bread_purchase_totals(date) from public, anon;
grant execute on function warehouse_stock_private.bread_purchase_totals(date) to authenticated;

create or replace function public.warehouse_bread_purchase_totals(p_to date)
returns table(purchase_date date,quantity numeric)
language sql stable security invoker set search_path = ''
as $$ select * from warehouse_stock_private.bread_purchase_totals(p_to) $$;
revoke all on function public.warehouse_bread_purchase_totals(date) from public, anon;
grant execute on function public.warehouse_bread_purchase_totals(date) to authenticated;
