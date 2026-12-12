# Services: External Integrations

## Overview

Centralized setup and configuration for external services: Clerk for authentication and Supabase for the database. Handles JWT token injection from Clerk into Supabase requests and token caching for offline resilience.

## Key files

| File | Owns |
|---|---|
| `clerk.ts` | Clerk client setup, publishable key, token cache configuration |
| `supabase.ts` | Supabase client init, token provider pattern, session initialization |
| `localStorage.ts` | `readStored` and `writeStored` for non secret app data (user preferences): secure store on phones, browser localStorage on web, where `expo-secure-store` has no native module and every call throws |
| `notifications.ts` | Local bill reminder scheduling, notification permission, Android channel |

## Conventions

- **Token provider pattern**: Supabase client accepts a token provider function that is called before each request; set once in UserContext effect
- **Token cache in secure store**: Clerk tokens are cached in expo-secure-store, not AsyncStorage, for security
- **JWT custom claim**: Clerk is configured with a custom JWT template 'supabase' that Supabase recognizes via RLS policies
- **Initialization barrier**: supabase.ts exports waitForInitialization() to block queries until the token provider is set
- **Environment variables**: Clerk publishable key and Supabase URL/anon key read from .env (EXPO_PUBLIC_* prefix for Expo)
- **Reminders are local only**: `scheduleBillReminders` cancels every scheduled notification, then rebuilds from the current bills; `hooks/useBillReminders.ts` calls it (debounced 1 second) when bills or notification preferences change
- **Reminder window**: unpaid occurrences in the next 30 days, fired at 9:00 local time, plus an optional "days before" reminder; notifications are a no op on web

## Gotchas

- **Token provider must be set before queries**: Supabase queries fail silently or throw if token provider is not yet configured; UserContext must set it before other contexts attempt queries
- **No retry on token expiry**: if a token expires mid-request, the request fails; relies on Clerk to auto-refresh on next auth action
- **Anon key is public**: Supabase anon key is exposed in client code; all security depends on RLS policies, not key secrecy
- **RLS policies required**: without Row Level Security on Supabase tables, any authenticated user can read/write any row; policies must verify user_id matches
- **Token caching applies globally**: both Clerk auth and Supabase requests use the same cached token from secure store; a cache miss blocks both flows
- **Reminder cap**: at most 60 reminders are scheduled (soonest first) because iOS keeps only 64 pending local notifications; later bills get scheduled on a later reschedule. A reschedule only happens when `hooks/useBillReminders.ts` runs: on mount, when the bills list, the notification toggle, the reminder days or the currency change (including after `refreshBills` replaces the list). There is no timer or app state trigger, so an unchanged session does not top the schedule up
- **Reschedule wipes everything**: `cancelAllScheduledNotificationsAsync` clears all of the app's scheduled notifications, so never schedule other notification types separately without changing this

## Related specs

- [0004 Database SQL under version control](../docs/specs/0004-database-sql-version-control.md): the database schema, migrations and `db:*` workflow live in `supabase/` (see `supabase/README.md`), not in this folder

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
