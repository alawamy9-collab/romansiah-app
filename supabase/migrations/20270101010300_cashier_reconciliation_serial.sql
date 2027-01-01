-- Public-facing sequential number; preserve internal UUID and all financial links.
lock table public.cashier_reconciliations in access exclusive mode;
alter table public.cashier_reconciliations add column reconciliation_number bigint;
with numbered as (
 select id,row_number() over(order by created_at,id) as number
 from public.cashier_reconciliations
)
update public.cashier_reconciliations r set reconciliation_number=n.number from numbered n where r.id=n.id;
alter table public.cashier_reconciliations alter column reconciliation_number set not null;
alter table public.cashier_reconciliations add constraint cashier_reconciliation_number_positive check(reconciliation_number>0);
alter table public.cashier_reconciliations add constraint cashier_reconciliation_number_unique unique(reconciliation_number);

-- A transactional single counter prevents duplicate numbers or gaps on failed transactions.
create table romansiah_private.cashier_reconciliation_counter(
 singleton boolean primary key check(singleton), last_number bigint not null check(last_number>=0)
);
insert into romansiah_private.cashier_reconciliation_counter(singleton,last_number)
select true,coalesce(max(reconciliation_number),0) from public.cashier_reconciliations;
revoke all on romansiah_private.cashier_reconciliation_counter from public,anon,authenticated;
alter table romansiah_private.cashier_reconciliation_counter enable row level security;

create or replace function romansiah_private.assign_cashier_reconciliation_number()
returns trigger language plpgsql security definer set search_path='' as $$
declare existing_number bigint;
begin
 if tg_op='UPDATE' then
  if new.reconciliation_number is distinct from old.reconciliation_number then
   raise exception 'لا يمكن تغيير رقم المطابقة';
  end if;
  return new;
 end if;
 -- The existing save RPC also locks by UUID; repeat here for direct privileged inserts.
 perform pg_advisory_xact_lock(hashtextextended(new.id::text,0));
 select reconciliation_number into existing_number from public.cashier_reconciliations where id=new.id;
 if found then
  new.reconciliation_number:=existing_number;
 else
  update romansiah_private.cashier_reconciliation_counter set last_number=last_number+1 where singleton returning last_number into new.reconciliation_number;
  if not found then raise exception 'تعذر تخصيص رقم المطابقة';end if;
 end if;
 return new;
end; $$;
revoke all on function romansiah_private.assign_cashier_reconciliation_number() from public,anon,authenticated;
create trigger assign_cashier_reconciliation_number
before insert or update on public.cashier_reconciliations
for each row execute function romansiah_private.assign_cashier_reconciliation_number();
