-- Internal department movement ledger; each transfer is one atomic row.
create table if not exists public.manufacturing_movements (
 id uuid primary key default gen_random_uuid(),
 branch_id uuid not null references public.branches(id),
 movement_date date not null,
 kind text not null check(kind in ('damage','unbilled','transfer')),
 source_department text not null check(length(trim(source_department))>0),
 target_department text,
 item_kind text not null check(item_kind in ('raw','finished')),
 item_name text not null check(length(trim(item_name))>0),
 unit text not null check(length(trim(unit))>0),
 quantity numeric(18,6) not null check(quantity>0),
 notes text,
 created_by uuid not null default auth.uid() references public.profiles(id),
 created_at timestamptz not null default now(),
 check((kind='transfer' and target_department is not null and length(trim(target_department))>0 and source_department<>target_department) or (kind<>'transfer' and target_department is null))
);
create index if not exists manufacturing_movements_branch_date_idx on public.manufacturing_movements(branch_id,movement_date);
alter table public.manufacturing_movements enable row level security;
revoke all on public.manufacturing_movements from anon;
grant select,insert,delete on public.manufacturing_movements to authenticated;
create policy movement_read on public.manufacturing_movements for select to authenticated using(
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=manufacturing_movements.branch_id)
 and (public.has_item_permission('stocktake_reports','department_reports','view',created_by) or public.has_item_permission('stocktake_reports','create_report','create',created_by))
);
create policy movement_create on public.manufacturing_movements for insert to authenticated with check(
 created_by=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=manufacturing_movements.branch_id)
 and public.has_item_permission('stocktake_reports','create_report','create',created_by)
);
create policy movement_delete on public.manufacturing_movements for delete to authenticated using(
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.branch_id=manufacturing_movements.branch_id)
 and public.has_item_permission('stocktake_reports','create_report','delete',created_by)
);
-- Date changes follow the existing document RPC authorization, and leave posted financial documents intact.
create or replace function public.set_document_date(p_kind text,p_document_id uuid,p_date date)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare p public.profiles; i public.invoices; v public.financial_vouchers; pair public.financial_vouchers; manager boolean;
begin
 if auth.uid() is null or p_date is null then raise exception 'التاريخ أو الحساب غير صالح'; end if;
 select * into p from public.profiles where id=auth.uid() and is_active=true;
 if not found or p.branch_id is null then raise exception 'الحساب غير مفعل';end if;
 manager:=lower(trim(coalesce(p.role,''))) in ('owner','manager','admin','administrator','مدير','المدير');
 if p_kind='purchase' then
  select * into i from public.invoices where id=p_document_id and branch_id=p.branch_id and invoice_type='purchase' for update;
  if not found or (i.created_by<>p.id and not manager) or not public.has_item_permission('documents','purchase_invoices','edit',i.created_by) then raise exception 'لا تملك صلاحية تعديل الفاتورة';end if;
  if i.purchase_kind='daily' and exists(select 1 from public.invoices where id<>i.id and branch_id=i.branch_id and invoice_type='purchase' and purchase_kind='daily' and created_by=i.created_by and issue_date=p_date) then raise exception 'توجد فاتورة يومية أخرى لنفس المستخدم في التاريخ المحدد؛ لا يمكن دمجهما تلقائياً';end if;
  update public.invoices set issue_date=p_date,updated_at=now() where id=i.id;
 elsif p_kind='voucher' then
  select * into v from public.financial_vouchers where id=p_document_id and branch_id=p.branch_id for update;
  if not found or (v.created_by<>p.id and not manager) or not public.has_item_permission('documents',case when v.voucher_type='payment' then 'payment_vouchers' else 'receipt_vouchers' end,'edit',v.created_by) then raise exception 'لا تملك صلاحية تعديل السند';end if;
  if v.status<>'pending' then raise exception 'لا يمكن تعديل تاريخ سند معتمد أو مرحل';end if;
  if coalesce(v.reference_number,'') like 'TRANSFER:%' then
   select * into pair from public.financial_vouchers where branch_id=v.branch_id and reference_number=v.reference_number and id<>v.id for update;
   if not found or pair.status<>'pending' or (pair.created_by<>p.id and not manager) or not public.has_item_permission('documents',case when pair.voucher_type='payment' then 'payment_vouchers' else 'receipt_vouchers' end,'edit',pair.created_by) then raise exception 'لا يمكن تعديل تاريخ التحويل المالي دون صلاحية تعديل طرفيه';end if;
   update public.financial_vouchers set voucher_date=p_date where id=pair.id;
  end if;
  update public.financial_vouchers set voucher_date=p_date where id=v.id;
 else raise exception 'نوع المستند غير صالح';end if;
 return jsonb_build_object('success',true,'date',p_date);
end;$$;
revoke all on function public.set_document_date(text,uuid,date) from public,anon;
grant execute on function public.set_document_date(text,uuid,date) to authenticated;
