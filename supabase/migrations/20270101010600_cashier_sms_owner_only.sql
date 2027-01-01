-- Only the general manager (owner role) may use the cashier notification action.
-- The cashier matching permissions remain untouched.
create or replace function public.cashier_sms_phone(p_id uuid)
returns text language plpgsql security definer set search_path='' as $$
declare r public.cashier_reconciliations; n text; b uuid;
begin
 select branch_id into b from public.profiles where id=auth.uid() and is_active and lower(trim(role))='owner';
 if not found then raise exception 'إبلاغ الكاشير بالمطابقة من صلاحيات المدير العام فقط';end if;
 select * into r from public.cashier_reconciliations where id=p_id and status='approved' and branch_id=b;
 if not found or not romansiah_private.section_allowed('cashier_reconciliation') or not public.has_item_permission('cashier_reconciliation','settlements','view',r.created_by) then raise exception 'المطابقة غير متاحة';end if;
 select phone into n from public.cashier_settings where branch_id=r.branch_id and cashier_key=r.cashier_key;
 if n is null then
  select case when count(*)=1 then min(phone::text) else null end into n from public.profiles where branch_id=r.branch_id and is_active and phone is not null and (full_name=r.cashier_name or full_name like r.cashier_name||' %' or full_name='الكاشير '||r.cashier_name);
 end if;
 return n;
end; $$;
create or replace function public.record_cashier_sms(p_id uuid,p_success boolean)
returns void language plpgsql security definer set search_path='' as $$
declare r public.cashier_reconciliations;
begin
 -- Reuse the same owner, approved-status, branch and visibility checks.
 perform public.cashier_sms_phone(p_id);
 select * into r from public.cashier_reconciliations where id=p_id and status='approved' and branch_id=(select branch_id from public.profiles where id=auth.uid() and is_active and lower(trim(role))='owner');
 if not found then raise exception 'المطابقة غير متاحة';end if;
 insert into public.cashier_sms_log(reconciliation_id,branch_id,revision,sent_by,state) values(p_id,r.branch_id,r.revision,auth.uid(),case when p_success then 'submitted' else 'failed' end);
end; $$;
revoke all on function public.cashier_sms_phone(uuid),public.record_cashier_sms(uuid,boolean) from public,anon,authenticated;
grant execute on function public.cashier_sms_phone(uuid),public.record_cashier_sms(uuid,boolean) to authenticated;
