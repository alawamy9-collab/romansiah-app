alter table public.invoice_items
  add column if not exists entered boolean not null default false,
  add column if not exists entered_at timestamptz,
  add column if not exists entered_by uuid references public.profiles(id);

create or replace function public.set_purchase_invoice_item_entered(
  p_item_id uuid,
  p_entered boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch_id uuid;
  v_role text;
begin
  select branch_id, role
    into v_branch_id, v_role
  from public.profiles
  where id = auth.uid()
    and is_active = true;

  if v_branch_id is null or v_role not in ('owner', 'manager') then
    raise exception 'ليس لديك صلاحية تحديد حالة إدخال فاتورة الشراء';
  end if;

  update public.invoice_items ii
     set entered = p_entered,
         entered_at = case when p_entered then now() else null end,
         entered_by = case when p_entered then auth.uid() else null end
    from public.invoices i
   where ii.id = p_item_id
     and ii.invoice_id = i.id
     and i.branch_id = v_branch_id
     and i.invoice_type = 'purchase';

  if not found then
    raise exception 'الصنف غير موجود أو لا ينتمي إلى فواتير الشراء في فرعك';
  end if;
end;
$$;

revoke all on function public.set_purchase_invoice_item_entered(uuid, boolean) from public;
revoke all on function public.set_purchase_invoice_item_entered(uuid, boolean) from anon;
grant execute on function public.set_purchase_invoice_item_entered(uuid, boolean) to authenticated;
