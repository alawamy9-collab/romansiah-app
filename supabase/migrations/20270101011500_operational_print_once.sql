-- Durable per-ticket print claims. Never treat a retry of a network request
-- as authorization to send another copy to the printer.
create table romansiah_private.operational_print_tickets(
 invoice_id uuid not null references public.invoices(id) on delete cascade,
 ticket_key text not null,
 state text not null check(state in ('pending','sending','printed','uncertain')),
 token uuid,
 claimed_by uuid,
 updated_at timestamptz not null default now(),
 primary key(invoice_id,ticket_key)
);
alter table romansiah_private.operational_print_tickets enable row level security;
revoke all on romansiah_private.operational_print_tickets from public,anon,authenticated;

-- Previously approved invoices are locked in their entirety. Historical
-- partial failures cannot be reconstructed from the old single status.
insert into romansiah_private.operational_print_tickets(invoice_id,ticket_key,state)
select id,'main','printed' from public.invoices where invoice_type in ('delivery','nutrition') and status='printed'
union all
select i.id,'department:'||r.department,'printed' from public.invoices i join romansiah_private.department_invoice_routes r on r.invoice_id=i.id
 where i.invoice_type in ('delivery','nutrition') and i.status='printed'
on conflict do nothing;

-- Preserve existing action permissions for the new ticket-specific gateway.
create or replace function romansiah_private.operational_print_allowed(p_type text)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select case when lower(trim(coalesce(p.role,''))) in ('owner','manager','admin','administrator','مدير','المدير') then true
 when exists(select 1 from public.user_section_permissions s where s.user_id=p.id and s.section_key=p_type and s.can_access=false) then false
 else coalesce((select ip.allowed from public.user_item_permissions ip where ip.user_id=p.id and ip.section_key=p_type and ip.item_key='invoices' and ip.action_key='print' and ip.scope_key='all' limit 1),true) end
 from public.profiles p where p.id=auth.uid() and p.is_active),false);
$$;
revoke all on function romansiah_private.operational_print_allowed(text) from public,anon,authenticated;

-- Immediately deny whole-invoice reprinting even in old APKs. Preserve first
-- print for legacy untracked drafts until the new APK is installed; a tracked
-- incomplete batch can only be resumed via the new ticket-specific gateway.
create or replace function public.has_item_permission(p_section_key text,p_item_key text,p_action_key text,p_owner_user_id uuid default null)
returns boolean language plpgsql stable security definer set search_path='public' as $$
declare v_profile public.profiles;v_scope text;v_section_allowed boolean;
begin
 if p_section_key in ('delivery','nutrition') and p_item_key='invoices' then
  if p_action_key='reprint' then return false;end if;
  if p_action_key='print' and exists(select 1 from romansiah_private.operational_print_tickets t join public.invoices i on i.id=t.invoice_id where i.created_by=auth.uid() and i.invoice_type=p_section_key and t.state<>'printed') then return false;end if;
 end if;
 select * into v_profile from public.profiles where id=auth.uid() and is_active=true;
 if not found then return false;end if;
 if lower(trim(coalesce(v_profile.role,''))) in ('owner','manager','admin','administrator','مدير','المدير') then return true;end if;
 select can_access into v_section_allowed from public.user_section_permissions where user_id=v_profile.id and section_key=p_section_key;
 if v_section_allowed is false then return false;end if;
 v_scope:=case when p_action_key in ('view','edit','delete') and p_owner_user_id is not null then case when p_owner_user_id=v_profile.id then 'own' else 'others' end else 'all' end;
 return coalesce((select allowed from public.user_item_permissions where user_id=v_profile.id and section_key=p_section_key and item_key=p_item_key and action_key=p_action_key and scope_key=v_scope limit 1),true);
end $$;

