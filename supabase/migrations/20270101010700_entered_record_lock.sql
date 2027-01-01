-- Lock accounting-entered documents/lines, independent of ordinary edit/delete permissions.
create or replace function romansiah_private.guard_entered_record()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  actor_role text;
  old_row jsonb;
  new_row jsonb;
  parent_entered boolean;
  has_entered boolean;
  expected_total numeric;
  locked_message constant text := 'تم الإدخال: التعديل والحذف وإلغاء الإدخال من صلاحيات المدير العام فقط';
begin
  -- Internal database maintenance (no end-user identity) keeps its existing privileges.
  if auth.uid() is not null then
    select lower(trim(role)) into actor_role from public.profiles where id=auth.uid() and is_active;
    if actor_role is distinct from 'owner' then
      if tg_op <> 'INSERT' then old_row := to_jsonb(old); end if;
      if tg_op <> 'DELETE' then new_row := to_jsonb(new); end if;
      if coalesce((old_row->>'entered')::boolean,false) then
        raise exception '%', locked_message using errcode='42501';
      end if;

      -- Direct clients must not forge the accounting mark or its audit metadata.
      if tg_op <> 'DELETE' and new_row ? 'entered' and
        (coalesce((new_row->>'entered')::boolean,false) or
         new_row->>'entered_at' is distinct from old_row->>'entered_at' or
         new_row->>'entered_by' is distinct from old_row->>'entered_by') and
        coalesce(actor_role,'') not in ('owner','manager','admin','administrator','مدير','المدير') then
        raise exception 'تحديد حالة الإدخال متاح للمدير فقط' using errcode='42501';
      end if;

      -- Lock parent rows while changing children, including when a mark is being set.
      -- On invoices entered as a whole, even adding a new line must be forbidden.
      if tg_table_name='invoice_items' then
        select i.entered into parent_entered from public.invoices i
          where i.id=(old_row->>'invoice_id')::uuid for no key update;
        if parent_entered then raise exception '%',locked_message using errcode='42501'; end if;
        if tg_op<>'DELETE' then
          select i.entered into parent_entered from public.invoices i
            where i.id=(new_row->>'invoice_id')::uuid for no key update;
          if parent_entered then raise exception '%',locked_message using errcode='42501'; end if;
        end if;
      elsif tg_table_name='financial_voucher_lines' then
        perform 1 from public.financial_vouchers where id=(old_row->>'voucher_id')::uuid for no key update;
        if tg_op<>'DELETE' then
          perform 1 from public.financial_vouchers where id=(new_row->>'voucher_id')::uuid for no key update;
        end if;
      elsif tg_table_name='stock_daily_receipt_items' then
        perform 1 from public.stock_daily_receipts where id=(old_row->>'receipt_id')::uuid for no key update;
        if tg_op<>'DELETE' then
          perform 1 from public.stock_daily_receipts where id=(new_row->>'receipt_id')::uuid for no key update;
        end if;
      elsif tg_op<>'INSERT' then
        -- Daily grouped documents may still receive new unentered lines; permit only
        -- recalculation of the aggregate, never changing shared date/status/identity.
        if tg_table_name='financial_vouchers' then
          select coalesce(bool_or(entered),false),coalesce(sum(amount),0)
            into has_entered,expected_total from public.financial_voucher_lines where voucher_id=old.id;
          if has_entered and (tg_op='DELETE' or
              (new_row-'amount') is distinct from (old_row-'amount')) then
            raise exception '%',locked_message using errcode='42501';
          end if;
        elsif tg_table_name='invoices' then
          select coalesce(bool_or(entered),false),coalesce(sum(line_total),0)
            into has_entered,expected_total from public.invoice_items where invoice_id=old.id;
          if has_entered and (tg_op='DELETE' or
              (new_row-array['total','updated_at']) is distinct from (old_row-array['total','updated_at']) or
              (new_row->>'total')::numeric is distinct from expected_total) then
            raise exception '%',locked_message using errcode='42501';
          end if;
        elsif tg_table_name='stock_daily_receipts' then
          if exists(select 1 from public.stock_daily_receipt_items where receipt_id=old.id and entered)
            then raise exception '%',locked_message using errcode='42501'; end if;
        end if;
      end if;
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function romansiah_private.guard_entered_record() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['financial_vouchers','financial_voucher_lines','invoices','invoice_items','stock_daily_receipts','stock_daily_receipt_items'] loop
    execute format('create trigger entered_record_lock before insert or update or delete on public.%I for each row execute function romansiah_private.guard_entered_record()',t);
  end loop;
