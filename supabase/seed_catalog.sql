-- كتالوج أصناف الرومانسية - الفرع الرئيسي
-- تشغيل هذا الملف مرة واحدة من Supabase SQL Editor.
-- الاستعلام آمن لإعادة التشغيل: لا يكرر الصنف نفسه (الاسم + الوحدة + القسم).

-- أصناف الوجبات وأسعار البيع بالريال اليمني
INSERT INTO public.menu_items (name, unit, unit_price, is_active)
SELECT v.name, v.unit, v.unit_price, true
FROM (VALUES
  ('بروست', 'ربع', 1000::numeric),
  ('عصير ليم', 'قلاص', 100::numeric),
  ('دجاج شواية', 'ربع', 500::numeric),
  ('دجاج شواية', 'نصف', 1000::numeric),
  ('دجاج شواية', 'حبة كامل', 2000::numeric),
  ('رز مضغوط', 'نصف نفر', 200::numeric),
  ('رز مضغوط', 'نفر', 400::numeric)
) AS v(name, unit, unit_price)
WHERE NOT EXISTS (
  SELECT 1 FROM public.menu_items m
  WHERE m.name = v.name AND m.unit = v.unit
);

-- تحديث أسعار ووحدات الأصناف الموجودة مسبقاً أيضاً.
UPDATE public.menu_items AS m
SET unit_price = v.unit_price, is_active = true
FROM (VALUES
  ('بروست', 'ربع', 1000::numeric),
  ('عصير ليم', 'قلاص', 100::numeric),
  ('دجاج شواية', 'ربع', 500::numeric),
  ('دجاج شواية', 'نصف', 1000::numeric),
  ('دجاج شواية', 'حبة كامل', 2000::numeric),
  ('رز مضغوط', 'نصف نفر', 200::numeric),
  ('رز مضغوط', 'نفر', 400::numeric)
) AS v(name, unit, unit_price)
WHERE m.name = v.name AND m.unit = v.unit;

-- أصناف المخزن: الخضروات والفواكه بوحدتي الكيلو والجرام من شاشة الطلب.
INSERT INTO public.inventory_items (name, unit, category, is_active)
SELECT v.name, v.unit, v.category, true
FROM (VALUES
  ('طماط', 'كيلو', 'vegetables'),
  ('بطاط', 'كيلو', 'vegetables'),
  ('بصل', 'كيلو', 'vegetables'),
  ('ليمون', 'كيلو', 'vegetables'),
  ('ثوم يابس', 'كيلو', 'vegetables'),
  ('رمان', 'كيلو', 'fruits'),
  ('تفاح', 'كيلو', 'fruits'),
  ('عنب', 'كيلو', 'fruits'),
  ('عمباء فلفل', 'كيلو', 'fruits'),
  ('فراولة', 'كيلو', 'fruits'),
  ('سكر', 'كيلو', 'dry_goods'),
  ('أرز الديوان', 'كيلو', 'dry_goods'),
  ('شاهي الكابوس', 'علبة', 'dry_goods'),
  ('حليب الرضيع', 'علبة', 'dry_goods')
) AS v(name, unit, category)
WHERE NOT EXISTS (
  SELECT 1 FROM public.inventory_items i
  WHERE i.name = v.name AND i.category = v.category
);

UPDATE public.inventory_items AS i
SET is_active = true, unit = v.unit
FROM (VALUES
  ('طماط', 'كيلو', 'vegetables'),
  ('بطاط', 'كيلو', 'vegetables'),
  ('بصل', 'كيلو', 'vegetables'),
  ('ليمون', 'كيلو', 'vegetables'),
  ('ثوم يابس', 'كيلو', 'vegetables'),
  ('رمان', 'كيلو', 'fruits'),
  ('تفاح', 'كيلو', 'fruits'),
  ('عنب', 'كيلو', 'fruits'),
  ('عمباء فلفل', 'كيلو', 'fruits'),
  ('فراولة', 'كيلو', 'fruits'),
  ('سكر', 'كيلو', 'dry_goods'),
  ('أرز الديوان', 'كيلو', 'dry_goods'),
  ('شاهي الكابوس', 'علبة', 'dry_goods'),
  ('حليب الرضيع', 'علبة', 'dry_goods')
) AS v(name, unit, category)
WHERE i.name = v.name AND i.category = v.category;

-- تنبيه: وحدات الخضروات والفواكه متاحة في التطبيق (كيلو / جرام)،
-- ووحدات المواد الجافة (جرام / كيلو / علبة / حبة / كيس).
