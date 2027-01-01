alter table public.department_invoice_matches
 add column physical_count integer check (physical_count>=0),
 add column verification_mode text not null default 'legacy' check (verification_mode in ('legacy','count','numbers'));

-- Preserve legacy records and keep the original RPC for older clients, but use a
-- separate checked endpoint for the new counting workflow.
create or replace function public.save_department_invoice_count_match(
 p_department text,p_date date,p_expected jsonb,p_actual jsonb,p_physical_count integer,
 p_mode text,p_notes text,p_manager text,p_status text,p_updated_at timestamptz default null
) returns uuid language plpgsql security definer set search_path='' as $$
declare
 u public.profiles; r public.department_invoice_matches; rid uuid;
 expected_count integer; checked_count integer;
begin
 select * into u from public.profiles where id=auth.uid() and is_active;
 if not found or not romansiah_private.section_allowed('department_invoice_matches') then raise exception 'لا تملك الصلاحية';end if;
 if coalesce(length(trim(p_department)),0) not between 1 and 100 or p_date is null
  or p_date>timezone('Asia/Aden',now())::date or p_status is null or p_status not in ('draft','approved','cancelled')
  or p_mode is null or p_mode not in ('count','numbers') or p_physical_count<0
  or p_expected is null or jsonb_typeof(p_expected)<>'array' or p_actual is null or jsonb_typeof(p_actual)<>'array'
  or length(p_expected::text)+length(p_actual::text)>2000000 then raise exception 'بيانات المطابقة غير صالحة';end if;

 perform pg_advisory_xact_lock(hashtextextended(u.branch_id::text||p_department||p_date::text,0));
 select * into r from public.department_invoice_matches where branch_id=u.branch_id and department=p_department and match_date=p_date for update;
 if r.id is not null then
  if r.updated_at is distinct from p_updated_at or r.status='cancelled' or (r.status='approved' and p_status<>'cancelled') then raise exception 'حدّث المطابقة أو ألغ اعتمادها أولاً';end if;
  if not public.has_item_permission('department_invoice_matches','matches',case when p_status='cancelled' then 'delete' else 'edit' end,r.created_by) then raise exception 'لا تملك صلاحية التعديل';end if;
 else
  if p_status='cancelled' or not public.has_item_permission('department_invoice_matches','matches','create',u.id) then raise exception 'لا تملك صلاحية الإضافة';end if;
 end if;

 if p_status='cancelled' then
  if r.status<>'approved' then raise exception 'لا يمكن إلغاء إلا المطابقة المعتمدة';end if;
  update public.department_invoice_matches set status='cancelled',updated_at=now() where id=r.id;
  return r.id;
 end if;
 if exists(select 1 from jsonb_array_elements(p_expected||p_actual) x where jsonb_typeof(x)<>'object' or
  coalesce(x->>'number','') !~ '^[[:alnum:]][[:alnum:]./_-]{0,99}$' or not (x->>'number' ~ '[0-9]')) then
  raise exception 'أرقام الفواتير غير صالحة';
 end if;
 select count(distinct x->>'number') into expected_count from jsonb_array_elements(p_expected) x;
 select count(distinct x->>'number') into checked_count from jsonb_array_elements(p_actual) x;
 if expected_count<>jsonb_array_length(p_expected) or checked_count<>jsonb_array_length(p_actual) then raise exception 'لا يجوز تكرار رقم الفاتورة';end if;
 if p_mode='count' then
  if p_physical_count is null or p_physical_count<>expected_count or checked_count<>0 then raise exception 'المطابقة بالعدد تتطلب تساوي العددين دون تسجيل فحص أرقام';end if;
 else
  if p_physical_count is not null and checked_count>p_physical_count then raise exception 'عدد الفواتير المحددة أكبر من العدد الفعلي';end if;
  if p_physical_count is not null and p_physical_count=expected_count then raise exception 'عند تساوي العددين استخدم المطابقة بالعدد';end if;
  if p_status='approved' and (p_physical_count is null or checked_count<>p_physical_count) then raise exception 'أكمل فحص جميع الفواتير الفعلية قبل الاعتماد';end if;
 end if;
 if p_status='approved' and p_physical_count is null then raise exception 'أدخل العدد الفعلي قبل الاعتماد';end if;
 insert into public.department_invoice_matches(branch_id,department,match_date,expected,actual,physical_count,verification_mode,notes,manager_name,status,created_by,approved_at,approved_by)
 values(u.branch_id,p_department,p_date,p_expected,p_actual,p_physical_count,p_mode,left(coalesce(p_notes,''),10000),left(coalesce(p_manager,''),150),p_status,u.id,case when p_status='approved' then now() end,case when p_status='approved' then u.id end)
 on conflict(branch_id,department,match_date) do update set
 expected=excluded.expected,actual=excluded.actual,physical_count=excluded.physical_count,verification_mode=excluded.verification_mode,
 notes=excluded.notes,manager_name=excluded.manager_name,status=excluded.status,updated_at=now(),approved_at=excluded.approved_at,approved_by=excluded.approved_by
 returning id into rid;
 return rid;
