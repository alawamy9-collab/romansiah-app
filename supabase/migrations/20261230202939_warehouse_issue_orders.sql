-- Phase one: enrich the existing item catalog and project approved stock issues
-- into manufacturing without overwriting legacy manual rows.
alter table public.inventory_items
 add column warehouse_brand text,
 add column warehouse_pack text,
 add column warehouse_price numeric(18,6) check(warehouse_price>=0),
 add column warehouse_issue_unit text,
 add column warehouse_aliases text[] not null default '{}',
 add column warehouse_links jsonb not null default '[]'::jsonb check(jsonb_typeof(warehouse_links)='array');
alter table public.consumption_material_issues add column balance_recorded_at timestamptz;
create function public.warehouse_record_manual_balance() returns trigger language plpgsql set search_path='' as $$
begin new.balance_recorded_at:=now();return new;end;$$;
create trigger warehouse_manual_balance_time before insert or update on public.consumption_material_issues for each row execute function public.warehouse_record_manual_balance();

create table public.warehouse_issue_orders (
 id uuid primary key default gen_random_uuid(),
 branch_id uuid not null references public.branches(id),
 department text not null,
 document_date date not null,
 document_number text,
 reference_number text,
 cost_center text,
 notes text,
 source text not null default 'manual' check(source in ('manual','camera','upload')),
 status text not null default 'draft' check(status in ('draft','approved','deleted')),
 lines jsonb not null default '[]'::jsonb check(jsonb_typeof(lines)='array' and jsonb_array_length(lines)<=500),
 image_data text check(image_data is null or length(image_data)<=18000000),
 image_hash text,
 created_by uuid not null default auth.uid() references public.profiles(id),
 creator_name text not null default '',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 approved_at timestamptz,
 version integer not null default 1,
 check(length(trim(department))>0)
);
create index warehouse_issue_orders_branch_date on public.warehouse_issue_orders(branch_id,document_date,department);
create unique index warehouse_issue_orders_number on public.warehouse_issue_orders(branch_id,document_date,lower(btrim(translate(document_number,'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789')))) where status<>'deleted' and nullif(btrim(document_number),'') is not null;
create unique index warehouse_issue_orders_image on public.warehouse_issue_orders(branch_id,image_hash) where status<>'deleted' and image_hash is not null;
create table public.warehouse_issue_audit (
 id bigint generated always as identity primary key,
 branch_id uuid not null references public.branches(id),
 entity text not null,
 entity_id uuid not null,
 action text not null,
 actor_id uuid,
 happened_at timestamptz not null default now(),
 old_data jsonb,
 new_data jsonb
);
alter table public.warehouse_issue_orders enable row level security;
alter table public.warehouse_issue_audit enable row level security;
revoke all on public.warehouse_issue_orders,public.warehouse_issue_audit from public,anon,authenticated;
grant select,insert,update on public.warehouse_issue_orders to authenticated;
grant select on public.warehouse_issue_audit to authenticated;
create policy warehouse_orders_read on public.warehouse_issue_orders for select to authenticated using(
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=warehouse_issue_orders.branch_id
 and (warehouse_issue_orders.status='approved' or p.id=warehouse_issue_orders.created_by or lower(trim(p.role)) in ('owner','manager','admin','administrator','مدير','المدير')))
);
create policy warehouse_orders_insert on public.warehouse_issue_orders for insert to authenticated with check(
 created_by=(select auth.uid()) and status<>'deleted' and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=warehouse_issue_orders.branch_id)
 and public.has_item_permission('stocktake_reports','create_report','create',created_by)
);
create policy warehouse_orders_update on public.warehouse_issue_orders for update to authenticated using(
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=warehouse_issue_orders.branch_id and (p.id=warehouse_issue_orders.created_by or lower(trim(p.role)) in ('owner','manager','admin','administrator','مدير','المدير')))
 and public.has_item_permission('stocktake_reports','create_report','create',created_by)
) with check (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=warehouse_issue_orders.branch_id and (p.id=warehouse_issue_orders.created_by or lower(trim(p.role)) in ('owner','manager','admin','administrator','مدير','المدير')))
 and public.has_item_permission('stocktake_reports','create_report','create',created_by)
);
create policy warehouse_audit_read on public.warehouse_issue_audit for select to authenticated using(
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=warehouse_issue_audit.branch_id and lower(trim(p.role)) in ('owner','manager','admin','administrator','مدير','المدير'))
);

