# 0002. Safe bill editing and deletion

**Date**: 2026-11-17
**Status**: Accepted

## Summary

You can already edit and delete bills, but both are fragile. Deleting works differently on two screens, can leave a bill and its payment history half removed, and does nothing at all on the web. Editing says "Bill updated" even when the save failed. This spec makes delete one shared, clear flow that lets the user choose to keep or remove payment history, and makes edit honest about failures and careful with unsaved changes. Delete runs as one all or nothing database step.

## Requirements

**User stories**:
- As a user, I want delete to tell me exactly what will be lost, and let me keep my payment history, so I never destroy records by accident.
- As a user, I want an edit that failed to say so and keep my changes, so I can try again.
- As a user, I want a warning before I walk away from edits I have not saved.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):
- **AC-1**: Delete opens a confirmation (not `Alert.alert`) that names the bill (title and amount) and shows how many payment records the bill has. It offers three actions: **Delete bill and history**, **Delete bill, keep history**, **Cancel**. If the record count cannot be loaded, the dialog still opens with wording that gives no number, and the same three actions.
- **AC-2**: For an installment bill with payments made, the confirmation also says how many installments are paid, for example "3 of 12 installments paid". If the total is unknown, it says "3 installments paid".
- **AC-3**: Delete runs as one all or nothing step. *Delete bill and history* removes the bill and its payment records. *Keep history* detaches the records (`bill_id` becomes empty) and removes the bill, and the records still appear in History with their saved title, amount, category and date. If any part fails, nothing changes.
- **AC-4**: If delete fails, the bill returns to its original position in the list and an error message is shown. No half finished state is ever visible. If the database says the bill was already deleted (`P0002`), that counts as success: the bill is removed locally and the list is refreshed, so no ghost bill reappears.
- **AC-5**: The same delete flow (same dialog, same result, same errors) is used from the Bills list, a **Delete** button on the edit screen (edit mode only), and History (rows linked to a bill). It works on iOS, Android and web, including on top of the edit screen's modal presentation. After a delete from History, the transaction list is refetched.
- **AC-6**: After a bill is deleted, no reminder for it fires. After a failed delete, its reminders still exist.
- **AC-7**: Editing a bill changes it from now on. Existing payment records are not changed.
- **AC-8**: If an edit fails because of a network or server error, the user stays on the form with their changes, sees "Couldn't save your changes. Check your connection and try again.", and the list still shows the original values. If the save finds the bill already deleted (zero rows updated, or the bill is missing from local state), the user sees "This bill no longer exists", the bill is removed locally, and the screen closes (see AC-10). The text "Bill updated" never appears for a failed save.
- **AC-9**: Leaving the edit screen with unsaved changes (Cancel, header back, Android system back, iOS swipe to dismiss) asks **Keep editing** or **Discard**. On web, closing or reloading the tab shows the browser's own warning; the browser back button is a known limit and is not intercepted. No prompt appears when nothing changed, or after a successful save or delete.
- **AC-10**: Opening the edit screen for a bill that no longer exists shows "This bill no longer exists" and returns to the previous screen. This is decided only after the first bills load has finished, and never during the screen's own delete.
- **AC-11**: While saving or deleting, the controls are disabled, so a double tap does not run the action twice. After a successful save, the save button stays disabled until the screen closes.
- **AC-12**: `deletePaymentRecord` throws on failure instead of swallowing it, and after success refetches transactions (not bills). No screen calls it today, so a screen and button for it are a Follow-up, not part of this build.
- **AC-13**: The dialogs are readable by a screen reader, destructive actions have their own accessible labels and a distinct look, and Cancel is the default focus: accessibility focus is set on native, and `autoFocus` is used on web. Android focus is best effort.

## Decision

**Chosen option**: Option 1: Shared confirmation, one database function, honest errors

Add a `delete_bill` database function with `SECURITY INVOKER`, one shared delete hook and dialog built on React Native `Modal`, throwing context methods with correct rollback, and an unsaved changes guard on the edit screen.

**Implementation skills**: `supabase` (`supabase/agent-skills`, `.claude/skills/supabase/`) · `supabase-postgres-best-practices` (`supabase/agent-skills`, `.claude/skills/supabase-postgres-best-practices/`) · `vercel-react-native-skills` (`vercel-labs/agent-skills`, `.claude/skills/vercel-react-native-skills/`)

## Feature design

