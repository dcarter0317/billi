# Context: State Management & Data Syncing

## Overview

This area manages the app's global state via React Context providers and handles synchronization between Clerk authentication and Supabase database. It includes user profile management, bill CRUD operations, user preferences, and real-time data updates.

## Key files

| File | Owns |
|---|---|
| `UserContext.tsx` | Clerk ↔ Supabase user profile sync, account deletion, sign-out |
| `BillContext.tsx` | Bill CRUD, status toggles (paid/cleared), recurrence calculations, transaction recording |
| `UserPreferencesContext.tsx` | Theme, currency, biometrics, pay period config, async persistence |

## Conventions

- **Provider pattern**: each context exports a Provider component and a custom hook (useUser, useBills, usePreferences)
- **Supabase JWT injection**: UserContext sets the token provider once on session init; all Supabase queries inherit the Clerk JWT
- **Async storage for preferences**: UserPreferencesContext persists to AsyncStorage; changes don't auto-save (manual save on context update)
- **TypeScript strict types**: interface definitions for DB rows (DbBill, SupabaseProfile) separate from frontend types
- **Error handling**: context methods throw; callers handle catch
- **Bill amounts stored as strings**: amounts are numeric strings in Supabase (not JS numbers) to avoid floating point issues
- **Transaction recording**: every pay/clear action writes a payment record, one per bill per local day (a second action the same day upgrades that row). `recordTransaction` returns a `RecordedTransaction` (the row id, whether it was created, and its previous values) so a later failure can put it back with `revertRecord`; it returns null when signed out, because signed out use keeps no records
- **Bill and record agree** (spec 0003): paying saves the record first, then updates the bill, and reverts the record if the bill update fails; undo updates the bill, then removes today's PAID record, and restores the bill if that fails; checking Cleared on an unpaid bill runs the Paid steps first; unchecking Cleared turns today's CLEARED record back into PAID (`demoteClearedRecord`)

## Gotchas

- **User profile priority chain**: Supabase takes priority over Clerk for name/email/avatar; a gap in Supabase (new sign-up before first sync) falls back to Clerk values then email local part
- **Pay period logic is spread**: UserPreferencesContext stores config, but interval calculations live in `utils/date.ts`; changes to recurrence rules require updates in both
- **Single payment record delete**: `deletePaymentRecord(recordId)` takes the record id only (so it also works for records with no bill, kept after a bill delete) and returns `true` if a row was removed, `false` if none matched (already removed, or not the user's row). It throws on a database error and bumps `transactionsVersion` either way so History refetches. It never touches the bill. History reaches it through `useDeletePaymentRecord` and `DeletePaymentRecordDialog`: record rows with a bill get a menu ("Delete payment record" / "Delete bill"), records with no bill get a trash icon, and `false` shows "That payment record was already removed." Undo Paid is the other caller and ignores the boolean
- **Bill deletion goes through one database function**: `deleteBill(id, { keepHistory })` calls the `delete_bill` RPC (SECURITY INVOKER; it locks the bill row first so a concurrent payment cannot be cascade deleted unseen; a `P0002` "not found" counts as success). Keep history detaches payment records (bill_id becomes empty, saved title, amount and category stay); the other choice deletes them. The list updates first and rolls back to the same position on failure. No transaction is recorded for a delete; only paid/cleared actions create transactions
- **`updateBill` throws**: it returns nothing on success, and throws `BillNotFoundError` when the bill is gone (zero rows updated or missing locally) after rolling back. Callers must catch. `hasLoaded` stays false until the first successful bills load, so screens must not show "no longer exists" before then
- **Earlier day payments cannot be undone from the list switch**: undo only finds a PAID record from the user's local today and otherwise throws `EARLIER_PAYMENT_MESSAGE`. `PAID_LOCKED_MESSAGE` blocks turning Paid off while Cleared is on. Known limits (see the spec): a payment's record is not tied to its cycle, so paying then clearing on a later day can leave the first row, and two same day payments share one row; the fix is a record id column on bills (after spec 0004's baseline)
- **Projected occurrences**: paying a future occurrence of a recurring bill first advances the bill, then runs the pay step with the advanced bill passed in (`realized`), because the state closure still holds the old one; a failure restores the old date and flags
- **`addBill` throws**: it returns the created bill, and after a failure it rolls back the optimistic bill and throws, so the form shows the error. The add screen shows a message from `describeSaveFailure` (`utils/saveError.ts`: connection, expired session, server refusal, or unknown, so only a network failure says to check the connection) and keeps the form, and its unsaved changes guard compares against the blank form. A bill added as Paid or Cleared gets its record from `useBillForm`, and `updateBill` accepts a `knownBill` for a bill the current render has not seen yet. `deleteBill` also requires sign in and throws when signed out
- **Token provider timing**: JWT token is set in an effect after session exists; early Supabase calls before this effect runs will fail
- **Upsert on profile update**: updateUser calls upsert (not insert), so new Supabase profiles are created on first update if they don't exist
- **Account deletion order**: transactions are deleted first (FK dependency), then bills, then profile; all in one try-catch

## Related specs

- [0002 Bill editing and deletion](../docs/specs/0002-bill-edit-delete/index.md)
- [0003 Bill status management](../docs/specs/0003-bill-status-management/index.md)

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
