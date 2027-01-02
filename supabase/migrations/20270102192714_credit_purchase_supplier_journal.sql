alter table public.invoices add column supplier_account_id uuid references public.chart_of_accounts(id);
alter table public.journal_entries add column source_purchase_invoice_id uuid unique references public.invoices(id) on delete cascade;
alter table public.invoices add constraint purchase_credit_supplier_check check (
  (invoice_type = 'purchase' and payment_method = 'credit' and purchase_kind = 'individual' and cash_box_id is null and supplier_account_id is not null)
  or (not (invoice_type = 'purchase' and payment_method = 'credit') and supplier_account_id is null)
);
create index invoices_supplier_account_idx on public.invoices(supplier_account_id) where supplier_account_id is not null;
create policy purchase_journal_source_protected on public.journal_entries as restrictive for insert to authenticated with check (source_purchase_invoice_id is null);

create or replace function romansiah_private.guard_credit_purchase()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_supplier text;
begin
 if tg_op='UPDATE' then
  if old.invoice_type='purchase' and old.payment_method='credit' and (new.payment_method<>'credit' or new.invoice_type<>'purchase') then raise exception 'يتم سداد فاتورة الشراء الآجلة بسند صرف مستقل'; end if;
 end if;
 if new.invoice_type='purchase' and new.payment_method='credit' then
  select a.account_name into v_supplier from public.chart_of_accounts a join public.chart_of_accounts p on p.id=a.parent_id
  where a.id=new.supplier_account_id and a.branch_id=new.branch_id and p.branch_id=new.branch_id
    and a.is_active and p.is_active and a.account_type='liabilities' and p.account_code='LIAB-SUPPLIERS';
  if not found then raise exception 'اختر حساب مورد فعالاً في الفرع'; end if;
  if new.purchase_kind<>'individual' then raise exception 'المشتريات الآجلة تتطلب فاتورة مستقلة'; end if;
  new.cash_box_id:=null;
  new.customer_name:=v_supplier;
 end if;
 return new;
end; $$;
revoke all on function romansiah_private.guard_credit_purchase() from public,anon,authenticated;
create trigger guard_credit_purchase before insert or update on public.invoices for each row execute function romansiah_private.guard_credit_purchase();

create or replace function romansiah_private.sync_credit_purchase_journal()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_entry uuid; v_debit uuid; v_amount numeric; v_description text;
begin
 if new.invoice_type<>'purchase' or new.payment_method<>'credit' then return new; end if;
 v_amount:=round(new.total,2);
 if new.status in ('draft','cancelled') or v_amount<=0 then
   delete from public.journal_entries where source_purchase_invoice_id=new.id;
   return new;
 end if;
 if new.total is distinct from (select coalesce(sum(line_total),0) from public.invoice_items where invoice_id=new.id) then raise exception 'إجمالي الفاتورة لا يطابق الأصناف'; end if;
 select id into v_debit from public.chart_of_accounts where branch_id=new.branch_id and account_code='AST-MISC-001' and is_active;
 if not found then raise exception 'حساب مصروفات ومشتريات متنوعة غير متاح'; end if;
 v_description:='فاتورة شراء آجلة رقم '||coalesce(new.invoice_number,new.id::text)||' - '||new.customer_name;
 select id into v_entry from public.journal_entries where source_purchase_invoice_id=new.id;
 if not found then
  insert into public.journal_entries(branch_id,entry_date,description,total_amount,created_by,source_purchase_invoice_id)
  values(new.branch_id,new.issue_date,v_description,v_amount,new.created_by,new.id) returning id into v_entry;
 else
  update public.journal_entries set entry_date=new.issue_date,description=v_description,total_amount=v_amount where id=v_entry;
 end if;
 insert into public.journal_entry_lines(journal_entry_id,account_id,entry_side,amount)
 values(v_entry,v_debit,'debit',v_amount),(v_entry,new.supplier_account_id,'credit',v_amount)
 on conflict(journal_entry_id,entry_side) do update set account_id=excluded.account_id,amount=excluded.amount;
 return new;
