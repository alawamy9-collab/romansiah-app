-- Attach each notification to the exact record that caused it.
alter table public.user_notifications
  add column if not exists target_table text,
  add column if not exists target_id uuid,
  add column if not exists section_key text;

create index if not exists user_notifications_target_idx
  on public.user_notifications (recipient_id, target_table, target_id);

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
  operation_id uuid;
  recipient_id uuid;
begin
  if tg_op='DELETE' then row_data:=to_jsonb(old); else row_data:=to_jsonb(new); end if;
  branch_key:=nullif(row_data->>'branch_id','')::uuid;
  operation_id:=nullif(row_data->>'id','')::uuid;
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

  for recipient_id in
    select p.id
    from public.profiles p
    left join public.user_section_notification_preferences pref
      on pref.user_id=p.id and pref.section_key=section_name and pref.branch_id=branch_key
    where p.branch_id=branch_key and p.is_active=true
      and p.id is distinct from actor_id and coalesce(pref.enabled,true)=true
  loop
    insert into public.user_notifications
      (recipient_id,title,body,operation_type,sound_enabled,target_table,target_id,section_key)
    values(
      recipient_id,
      'عملية جديدة في قسم '||section_label,
      operation_label||' سجل في قسم '||section_label||
        case when coalesce(actor_name,'')<>'' then ' بواسطة '||actor_name else '' end,
      tg_op,
      tg_op='INSERT',
      tg_table_name,
      operation_id,
      section_name
    );
  end loop;

  if tg_op='DELETE' then return old; else return new; end if;
end;
$$;

notify pgrst, 'reload schema';
