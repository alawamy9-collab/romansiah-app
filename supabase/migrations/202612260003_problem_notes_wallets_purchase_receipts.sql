alter table public.invoices add column if not exists purchase_receipt_path text;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('purchase-invoices','purchase-invoices',false,12582912,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=12582912,allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "purchase receipt files read by branch" on storage.objects;
create policy "purchase receipt files read by branch" on storage.objects for select to authenticated
using (bucket_id='purchase-invoices' and (storage.foldername(name))[1]=(select p.branch_id::text from public.profiles p where p.id=auth.uid() and p.is_active=true));
drop policy if exists "purchase receipt files upload by branch" on storage.objects;
create policy "purchase receipt files upload by branch" on storage.objects for insert to authenticated
with check (bucket_id='purchase-invoices' and (storage.foldername(name))[1]=(select p.branch_id::text from public.profiles p where p.id=auth.uid() and p.is_active=true));
drop policy if exists "purchase receipt files update by branch" on storage.objects;
create policy "purchase receipt files update by branch" on storage.objects for update to authenticated
using (bucket_id='purchase-invoices' and (storage.foldername(name))[1]=(select p.branch_id::text from public.profiles p where p.id=auth.uid() and p.is_active=true))
with check (bucket_id='purchase-invoices' and (storage.foldername(name))[1]=(select p.branch_id::text from public.profiles p where p.id=auth.uid() and p.is_active=true));
drop policy if exists "purchase receipt files delete by branch" on storage.objects;
create policy "purchase receipt files delete by branch" on storage.objects for delete to authenticated
using (bucket_id='purchase-invoices' and (storage.foldername(name))[1]=(select p.branch_id::text from public.profiles p where p.id=auth.uid() and p.is_active=true));

create table if not exists public.problem_solution_notes (
 id uuid primary key default gen_random_uuid(),
 branch_id uuid not null references public.branches(id) on delete cascade,
 created_by uuid not null references public.profiles(id),
 problem text not null,
 solution text not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.problem_solution_notes enable row level security;
drop policy if exists "branch members manage problem solution notes" on public.problem_solution_notes;
create policy "branch members manage problem solution notes" on public.problem_solution_notes for all to authenticated
using (branch_id=(select p.branch_id from public.profiles p where p.id=auth.uid() and p.is_active=true))
with check (branch_id=(select p.branch_id from public.profiles p where p.id=auth.uid() and p.is_active=true));

create table if not exists public.wallet_balances (
 id uuid primary key default gen_random_uuid(),
 branch_id uuid not null references public.branches(id) on delete cascade,
 wallet_key text not null check (wallet_key in ('kuraimi','jeeb','flousak','jawali','onecash')),
 balance numeric(14,2) not null default 0 check (balance>=0),
 updated_by uuid references public.profiles(id),
 updated_at timestamptz not null default now(),
 unique(branch_id,wallet_key)
);
alter table public.wallet_balances enable row level security;
drop policy if exists "branch members manage wallet balances" on public.wallet_balances;
create policy "branch members manage wallet balances" on public.wallet_balances for all to authenticated
using (branch_id=(select p.branch_id from public.profiles p where p.id=auth.uid() and p.is_active=true))
with check (branch_id=(select p.branch_id from public.profiles p where p.id=auth.uid() and p.is_active=true));

grant select,insert,update,delete on public.problem_solution_notes to authenticated;
grant select,insert,update,delete on public.wallet_balances to authenticated;
notify pgrst, 'reload schema';
