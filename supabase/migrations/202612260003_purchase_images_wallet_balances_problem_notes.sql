-- Purchase receipt images, wallet balances, and problem/solution notes.
alter table public.invoices
  add column if not exists purchase_receipt_path text;

create table if not exists public.wallet_balances (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  wallet_key text not null check (wallet_key in ('kuraimi','jeeb','flousak','jawali','onecash')),
  balance numeric(14,2) not null default 0 check (balance >= 0),
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now(),
  unique (branch_id, wallet_key)
);

create table if not exists public.problem_solution_notes (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  problem text not null check (length(trim(problem)) > 0),
  solution text not null check (length(trim(solution)) > 0),
  created_at timestamptz not null default now()
);

create index if not exists wallet_balances_branch_idx on public.wallet_balances(branch_id);
create index if not exists problem_solution_notes_branch_created_idx on public.problem_solution_notes(branch_id, created_at desc);

alter table public.wallet_balances enable row level security;
alter table public.problem_solution_notes enable row level security;

drop policy if exists wallet_balances_branch_access on public.wallet_balances;
create policy wallet_balances_branch_access on public.wallet_balances
 for all to authenticated
 using (exists (select 1 from public.profiles p where p.id=auth.uid() and p.is_active=true and p.branch_id=wallet_balances.branch_id))
 with check (exists (select 1 from public.profiles p where p.id=auth.uid() and p.is_active=true and p.branch_id=wallet_balances.branch_id));

drop policy if exists problem_solution_notes_branch_access on public.problem_solution_notes;
create policy problem_solution_notes_branch_access on public.problem_solution_notes
 for all to authenticated
 using (exists (select 1 from public.profiles p where p.id=auth.uid() and p.is_active=true and p.branch_id=problem_solution_notes.branch_id))
 with check (exists (select 1 from public.profiles p where p.id=auth.uid() and p.is_active=true and p.branch_id=problem_solution_notes.branch_id));

grant select, insert, update, delete on public.wallet_balances to authenticated;
grant select, insert, update, delete on public.problem_solution_notes to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('purchase-invoices','purchase-invoices',false,12582912,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false, file_size_limit=12582912, allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists purchase_invoice_images_select on storage.objects;
create policy purchase_invoice_images_select on storage.objects
 for select to authenticated
 using (bucket_id='purchase-invoices' and exists (
   select 1 from public.profiles p
   where p.id=auth.uid() and p.is_active=true
     and p.branch_id::text=(storage.foldername(name))[1]
 ));

drop policy if exists purchase_invoice_images_insert on storage.objects;
create policy purchase_invoice_images_insert on storage.objects
 for insert to authenticated
 with check (bucket_id='purchase-invoices' and exists (
   select 1 from public.profiles p
   where p.id=auth.uid() and p.is_active=true
     and p.branch_id::text=(storage.foldername(name))[1]
 ));

drop policy if exists purchase_invoice_images_update on storage.objects;
create policy purchase_invoice_images_update on storage.objects
 for update to authenticated
 using (bucket_id='purchase-invoices' and exists (
   select 1 from public.profiles p
   where p.id=auth.uid() and p.is_active=true
     and p.branch_id::text=(storage.foldername(name))[1]
 ))
 with check (bucket_id='purchase-invoices' and exists (
   select 1 from public.profiles p
   where p.id=auth.uid() and p.is_active=true
     and p.branch_id::text=(storage.foldername(name))[1]
 ));

drop policy if exists purchase_invoice_images_delete on storage.objects;
create policy purchase_invoice_images_delete on storage.objects
 for delete to authenticated
 using (bucket_id='purchase-invoices' and exists (
   select 1 from public.profiles p
   where p.id=auth.uid() and p.is_active=true
     and p.branch_id::text=(storage.foldername(name))[1]
 ));