end $$;
revoke all on function public.save_department_invoice_count_match(text,date,jsonb,jsonb,integer,text,text,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.save_department_invoice_count_match(text,date,jsonb,jsonb,integer,text,text,text,text,timestamptz) to authenticated;

-- Legacy clients cannot overwrite counting records with inconsistent old-style payloads.
create or replace function romansiah_private.guard_department_match_count()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.verification_mode<>'legacy' and new.verification_mode='legacy' then
  raise exception 'حدّث التطبيق لاستخدام طريقة المطابقة الجديدة';
 end if;
 if new.verification_mode='count' and (new.physical_count is null or new.physical_count<>jsonb_array_length(new.expected) or jsonb_array_length(new.actual)<>0) then
  raise exception 'بيانات المطابقة بالعدد غير متوافقة';
 end if;
 if new.verification_mode='numbers' and (new.physical_count is not null and jsonb_array_length(new.actual)>new.physical_count
  or new.status='approved' and (new.physical_count is null or jsonb_array_length(new.actual)<>new.physical_count)) then
  raise exception 'أكمل فحص الفواتير الفعلية';
 end if;
 return new;
end $$;
revoke all on function romansiah_private.guard_department_match_count() from public,anon,authenticated;
create trigger department_count_consistency before update on public.department_invoice_matches for each row execute function romansiah_private.guard_department_match_count();

CREATE OR REPLACE FUNCTION public.save_department_invoice_match(p_department text, p_date date, p_expected jsonb, p_actual jsonb, p_notes text, p_manager text, p_status text, p_updated_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u public.profiles;r public.department_invoice_matches; rid uuid;
begin
 select * into u from public.profiles where id=auth.uid() and is_active;
 if not found or not romansiah_private.section_allowed('department_invoice_matches') then raise exception 'لا تملك الصلاحية';end if;
 if coalesce(length(trim(p_department)),0) not between 1 and 100 or p_date is null or p_date>current_date or p_status not in ('draft','approved','cancelled') or jsonb_typeof(p_expected)<>'array' or jsonb_typeof(p_actual)<>'array' or length(p_expected::text)+length(p_actual::text)>2000000 then raise exception 'بيانات المطابقة غير صالحة';end if;
 perform pg_advisory_xact_lock(hashtextextended(u.branch_id::text||p_department||p_date::text,0));
 select * into r from public.department_invoice_matches where branch_id=u.branch_id and department=p_department and match_date=p_date for update;
 if r.id is not null then
  if r.verification_mode<>'legacy' then raise exception 'حدّث التطبيق لاستخدام طريقة المطابقة الجديدة';end if;
  if r.updated_at is distinct from p_updated_at or r.status='cancelled' or (r.status='approved' and p_status<>'cancelled') then raise exception 'حدّث المطابقة أو ألغ اعتمادها أولاً';end if;
  if not public.has_item_permission('department_invoice_matches','matches',case when p_status='cancelled' then 'delete' else 'edit' end,r.created_by) then raise exception 'لا تملك صلاحية التعديل';end if;
 else
  if p_status='cancelled' or not public.has_item_permission('department_invoice_matches','matches','create',u.id) then raise exception 'لا تملك صلاحية الإضافة';end if;
 end if;
 insert into public.department_invoice_matches(branch_id,department,match_date,expected,actual,notes,manager_name,status,created_by,approved_at,approved_by)
 values(u.branch_id,p_department,p_date,p_expected,p_actual,left(coalesce(p_notes,''),10000),left(coalesce(p_manager,''),150),p_status,u.id,case when p_status='approved' then now() end,case when p_status='approved' then u.id end)
 on conflict(branch_id,department,match_date) do update set expected=case when p_status='cancelled' then department_invoice_matches.expected else excluded.expected end,actual=case when p_status='cancelled' then department_invoice_matches.actual else excluded.actual end,notes=excluded.notes,manager_name=excluded.manager_name,status=excluded.status,updated_at=now(),approved_at=coalesce(department_invoice_matches.approved_at,excluded.approved_at),approved_by=coalesce(department_invoice_matches.approved_by,excluded.approved_by) returning id into rid;
 return rid;
end; $function$;
