# Romansiah Phone Suite

This workspace contains two separate native Android applications:

- **اتصالات الرومانسية** — a real Android default dialer using the Telecom framework and `InCallService`.
- **رسائل الرومانسية** — a real Android default SMS application using the Android SMS role and the system SMS provider.

Both apps are separate from the Capacitor restaurant app and use separate application IDs. They share the restaurant's Supabase project through the employee's own authenticated session and branch-scoped customer records. No service-role key or database password may be embedded in either APK.

## Required Android roles

Android requires the employee to explicitly grant the dialer role to the calls app and the SMS role to the messages app. These roles cannot be silently assigned by an installer. The apps must continue to offer core phone/SMS functionality if customer lookup is unavailable.

## Customer identification

After employee sign-in, incoming call UI looks up the caller's normalized phone number in the employee's branch and shows the saved customer name, address, and saved map link. Unknown callers remain identified by their phone number. Customer lookup must never delay answering or rejecting a call.

## Delivery status

This is the isolated native project workspace. A successful CI APK build is not proof of real SIM call/SMS behavior; incoming/outgoing calls, dual-SIM selection, SMS receive/send, and Android role handoff must also be tested on physical devices before release.
