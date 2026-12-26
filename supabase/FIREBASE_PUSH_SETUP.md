# Firebase push notifications setup

The Android client registers its FCM token in `public.user_push_tokens`.
The Edge Function `send-push` sends a Firebase HTTP v1 notification to the
recipient whenever a row is inserted into `public.user_notifications`.

## One-time Supabase setup

1. Apply migration `202612260010_firebase_push_tokens.sql` in the Supabase SQL Editor.
2. Deploy the Edge Function `send-push`.
3. In Supabase Edge Function secrets, set:
   - `FIREBASE_SERVICE_ACCOUNT_JSON`: the complete Firebase service-account JSON.
   - `PUSH_WEBHOOK_SECRET`: a new long random secret used only by the database webhook.
   Supabase provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions.
4. In Supabase Database > Webhooks, create an HTTP webhook:
   - Table: `public.user_notifications`
   - Events: INSERT only
   - Method: POST
   - URL: `https://<SUPABASE_PROJECT_REF>.supabase.co/functions/v1/send-push`
   - Header: `x-push-webhook-secret: <the same PUSH_WEBHOOK_SECRET>`
   - JSON payload: the default database webhook payload is supported; it must include the inserted row as `record`.

Keep the Firebase service-account JSON and webhook secret in Supabase secrets only.
Never place either secret in the Android app, GitHub, or a chat message.

## Build and test

Build a new signed APK after the Android plugin dependency is installed. Install it,
sign in on each phone, allow notifications, and create an operation from another user.
Test once with the app in the foreground and again with it in the background/closed.
