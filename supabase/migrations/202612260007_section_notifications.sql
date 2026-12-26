-- Per-section notification preferences and automatic in-app notifications.
create table if not exists public.user_section_notification_preferences (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  section_key text not null check (section_key in ('delivery','nutrition','warehouse','violations','problems','documents','reports','settings','wallets')),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, section_key)
);

alter table public.user_section_notification_preferences enable row level security;
drop policy if exists user_notification_preferences_read on public.user_section_notification_preferences;
create policy user_notification_preferences_read on public.user_section_notification_preferences
for select to authenticated using (
  user_id=auth.uid() or exists (
    select 1 from public.profiles p
    where p.id=auth.uid() and p.branch_id=user_section_notification_preferences.branch_id
      and lower(coalesce(p.role,'')) in ('owner','manager','admin','administrator','مدير','المدير')
  )
);
drop policy if exists user_notification_preferences_insert on public.user_section_notification_preferences;
create policy user_notification_preferences_insert on public.user_section_notification_preferences
for insert to authenticated with check (
  exists (
    select 1 from public.profiles p
    where p.id=auth.uid() and p.branch_id=user_section_notification_preferences.branch_id
      and lower(coalesce(p.role,'')) in ('owner','manager','admin','administrator','مدير','المدير')
  )
);
drop policy if exists user_notification_preferences_update on public.user_section_notification_preferences;
create policy user_notification_preferences_update on public.user_section_notification_preferences
for update to authenticated using (
  exists (
    select 1 from public.profiles p
    where p.id=auth.uid() and p.branch_id=user_section_notification_preferences.branch_id
      and lower(coalesce(p.role,'')) in ('owner','manager','admin','administrator','مدير','المدير')
  )
) with check (
  exists (
    select 1 from public.profiles p
    where p.id=auth.uid() and p.branch_id=user_section_notification_preferences.branch_id
      and lower(coalesce(p.role,'')) in ('owner','manager','admin','administrator','مدير','المدير')
  )
);
drop policy if exists user_notification_preferences_delete on public.user_section_notification_preferences;
create policy user_notification_preferences_delete on public.user_section_notification_preferences
for delete to authenticated using (
  exists (
    select 1 from public.profiles p
    where p.id=auth.uid() and p.branch_id=user_section_notification_preferences.branch_id
      and lower(coalesce(p.role,'')) in ('owner','manager','admin','administrator','مدير','المدير')
  )
);
grant select, insert, update, delete on public.user_section_notification_preferences to authenticated;

-- Notifications are written by trusted database triggers, then delivered live by Supabase Realtime.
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
  if tg_op='DELETE' then row_data := to_jsonb(old); else row_data := to_jsonb(new); end if;
  branch_key := nullif(row_data->>'branch_id','')::uuid;
  actor_id := coalesce(
    auth.uid(),
    nullif(row_data->>'created_by','')::uuid,
    nullif(row_data->>'reported_by','')::uuid,
    nullif(row_data->>'updated_by','')::uuid,
    auth.uid()
  );
  if tg_table_name='invoices' then
    section_name := case row_data->>'invoice_type'
      when 'delivery' then 'delivery'
      when 'nutrition' then 'nutrition'
      when 'purchase' then 'documents'
      else null end;
  else
    section_name := tg_argv[0];
  end if;
  if section_name is null or branch_key is null then
    if tg_op='DELETE' then return old; else return new; end if;
  end if;
  section_label := case section_name
    when 'delivery' then 'التوصيل'
    when 'nutrition' then 'التغذية'
    when 'warehouse' then 'البضاعة'
    when 'violations' then 'المخالفات'
    when 'problems' then 'المشكلات والحلول'
    when 'documents' then 'الأستاذ العام'
    when 'wallets' then 'المحافظ الإلكترونية'
    else section_name end;
  operation_label := case tg_op when 'INSERT' then 'إضافة' when 'UPDATE' then 'تعديل' else 'حذف' end;
  select p.full_name into actor_name from public.profiles p where p.id=actor_id;
  for target_id in
    select p.id
    from public.profiles p
    left join public.user_section_notification_preferences pref
      on pref.user_id=p.id and pref.section_key=section_name and pref.branch_id=branch_key
    where p.branch_id=branch_key and p.is_active=true and p.id is distinct from actor_id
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

drop trigger if exists notify_invoices_operation on public.invoices;
create trigger notify_invoices_operation after insert or update or delete on public.invoices
for each row execute function public.notify_branch_users_on_operation();

drop trigger if exists notify_stock_requests_operation on public.stock_requests;
create trigger notify_stock_requests_operation after insert or update or delete on public.stock_requests
for each row execute function public.notify_branch_users_on_operation('warehouse');

drop trigger if exists notify_stock_daily_statements_operation on public.stock_daily_statements;
create trigger notify_stock_daily_statements_operation after insert or update or delete on public.stock_daily_statements
for each row execute function public.notify_branch_users_on_operation('warehouse');

drop trigger if exists notify_stock_daily_receipts_operation on public.stock_daily_receipts;
create trigger notify_stock_daily_receipts_operation after insert or update or delete on public.stock_daily_receipts
for each row execute function public.notify_branch_users_on_operation('warehouse');

drop trigger if exists notify_violations_operation on public.violations;
create trigger notify_violations_operation after insert or update or delete on public.violations
for each row execute function public.notify_branch_users_on_operation('violations');

drop trigger if exists notify_problem_notes_operation on public.problem_solution_notes;
create trigger notify_problem_notes_operation after insert or update or delete on public.problem_solution_notes
for each row execute function public.notify_branch_users_on_operation('problems');

drop trigger if exists notify_financial_vouchers_operation on public.financial_vouchers;
create trigger notify_financial_vouchers_operation after insert or update or delete on public.financial_vouchers
for each row execute function public.notify_branch_users_on_operation('documents');

drop trigger if exists notify_wallet_balances_operation on public.wallet_balances;
create trigger notify_wallet_balances_operation after insert or update or delete on public.wallet_balances
for each row execute function public.notify_branch_users_on_operation('wallets');

do $$
begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname='supabase_realtime' and schemaname='public' and tablename='user_notifications'
     ) then
    alter publication supabase_realtime add table public.user_notifications;
  end if;
end $$;

notify pgrst, 'reload schema';
