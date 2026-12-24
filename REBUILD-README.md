# Romansiah rebuild

This branch is the isolated rebuild workspace. The existing `main` branch is kept unchanged.

## Supabase setup
1. Open the Supabase project and go to SQL Editor.
2. Paste and run `supabase/migrations/202612240001_initial_schema.sql`.
3. Do not add a `service_role` or secret key to the browser app or GitHub repository.
4. The schema enables RLS on all operational tables. Only a signed-in user can initially read their own profile; operational policies must be added after the permission matrix is finalized.

## Environment
Copy `.env.example` to `.env.local` and set the Project URL and Publishable key. Never commit `.env.local`.

## Deployment
The current production deployment remains on `main`. Do not merge this branch until the rebuilt app and role-based access policies have been tested.
