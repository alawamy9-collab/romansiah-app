drop policy movement_delete on public.manufacturing_movements;
create policy movement_delete on public.manufacturing_movements for delete to authenticated using(
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=manufacturing_movements.branch_id)
 and public.has_item_permission('stocktake_reports','department_reports','delete',created_by)
);