-- Normalize only units, never different material names. Custom pack conversions
-- must be explicitly saved in the catalog.
create function public.warehouse_unit_key(u text) returns text language sql immutable set search_path='' as $$
 select case regexp_replace(translate(lower(btrim(coalesce(u,''))),'ةأإآ','هااا'),'\s+',' ','g')
 when 'كيلو' then 'kg' when 'كيلوجرام' then 'kg' when 'كجم' then 'kg' when 'كغ' then 'kg'
 when 'جرام' then 'g' when 'غرام' then 'g' when 'جم' then 'g'
 when 'لتر' then 'l' when 'لترات' then 'l' when 'مل' then 'ml' when 'مليلتر' then 'ml'
 when 'حبه' then 'pc' when 'حبات' then 'pc' when 'قطعه' then 'pc' when 'عدد' then 'pc' when 'رغيف' then 'pc'
 when 'علبه' then 'box' when 'علب' then 'box' when 'اكياس' then 'كيس'
 else regexp_replace(translate(lower(btrim(coalesce(u,''))),'ةأإآ','هااا'),'\s+',' ','g') end
$$;
create function public.warehouse_unit_factor(f text,t text,small text,large text,ratio numeric) returns numeric language sql immutable set search_path='' as $$
 select case
 when public.warehouse_unit_key(f)='' or public.warehouse_unit_key(t)='' then null
 when public.warehouse_unit_key(f)=public.warehouse_unit_key(t) then 1
 when public.warehouse_unit_key(f)='kg' and public.warehouse_unit_key(t)='g' then 1000
 when public.warehouse_unit_key(f)='g' and public.warehouse_unit_key(t)='kg' then .001
 when public.warehouse_unit_key(f)='l' and public.warehouse_unit_key(t)='ml' then 1000
 when public.warehouse_unit_key(f)='ml' and public.warehouse_unit_key(t)='l' then .001
 when ratio>0 and public.warehouse_unit_key(f)=public.warehouse_unit_key(large) and public.warehouse_unit_key(t)=public.warehouse_unit_key(small) then ratio
 when ratio>0 and public.warehouse_unit_key(f)=public.warehouse_unit_key(small) and public.warehouse_unit_key(t)=public.warehouse_unit_key(large) then 1/ratio
 else null end
$$;

create function public.warehouse_validate_order() returns trigger language plpgsql set search_path='' as $$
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
 if new.department not in ('المضغوط','الرز الأبيض','المشكلات والملوخية','الطعميه','الفلافل','المطبق','الشوايه','الشواية','الشاورما','المشروبات الساخنه','المشروبات الساخنة','الكاونتر','المقبلات','العصائر','المشروبات البارده','المشروبات الباردة','البروست','المحروقات','الإضافات والنكهات','النكهات والإضافات','الخبز') then raise exception 'القسم غير صالح';end if;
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
end;$$;
create trigger warehouse_validate_order before insert or update on public.warehouse_issue_orders for each row execute function public.warehouse_validate_order();

