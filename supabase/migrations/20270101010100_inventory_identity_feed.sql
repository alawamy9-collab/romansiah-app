-- Append stable catalogue identity to the existing read-only ledger. No history rewrite.
create or replace view public.consumption_issue_feed with (security_invoker=true) as
 select id,branch_id,issue_date,department,material_name,issued_quantity,unit,notes,created_by,created_at,remaining_quantity,gross_issued_quantity,entered_gross_quantity,
 coalesce(balance_recorded_at,created_at) as recorded_at,null::uuid as source_order_id,null::text as source_document,0::int as source_ordinal,
 null::text as inventory_item_code
 from public.consumption_material_issues
 union all
 select (l->>'id')::uuid,o.branch_id,o.document_date,o.department,l->>'material_name',
 case when l->>'consumed_remaining' is null then (l->>'consumed_issue')::numeric else greatest(0,(l->>'consumed_issue')::numeric-(l->>'consumed_remaining')::numeric) end,
 l->>'consumption_unit',o.notes,o.created_by,o.created_at,(l->>'consumed_remaining')::numeric,(l->>'consumed_issue')::numeric,(l->>'consumed_issue')::numeric,
 o.approved_at,o.id,o.document_number,(l->>'ordinal')::int,
 coalesce(i.item_code::text,l->>'item_code')
 from public.warehouse_issue_orders o cross join lateral jsonb_array_elements(o.lines) l
 left join public.inventory_items i on i.id=(l->>'item_id')::uuid and i.branch_id=o.branch_id
 where o.status='approved';
