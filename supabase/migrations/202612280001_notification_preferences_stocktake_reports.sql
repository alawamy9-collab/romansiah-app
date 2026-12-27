alter table public.user_section_notification_preferences
  drop constraint if exists user_section_notification_preferences_section_key_check;

alter table public.user_section_notification_preferences
  add constraint user_section_notification_preferences_section_key_check
  check (section_key = any (array[
    'delivery','nutrition','warehouse','violations','problems','documents',
    'reports','stocktake_reports','settings','wallets'
  ]::text[]));