end;
$$;

-- Manager accounts cannot bypass the lock by promoting themselves (or another account)
-- to general manager via the existing profile update policies.
create or replace function romansiah_private.guard_owner_role()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and lower(trim(new.role))='owner' and
    (tg_op='INSERT' or lower(trim(old.role)) is distinct from 'owner') and
    not exists(select 1 from public.profiles where id=auth.uid() and is_active and lower(trim(role))='owner') then
    raise exception 'تعيين صلاحية المدير العام متاح للمدير العام فقط' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function romansiah_private.guard_owner_role() from public, anon, authenticated;
create trigger entered_lock_owner_role before insert or update of role on public.profiles
for each row execute function romansiah_private.guard_owner_role();

-- Some existing append RPCs update the daily voucher total before inserting its
-- new line. Validate the final aggregate at transaction commit instead.
create or replace function romansiah_private.verify_entered_voucher_total()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not exists (
    select 1 from public.profiles where id=auth.uid() and is_active and lower(trim(role))='owner'
  ) and exists(
    select 1 from public.financial_vouchers v where v.id=new.id
      and exists(select 1 from public.financial_voucher_lines l where l.voucher_id=v.id and l.entered)
      and v.amount is distinct from (select coalesce(sum(l.amount),0) from public.financial_voucher_lines l where l.voucher_id=v.id)
  ) then
    raise exception 'تم الإدخال: لا يمكن تغيير إجمالي السند خارج البنود الفعلية' using errcode='42501';
  end if;
  return null;
end;
$$;
revoke all on function romansiah_private.verify_entered_voucher_total() from public, anon, authenticated;
create constraint trigger entered_voucher_total_check after update on public.financial_vouchers
deferrable initially deferred for each row execute function romansiah_private.verify_entered_voucher_total();

-- General managers can correct the received-goods records of other users in their branch.
CREATE OR REPLACE FUNCTION public.delete_daily_stock_receipt_item(p_item_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_profile public.profiles;
  v_receipt_id uuid;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;
  select i.receipt_id into v_receipt_id
  from public.stock_daily_receipt_items i
  join public.stock_daily_receipts r on r.id=i.receipt_id
  where i.id=p_item_id and r.branch_id=v_profile.branch_id and (r.created_by=v_profile.id or lower(trim(v_profile.role))='owner')
  for update of i;
  if not found then raise exception 'لا يمكنك حذف إلا بيانات البضاعة الواصلة الخاصة بك'; end if;
  if not public.has_item_permission('warehouse','receipts','delete',v_profile.id) then raise exception 'ليس لديك صلاحية حذف بيانات البضاعة الواصلة'; end if;
  delete from public.stock_daily_receipt_items where id=p_item_id;
  if not exists(select 1 from public.stock_daily_receipt_items where receipt_id=v_receipt_id) then
    delete from public.stock_daily_receipts where id=v_receipt_id and (created_by=v_profile.id or lower(trim(v_profile.role))='owner');
  end if;
  return jsonb_build_object('id',p_item_id,'deleted',true);
end $function$;

CREATE OR REPLACE FUNCTION public.edit_daily_stock_receipt_item(p_item_id uuid, p_item_name text, p_unit text, p_quantity numeric, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_profile public.profiles;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
  if not found or v_profile.branch_id is null then
    raise exception 'الحساب غير مفعل أو غير مرتبط بفرع';
  end if;
  if coalesce(trim(p_item_name),'')='' or coalesce(p_quantity,0)<=0 then
    raise exception 'اسم الصنف والكمية إلزاميان';
  end if;
  update public.stock_daily_receipt_items i
  set item_name=trim(p_item_name),unit=coalesce(nullif(trim(p_unit),''),'حبة'),
      quantity=p_quantity,notes=nullif(trim(p_notes),'')
  from public.stock_daily_receipts r
  where i.id=p_item_id and r.id=i.receipt_id and r.branch_id=v_profile.branch_id
    and (r.created_by=v_profile.id or lower(trim(v_profile.role))='owner');
  if not found then raise exception 'لا يمكنك تعديل إلا بيانات البضاعة الواصلة الخاصة بك'; end if;
  if not public.has_item_permission('warehouse','receipts','edit',v_profile.id) then raise exception 'ليس لديك صلاحية تعديل بيانات البضاعة الواصلة'; end if;
  return jsonb_build_object('id',p_item_id,'success',true);
end $function$;

