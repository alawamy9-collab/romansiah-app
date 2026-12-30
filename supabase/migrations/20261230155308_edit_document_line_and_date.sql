-- Both the line and its date are updated in the same transaction.
create or replace function public.edit_purchase_item_and_date(p_line_id uuid,p_item_name text,p_quantity numeric,p_unit text,p_unit_price numeric,p_date date default null)
returns jsonb language plpgsql security invoker set search_path to '' as $$
declare result jsonb;
begin
 result:=public.edit_daily_purchase_item(p_line_id,p_item_name,p_quantity,p_unit,p_unit_price);
 if p_date is not null then perform public.set_document_date('purchase',(result->>'id')::uuid,p_date);end if;
 return result;
end;$$;
create or replace function public.edit_voucher_line_and_date(p_line_id uuid,p_party_name text,p_amount numeric,p_description text,p_payment_method text,p_date date default null)
returns jsonb language plpgsql security invoker set search_path to '' as $$
declare result jsonb; voucher uuid;
begin
 select voucher_id into voucher from public.financial_voucher_lines where id=p_line_id;
 if voucher is null then raise exception 'بند السند غير متاح';end if;
 result:=public.edit_daily_voucher_line(p_line_id,p_party_name,p_amount,p_description,p_payment_method);
 if p_date is not null then perform public.set_document_date('voucher',voucher,p_date);end if;
 return result;
end;$$;
revoke all on function public.edit_purchase_item_and_date(uuid,text,numeric,text,numeric,date) from public,anon;
revoke all on function public.edit_voucher_line_and_date(uuid,text,numeric,text,text,date) from public,anon;
grant execute on function public.edit_purchase_item_and_date(uuid,text,numeric,text,numeric,date) to authenticated;
grant execute on function public.edit_voucher_line_and_date(uuid,text,numeric,text,text,date) to authenticated;
