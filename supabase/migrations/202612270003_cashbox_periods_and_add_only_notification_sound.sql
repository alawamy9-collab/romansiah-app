-- Store the operation kind on each notification so only additions play the signature sound.
alter table public.user_notifications
  add column if not exists operation_type text,
  add column if not exists sound_enabled boolean not null default false;

create or replace function public.notify_branch_users_on_operation()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
  row_data jsonb;
  section_name text;
  section_label text;
  actor_id uuid;
  actor_name text;
  branch_key uuid;
  operation_label text;
  target_id uuid;
begin
  if tg_op='DELETE' then row_data:=to_jsonb(old); else row_data:=to_jsonb(new); end if;
  branch_key:=nullif(row_data->>'branch_id','')::uuid;
  actor_id:=coalesce(
    nullif(row_data->>'created_by','')::uuid,
    nullif(row_data->>'reported_by','')::uuid,
    nullif(row_data->>'requested_by','')::uuid,
    nullif(row_data->>'received_by','')::uuid,
    nullif(row_data->>'updated_by','')::uuid,
    nullif(row_data->>'approved_by','')::uuid,
    auth.uid()
  );

  if tg_table_name='invoices' then
    section_name:=case row_data->>'invoice_type'
      when 'nutrition' then 'nutrition'
      when 'purchase' then 'documents'
      else 'delivery'
    end;
  else
    section_name:=case tg_table_name
      when 'stock_requests' then 'warehouse'
      when 'stock_daily_statements' then 'warehouse'
      when 'stock_daily_receipts' then 'warehouse'
      when 'stock_receipts' then 'warehouse'
      when 'violations' then 'violations'
      when 'problem_solution_notes' then 'problems'
      when 'financial_vouchers' then 'documents'
      when 'wallet_balances' then 'wallets'
      else null
    end;
  end if;

  if section_name is null and tg_nargs>0 then section_name:=tg_argv[0]; end if;
  if branch_key is null or section_name is null then
    if tg_op='DELETE' then return old; else return new; end if;
  end if;

  section_label:=case section_name
    when 'delivery' then 'التوصيل والفواتير'
    when 'nutrition' then 'التغذية'
    when 'warehouse' then 'البضاعة'
    when 'violations' then 'المخالفات'
    when 'problems' then 'المشكلات والحلول'
    when 'documents' then 'السندات والمشتريات'
    when 'wallets' then 'المحافظ الإلكترونية'
    else 'العمليات'
  end;
  operation_label:=case tg_op when 'INSERT' then 'إضافة' when 'UPDATE' then 'تعديل' else 'حذف' end;
  select p.full_name into actor_name from public.profiles p where p.id=actor_id;

  for target_id in
    select p.id
    from public.profiles p
    left join public.user_section_notification_preferences pref
      on pref.user_id=p.id and pref.section_key=section_name and pref.branch_id=branch_key
    where p.branch_id=branch_key and p.is_active=true
      and p.id is distinct from actor_id and coalesce(pref.enabled,true)=true
  loop
    insert into public.user_notifications(recipient_id,title,body,operation_type,sound_enabled)
    values(
      target_id,
      'عملية جديدة في قسم '||section_label,
      operation_label||' سجل في قسم '||section_label||
        case when coalesce(actor_name,'')<>'' then ' بواسطة '||actor_name else '' end,
      tg_op,
      tg_op='INSERT'
    );
  end loop;

  if tg_op='DELETE' then return old; else return new; end if;
end;
$$;

-- Managers retain full access to every item and operation in their branch.
create or replace function public.has_item_permission(
  p_section_key text,p_item_key text,p_action_key text,p_owner_user_id uuid default null
) returns boolean
language plpgsql stable security definer set search_path=public
as $$
declare v_profile public.profiles; v_scope text; v_section_allowed boolean;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found then return false; end if;
  if lower(trim(coalesce(v_profile.role,''))) in ('owner','manager','admin','administrator','مدير','المدير') then return true; end if;
  select can_access into v_section_allowed from public.user_section_permissions
    where user_id=v_profile.id and section_key=p_section_key;
  if v_section_allowed is false then return false; end if;
  v_scope:=case when p_action_key in ('view','edit','delete') and p_owner_user_id is not null
    then case when p_owner_user_id=v_profile.id then 'own' else 'others' end else 'all' end;
  return coalesce((
    select allowed from public.user_item_permissions
    where user_id=v_profile.id and section_key=p_section_key and item_key=p_item_key
      and action_key=p_action_key and scope_key=v_scope limit 1
  ),true);
end;
$$;
grant execute on function public.has_item_permission(text,text,text,uuid) to authenticated;

drop policy if exists "managers manage item permissions" on public.user_item_permissions;
create policy "managers manage item permissions" on public.user_item_permissions
for all to authenticated
using(branch_id=(select branch_id from public.my_profile())
  and exists(select 1 from public.my_profile() p where lower(trim(p.role)) in ('owner','manager','admin','administrator','مدير','المدير')))
with check(branch_id=(select branch_id from public.my_profile())
  and exists(select 1 from public.my_profile() p where lower(trim(p.role)) in ('owner','manager','admin','administrator','مدير','المدير')));

notify pgrst, 'reload schema';
