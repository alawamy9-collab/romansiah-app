-- Track manual confirmation that received stock was entered into inventory.
alter table public.stock_daily_receipt_items
  add column if not exists entered boolean not null default false,
  add column if not exists entered_at timestamptz,
  add column if not exists entered_by uuid references public.profiles(id);

create or replace function public.set_stock_daily_receipt_item_entered(
  p_item_id uuid,
  p_entered boolean
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_item public.stock_daily_receipt_items;
begin
  select * into v_profile
  from public.profiles
  where id = auth.uid() and is_active = true;

  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;

  select i.* into v_item
  from public.stock_daily_receipt_items i
  join public.stock_daily_receipts r on r.id = i.receipt_id
  where i.id = p_item_id and r.branch_id = v_profile.branch_id
  for update of i;

  if not found then
    raise exception 'الصنف غير موجود في بيان البضاعة الواصلة';
  end if;

  if v_profile.role not in ('owner','manager') then
    raise exception 'هذه الصلاحية متاحة للمدير فقط';
  end if;

  update public.stock_daily_receipt_items
  set entered = coalesce(p_entered,false),
      entered_at = case when coalesce(p_entered,false) then now() else null end,
      entered_by = case when coalesce(p_entered,false) then v_profile.id else null end
  where id = p_item_id;

  return jsonb_build_object('id',p_item_id,'entered',coalesce(p_entered,false));
end;
$$;

grant execute on function public.set_stock_daily_receipt_item_entered(uuid,boolean) to authenticated;
