-- Manager-only confirmation that multi-voucher lines were entered into the accounts.
alter table public.financial_voucher_lines
  add column if not exists entered boolean not null default false,
  add column if not exists entered_at timestamptz,
  add column if not exists entered_by uuid references public.profiles(id);

create or replace function public.set_financial_voucher_line_entered(
  p_line_id uuid,
  p_entered boolean
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_voucher public.financial_vouchers;
begin
  select * into v_profile
  from public.profiles
  where id = auth.uid() and is_active = true;

  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;

  if lower(coalesce(v_profile.role,'')) not in ('owner','manager','admin','administrator','مدير','المدير') then
    raise exception 'هذه الصلاحية متاحة للمدير فقط';
  end if;

  select v.* into v_voucher
  from public.financial_vouchers v
  join public.financial_voucher_lines l on l.voucher_id = v.id
  where l.id = p_line_id
    and v.branch_id = v_profile.branch_id
  for update of v;

  if not found then
    raise exception 'بند السند غير موجود في فرعك';
  end if;

  update public.financial_voucher_lines
  set entered = coalesce(p_entered,false),
      entered_at = case when coalesce(p_entered,false) then now() else null end,
      entered_by = case when coalesce(p_entered,false) then v_profile.id else null end
  where id = p_line_id;

  return jsonb_build_object('id',p_line_id,'entered',coalesce(p_entered,false));
end;
$$;

grant execute on function public.set_financial_voucher_line_entered(uuid,boolean) to authenticated;
