-- Keep a private history of every change/deletion, including older client RPCs.
create table romansiah_private.department_match_history(
 id uuid primary key default gen_random_uuid(),
 match_id uuid not null,
 branch_id uuid not null,
 actor_id uuid,
 operation text not null check(operation in ('UPDATE','DELETE')),
 previous_record jsonb not null,
 next_record jsonb,
 changed_at timestamptz not null default now()
);
create index department_match_history_record on romansiah_private.department_match_history(match_id,changed_at);
alter table romansiah_private.department_match_history enable row level security;
revoke all on romansiah_private.department_match_history from public,anon,authenticated;

create or replace function romansiah_private.protect_department_match_final()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and (old.status in ('approved','cancelled') or old.approved_at is not null) and
  not exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_active and lower(trim(p.role))='owner') then
  raise exception 'تعديل أو حذف المطابقة المعتمدة أو الملغاة متاح للمدير العام فقط' using errcode='42501';
 end if;
 if tg_op='DELETE' then return old;end if;
 -- Retain the fact of a prior approval even if an older client saves a new draft.
 if old.approved_at is not null and new.approved_at is null then
  new.approved_at:=old.approved_at;new.approved_by:=old.approved_by;
 end if;
 return new;
end $$;
revoke all on function romansiah_private.protect_department_match_final() from public,anon,authenticated;
create trigger department_match_final_lock before update or delete on public.department_invoice_matches for each row execute function romansiah_private.protect_department_match_final();

create or replace function romansiah_private.audit_department_match()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into romansiah_private.department_match_history(match_id,branch_id,actor_id,operation,previous_record,next_record)
 values(old.id,old.branch_id,auth.uid(),tg_op,to_jsonb(old),case when tg_op='UPDATE' then to_jsonb(new) else null end);
 return null;
end $$;
revoke all on function romansiah_private.audit_department_match() from public,anon,authenticated;
create trigger department_match_history after update or delete on public.department_invoice_matches for each row execute function romansiah_private.audit_department_match();

-- Edit by stable record ID: changing date/department moves the existing record,
-- does not create a duplicate, and preserves creator and previous audit history.
create or replace function public.edit_department_invoice_match(
 p_id uuid,p_updated_at timestamptz,p_department text,p_date date,p_expected jsonb,p_actual jsonb,
 p_physical_count integer,p_mode text,p_notes text,p_manager text,p_status text
) returns uuid language plpgsql security definer set search_path='' as $$
declare u public.profiles; r public.department_invoice_matches; expected_count integer; checked_count integer;
begin
 select * into u from public.profiles where id=auth.uid() and is_active;
 if not found or not romansiah_private.section_allowed('department_invoice_matches') then raise exception 'لا تملك الصلاحية';end if;
 select * into r from public.department_invoice_matches where id=p_id and branch_id=u.branch_id for update;
 if not found then raise exception 'المطابقة غير موجودة في فرعك';end if;
 if r.updated_at is distinct from p_updated_at then raise exception 'تم تغيير المطابقة؛ حدّث البيانات أولاً';end if;
 if (r.status in ('approved','cancelled') or r.approved_at is not null) and lower(trim(u.role)) is distinct from 'owner' then
  raise exception 'تعديل المطابقة المعتمدة أو الملغاة متاح للمدير العام فقط';end if;
 if not public.has_item_permission('department_invoice_matches','matches','edit',r.created_by) then raise exception 'لا تملك صلاحية التعديل';end if;
 if coalesce(length(trim(p_department)),0) not between 1 and 100 or p_date is null or p_date>timezone('Asia/Aden',now())::date
  or p_status is null or p_status not in ('draft','approved') or p_mode is null or p_mode not in ('count','numbers')
  or p_physical_count<0 or p_expected is null or jsonb_typeof(p_expected)<>'array'
  or p_actual is null or jsonb_typeof(p_actual)<>'array' or length(p_expected::text)+length(p_actual::text)>2000000 then
  raise exception 'بيانات المطابقة غير صالحة';end if;
 if exists(select 1 from jsonb_array_elements(p_expected||p_actual) x where jsonb_typeof(x)<>'object'
  or coalesce(x->>'number','') !~ '^[[:alnum:]][[:alnum:]./_-]{0,99}$' or not (x->>'number' ~ '[0-9]')) then raise exception 'أرقام الفواتير غير صالحة';end if;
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
 if exists(select 1 from public.department_invoice_matches where branch_id=u.branch_id and department=trim(p_department) and match_date=p_date and id<>r.id) then
  raise exception 'توجد مطابقة أخرى لهذا القسم والتاريخ؛ لا يمكن دمجهما تلقائياً';end if;
 begin
  update public.department_invoice_matches set department=trim(p_department),match_date=p_date,expected=p_expected,actual=p_actual,
   physical_count=p_physical_count,verification_mode=p_mode,notes=left(coalesce(p_notes,''),10000),manager_name=left(coalesce(p_manager,''),150),
   status=p_status,updated_at=clock_timestamp(),approved_at=case when p_status='approved' then now() else r.approved_at end,
   approved_by=case when p_status='approved' then u.id else r.approved_by end where id=r.id;
 exception when unique_violation then raise exception 'توجد مطابقة أخرى لهذا القسم والتاريخ';end;
 return r.id;
end $$;
revoke all on function public.edit_department_invoice_match(uuid,timestamptz,text,date,jsonb,jsonb,integer,text,text,text,text) from public,anon,authenticated;
grant execute on function public.edit_department_invoice_match(uuid,timestamptz,text,date,jsonb,jsonb,integer,text,text,text,text) to authenticated;

create or replace function public.delete_department_invoice_match(p_id uuid,p_updated_at timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare u public.profiles; r public.department_invoice_matches;
begin
 select * into u from public.profiles where id=auth.uid() and is_active;
 if not found or not romansiah_private.section_allowed('department_invoice_matches') then raise exception 'لا تملك الصلاحية';end if;
 select * into r from public.department_invoice_matches where id=p_id and branch_id=u.branch_id for update;
 if not found then raise exception 'المطابقة غير موجودة في فرعك';end if;
 if r.updated_at is distinct from p_updated_at then raise exception 'تم تغيير المطابقة؛ حدّث البيانات أولاً';end if;
 if (r.status in ('approved','cancelled') or r.approved_at is not null) and lower(trim(u.role)) is distinct from 'owner' then raise exception 'حذف المطابقة المعتمدة أو الملغاة متاح للمدير العام فقط';end if;
 if not public.has_item_permission('department_invoice_matches','matches','delete',r.created_by) then raise exception 'لا تملك صلاحية الحذف';end if;
 delete from public.department_invoice_matches where id=r.id;
end $$;
revoke all on function public.delete_department_invoice_match(uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.delete_department_invoice_match(uuid,timestamptz) to authenticated;
