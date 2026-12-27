-- Securely expose only active user cashboxes in the caller's branch for voucher beneficiary selection.
create or replace function public.list_branch_cashbox_beneficiaries()
returns table(cash_box_id uuid, display_name text)
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_profile public.profiles;
begin
  select * into v_profile
    from public.profiles
   where id = auth.uid() and is_active = true;
  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;
  return query
    select cb.id, coalesce(nullif(trim(p.full_name), ''), cb.name, 'صندوق مستخدم')::text
      from public.profiles p
      join public.cash_boxes cb on cb.id = p.cash_box_id
     where p.branch_id = v_profile.branch_id
       and p.is_active = true
       and cb.branch_id = v_profile.branch_id
       and cb.is_active = true
     group by cb.id, p.full_name, cb.name
     order by coalesce(nullif(trim(p.full_name), ''), cb.name, 'صندوق مستخدم');
end;
$function$;

revoke all on function public.list_branch_cashbox_beneficiaries() from public, anon;
grant execute on function public.list_branch_cashbox_beneficiaries() to authenticated;
