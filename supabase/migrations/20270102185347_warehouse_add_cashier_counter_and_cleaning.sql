CREATE OR REPLACE FUNCTION public.warehouse_validate_order()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 p public.profiles; item public.inventory_items; l jsonb; link jsonb; previous jsonb; result jsonb:='[]'; f numeric; q numeric; r numeric; price numeric; discount numeric; iu text; line_id uuid; idx integer:=0; link_count integer;
begin
 if auth.uid() is null then raise exception 'يلزم تسجيل الدخول';end if;
 select * into p from public.profiles where id=auth.uid() and is_active and branch_id=new.branch_id;
 if not found then raise exception 'الفرع غير مصرح به';end if;
 if tg_op='INSERT' then
  new.created_by:=p.id;new.creator_name:=p.full_name;new.created_at:=now();new.version:=1;
 else
  if old.status='deleted' then raise exception 'المستند محذوف';end if;
  if new.branch_id<>old.branch_id or new.id<>old.id or new.created_by<>old.created_by then raise exception 'لا يمكن تغيير هوية المستند أو الفرع';end if;
  if new.version<>old.version+1 then raise exception 'تغير المستند؛ أعد فتحه قبل التعديل';end if;
  new.created_at:=old.created_at;new.creator_name:=old.creator_name;
  if old.status='approved' and new.status='draft' then raise exception 'لا يمكن تحويل مستند معتمد إلى مسودة';end if;
 end if;
 new.updated_at:=now();
 if new.department not in ('المضغوط','الرز الأبيض','المشكلات والملوخية','الطعميه','الفلافل','المطبق','الشوايه','الشواية','الشاورما','المشروبات الساخنه','المشروبات الساخنة','الكاونتر','المقبلات','العصائر','المشروبات البارده','المشروبات الباردة','البروست','المحروقات','الإضافات والنكهات','النكهات والإضافات','الخبز','كاونتر المحاسب','النظافة') then raise exception 'القسم غير صالح';end if;
 if new.image_data is null then new.image_hash:=null;
 elsif new.image_data !~ '^data:image/(png|jpeg|webp|gif|bmp);base64,' then raise exception 'صيغة الصورة غير مدعومة';
 else new.image_hash:=encode(sha256(decode(split_part(new.image_data,',',2),'base64')),'hex');end if;
 if new.status='deleted' then
  new.lines:=old.lines;new.image_data:=old.image_data;new.image_hash:=old.image_hash;new.approved_at:=old.approved_at;return new;
 end if;
 if new.status='draft' then new.approved_at:=null;return new;end if;
 if jsonb_array_length(new.lines)=0 then raise exception 'أضف صنفاً واحداً على الأقل';end if;
 for l in select value from jsonb_array_elements(new.lines) loop
  idx:=idx+1;
  line_id:=(l->>'id')::uuid;
  if line_id is null or exists(select 1 from jsonb_array_elements(result) x where x->>'id'=line_id::text) then raise exception 'معرف سطر مكرر أو مفقود';end if;
  q:=nullif(l->>'quantity','')::numeric;r:=nullif(l->>'remaining','')::numeric;
  price:=nullif(l->>'unit_price','')::numeric;discount:=nullif(l->>'discount','')::numeric;
  if q is null or q<0 or q>1000000000 or r<0 or r>1000000000 or price<0 or discount<0 or (discount is not null and (price is null or discount>q*price)) or q::text='NaN' or coalesce(r::text,'')='NaN' or coalesce(price::text,'')='NaN' or coalesce(discount::text,'')='NaN' then raise exception 'كمية أو سعر غير صالح في السطر %',idx;end if;
  if coalesce((l->>'confirmed')::boolean,false)=false then raise exception 'أكد مطابقة الصنف في السطر %',idx;end if;
  select * into item from public.inventory_items where id=(l->>'item_id')::uuid and branch_id=new.branch_id;
  if not found then raise exception 'الصنف غير موجود في الفرع في السطر %',idx;end if;
  previous:=null;
  if tg_op='UPDATE' and old.status='approved' and new.department=old.department then
   select x into previous from jsonb_array_elements(old.lines) x where x->>'id'=line_id::text and x->>'item_id'=item.id::text and x->>'unit'=l->>'unit';
  end if;
  if previous is not null then
   f:=(previous->>'consumption_factor')::numeric;link:=jsonb_build_object('material_name',previous->>'material_name','unit',previous->>'consumption_unit');
   l:=l||jsonb_build_object('catalog_name',previous->>'catalog_name','item_code',previous->>'item_code','barcode',previous->>'barcode','brand',previous->>'brand','pack',previous->>'pack');
  else
   if not item.is_active then raise exception 'الصنف موقوف في السطر %',idx;end if;
   select count(*) into link_count from jsonb_array_elements(item.warehouse_links) x where x->>'department'=new.department;
   if link_count<>1 then raise exception 'اربط الصنف بالقسم في دليل الأصناف قبل اعتماد السطر %',idx;end if;
   select x into link from jsonb_array_elements(item.warehouse_links) x where x->>'department'=new.department;
   iu:=coalesce(nullif(item.warehouse_issue_unit,''),item.unit);
   f:=public.warehouse_unit_factor(l->>'unit',iu,item.small_unit,item.large_unit,item.conversion_factor)*nullif(link->>'factor','')::numeric;
   l:=l||jsonb_build_object('catalog_name',item.name,'item_code',item.item_code,'barcode',item.barcode,'brand',item.warehouse_brand,'pack',item.warehouse_pack);
  end if;
  if f is null or f<=0 or f::text='NaN' or nullif(trim(link->>'material_name'),'') is null or nullif(trim(link->>'unit'),'') is null then raise exception 'معامل تحويل أو ارتباط غير صالح في السطر %',idx;end if;
  l:=l||jsonb_build_object('material_name',link->>'material_name','consumption_unit',link->>'unit','consumption_factor',f,'consumed_issue',round(q*f,6),'consumed_remaining',case when r is null then null else round(r*f,6) end,'quantity',q,'remaining',r,'unit_price',price,'discount',discount,'ordinal',idx);
  result:=result||jsonb_build_array(l);
 end loop;
 new.lines:=result;
 if tg_op='UPDATE' and old.approved_at is not null then new.approved_at:=old.approved_at;else new.approved_at:=now();end if;
 return new;
end;$function$
