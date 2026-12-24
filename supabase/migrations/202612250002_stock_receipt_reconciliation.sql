-- Reconcile received stock against the requested statement for the same day and category.
create or replace function public.add_daily_stock_receipt_and_reconcile(
  p_category text,p_receipt_date date,p_items jsonb
) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare
  v_profile public.profiles;
  v_result jsonb;
  v_item jsonb;
  v_statement_id uuid;
  v_requested public.stock_daily_statement_items;
  v_qty numeric;
begin
  select * into v_profile
  from public.profiles
  where id=auth.uid() and is_active=true;

  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;

  if p_category not in ('vegetables','fruits','dry_goods') then
    raise exception 'قسم البضاعة غير صحيح';
  end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then
    raise exception 'أضف صنفاً واحداً على الأقل';
  end if;

  -- Save the received statement first; any failure below rolls back the whole transaction.
  v_result := public.add_daily_stock_receipt(p_category,p_receipt_date,p_items);

  select id into v_statement_id
  from public.stock_daily_statements
  where branch_id=v_profile.branch_id
    and statement_date=coalesce(p_receipt_date,timezone('Asia/Aden',now())::date)
    and category=p_category
  for update;

  if v_statement_id is not null then
    for v_item in select * from jsonb_array_elements(p_items) loop
      v_qty := (v_item->>'quantity')::numeric;
      select i.* into v_requested
      from public.stock_daily_statement_items i
      where i.statement_id=v_statement_id
        and (
          (nullif(v_item->>'inventory_item_id','') is not null
            and i.inventory_item_id=(v_item->>'inventory_item_id')::uuid)
          or
          (nullif(v_item->>'inventory_item_id','') is null
            and lower(trim(i.item_name))=lower(trim(v_item->>'item_name')))
        )
      for update;

      if found then
        if v_qty >= v_requested.requested_quantity then
          delete from public.stock_daily_statement_items where id=v_requested.id;
        else
          update public.stock_daily_statement_items
          set requested_quantity=requested_quantity-v_qty
          where id=v_requested.id;
        end if;
      end if;
    end loop;

    if not exists(
      select 1 from public.stock_daily_statement_items
      where statement_id=v_statement_id
    ) then
      delete from public.stock_daily_statements where id=v_statement_id;
    else
      update public.stock_daily_statements
      set status='open'
      where id=v_statement_id;
    end if;
  end if;

  return v_result || jsonb_build_object('requested_statement_reconciled',true);
end $$;

grant execute on function public.add_daily_stock_receipt_and_reconcile(text,date,jsonb) to authenticated;
