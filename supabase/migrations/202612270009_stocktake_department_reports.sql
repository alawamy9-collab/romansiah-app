-- Department stocktake reports: header + repeatable rows, branch scoped and owner protected.
alter table public.user_section_permissions
  drop constraint if exists user_section_permissions_section_key_check;
alter table public.user_section_permissions
  add constraint user_section_permissions_section_key_check
  check (section_key = any (array[
    'delivery','nutrition','warehouse','violations','problems','documents',
    'reports','stocktake_reports','settings'
  ]::text[]));

create table if not exists public.stocktake_department_reports (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  report_date date not null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.stocktake_department_report_lines (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.stocktake_department_reports(id) on delete cascade,
  line_number integer not null check (line_number > 0),
  department text not null check (length(trim(department)) > 0),
  statement text not null check (length(trim(statement)) > 0),
  notes text,
  created_at timestamptz not null default now(),
  unique(report_id, line_number)
);

create index if not exists stocktake_department_reports_branch_date_idx
  on public.stocktake_department_reports(branch_id, report_date desc, created_at desc);
create index if not exists stocktake_department_reports_owner_idx
  on public.stocktake_department_reports(created_by, report_date desc);
create index if not exists stocktake_department_report_lines_report_idx
  on public.stocktake_department_report_lines(report_id, line_number);

alter table public.stocktake_department_reports enable row level security;
alter table public.stocktake_department_report_lines enable row level security;

revoke all on public.stocktake_department_reports from anon, authenticated;
revoke all on public.stocktake_department_report_lines from anon, authenticated;
grant select, insert, update, delete on public.stocktake_department_reports to authenticated;
grant select, insert, update, delete on public.stocktake_department_report_lines to authenticated;

drop policy if exists stocktake_reports_select on public.stocktake_department_reports;
create policy stocktake_reports_select on public.stocktake_department_reports
for select to authenticated
using (
  exists (
    select 1 from public.profiles me
    where me.id = (select auth.uid())
      and me.is_active = true
      and me.branch_id = stocktake_department_reports.branch_id
      and (
        stocktake_department_reports.created_by = me.id
        or lower(trim(coalesce(me.role,''))) in ('owner','manager','admin','administrator','مدير','المدير')
      )
  )
);

drop policy if exists stocktake_reports_insert on public.stocktake_department_reports;
create policy stocktake_reports_insert on public.stocktake_department_reports
for insert to authenticated
with check (
  created_by = (select auth.uid())
  and exists (
    select 1 from public.profiles me
    where me.id = (select auth.uid())
      and me.is_active = true
      and me.branch_id = stocktake_department_reports.branch_id
  )
);

drop policy if exists stocktake_reports_update on public.stocktake_department_reports;
create policy stocktake_reports_update on public.stocktake_department_reports
for update to authenticated
using (
  exists (
    select 1 from public.profiles me
    where me.id = (select auth.uid())
      and me.is_active = true
      and me.branch_id = stocktake_department_reports.branch_id
      and (
        stocktake_department_reports.created_by = me.id
        or lower(trim(coalesce(me.role,''))) in ('owner','manager','admin','administrator','مدير','المدير')
      )
  )
)
with check (
  exists (
    select 1 from public.profiles me
    where me.id = (select auth.uid())
      and me.is_active = true
      and me.branch_id = stocktake_department_reports.branch_id
      and (
        stocktake_department_reports.created_by = me.id
        or lower(trim(coalesce(me.role,''))) in ('owner','manager','admin','administrator','مدير','المدير')
      )
  )
);

drop policy if exists stocktake_reports_delete on public.stocktake_department_reports;
create policy stocktake_reports_delete on public.stocktake_department_reports
for delete to authenticated
using (
  exists (
    select 1 from public.profiles me
    where me.id = (select auth.uid())
      and me.is_active = true
      and me.branch_id = stocktake_department_reports.branch_id
      and (
        stocktake_department_reports.created_by = me.id
        or lower(trim(coalesce(me.role,''))) in ('owner','manager','admin','administrator','مدير','المدير')
      )
  )
);

drop policy if exists stocktake_report_lines_select on public.stocktake_department_report_lines;
create policy stocktake_report_lines_select on public.stocktake_department_report_lines
for select to authenticated
using (
  exists (
    select 1
    from public.stocktake_department_reports r
    join public.profiles me on me.id = (select auth.uid())
    where r.id = stocktake_department_report_lines.report_id
      and r.branch_id = me.branch_id
      and me.is_active = true
      and (
        r.created_by = me.id
        or lower(trim(coalesce(me.role,''))) in ('owner','manager','admin','administrator','مدير','المدير')
      )
  )
);

drop policy if exists stocktake_report_lines_insert on public.stocktake_department_report_lines;
create policy stocktake_report_lines_insert on public.stocktake_department_report_lines
for insert to authenticated
with check (
  exists (
    select 1
    from public.stocktake_department_reports r
    join public.profiles me on me.id = (select auth.uid())
    where r.id = stocktake_department_report_lines.report_id
      and r.branch_id = me.branch_id
      and me.is_active = true
      and (
        r.created_by = me.id
        or lower(trim(coalesce(me.role,''))) in ('owner','manager','admin','administrator','مدير','المدير')
      )
  )
);

drop policy if exists stocktake_report_lines_update on public.stocktake_department_report_lines;
create policy stocktake_report_lines_update on public.stocktake_department_report_lines
for update to authenticated
using (
  exists (
    select 1
    from public.stocktake_department_reports r
    join public.profiles me on me.id = (select auth.uid())
    where r.id = stocktake_department_report_lines.report_id
      and r.branch_id = me.branch_id
      and me.is_active = true
      and (
        r.created_by = me.id
        or lower(trim(coalesce(me.role,''))) in ('owner','manager','admin','administrator','مدير','المدير')
      )
  )
)
with check (
  exists (
    select 1
    from public.stocktake_department_reports r
    join public.profiles me on me.id = (select auth.uid())
    where r.id = stocktake_department_report_lines.report_id
      and r.branch_id = me.branch_id
      and me.is_active = true
      and (
        r.created_by = me.id
        or lower(trim(coalesce(me.role,''))) in ('owner','manager','admin','administrator','مدير','المدير')
      )
  )
);

drop policy if exists stocktake_report_lines_delete on public.stocktake_department_report_lines;
create policy stocktake_report_lines_delete on public.stocktake_department_report_lines
for delete to authenticated
using (
  exists (
    select 1
    from public.stocktake_department_reports r
    join public.profiles me on me.id = (select auth.uid())
    where r.id = stocktake_department_report_lines.report_id
      and r.branch_id = me.branch_id
      and me.is_active = true
      and (
        r.created_by = me.id
        or lower(trim(coalesce(me.role,''))) in ('owner','manager','admin','administrator','مدير','المدير')
      )
  )
);
