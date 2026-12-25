-- Branch-wide notifications and expanded violation management.
alter table public.violations
 add column if not exists violation_type text not null default 'سلوكية',
 add column if not exists severity text not null default 'متوسطة',
 add column if not exists location text,
 add column if not exists action_taken text,
 add column if not exists updated_at timestamptz not null default now();

drop policy if exists "branch users read violations" on public.violations;
create policy "branch users read violations" on public.violations for select to authenticated
using (branch_id=(select branch_id from public.profiles where id=auth.uid()));
drop policy if exists "branch users create violations" on public.violations;
create policy "branch users create violations" on public.violations for insert to authenticated
with check (branch_id=(select branch_id from public.profiles where id=auth.uid()) and reported_by=auth.uid());
drop policy if exists "branch users update violations" on public.violations;
create policy "branch users update violations" on public.violations for update to authenticated
using (branch_id=(select branch_id from public.profiles where id=auth.uid()))
with check (branch_id=(select branch_id from public.profiles where id=auth.uid()));
grant select,insert,update on public.violations to authenticated;

create table if not exists public.user_notifications(
 id uuid primary key default gen_random_uuid(),
 recipient_id uuid not null references public.profiles(id) on delete cascade,
 branch_id uuid not null references public.branches(id) on delete cascade,
 actor_id uuid references public.profiles(id) on delete set null,
 title text not null, body text not null default '',
 entity_table text, entity_id uuid,
 created_at timestamptz not null default now(), read_at timestamptz
);
create index if not exists user_notifications_recipient_created_idx on public.user_notifications(recipient_id,created_at desc);
alter table public.user_notifications enable row level security;
drop policy if exists "users read own notifications" on public.user_notifications;
create policy "users read own notifications" on public.user_notifications for select to authenticated using(recipient_id=auth.uid());
drop policy if exists "users update own notifications" on public.user_notifications;
create policy "users update own notifications" on public.user_notifications for update to authenticated using(recipient_id=auth.uid()) with check(recipient_id=auth.uid());
grant select,update on public.user_notifications to authenticated;

create or replace function public.notify_branch_operation()
returns trigger language plpgsql security definer set search_path=public
as $$
declare
 j jsonb:=to_jsonb(new); b uuid; actor uuid; entity uuid; title text; body text;
begin
 b:=nullif(j->>'branch_id','')::uuid;
 actor:=coalesce(nullif(j->>'created_by','')::uuid,nullif(j->>'reported_by','')::uuid,nullif(j->>'requested_by','')::uuid);
 entity:=nullif(j->>'id','')::uuid;
 title:=case tg_table_name when 'invoices' then 'فاتورة جديدة'
 when 'stock_requests' then 'طلب بضاعة جديد' when 'violations' then 'تم تسجيل مخالفة'
 when 'stock_daily_statements' then 'بيان بضاعة مطلوبة' when 'stock_daily_receipts' then 'بيان بضاعة واصلة'
 when 'financial_vouchers' then 'سند مالي جديد' else 'عملية جديدة' end;
 body:=coalesce(nullif(j->>'customer_name',''),nullif(j->>'subject',''),nullif(j->>'voucher_number',''),nullif(j->>'category',''),nullif(j->>'notes',''),'تم تسجيل عملية جديدة في النظام');
 if tg_table_name='financial_voucher_lines' then
  select branch_id,created_by into b,actor from public.financial_vouchers where id=(j->>'voucher_id')::uuid;
  entity:=(j->>'voucher_id')::uuid; title:='إضافة بند إلى سند يومي';
  body:=coalesce(j->>'party_name','')||' · مبلغ '||coalesce(j->>'amount','');
 elsif tg_table_name='stock_daily_statement_items' then
  select s.branch_id,s.created_by into b,actor from public.stock_daily_statements s where s.id=(j->>'statement_id')::uuid;
  entity:=(j->>'statement_id')::uuid; title:='إضافة صنف إلى بيان البضاعة المطلوبة';
  body:=coalesce(j->>'item_name','')||' · كمية '||coalesce(j->>'requested_quantity','');
 elsif tg_table_name='stock_daily_receipt_items' then
  select s.branch_id,s.created_by into b,actor from public.stock_daily_receipts s where s.id=(j->>'receipt_id')::uuid;
  entity:=(j->>'receipt_id')::uuid; title:='إضافة صنف إلى بيان البضاعة الواصلة';
  body:=coalesce(j->>'item_name','')||' · كمية '||coalesce(j->>'quantity','');
 end if;
 if b is null then return new; end if;
 insert into public.user_notifications(recipient_id,branch_id,actor_id,title,body,entity_table,entity_id)
 select p.id,b,actor,title,body,tg_table_name,entity from public.profiles p
 where p.branch_id=b and p.is_active=true and (actor is null or p.id<>actor);
 return new;
end $$;

drop trigger if exists notify_new_invoice on public.invoices;
create trigger notify_new_invoice after insert on public.invoices for each row execute function public.notify_branch_operation();
drop trigger if exists notify_new_stock_request on public.stock_requests;
create trigger notify_new_stock_request after insert on public.stock_requests for each row execute function public.notify_branch_operation();
drop trigger if exists notify_new_violation on public.violations;
create trigger notify_new_violation after insert on public.violations for each row execute function public.notify_branch_operation();
drop trigger if exists notify_new_stock_statement on public.stock_daily_statements;
create trigger notify_new_stock_statement after insert on public.stock_daily_statements for each row execute function public.notify_branch_operation();
drop trigger if exists notify_new_stock_receipt on public.stock_daily_receipts;
create trigger notify_new_stock_receipt after insert on public.stock_daily_receipts for each row execute function public.notify_branch_operation();
drop trigger if exists notify_new_voucher_line on public.financial_voucher_lines;
create trigger notify_new_voucher_line after insert on public.financial_voucher_lines for each row execute function public.notify_branch_operation();
drop trigger if exists notify_new_stock_statement_item on public.stock_daily_statement_items;
create trigger notify_new_stock_statement_item after insert on public.stock_daily_statement_items for each row execute function public.notify_branch_operation();
drop trigger if exists notify_new_stock_receipt_item on public.stock_daily_receipt_items;
create trigger notify_new_stock_receipt_item after insert on public.stock_daily_receipt_items for each row execute function public.notify_branch_operation();

do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='user_notifications') then
  alter publication supabase_realtime add table public.user_notifications;
 end if;
end $$;
