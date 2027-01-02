-- Sale-only service groups; no manufacturing standard or stock consumption.
alter table public.pos_sales_daily add column is_service boolean generated always as (group_key in ('طباخه','الطباخه','خدمه العصر للزبون','خدمات العصر','خدمه العصر','خدمات العصر للزبون')) stored;
alter table public.pos_sales_catalog add column is_service boolean generated always as (group_key in ('طباخه','الطباخه','خدمه العصر للزبون','خدمات العصر','خدمه العصر','خدمات العصر للزبون')) stored;
alter table public.pos_sales_daily add constraint pos_service_has_no_consumption check (not is_service or (not has_standard and mapped_department is null and mapped_product is null and mapped_unit is null and mapped_quantity is null));
alter table public.pos_sales_catalog add constraint pos_service_catalog_no_standard check (not is_service or not has_standard);
notify pgrst,'reload schema';