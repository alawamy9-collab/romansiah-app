-- Add the location field used by the violation entry form.
alter table public.violations
  add column if not exists location text;