create or replace function public.operational_print_state(p_invoice_id uuid,p_prepare boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u public.profiles;v public.invoices; jobs jsonb; owned boolean;
begin
 select * into u from public.profiles where id=auth.uid() and is_active;
 if not found then raise exception 'الحساب غير متاح';end if;
 select * into v from public.invoices where id=p_invoice_id and branch_id=u.branch_id and invoice_type in ('delivery','nutrition') for update;
 if not found or (v.created_by is distinct from u.id and not romansiah_private.manager()) then raise exception 'الفاتورة غير متاحة';end if;
 owned:=coalesce(v.created_by=u.id,false) and romansiah_private.operational_print_allowed(v.invoice_type);
 if p_prepare then
  if not owned then raise exception 'لا تملك صلاحية الطباعة';end if;
  if v.status not in ('draft','printed') then raise exception 'لا يمكن طباعة الفاتورة الملغاة';end if;
  if not exists(select 1 from romansiah_private.operational_print_tickets where invoice_id=v.id) then
   if v.status='printed' then raise exception 'تمت طباعة الفاتورة مسبقاً';end if;
   if not exists(select 1 from public.invoice_items where invoice_id=v.id) then raise exception 'الفاتورة فارغة';end if;
   insert into romansiah_private.operational_print_tickets(invoice_id,ticket_key,state) values(v.id,'main','pending');
   insert into romansiah_private.operational_print_tickets(invoice_id,ticket_key,state)
   select distinct v.id,'department:'||coalesce(case when routes.n=1 then routes.department end,'قسم غير محدد'),'pending'
   from public.invoice_items l left join lateral(
    select count(distinct romansiah_private.ticket_department(c.name)) as n,min(romansiah_private.ticket_department(c.name)) as department
    from public.menu_items m join public.item_categories c on c.id=m.category_id and c.branch_id=v.branch_id
    where m.branch_id=v.branch_id and m.name=l.item_name
     and (m.is_active or not exists(select 1 from public.menu_items m2 where m2.branch_id=v.branch_id and m2.name=l.item_name and m2.is_active))
   ) routes on true where l.invoice_id=v.id on conflict do nothing;
  end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('key',t.ticket_key,'state',t.state) order by (t.ticket_key<>'main'),t.ticket_key),'[]'::jsonb) into jobs from romansiah_private.operational_print_tickets t where t.invoice_id=v.id;
 return jsonb_build_object('tickets',jobs,'status',v.status,'can_print',owned and v.status in ('draft','printed'));
end $$;
revoke all on function public.operational_print_state(uuid,boolean) from public,anon,authenticated;
grant execute on function public.operational_print_state(uuid,boolean) to authenticated;

