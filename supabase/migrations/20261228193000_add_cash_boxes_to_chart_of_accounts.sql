alter table public.chart_of_accounts
  add column if not exists cash_box_id uuid references public.cash_boxes(id) on delete set null;

create unique index if not exists chart_of_accounts_cash_box_id_uidx
  on public.chart_of_accounts(cash_box_id) where cash_box_id is not null;

create or replace function public.sync_cash_box_chart_account()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    update public.chart_of_accounts set is_active = false where cash_box_id = old.id;
    return old;
  end if;

  insert into public.chart_of_accounts(branch_id, account_code, account_name, account_type, is_active, cash_box_id)
  values(new.branch_id, 'CB-' || upper(substr(replace(new.id::text,'-',''),1,8)), new.name, 'assets', new.is_active, new.id)
  on conflict (cash_box_id) where cash_box_id is not null
  do update set branch_id = excluded.branch_id,
                account_name = excluded.account_name,
                account_type = 'assets',
                is_active = excluded.is_active;
  return new;
end;
$$;

drop trigger if exists sync_cash_box_chart_account_trigger on public.cash_boxes;
create trigger sync_cash_box_chart_account_trigger
after insert or update of branch_id, name, is_active or delete
on public.cash_boxes
for each row execute function public.sync_cash_box_chart_account();

insert into public.chart_of_accounts(branch_id, account_code, account_name, account_type, is_active, cash_box_id)
select cb.branch_id, 'CB-' || upper(substr(replace(cb.id::text,'-',''),1,8)), cb.name, 'assets', cb.is_active, cb.id
from public.cash_boxes cb
on conflict (cash_box_id) where cash_box_id is not null
do update set branch_id = excluded.branch_id,
              account_name = excluded.account_name,
              account_type = 'assets',
              is_active = excluded.is_active;
