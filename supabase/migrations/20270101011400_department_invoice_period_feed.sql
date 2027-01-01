-- Summarize automatic system invoices by their original day and physical section.
-- The endpoint returns invoice identifiers only, and keeps the same branch and
-- section access restrictions as the existing one-day feed.
create or replace function public.department_system_invoice_period(p_from date,p_to date)
returns table(match_date date,department text,numbers text[])
language sql stable security definer set search_path='' as $$
 select i.issue_date,t.department,
  array_agg(distinct translate(trim(i.invoice_number),'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789')
   order by translate(trim(i.invoice_number),'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789'))
 from public.profiles p
 join public.invoices i on i.branch_id=p.branch_id
 join romansiah_private.department_invoice_routes t on t.invoice_id=i.id
 where p.id=auth.uid() and p.is_active and romansiah_private.section_allowed('department_invoice_matches')
 and i.invoice_type in ('delivery','nutrition') and i.status='printed'
 and i.issue_date<=least(p_to,timezone('Asia/Aden',now())::date)
 and (p_from is null or i.issue_date>=p_from)
 and p_to is not null
 and nullif(trim(i.invoice_number),'') is not null
 group by i.issue_date,t.department
 order by i.issue_date desc,t.department;
$$;
revoke all on function public.department_system_invoice_period(date,date) from public,anon,authenticated;
grant execute on function public.department_system_invoice_period(date,date) to authenticated;
