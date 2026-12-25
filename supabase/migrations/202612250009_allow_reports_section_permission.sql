-- Allow the reports section to be assigned as a user permission.
alter table public.user_section_permissions
  drop constraint if exists user_section_permissions_section_key_check;

alter table public.user_section_permissions
  add constraint user_section_permissions_section_key_check
  check (section_key in (
    'delivery',
    'nutrition',
    'warehouse',
    'violations',
    'documents',
    'reports',
    'settings'
  ));
