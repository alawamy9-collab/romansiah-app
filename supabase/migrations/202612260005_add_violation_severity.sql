-- Add the severity field used by the violation entry form.
alter table public.violations
  add column if not exists severity text not null default 'متوسطة';
