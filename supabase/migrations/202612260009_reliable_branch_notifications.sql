-- Reliable branch-wide notifications for all primary operational records.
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
  if tg_op='DELETE' then
    row_data := to_jsonb(old);
  else
    row_data := to_jsonb(new);
  end if;

  branch_key := nullif(row_data->>'branch_id','')::uuid;
  actor_id := coalesce(
    auth.uid(),
    nullif(row_data->>'created_by','')::uuid,
    nullif(row_data->>'reported_by','')::uuid,
    nullif(row_data->>'requested_by','')::uuid,
    nullif(row_data->>'received_by','')::uuid,
    nullif(row_data->>'updated_by','')::uuid,
    nullif(row_data->>'approved_by','')::uuid
  );

  if tg_table_name='invoices' then
    section_name := case row_data->>'invoice_type'
      when 'nutrition' then 'nutrition'
      when 'purchase' then 'documents'
      else 'delivery'
    end;
  else
    section_name := case tg_table_name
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

  if section_name is null and tg_nargs > 0 then
    section_name := tg_argv[0];
  end if;
  if branch_key is null or section_name is null then
    if tg_op='DELETE' then return old; else return new; end if;
  end if;

  section_label := case section_name
    when 'delivery' then 'التوصيل والفواتير'
    when 'nutrition' then 'التغذية'
    when 'warehouse' then 'البضاعة'
    when 'violations' then 'المخالفات'
    when 'problems' then 'المشكلات والحلول'
    when 'documents' then 'السندات والمشتريات'
    when 'wallets' then 'المحافظ الإلكترونية'
    else 'العمليات'
  end;
  operation_label := case tg_op
    when 'INSERT' then 'إضافة'
    when 'UPDATE' then 'تعديل'
    else 'حذف'
  end;

  select p.full_name into actor_name
  from public.profiles p where p.id=actor_id;

  for target_id in
    select p.id
    from public.profiles p
    left join public.user_section_notification_preferences pref
      on pref.user_id=p.id
     and pref.section_key=section_name
     and pref.branch_id=branch_key
    where p.branch_id=branch_key
      and p.is_active=true
      and p.id is distinct from actor_id
      and coalesce(pref.enabled,true)=true
  loop
    insert into public.user_notifications(recipient_id,title,body)
    values (
      target_id,
      'عملية جديدة في قسم '||section_label,
      operation_label||' سجل في قسم '||section_label||
      case when coalesce(actor_name,'')<>'' then ' بواسطة '||actor_name else '' end
    );
  end loop;

  if tg_op='DELETE' then return old; else return new; end if;
end;
$$;

-- Reinstall triggers safely only on tables present in this database.
do $$
declare
  t text;
  trigger_name text;
  tables text[] := array[
    'invoices',
    'stock_requests',
    'stock_daily_statements',
    'stock_daily_receipts',
    'stock_receipts',
    'violations',
    'problem_solution_notes',
    'financial_vouchers',
    'wallet_balances'
  ];
begin
  foreach t in array tables loop
    if to_regclass('public.'||t) is not null then
      trigger_name := 'notify_'||t||'_operation';
      execute format('drop trigger if exists %I on public.%I',trigger_name,t);
      execute format(
        'create trigger %I after insert or update or delete on public.%I for each row execute function public.notify_branch_users_on_operation()',
        trigger_name,t
      );
    end if;
  end loop;
end $$;

-- Ensure notification changes are published to Realtime.
do $$
begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname='supabase_realtime'
         and schemaname='public'
         and tablename='user_notifications'
     ) then
    alter publication supabase_realtime add table public.user_notifications;
  end if;
end $$;

notify pgrst, 'reload schema';
