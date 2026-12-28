drop index if exists public.manufacturing_recipe_one_basis_idx;

do $$
declare v_branch uuid; v_owner uuid;
begin
 select id,branch_id into v_owner,v_branch from public.profiles
 where is_active and lower(trim(coalesce(role,'')))='owner' order by created_at limit 1;
 if v_owner is null or v_branch is null then raise exception 'Active owner profile not found'; end if;

 insert into public.manufacturing_recipes(branch_id,department,product_name,output_quantity,output_unit,created_by,is_active)
 values
 (v_branch,'المضغوط','رز مضغوط',5.5,'نفر',v_owner,true),
 (v_branch,'المضغوط','دجاج مضغوط',1,'حبة',v_owner,true),
 (v_branch,'الرز الأبيض','رز أبيض',5.5,'نفر',v_owner,true),
 (v_branch,'المشكلات والملوخية','مشكل',3.5,'نفر',v_owner,true),
 (v_branch,'المشكلات والملوخية','ملوخية',2,'نفر',v_owner,true),
 (v_branch,'إنتاج الطعمية','طعمية',220,'حبة',v_owner,true)
 on conflict(branch_id,department,product_name) do update
 set output_quantity=excluded.output_quantity,output_unit=excluded.output_unit,is_active=true;

 delete from public.manufacturing_recipe_materials m
 using public.manufacturing_recipes r
 where m.recipe_id=r.id and r.branch_id=v_branch
 and ((r.department='المضغوط' and r.product_name in ('رز مضغوط','دجاج مضغوط'))
   or (r.department='الرز الأبيض' and r.product_name='رز أبيض')
   or (r.department='المشكلات والملوخية' and r.product_name in ('مشكل','ملوخية'))
   or (r.department='إنتاج الطعمية' and r.product_name='طعمية'));

 insert into public.manufacturing_recipe_materials(recipe_id,material_name,standard_quantity,standard_unit,is_yield_basis)
 select r.id,x.material_name,x.qty,x.unit,true
 from public.manufacturing_recipes r
 join (values
  ('المضغوط','رز مضغوط','رز الديوان',1::numeric,'كيلو'),
  ('المضغوط','دجاج مضغوط','حبة دجاج',1::numeric,'حبة'),
  ('الرز الأبيض','رز أبيض','رز الفخامة',1::numeric,'كيلو'),
  ('المشكلات والملوخية','مشكل','بطاط',1::numeric,'كيلو'),
  ('المشكلات والملوخية','ملوخية','ملوخية',1::numeric,'حبة'),
  ('إنتاج الطعمية','طعمية','حمص',1::numeric,'كيلو'),
  ('إنتاج الطعمية','طعمية','دال',1::numeric,'كيلو')
 ) as x(dept,product,material_name,qty,unit)
 on r.department=x.dept and r.product_name=x.product
 where r.branch_id=v_branch;
end $$;
