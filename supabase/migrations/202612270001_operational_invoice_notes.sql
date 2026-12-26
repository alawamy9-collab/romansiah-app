-- Persist whole-invoice notes for operational delivery and nutrition invoices.
create or replace function public.set_operational_invoice_notes(
  p_invoice_id uuid,
  p_notes text
) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare v_profile public.profiles; v_invoice public.invoices;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
  select * into v_invoice from public.invoices
  where id=p_invoice_id and branch_id=v_profile.branch_id and created_by=v_profile.id
    and invoice_type in ('delivery','nutrition') for update;
  if not found then raise exception 'الفاتورة غير موجودة أو لا تملك صلاحية تعديلها'; end if;
  if not (public.has_item_permission(v_invoice.invoice_type,'invoices','edit',v_invoice.created_by)
    or (v_invoice.status='draft' and public.has_item_permission(v_invoice.invoice_type,'invoices','create',v_invoice.created_by))) then
    raise exception 'ليس لديك صلاحية تعديل ملاحظات الفاتورة';
  end if;
  update public.invoices set notes=nullif(trim(p_notes),''),updated_at=now() where id=p_invoice_id;
  return jsonb_build_object('id',p_invoice_id,'notes',nullif(trim(p_notes),''));
end;
$$;
grant execute on function public.set_operational_invoice_notes(uuid,text) to authenticated;
