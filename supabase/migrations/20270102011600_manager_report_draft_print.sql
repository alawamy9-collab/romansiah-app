-- Manager-only recovery from report drafts. Shares the ordinary per-ticket lock.
create or replace function public.manager_claim_draft_print(p_invoice_id uuid,p_token uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u public.profiles;v public.invoices;lines jsonb;keys text[];pending text[];settings jsonb;creator text;
begin
 select * into u from public.profiles where id=auth.uid() and is_active and lower(trim(role))='owner';
 if not found or p_token is null then raise exception 'طباعة مسودات التقارير للمدير العام فقط' using errcode='42501';end if;
 select * into v from public.invoices where id=p_invoice_id and branch_id=u.branch_id and invoice_type in ('delivery','nutrition') for update;
 if not found or v.status<>'draft' then raise exception 'الفاتورة ليست مسودة متاحة للطباعة';end if;
 -- Bind department routing and print content to the current saved lines, not the report's cached row.
 select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'item_name',l.item_name,'quantity',l.quantity,'unit',l.unit,'unit_price',l.unit_price,'department',coalesce(case when routes.n=1 then routes.department end,'قسم غير محدد')) order by l.id),'[]'::jsonb) into lines
 from public.invoice_items l left join lateral(
  select count(distinct romansiah_private.ticket_department(c.name)) n,min(romansiah_private.ticket_department(c.name)) department
  from public.menu_items m join public.item_categories c on c.id=m.category_id and c.branch_id=v.branch_id
  where m.branch_id=v.branch_id and m.name=l.item_name and (m.is_active or not exists(select 1 from public.menu_items m2 where m2.branch_id=v.branch_id and m2.name=l.item_name and m2.is_active))
 ) routes on true where l.invoice_id=v.id;
 if jsonb_array_length(lines)=0 then raise exception 'الفاتورة فارغة؛ لا يمكن طباعتها';end if;
 select array['main']||array_agg(distinct 'department:'||(x->>'department') order by 'department:'||(x->>'department')) into keys from jsonb_array_elements(lines) x;
 if not exists(select 1 from romansiah_private.operational_print_tickets where invoice_id=v.id) then
  insert into romansiah_private.operational_print_tickets(invoice_id,ticket_key,state) select v.id,k,'pending' from unnest(keys) k;
 end if;
 if exists(select 1 from romansiah_private.operational_print_tickets where invoice_id=v.id and (not(ticket_key=any(keys)) or state='sending')) or exists(select 1 from unnest(keys) k where not exists(select 1 from romansiah_private.operational_print_tickets t where t.invoice_id=v.id and t.ticket_key=k)) then raise exception 'تغيرت الأقسام أو يوجد إرسال جارٍ أو غير مؤكد؛ لا تكرر الطباعة';end if;
 if not exists(select 1 from romansiah_private.operational_print_tickets where invoice_id=v.id and ticket_key='main' and state in ('pending','printed')) then raise exception 'إرسال الفاتورة الرئيسية غير مؤكد؛ يمنع تكرار الطباعة';end if;
 select array_agg(ticket_key order by (ticket_key<>'main'),ticket_key) into pending from romansiah_private.operational_print_tickets where invoice_id=v.id and state='pending';
 if coalesce(cardinality(pending),0)=0 then raise exception 'لا توجد تذاكر لم تُرسل بعد';end if;
 update romansiah_private.operational_print_tickets set state='sending',token=p_token,claimed_by=u.id,updated_at=clock_timestamp() where invoice_id=v.id and ticket_key=any(pending) and state='pending';
 select jsonb_build_object('restaurant_name',restaurant_name,'restaurant_address',restaurant_address,'restaurant_phone',restaurant_phone,'paper_width',paper_width) into settings from public.branch_receipt_settings where branch_id=u.branch_id;
 select full_name into creator from public.profiles where id=v.created_by;
 return jsonb_build_object('invoice',jsonb_build_object('id',v.id,'number',v.invoice_number,'type',v.invoice_type,'date',v.issue_date,'customer',v.customer_name,'employee',v.nutrition_employee,'meal',v.nutrition_meal,'phone',v.delivery_phone,'address',v.delivery_address,'notes',v.notes,'total',v.total,'creator',creator),'items',lines,'tickets',to_jsonb(pending),'settings',coalesce(settings,'{}'::jsonb),'manager',u.full_name);
end $$;
revoke all on function public.manager_claim_draft_print(uuid,uuid) from public,anon,authenticated;
grant execute on function public.manager_claim_draft_print(uuid,uuid) to authenticated;

create or replace function public.manager_finish_draft_print(p_invoice_id uuid,p_token uuid,p_printed_keys text[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare u public.profiles;v public.invoices;keys text[];confirmed text[];pending_count integer;
begin
 select * into u from public.profiles where id=auth.uid() and is_active and lower(trim(role))='owner';
 if not found or p_token is null then raise exception 'طباعة مسودات التقارير للمدير العام فقط' using errcode='42501';end if;
 select * into v from public.invoices where id=p_invoice_id and branch_id=u.branch_id and invoice_type in ('delivery','nutrition') for update;
 if not found or v.status not in ('draft','printed') then raise exception 'الفاتورة غير متاحة';end if;
 select array_agg(ticket_key),count(*) filter(where state='sending') into keys,pending_count from romansiah_private.operational_print_tickets where invoice_id=v.id and token=p_token and claimed_by=u.id;
 confirmed:=coalesce(p_printed_keys,array[]::text[]);
 if coalesce(cardinality(keys),0)=0 or not(confirmed<@keys) or array_position(confirmed,null) is not null then raise exception 'طلب طباعة غير صالح';end if;
 if pending_count=0 then
  if exists(select 1 from romansiah_private.operational_print_tickets where invoice_id=v.id and token=p_token and claimed_by=u.id and state is distinct from case when ticket_key=any(confirmed) then 'printed' else 'uncertain' end) then raise exception 'تم تسجيل نتيجة الطباعة سابقاً';end if;
  return jsonb_build_object('status',v.status,'confirmed',cardinality(confirmed));
 end if;
 if pending_count<>cardinality(keys) then raise exception 'حالة طلب الطباعة غير متوافقة';end if;
 update romansiah_private.operational_print_tickets set state=case when ticket_key=any(confirmed) then 'printed' else 'uncertain' end,updated_at=clock_timestamp() where invoice_id=v.id and token=p_token and claimed_by=u.id and state='sending';
 if v.status='draft' and exists(select 1 from unnest(confirmed) k where k<>'main') then
  update public.invoices set status='printed',updated_at=now() where id=v.id;
  insert into public.activity_logs(branch_id,user_id,action,entity_type,entity_id,details) values(v.branch_id,u.id,'invoice_printed','invoice',v.id,jsonb_build_object('invoice_number',v.invoice_number,'via','manager_report','original_creator',v.created_by));
  v.status:='printed';
 end if;
 return jsonb_build_object('status',v.status,'confirmed',cardinality(confirmed));
end $$;
revoke all on function public.manager_finish_draft_print(uuid,uuid,text[]) from public,anon,authenticated;
grant execute on function public.manager_finish_draft_print(uuid,uuid,text[]) to authenticated;