**Data model sketch**:
- `bills`: unchanged.
- `transactions`: unchanged columns. `bill_id` must allow empty (the TypeScript `Transaction.bill_id` already is `string | null`). Verify in Supabase; if `NOT NULL`, add a migration with `alter table public.transactions alter column bill_id drop not null;` (spec 0004), never a direct change in the SQL editor.
- New function (use the real type of `bills.id`; uuid shown):

```sql
create or replace function public.delete_bill(p_bill_id uuid, p_keep_history boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_keep_history then
    update public.transactions set bill_id = null where bill_id = p_bill_id;
  else
    delete from public.transactions where bill_id = p_bill_id;
  end if;

  delete from public.bills where id = p_bill_id;
  if not found then
    raise exception 'bill not found' using errcode = 'P0002';
  end if;
end;
$$;
```

If the bill is not found (or row level security hides it), the whole function rolls back, including the history change. The client calls `supabase.rpc('delete_bill', { p_bill_id, p_keep_history })`; error code `P0002` comes back as HTTP 404. Keep history needs the `transactions` table to have an `UPDATE` row level security policy for the owner; add one if missing.

**State transitions**:
- Delete: `idle → confirming → deleting → (removed | failed → restored)`.
- Edit: `loaded → dirty → saving → (saved → closed | failed → dirty)`; leaving while `dirty` goes to `confirming discard`.

**API surface**:
| Endpoint / method | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `rpc('delete_bill')` | POST | `p_bill_id`, `p_keep_history` | none | Clerk JWT (RLS applies) | `P0002` not found (treated as success), network |
| `transactions` count | GET | `bill_id` (head count) | number | Clerk JWT | network |
| `bills` update (existing) | PATCH | `id`, changed fields, `.select('id')` | updated row | Clerk JWT | zero rows returned is an error |
| Context `deleteBill(id, { keepHistory })` | n/a | bill id, option | resolves or throws | n/a | throws on failure |
| Context `updateBill(id, updates)` | n/a | id, changes | resolves or throws | n/a | throws after rollback |

**Value sourcing**:
| Action | Value produced / displayed | Source |
|---|---|---|
| Delete dialog | Bill title, amount | The `Bill` row in context (`title`, `amount`), formatted with the user's currency preference. From History, if the bill is not in context, the transaction's own `title` and `amount`; if neither is available, the delete button is hidden |
| Delete dialog | Payment record count | Count query on `transactions` where `bill_id` equals the bill id, run when the dialog opens. If it fails, the dialog says "This will also affect any payment records for this bill." with no number |
| Delete dialog | "X of Y installments paid" | `paidInstallments` and `totalInstallments` on the `Bill` row, shown only for `occurrence` of `Installments` with `paidInstallments` above 0; with no `totalInstallments`, "X installments paid" |
| Delete dialog | Dialog body copy | Fixed: "Delete <title> (<amount>)? <count> payment records are linked to it." with the installment line when it applies |
| Delete | Whether to keep history | The user's choice in the dialog (`p_keep_history`) |
| Delete failure | Error message text | Fixed: "Couldn't delete this bill. Check your connection and try again." |
| Delete success | Message | List screens show "Bill deleted"; the edit screen goes back with none |
| Rollback | Original list position | Index of the bill in context state, captured before the optimistic removal |
| Edit | Unsaved changes flag | `buildBillPayload(values, true)` now compared with the same payload captured one render after the bill loads and the form's fill effects settle |
| Edit | "Bill no longer exists" | Decided only when context `hasLoaded` is true: `bills.find(id)` empty, or zero rows from the update's `.select('id')`, or `updateBill` finding no local bill. Never while the screen's own delete is running (a `deleting` flag) |
| Edit | `hasLoaded` | New context value, set true when the first bills load (or cache read) finishes |
| Edit failure | Error message text | Fixed: "Couldn't save your changes. Check your connection and try again." |
| Edit not found | Message text | Fixed: "This bill no longer exists" |

**Key invariants**:
- A bill is never removed unless its history was handled in the same database step.
- A failed delete or edit leaves server and screen data equal to what they were before.
- Edits never change past `transactions` rows.
- Deleting a bill never touches another user's data (row level security).

**Security model**: Only the signed in owner can delete or edit their bills and transactions, enforced by the existing row level security through the Clerk JWT. The function is `SECURITY INVOKER`, so it adds no access. No compliance scope beyond the existing personal finance data.

