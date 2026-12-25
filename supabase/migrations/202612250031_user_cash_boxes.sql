-- Give every branch user a dedicated cash box named after that user.
alter table public.cash_boxes
  add column if not exists owner_user_id uuid references public.profiles(id) on delete set null;

create unique index if not exists cash_boxes_branch_owner_unique
  on public.cash_boxes(branch_id, owner_user_id)
  where owner_user_id is not null;

create or replace function public.ensure_profile_cash_box()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_box_id uuid;
  v_box_name text;
begin
  if new.branch_id is null then
    return new;
  end if;

  v_box_name := 'صندوق ' || coalesce(nullif(trim(new.full_name), ''), 'المستخدم')
    || ' · ' || right(new.id::text, 4);

  insert into public.cash_boxes(branch_id, name, owner_user_id, is_active)
  values(new.branch_id, v_box_name, new.id, true)
  on conflict (branch_id, owner_user_id) where owner_user_id is not null
  do update set name = excluded.name, is_active = true
  returning id into v_box_id;

  update public.profiles
  set cash_box_id = v_box_id, updated_at = now()
  where id = new.id and cash_box_id is distinct from v_box_id;

  return new;
end;
$$;

drop trigger if exists ensure_profile_cash_box_trigger on public.profiles;
create trigger ensure_profile_cash_box_trigger
after insert or update of branch_id, full_name on public.profiles
for each row execute function public.ensure_profile_cash_box();

-- Backfill existing users. Updating full_name fires the trigger without
-- changing the visible name, and the trigger assigns the dedicated box.
update public.profiles
set full_name = full_name
where branch_id is not null;

grant select on public.cash_boxes to authenticated;
