-- Preserve the physical department routes for approved delivery/nutrition tickets.
-- This is an index of original invoices, not another invoice or financial entry.
create table romansiah_private.department_invoice_routes(
 invoice_id uuid not null references public.invoices(id) on delete cascade,
 department text not null,
 primary key(invoice_id,department)
);
alter table romansiah_private.department_invoice_routes enable row level security;
revoke all on romansiah_private.department_invoice_routes from public,anon,authenticated;

create or replace function romansiah_private.ticket_department(p_name text)
returns text language sql immutable set search_path='' as $$
 select case
 when trim(p_name) in ('المشويات','الشوايه','الشواية') then 'الشوايه'
 when trim(p_name) in ('البورست','البروست') then 'البروست'
 when trim(p_name) in ('الشوارما','الشاورما') then 'الشاورما'
 when trim(p_name) in ('المشكلات','الملوخيه','الملوخية','الملوخيه/المشكلات','الملوخية/المشكلات') then 'الملوخيه/المشكلات'
 when trim(p_name) in ('النكهات والإضافات','النكهات والاضافات','الإضافات والنكهات','الاضافات والنكهات') then 'الإضافات والنكهات'
 when trim(p_name) in ('المشروبات الباردة','المشروبات البارده','المشروبات البراده','المشروبات البرادة') or trim(p_name) like 'العصائر%' then 'المشروبات البارده'
 when trim(p_name) in ('المشروبات الساخنه','المشروبات الساخنة') then 'المشروبات الساخنة'
 when trim(p_name) in ('الطعميه','الطعمية','إنتاج الطعمية') then 'الطعمية'
 when trim(p_name) in ('الأرز','الرز','الأرز الأبيض','الرز الأبيض') then 'الأرز'
 else coalesce(nullif(trim(p_name),''),'قسم غير محدد') end;
$$;
revoke all on function romansiah_private.ticket_department(text) from public,anon,authenticated;

-- Match the catalog used by the ticket printer. If there are duplicate menu
-- names with different departments, flag rather than guess a department.
create or replace function romansiah_private.refresh_department_invoice_routes(p_invoice_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v public.invoices;
begin
 select * into v from public.invoices where id=p_invoice_id for update;
 if not found then return;end if;
 delete from romansiah_private.department_invoice_routes where invoice_id=p_invoice_id;
 if v.invoice_type not in ('delivery','nutrition') or v.status<>'printed' then return;end if;
 insert into romansiah_private.department_invoice_routes(invoice_id,department)
 select distinct v.id,coalesce(case when routes.n=1 then routes.department end,'قسم غير محدد')
 from public.invoice_items l
 left join lateral(
  select count(distinct romansiah_private.ticket_department(c.name)) as n,
         min(romansiah_private.ticket_department(c.name)) as department
  from public.menu_items m join public.item_categories c on c.id=m.category_id and c.branch_id=v.branch_id
  where m.branch_id=v.branch_id and m.name=l.item_name
    and (m.is_active or not exists(select 1 from public.menu_items a where a.branch_id=v.branch_id and a.name=l.item_name and a.is_active))
 ) routes on true
 where l.invoice_id=v.id
 on conflict do nothing;
end $$;
revoke all on function romansiah_private.refresh_department_invoice_routes(uuid) from public,anon,authenticated;

create or replace function romansiah_private.invoice_route_on_header()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.invoice_type in ('delivery','nutrition') and new.status='printed' then perform romansiah_private.refresh_department_invoice_routes(new.id);end if;
 elsif old.status is distinct from new.status or old.invoice_type is distinct from new.invoice_type or old.branch_id is distinct from new.branch_id then
  perform romansiah_private.refresh_department_invoice_routes(new.id);
 end if;
 return new;
end $$;
create trigger department_route_invoice_header after insert or update of status,invoice_type,branch_id on public.invoices
 for each row execute function romansiah_private.invoice_route_on_header();

create or replace function romansiah_private.invoice_route_on_line()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' or (tg_op='UPDATE' and old.invoice_id is distinct from new.invoice_id) then
  if exists(select 1 from public.invoices i where i.id=old.invoice_id and i.invoice_type in ('delivery','nutrition') and i.status='printed') then perform romansiah_private.refresh_department_invoice_routes(old.invoice_id);end if;
 end if;
 if tg_op<>'DELETE' then
  if exists(select 1 from public.invoices i where i.id=new.invoice_id and i.invoice_type in ('delivery','nutrition') and i.status='printed') then perform romansiah_private.refresh_department_invoice_routes(new.invoice_id);end if;
 end if;
 return null;
end $$;
create trigger department_route_invoice_line after insert or update of item_name,invoice_id or delete on public.invoice_items
 for each row execute function romansiah_private.invoice_route_on_line();
revoke all on function romansiah_private.invoice_route_on_header(),romansiah_private.invoice_route_on_line() from public,anon,authenticated;

-- Existing printed invoices are included without altering their original data.
do $$ declare r record;begin
 for r in select id from public.invoices where invoice_type in ('delivery','nutrition') and status='printed' loop
  perform romansiah_private.refresh_department_invoice_routes(r.id);
 end loop;
end $$;

create or replace function public.department_system_invoice_numbers(p_date date)
returns table(department text,number text)
language sql stable security definer set search_path='' as $$
 select distinct t.department,translate(trim(i.invoice_number),'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789')
 from public.profiles p
 join public.invoices i on i.branch_id=p.branch_id
 join romansiah_private.department_invoice_routes t on t.invoice_id=i.id
 where p.id=auth.uid() and p.is_active and romansiah_private.section_allowed('department_invoice_matches')
 and i.invoice_type in ('delivery','nutrition') and i.status='printed' and i.issue_date=p_date
 and nullif(trim(i.invoice_number),'') is not null
 order by 1,2;
$$;
revoke all on function public.department_system_invoice_numbers(date) from public,anon,authenticated;
grant execute on function public.department_system_invoice_numbers(date) to authenticated;

-- Check the live source at save time. A previously approved snapshot is never
-- changed when a source invoice is added, cancelled or edited.
create or replace function romansiah_private.guard_department_operational_feed()
returns trigger language plpgsql security definer set search_path='' as $$
declare live_numbers text[]; provided_numbers text[];
begin
 if new.status not in ('draft','approved') then return new;end if;
 select coalesce(array_agg(distinct translate(trim(i.invoice_number),'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789') order by translate(trim(i.invoice_number),'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789')),array[]::text[]) into live_numbers
 from romansiah_private.department_invoice_routes t join public.invoices i on i.id=t.invoice_id
 where i.branch_id=new.branch_id and i.issue_date=new.match_date and i.status='printed' and i.invoice_type in ('delivery','nutrition')
 and t.department=romansiah_private.ticket_department(new.department) and nullif(trim(i.invoice_number),'') is not null;
 select coalesce(array_agg(distinct x->>'number' order by x->>'number'),array[]::text[]) into provided_numbers
 from jsonb_array_elements(new.expected) x where x->>'source' in ('app','both');
 if live_numbers is distinct from provided_numbers then
  raise exception 'تغيرت فواتير التوصيل والتغذية لهذا القسم؛ حدّث فواتير النظام وراجع العدد قبل الحفظ';
 end if;
 return new;
end $$;
revoke all on function romansiah_private.guard_department_operational_feed() from public,anon,authenticated;
create trigger department_operational_feed_guard before insert or update on public.department_invoice_matches
 for each row execute function romansiah_private.guard_department_operational_feed();