end; $$;
revoke all on function romansiah_private.sync_credit_purchase_journal() from public,anon,authenticated;
create trigger sync_credit_purchase_journal after insert or update of total,status,issue_date,customer_name,payment_method,supplier_account_id,invoice_type,invoice_number on public.invoices for each row execute function romansiah_private.sync_credit_purchase_journal();

create schema if not exists purchase_credit_private;
revoke all on schema purchase_credit_private from public,anon;
grant usage on schema purchase_credit_private to authenticated;
create function purchase_credit_private.create_invoice(p_issue_date date,p_notes text,p_items jsonb,p_supplier_account_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_profile public.profiles; v_invoice public.invoices; v_item jsonb; v_qty numeric; v_price numeric;
begin
 select * into v_profile from public.profiles where id=auth.uid() and is_active;
 if not found or v_profile.branch_id is null then raise exception 'الحساب غير مفعل أو غير مرتبط بفرع'; end if;
 p_issue_date:=romansiah_private.authorized_invoice_issue_date(p_issue_date);
 if not coalesce(public.has_item_permission('documents','purchase_invoices','create',v_profile.id),false) then raise exception 'ليس لديك صلاحية إنشاء فواتير الشراء'; end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'أضف صنفاً واحداً على الأقل'; end if;
 if jsonb_array_length(p_items)=0 then raise exception 'أضف صنفاً واحداً على الأقل'; end if;
 for v_item in select * from jsonb_array_elements(p_items) loop
  v_qty:=(v_item->>'quantity')::numeric; v_price:=(v_item->>'unit_price')::numeric;
  if coalesce(trim(v_item->>'item_name'),'')='' or v_qty is null or v_price is null or v_qty<=0 or v_price<0 or v_qty::text in ('NaN','Infinity','-Infinity') or v_price::text in ('NaN','Infinity','-Infinity') then raise exception 'بيانات الصنف غير صحيحة'; end if;
 end loop;
 insert into public.invoices(branch_id,department_id,cash_box_id,created_by,invoice_type,purchase_kind,status,notes,total,invoice_number,issue_date,payment_method,supplier_account_id)
 values(v_profile.branch_id,v_profile.department_id,null,v_profile.id,'purchase','individual','pending',nullif(trim(coalesce(p_notes,'')),''),0,'PUR-'||to_char(p_issue_date,'YYMMDD')||'-'||lpad(nextval('public.invoice_number_seq')::text,5,'0'),p_issue_date,'credit',p_supplier_account_id) returning * into v_invoice;
 for v_item in select * from jsonb_array_elements(p_items) loop
  insert into public.invoice_items(invoice_id,item_name,quantity,unit,unit_price)
  values(v_invoice.id,trim(v_item->>'item_name'),(v_item->>'quantity')::numeric,nullif(trim(v_item->>'unit'),''),(v_item->>'unit_price')::numeric);
 end loop;
 update public.invoices set total=(select coalesce(sum(line_total),0) from public.invoice_items where invoice_id=v_invoice.id),updated_at=now() where id=v_invoice.id returning * into v_invoice;
 return jsonb_build_object('id',v_invoice.id,'invoice_number',v_invoice.invoice_number,'total',v_invoice.total,'purchase_kind',v_invoice.purchase_kind);
end; $$;
revoke all on function purchase_credit_private.create_invoice(date,text,jsonb,uuid) from public,anon;
grant execute on function purchase_credit_private.create_invoice(date,text,jsonb,uuid) to authenticated;
create function public.create_credit_purchase_invoice(p_issue_date date,p_notes text,p_items jsonb,p_supplier_account_id uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select purchase_credit_private.create_invoice(p_issue_date,p_notes,p_items,p_supplier_account_id);
$$;
revoke all on function public.create_credit_purchase_invoice(date,text,jsonb,uuid) from public,anon;
grant execute on function public.create_credit_purchase_invoice(date,text,jsonb,uuid) to authenticated;
notify pgrst,'reload schema';