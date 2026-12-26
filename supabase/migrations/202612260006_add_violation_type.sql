-- Add the violation type field used by the violation entry form.
alter table public.violations
  add column if not exists violation_type text not null default 'سلوكية';
