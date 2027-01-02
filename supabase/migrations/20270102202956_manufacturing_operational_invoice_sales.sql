create or replace function romansiah_private.manufacturing_operational_invoice_sales()
returns table(id uuid,branch_id uuid,sale_date date,invoice_id uuid,invoice_type text,product_name text,quantity numeric,unit text,category text)
language sql stable security definer set search_path = '' as $$
 select l.id,i.branch_id,coalesce(i.issue_date,(i.created_at at time zone 'Asia/Riyadh')::date),i.id,i.invoice_type,l.item_name,l.quantity,l.unit,
 (select case when count(distinct c.name)=1 then min(c.name) end
  from public.menu_items m join public.item_categories c on c.id=m.category_id
  where m.branch_id=i.branch_id and c.branch_id=i.branch_id and m.name=l.item_name and m.unit=l.unit)
 from public.invoices i join public.invoice_items l on l.invoice_id=i.id
 where i.invoice_type in ('delivery','nutrition') and i.status in ('printed','approved','completed') and l.quantity>0
 and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=i.branch_id)
 and (public.has_item_permission('stocktake_reports','department_reports','view',(select auth.uid()))
 or public.has_item_permission('stocktake_reports','create_report','view',(select auth.uid()))
 or public.has_item_permission('stocktake_reports','create_report','create',(select auth.uid())));
$$;
revoke all on function romansiah_private.manufacturing_operational_invoice_sales() from public,anon;
grant execute on function romansiah_private.manufacturing_operational_invoice_sales() to authenticated;
create or replace view public.manufacturing_operational_invoice_sales with (security_invoker=true) as
select * from romansiah_private.manufacturing_operational_invoice_sales();
revoke all on public.manufacturing_operational_invoice_sales from public,anon;
grant select on public.manufacturing_operational_invoice_sales to authenticated;