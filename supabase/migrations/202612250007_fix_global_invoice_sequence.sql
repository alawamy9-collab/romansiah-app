-- Ensure the global invoice sequence exists before the numbering trigger uses it.
-- Safe to run even when the earlier numbering migration was already applied.
alter table public.invoices
  add column if not exists global_invoice_sequence bigint;

create sequence if not exists public.invoice_global_number_seq;

select setval(
  'public.invoice_global_number_seq',
  greatest(coalesce((select max(global_invoice_sequence) from public.invoices), 0), 1),
  coalesce((select max(global_invoice_sequence) from public.invoices), 0) > 0
);