**Configuration required**: none. `delete_bill` is already live in production (applied by hand in the SQL editor). Spec [0004](../0004-database-sql-version-control.md)'s baseline migration in `supabase/migrations/` is the record of the function (hardened by a later migration that locks the bill row).

**Critical test scenarios** (each maps to an acceptance criterion in ## Requirements):
- Happy path: delete a bill with 3 payment records, choose *keep history*, the bill is gone and the 3 records still show in History, verifies **AC-1, AC-3, AC-5**
- Happy path: delete with *delete bill and history*, both are gone, verifies **AC-3**
- Failure case: turn off the network and delete; the bill returns to its original position with an error, verifies **AC-4**
- Failure case: make the function raise an error mid way; no history changes, verifies **AC-3**
- Failure case: edit and save while offline; stay on the form with the error, list unchanged, verifies **AC-8**
- Edge case: delete the same bill on another device, then save an edit; the user sees an error, not "Bill updated", verifies **AC-8, AC-10**
- Edge case: installment bill with 3 of 12 paid shows that line in the dialog, verifies **AC-2**
- Edge case: edit a monthly bill's amount; earlier payment records keep their old amount, verifies **AC-7**
- Edge case: edit a field, undo it, press back; no prompt, verifies **AC-9**
- Edge case: double tap Save and Delete; only one action runs, verifies **AC-11**
- Edge case: delete from the edit screen; no "bill no longer exists" flash and it goes back, verifies **AC-5, AC-10**
- Edge case: open edit by link on a cold start; no false "no longer exists" before bills load, verifies **AC-10**
- Edge case: delete a bill another device already deleted; no ghost bill returns, verifies **AC-4**
- Edge case: edit a bill that is open on screen but deleted elsewhere; it says it no longer exists and closes, verifies **AC-8, AC-10**
- Edge case: open edit and change nothing; leaving shows no prompt (fill effects do not count as changes), verifies **AC-9**
- Edge case: on iOS the swipe to dismiss is blocked while dirty and shows the prompt, verifies **AC-9**
- Web: delete from the Bills list in a browser; the dialog appears and works, verifies **AC-5**
- iOS: delete from the edit screen modal; the dialog appears on top, verifies **AC-5**
- History: delete a bill from History; the list refetches and the bill's row is gone (or stays with kept history), verifies **AC-5**
- Reminders: delete a bill with a reminder due today; no notification fires, verifies **AC-6**
- Accessibility: with a screen reader, the dialog reads title, amount and consequences; Cancel is focused first, verifies **AC-13**
- Auth/permission: calling the function for another user's bill raises not found and changes nothing, verifies **AC-3**

## Build plan

Ordered by Tracer Bullet: first a thin delete thread through database, context and one screen, then thicken.

1. Verify `transactions.bill_id` allows empty (relax it if not), then create `delete_bill` in Supabase, satisfies **AC-3**
2. Rewrite context `deleteBill(id, { keepHistory })`: signed in calls the function, signed out removes from storage; remove the optimistic item, reinsert at the original index on failure, set `error` and throw, satisfies **AC-3, AC-4**
3. Add `useDeleteBill` and `DeleteBillDialog` built on React Native `Modal` (the pattern in `RecurrenceWarningModal.tsx`), with loading and disabled states and an error snackbar. Treat `P0002` as success. Wire the Bills list to it with the two basic actions, satisfies **AC-1, AC-4, AC-5, AC-11**
4. Thicken the dialog: payment record count query with the no number fallback, installment line (with and without a total), fixed copy, accessibility labels and default focus (accessibility focus on native, `autoFocus` on web), satisfies **AC-1, AC-2, AC-13**
5. Switch History to the shared hook (title and amount fall back to the transaction), refetch transactions on success, and delete its inline `supabase` calls, satisfies **AC-3, AC-5**
6. Add the **Delete** button to the edit screen (edit mode only) using the shared hook, with a `deleting` flag, satisfies **AC-5, AC-10, AC-11**
7. Rewrite context `updateBill`: add `.select('id')`, treat zero rows or a missing local bill as "not found", roll back and throw. Add `hasLoaded` to the context. Fix the callers: `toggleBillStatus` and `toggleClearStatus` call `updateBill`, and their uses in `bills.tsx` are fire and forget, so they must catch inside to avoid unhandled errors. `resetAllStatuses` does not call `updateBill`, so it needs no change. Note the existing quirk that `toggleBillStatus` records the transaction before `updateBill`, so a failed update can leave an extra transaction (unchanged, see Follow-up), satisfies **AC-7, AC-8, AC-10**
8. Edit form: show the real failure message, never navigate or show success on failure, keep Save disabled after success, add the "bill no longer exists" state (after `hasLoaded`, not during the screen's own delete), satisfies **AC-8, AC-10, AC-11**
9. Add the unsaved changes guard: payload snapshot after the fill effects settle, `usePreventRemove`, swipe to dismiss off while dirty, `beforeunload` on web, Cancel handling, and a `Modal` based discard dialog, satisfies **AC-9**
10. Make `deletePaymentRecord` throw on failure and refetch transactions instead of bills, satisfies **AC-12**
11. Confirm reminders reschedule on delete and on rollback (`hooks/useBillReminders.ts` already reschedules on any change to `bills`, so this is a check, not new code) and run an accessibility pass on both dialogs, satisfies **AC-6, AC-13**

## Consequences

**Positive**:
- One delete behavior on every screen and platform, including web.
- Keeping history becomes safe and visible in the History tab.
- Failures stop being silent, and edits are no longer lost by a stray tap.

**Negative / tradeoffs**:
- Needs one manual SQL step in Supabase before this ships, and it lives outside the repo.
- `updateBill` and `deleteBill` start throwing, so every caller must be reviewed.
- History records kept after a delete have no bill to link to, so they cannot be deleted one by one from the UI.
- Two devices editing the same bill still means last save wins, apart from the new "no longer exists" check.
- On web, the browser back button cannot be intercepted, so it can leave the edit screen without the discard prompt.

**Neutral**:
- Add bill flow is unchanged and has no unsaved changes prompt.
- Bulk delete, Undo and editing a single month of a recurring bill are out of scope.

## Follow-up

- [x] Decide where database SQL is kept (the repo ignores `*.sql`), so `delete_bill` and later functions are version controlled. Decided in spec [0004](../0004-database-sql-version-control.md): Supabase CLI migrations.
- [x] The PRD marks "delete individual payment records" (ADD-15) as done, but no screen calls `deletePaymentRecord`. Surfaced on the History rows in spec [0011](../0011-delete-single-payment-records.md).
- [x] Orphaned history records (kept after a bill delete) cannot be removed one at a time. They can now, from History (spec [0011](../0011-delete-single-payment-records.md)).
- [ ] Consider the same unsaved changes prompt for the add bill screen.
- [ ] `addBill` also swallows its errors (the form shows "Bill added" even when the add failed). Fix it the same way in a later change.
- [x] Edit form now records a PAID or CLEARED record when those switches turn on, and the Bills list shows status errors. Tracked as AC-13 in spec 0003.
- [ ] `toggleBillStatus` records the transaction before `updateBill`, so a failed update can leave an extra transaction. Existing behavior, not changed here.
- [x] Add a screen and button for deleting a single payment record (AC-12 only fixes the function). Built in spec [0011](../0011-delete-single-payment-records.md).
- [ ] The signed out (device only) path in `deleteBill` is unreachable today because the app requires sign in. Keep it simple, and remove it if it is confirmed dead code.
- [ ] After this ships, `/sync` should update [context/AGENTS.md](../../../context/AGENTS.md) ("Bill deletion is silent" and the delete order note) and note `delete_bill` in the services notes.

## Migration plan

**Strategy**: additive, no strangler needed. The database change comes first and does not affect the app version already in users' hands.
**Phases**:
1. Done: `delete_bill` exists in production and `transactions.bill_id` allows empty (checked 2026-11-23). Spec 0004's baseline migration (`20261130065525_remote_schema.sql`, pulled 2026-11-30) captures both, so a fresh replay now has `delete_bill`. Any further database change for this feature goes through a migration per spec 0004, not the SQL editor. Old app versions keep working because they never call it.
2. Ship the app build that calls `delete_bill` (build plan tasks 2 to 11).
**Rollback**: revert the app build. The function and the nullable column can stay, since nothing else depends on them. To remove the function, add a migration containing `drop function public.delete_bill(uuid, boolean);` (spec 0004), never a direct drop in the SQL editor.
**Risks**: the app is released before the function exists (every delete then fails, and the bill is restored with an error, so no data is lost); the `bills.id` type is not uuid (use the real type in the function signature); row level security rules block the history update (the function would then fail whole, so check with a test bill first).

Decision history (Context, Options considered, Rationale): [rationale.md](./rationale.md). Verify steps: [verify.md](./verify.md).
