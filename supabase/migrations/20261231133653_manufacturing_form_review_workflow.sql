-- Branch-scoped review drafts and approved source models.
create table public.manufacturing_form_reviews (
 branch_id uuid not null references public.branches(id) on delete cascade,
 form_key text not null check(length(form_key) between 1 and 300),
 draft jsonb not null check(jsonb_typeof(draft)='object' and draft->>'file'=form_key and jsonb_typeof(draft->'rows')='array' and jsonb_array_length(draft->'rows')<=150),
 approved jsonb check(approved is null or (jsonb_typeof(approved)='object' and approved->>'file'=form_key and jsonb_typeof(approved->'rows')='array' and jsonb_array_length(approved->'rows') between 1 and 150)),
 version integer not null default 1 check(version>0),
 updated_by uuid not null references public.profiles(id),
 updated_at timestamptz not null default now(),
 approved_by uuid references public.profiles(id),
 approved_at timestamptz,
 primary key(branch_id,form_key)
);
alter table public.manufacturing_form_reviews enable row level security;
revoke all on public.manufacturing_form_reviews from anon,authenticated;
grant select,insert,update on public.manufacturing_form_reviews to authenticated;
create policy manufacturing_form_review_read on public.manufacturing_form_reviews for select to authenticated
 using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=manufacturing_form_reviews.branch_id));
create policy manufacturing_form_review_insert on public.manufacturing_form_reviews for insert to authenticated
 with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=manufacturing_form_reviews.branch_id and lower(trim(p.role)) in ('owner','manager','admin','administrator','مدير','المدير')));
create policy manufacturing_form_review_update on public.manufacturing_form_reviews for update to authenticated
 using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=manufacturing_form_reviews.branch_id and lower(trim(p.role)) in ('owner','manager','admin','administrator','مدير','المدير')))
 with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=manufacturing_form_reviews.branch_id and lower(trim(p.role)) in ('owner','manager','admin','administrator','مدير','المدير')));
create function public.validate_manufacturing_form_review() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare row_value jsonb; has_positive boolean := false;
begin
 if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
 if tg_op='UPDATE' then
  if new.branch_id<>old.branch_id or new.form_key<>old.form_key then raise exception 'Review identity is immutable'; end if;
  new.version:=old.version+1;
  if old.approved is not null and new.approved is null then raise exception 'An approved model cannot be erased by saving a draft'; end if;
 else new.version:=1;
 end if;
 new.updated_by:=(select auth.uid());new.updated_at:=now();
 if new.approved is not null and (tg_op='INSERT' or new.approved is distinct from old.approved) then
  if new.approved is distinct from new.draft then raise exception 'Approval must match the saved draft'; end if;
  if coalesce(trim(new.approved->>'department'),'')='' or coalesce(trim(new.approved->>'product_name'),'')='' or coalesce(trim(new.approved->>'output_unit'),'')='' or jsonb_typeof(new.approved->'output_quantity') is distinct from 'number' or (new.approved->>'output_quantity')::numeric<=0 then
   raise exception 'Approved model requires a positive yield and unit';
  end if;
  for row_value in select value from jsonb_array_elements(new.approved->'rows') loop
   if jsonb_typeof(row_value) is distinct from 'array' or jsonb_array_length(row_value)<11 or coalesce(row_value->>9,'')<>'' or jsonb_typeof(row_value->5) is distinct from 'number' or (row_value->>5)::numeric<0 or coalesce(row_value->>10,'') not in ('raw','intermediate') then
    raise exception 'Unresolved or invalid material in approved model';
   end if;
   if (row_value->>5)::numeric>0 then
    has_positive:=true;
    if coalesce(trim(row_value->>4),'')='' or coalesce(trim(row_value->>6),'')='' or coalesce(trim(row_value->>7),'')='' then raise exception 'Approved materials require a name, unit and department'; end if;
    if row_value->>10='raw' and coalesce(trim(row_value->>8),'')='' and row_value->>4<>'خبز عيش' then raise exception 'Raw material requires an inventory item code'; end if;
   end if;
  end loop;
  if not has_positive then raise exception 'Approved model needs at least one positive material'; end if;
  new.approved_by:=(select auth.uid());new.approved_at:=now();
 elsif tg_op='UPDATE' then
  new.approved_by:=old.approved_by;new.approved_at:=old.approved_at;
 else
  new.approved_by:=null;new.approved_at:=null;
 end if;
 return new;
end $$;
revoke all on function public.validate_manufacturing_form_review() from public,anon,authenticated;
create trigger manufacturing_form_review_validate before insert or update on public.manufacturing_form_reviews
for each row execute function public.validate_manufacturing_form_review();
