-- Purchased marker for requested stock items.
alter table public.stock_daily_statement_items
  add column if not exists purchased boolean not null default false,
  add column if not exists purchased_at timestamptz,
  add column if not exists purchased_by uuid references public.profiles(id);

create or replace function public.set_stock_daily_item_purchased(
  p_item_id uuid,
  p_purchased boolean
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_item public.stock_daily_statement_items;
begin
  select * into v_profile
  from public.profiles
  where id = auth.uid() and is_active = true;

  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;

  select i.* into v_item
  from public.stock_daily_statement_items i
  join public.stock_daily_statements s on s.id = i.statement_id
  where i.id = p_item_id and s.branch_id = v_profile.branch_id
  for update of i;

  if not found then raise exception 'الصنف غير موجود'; end if;

  if v_profile.role not in ('owner','manager') then
    raise exception 'هذه الصلاحية متاحة للمدير فقط';
  end if;

  update public.stock_daily_statement_items
  set purchased = coalesce(p_purchased,false),
      purchased_at = case when coalesce(p_purchased,false) then now() else null end,
      purchased_by = case when coalesce(p_purchased,false) then v_profile.id else null end
  where id = p_item_id;

  return jsonb_build_object('id',p_item_id,'purchased',coalesce(p_purchased,false));
end;
$$;

grant execute on function public.set_stock_daily_item_purchased(uuid,boolean) to authenticated;