create or replace function public.claim_operational_print_ticket(p_invoice_id uuid,p_ticket_key text,p_token uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v public.invoices;
begin
 select * into v from public.invoices where id=p_invoice_id and created_by=auth.uid() and branch_id=(select branch_id from public.profiles where id=auth.uid() and is_active) and invoice_type in ('delivery','nutrition') for update;
 if not found or not romansiah_private.operational_print_allowed(v.invoice_type) or v.status not in ('draft','printed') or p_token is null then raise exception 'لا تملك صلاحية الطباعة';end if;
 if p_ticket_key<>'main' and not exists(select 1 from romansiah_private.operational_print_tickets where invoice_id=v.id and ticket_key='main' and state='printed') then raise exception 'يجب إنهاء الفاتورة الرئيسية أولاً';end if;
 update romansiah_private.operational_print_tickets set state='sending',token=p_token,claimed_by=auth.uid(),updated_at=clock_timestamp()
 where invoice_id=v.id and ticket_key=p_ticket_key and state='pending';
 if not found then raise exception 'التذكرة ليست بانتظار الطباعة؛ يمنع إرسال نسخة مكررة';end if;
end $$;
revoke all on function public.claim_operational_print_ticket(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.claim_operational_print_ticket(uuid,text,uuid) to authenticated;

create or replace function public.finish_operational_print_ticket(p_invoice_id uuid,p_ticket_key text,p_token uuid,p_outcome text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v public.invoices;t romansiah_private.operational_print_tickets;next_state text;
begin
 if p_outcome is null or p_outcome not in ('printed','not_sent','uncertain') then raise exception 'نتيجة الطباعة غير صالحة';end if;
 select * into v from public.invoices where id=p_invoice_id and created_by=auth.uid() and branch_id=(select branch_id from public.profiles where id=auth.uid() and is_active) and invoice_type in ('delivery','nutrition') for update;
 if not found or p_token is null then raise exception 'الفاتورة غير متاحة';end if;
 select * into t from romansiah_private.operational_print_tickets where invoice_id=v.id and ticket_key=p_ticket_key and token=p_token and claimed_by=auth.uid() for update;
 if not found then raise exception 'طلب طباعة غير صالح';end if;
 next_state:=case when p_outcome='not_sent' then 'pending' else p_outcome end;
 if t.state=next_state then return jsonb_build_object('status',v.status,'state',t.state);end if;
 if t.state<>'sending' then raise exception 'تم إنهاء طلب الطباعة مسبقاً';end if;
 update romansiah_private.operational_print_tickets set state=next_state,updated_at=clock_timestamp() where invoice_id=v.id and ticket_key=p_ticket_key;
 -- Preserve the business rule: approve the invoice after the first department
 -- ticket has been sent successfully, but keep remaining ticket states.
 if next_state='printed' and p_ticket_key<>'main' and v.status='draft' then
  update public.invoices set status='printed',updated_at=now() where id=v.id;
  insert into public.activity_logs(branch_id,user_id,action,entity_type,entity_id,details)
   values(v.branch_id,auth.uid(),'invoice_printed','invoice',v.id,jsonb_build_object('invoice_number',v.invoice_number));
  v.status:='printed';
 end if;
 return jsonb_build_object('status',v.status,'state',next_state);
end $$;
revoke all on function public.finish_operational_print_ticket(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.finish_operational_print_ticket(uuid,text,uuid,text) to authenticated;

-- Old clients may finish an untracked first print, but never reprint an
-- approved invoice or finalize a new tracked batch without the claim token.
create or replace function public.mark_operational_invoice_printed(p_invoice_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v public.invoices;
begin
 select * into v from public.invoices where id=p_invoice_id and created_by=auth.uid() and branch_id=(select branch_id from public.profiles where id=auth.uid() and is_active) and invoice_type in ('delivery','nutrition') for update;
 if not found or not romansiah_private.operational_print_allowed(v.invoice_type) then raise exception 'لا تملك صلاحية الطباعة';end if;
 if v.status<>'draft' or exists(select 1 from romansiah_private.operational_print_tickets where invoice_id=v.id) then raise exception 'تمت الطباعة أو بدأت دورة طباعة مسجلة؛ يمنع تكرارها';end if;
 update public.invoices set status='printed',updated_at=now() where id=v.id;
 insert into romansiah_private.operational_print_tickets(invoice_id,ticket_key,state)
 select v.id,'main','printed' union all select v.id,'department:'||r.department,'printed' from romansiah_private.department_invoice_routes r where r.invoice_id=v.id on conflict do nothing;
 insert into public.activity_logs(branch_id,user_id,action,entity_type,entity_id,details)
 values(v.branch_id,auth.uid(),'invoice_printed','invoice',v.id,jsonb_build_object('invoice_number',v.invoice_number));
 return jsonb_build_object('id',v.id,'status','printed','action','print');
end $$;

-- Freeze invoice lines while a prepared batch is incomplete; otherwise the
-- main paper could disagree with a later department ticket.
create or replace function romansiah_private.guard_incomplete_print_lines()
returns trigger language plpgsql security definer set search_path='' as $$
declare invoice uuid;
begin
 invoice:=case when tg_op='DELETE' then old.invoice_id else new.invoice_id end;
 if exists(select 1 from public.invoices i where i.id=invoice and i.invoice_type in ('delivery','nutrition')) and
 exists(select 1 from romansiah_private.operational_print_tickets where invoice_id=invoice and state<>'printed') then
  raise exception 'لا يمكن تعديل أصناف الفاتورة بعد بدء دورة الطباعة غير المكتملة';
 end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;
revoke all on function romansiah_private.guard_incomplete_print_lines() from public,anon,authenticated;
create trigger operational_print_line_lock before insert or update of item_name,quantity,unit,unit_price,invoice_id or delete on public.invoice_items
for each row execute function romansiah_private.guard_incomplete_print_lines();

create or replace function public.operational_incomplete_print_ids(p_type text)
returns table(id uuid) language sql stable security definer set search_path='' as $$
 select distinct i.id from public.profiles p join public.invoices i on i.branch_id=p.branch_id
 join romansiah_private.operational_print_tickets t on t.invoice_id=i.id
 where p.id=auth.uid() and p.is_active and i.created_by=p.id
 and i.invoice_type=p_type and p_type in ('delivery','nutrition') and i.status='draft' and t.state<>'printed';
$$;
revoke all on function public.operational_incomplete_print_ids(text) from public,anon,authenticated;
grant execute on function public.operational_incomplete_print_ids(text) to authenticated;