-- Non-public trigger function; no direct API can forge audit records.
create schema if not exists warehouse_private;
revoke all on schema warehouse_private from public,anon,authenticated;
create function warehouse_private.audit_change() returns trigger language plpgsql security definer set search_path='' as $$
declare oldj jsonb;newj jsonb; actor uuid; a text;
begin
 actor:=auth.uid();
 if tg_op<>'INSERT' then oldj:=to_jsonb(old)-'image_data';end if;
 if tg_op<>'DELETE' then newj:=to_jsonb(new)-'image_data';end if;
 a:=lower(tg_op);
 if tg_table_name='warehouse_issue_orders' then
  if newj->>'status'='deleted' then a:='delete';elsif newj->>'status'='approved' and coalesce(oldj->>'status','')<>'approved' then a:='approve';end if;
 end if;
 insert into public.warehouse_issue_audit(branch_id,entity,entity_id,action,actor_id,old_data,new_data)
 values(coalesce(newj->>'branch_id',oldj->>'branch_id')::uuid,tg_table_name,coalesce(newj->>'id',oldj->>'id')::uuid,a,actor,oldj,newj);
 return null;
end;$$;
create trigger warehouse_order_audit after insert or update on public.warehouse_issue_orders for each row execute function warehouse_private.audit_change();
create trigger warehouse_item_audit after insert or update or delete on public.inventory_items for each row execute function warehouse_private.audit_change();
create function warehouse_private.protect_used_item() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.warehouse_issue_orders o cross join lateral jsonb_array_elements(o.lines) l where l->>'item_id'=old.id::text)
 or exists(select 1 from public.consumption_material_issues m where m.branch_id=old.branch_id and (m.material_name=old.name or exists(select 1 from jsonb_array_elements(old.warehouse_links) l where l->>'department'=m.department and l->>'material_name'=m.material_name)))
 or exists(select 1 from public.manufacturing_recipes r join public.manufacturing_recipe_materials m on m.recipe_id=r.id where r.branch_id=old.branch_id and m.material_name=old.name)
 then raise exception 'الصنف مرتبط بأوامر صرف؛ أوقفه بدلاً من حذفه';end if;
 return old;
end;$$;
create trigger warehouse_protect_used_item before delete on public.inventory_items for each row execute function warehouse_private.protect_used_item();

-- Read-only ledger: each approved order contributes once; draft/deleted orders
-- contribute nothing. A null remaining value is not a confirmed zero.
create view public.consumption_issue_feed with (security_invoker=true) as
 select id,branch_id,issue_date,department,material_name,issued_quantity,unit,notes,created_by,created_at,remaining_quantity,gross_issued_quantity,entered_gross_quantity,
 coalesce(balance_recorded_at,created_at) as recorded_at,null::uuid as source_order_id,null::text as source_document,0::int as source_ordinal
 from public.consumption_material_issues
 union all
 select (l->>'id')::uuid,o.branch_id,o.document_date,o.department,l->>'material_name',
 case when l->>'consumed_remaining' is null then (l->>'consumed_issue')::numeric else greatest(0,(l->>'consumed_issue')::numeric-(l->>'consumed_remaining')::numeric) end,
 l->>'consumption_unit',o.notes,o.created_by,o.created_at,(l->>'consumed_remaining')::numeric,(l->>'consumed_issue')::numeric,(l->>'consumed_issue')::numeric,
 o.approved_at,o.id,o.document_number,(l->>'ordinal')::int
 from public.warehouse_issue_orders o cross join lateral jsonb_array_elements(o.lines) l where o.status='approved';
revoke all on public.consumption_issue_feed from public,anon;
grant select on public.consumption_issue_feed to authenticated;

-- Confirmations remain branch- and department-specific; no automatic catalog creation.
create view public.warehouse_learned_aliases with (security_invoker=true) as
 select distinct o.branch_id,o.department,(l->>'item_id')::uuid as item_id,l->>'read_name' as alias
 from public.warehouse_issue_orders o cross join lateral jsonb_array_elements(o.lines) l
 where o.status='approved' and nullif(btrim(l->>'read_name'),'') is not null and (l->>'confirmed')::boolean=true;
revoke all on public.warehouse_learned_aliases from public,anon;
grant select on public.warehouse_learned_aliases to authenticated;
