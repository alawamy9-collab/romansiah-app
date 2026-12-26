-- Keep branch reads available while avoiding duplicate permissive SELECT policies.
drop policy if exists "managers manage item categories in own branch" on public.item_categories;
create policy "managers insert item categories in own branch" on public.item_categories for insert to authenticated
with check (branch_id = (select branch_id from public.my_profile()) and exists (select 1 from public.my_profile() p where lower(p.role) in ('owner','manager','admin','administrator','مدير','المدير')));
create policy "managers update item categories in own branch" on public.item_categories for update to authenticated
using (branch_id = (select branch_id from public.my_profile()) and exists (select 1 from public.my_profile() p where lower(p.role) in ('owner','manager','admin','administrator','مدير','المدير')))
with check (branch_id = (select branch_id from public.my_profile()) and exists (select 1 from public.my_profile() p where lower(p.role) in ('owner','manager','admin','administrator','مدير','المدير')));
create policy "managers delete item categories in own branch" on public.item_categories for delete to authenticated
using (branch_id = (select branch_id from public.my_profile()) and exists (select 1 from public.my_profile() p where lower(p.role) in ('owner','manager','admin','administrator','مدير','المدير')));

drop policy if exists "managers manage inventory items in own branch" on public.inventory_items;
create policy "managers insert inventory items in own branch" on public.inventory_items for insert to authenticated
with check (branch_id = (select branch_id from public.my_profile()) and exists (select 1 from public.my_profile() p where lower(p.role) in ('owner','manager','admin','administrator','مدير','المدير')));
create policy "managers update inventory items in own branch" on public.inventory_items for update to authenticated
using (branch_id = (select branch_id from public.my_profile()) and exists (select 1 from public.my_profile() p where lower(p.role) in ('owner','manager','admin','administrator','مدير','المدير')))
with check (branch_id = (select branch_id from public.my_profile()) and exists (select 1 from public.my_profile() p where lower(p.role) in ('owner','manager','admin','administrator','مدير','المدير')));
create policy "managers delete inventory items in own branch" on public.inventory_items for delete to authenticated
using (branch_id = (select branch_id from public.my_profile()) and exists (select 1 from public.my_profile() p where lower(p.role) in ('owner','manager','admin','administrator','مدير','المدير')));

drop policy if exists "managers manage menu items in own branch" on public.menu_items;
create policy "managers insert menu items in own branch" on public.menu_items for insert to authenticated
with check (branch_id = (select branch_id from public.my_profile()) and exists (select 1 from public.my_profile() p where lower(p.role) in ('owner','manager','admin','administrator','مدير','المدير')));
create policy "managers update menu items in own branch" on public.menu_items for update to authenticated
using (branch_id = (select branch_id from public.my_profile()) and exists (select 1 from public.my_profile() p where lower(p.role) in ('owner','manager','admin','administrator','مدير','المدير')))
with check (branch_id = (select branch_id from public.my_profile()) and exists (select 1 from public.my_profile() p where lower(p.role) in ('owner','manager','admin','administrator','مدير','المدير')));
create policy "managers delete menu items in own branch" on public.menu_items for delete to authenticated
using (branch_id = (select branch_id from public.my_profile()) and exists (select 1 from public.my_profile() p where lower(p.role) in ('owner','manager','admin','administrator','مدير','المدير')));
