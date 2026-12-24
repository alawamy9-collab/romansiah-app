-- Seed the requested stock-only catalog for the active branch.
-- Vegetables and fruits use kilogram as their default unit.
-- Dry goods support gram, kilogram, can, piece, and bag in the request editor.
insert into public.inventory_items (branch_id, name, unit, category, is_active)
select p.branch_id, x.name, x.unit, x.category, true
from (
  select distinct branch_id from public.profiles
  where is_active = true and branch_id is not null
) p
cross join (values
  ('طماط','كيلو','vegetables'),
  ('بطاط','كيلو','vegetables'),
  ('بصل','كيلو','vegetables'),
  ('ليمون','كيلو','vegetables'),
  ('ثوم يابس','كيلو','vegetables'),
  ('رمان','كيلو','fruits'),
  ('تفاح','كيلو','fruits'),
  ('عنب','كيلو','fruits'),
  ('عمباء فلفل','كيلو','fruits'),
  ('فراولة','كيلو','fruits'),
  ('سكر','كيلو','dry_goods'),
  ('أرز الديوان','كيلو','dry_goods'),
  ('شاهي الكابوس','كيلو','dry_goods'),
  ('حليب الرضيع','كيلو','dry_goods')
) as x(name, unit, category)
on conflict (branch_id, name) do update
set unit = excluded.unit,
    category = excluded.category,
    is_active = true;
