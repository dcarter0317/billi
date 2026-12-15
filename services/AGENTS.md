# Services: External Integrations

## Overview

Centralized setup and configuration for external services: Clerk for authentication and Supabase for the database. Handles JWT token injection from Clerk into Supabase requests and token caching for offline resilience.

## Key files

| File | Owns |
|---|---|
| `clerk.ts` | Clerk client setup, publishable key, token cache configuration |
| `supabase.ts` | Supabase client init, token provider pattern, session initialization |
| `localStorage.ts` | `readStored` and `writeStored` for non secret app data (user preferences): secure store on phones, browser localStorage on web, where `expo-secure-store` has no native module and every call throws |
| `notifications.ts` | Local bill reminder scheduling (a thin layer), notification permission, Android channel, the "Mark paid" category (`registerReminderActions`). The pure parts (`buildReminders`, `decideMarkPaid`, the 9:00 and 60 reminder constants, the "Mark paid" messages) live in `utils/reminders.ts` so Vitest can run them |

## Conventions

- **Token provider pattern**: Supabase client accepts a token provider function that is called before each request; set once in UserContext effect
- **Token cache in secure store**: Clerk tokens are cached in expo-secure-store, not AsyncStorage, for security
- **JWT custom claim**: Clerk is configured with a custom JWT template 'supabase' that Supabase recognizes via RLS policies
- **Initialization barrier**: supabase.ts exports waitForInitialization() to block queries until the token provider is set
- **Environment variables**: Clerk publishable key and Supabase URL/anon key read from .env (EXPO_PUBLIC_* prefix for Expo)
- **Reminders are local only** (spec 0012): `scheduleBillReminders` registers the action category, cancels every scheduled notification, then rebuilds from the current bills; `hooks/useBillReminders.ts` calls it (debounced 1 second) when the bills, the notification preferences or the local day change, and only once `hasLoaded` is true. Cancelling (Notifications off or permission denied) never waits for the load, so an offline launch keeps the schedule that is already there
- **Each reminder carries `{ billId, dueDate }`** (`dueDate` is the occurrence in MM-DD-YYYY) and the `bill-reminder` category, which gives it one "Mark paid" button that opens the app. `hooks/useReminderResponse.ts` (a `.web.ts` twin does nothing) handles the tap or the button once the bills have loaded and the user is past the lock and the welcome screen: a tap opens `/add-bill` for that bill, a missing bill opens the Bills tab with "That bill no longer exists." "Mark paid" runs `decideMarkPaid` first and calls `toggleBillStatus` only on `pay`; every other outcome shows its message and changes nothing. The response is cleared after handling. `app/_layout.tsx` mounts the hook and shows its message in a snackbar
- **Reminder window**: unpaid occurrences in the next 30 days, fired at 9:00 local time, plus an optional "days before" reminder; notifications are a no op on web

## Gotchas

- **Token provider must be set before queries**: Supabase queries fail silently or throw if token provider is not yet configured; UserContext must set it before other contexts attempt queries
- **No retry on token expiry**: if a token expires mid-request, the request fails; relies on Clerk to auto-refresh on next auth action
- **Anon key is public**: Supabase anon key is exposed in client code; all security depends on RLS policies, not key secrecy
- **RLS policies required**: without Row Level Security on Supabase tables, any authenticated user can read/write any row; policies must verify user_id matches
- **Token caching applies globally**: both Clerk auth and Supabase requests use the same cached token from secure store; a cache miss blocks both flows
- **Reminder cap**: at most 60 reminders are scheduled (soonest first) because iOS keeps only 64 pending local notifications; later bills get scheduled on a later reschedule. A reschedule runs on mount, when the bills list, the notification toggle, the reminder days or the currency change (including after `refreshBills` replaces the list), and when `useLocalDay()` sees a new local day (including a return to the front on a new day). A return on the same day does not rebuild, so granting the system permission in the phone's Settings and coming back the same day waits for the next day change or the next bill or setting change
- **Delivered reminders stay in the tray** after a bill is paid or deleted, because a rebuild cancels only scheduled ones; that is why "Mark paid" checks the bill first and a stale reminder is a normal case
- **Reschedule wipes everything**: `cancelAllScheduledNotificationsAsync` clears all of the app's scheduled notifications, so never schedule other notification types separately without changing this

## Related specs

- [0012 Bill reminders on the device](../docs/specs/0012-bill-reminders/index.md)
- [0004 Database SQL under version control](../docs/specs/0004-database-sql-version-control.md): the database schema, migrations and `db:*` workflow live in `supabase/` (see `supabase/README.md`), not in this folder

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
