# Rationale: 0002. Safe bill editing and deletion

_Decision history for [spec 0002](./index.md). Not build input._

## Context

> ⚠️ Premise note: the scope lists this as a new feature, but the PRD and the code show edit and delete already shipped. This spec treats it as an enhancement that fixes real defects, not a build from scratch.

Platform is Expo React Native (iOS, Android, web) on Clerk, Supabase and React Native Paper. Bills are one row each. Future due dates of recurring bills are worked out from that row. Paid bills write rows to `transactions` (title, amount, category and date are copied onto each record).

How it works today:
- **Two delete flows.** [bills.tsx](../../../app/(tabs)/bills.tsx) calls `deleteBill` from [BillContext.tsx](../../../context/BillContext.tsx) and nothing else. [history.tsx](../../../app/(tabs)/history.tsx) deletes `transactions` first, then the bill, as two separate calls, and only logs errors to the console.
- **Confirmation is `Alert.alert`.** `react-native-web` ships `Alert.alert` as an empty function, so on web the delete button does nothing and no confirmation appears. A third choice (keep history) also does not fit the Android dialog reliably.
- **Failures are swallowed.** `updateBill`, `deleteBill` and `addBill` catch their own errors, set a context `error` value, and return normally. The edit form's `submit()` therefore always shows "Bill updated". `updateBill` also returns silently when the bill is not in local state. A failed delete rolls back by appending the bill to the end of the list, losing its position.
- **No unsaved changes guard** on the edit screen, and a zero row update (bill deleted elsewhere) is reported as success because Supabase returns no error for it.
- **Delete from the Bills tab probably fails for any bill with payments.** Account deletion removes transactions first "because of the foreign key" ([context/AGENTS.md](../../../context/AGENTS.md)), and the Bills tab delete does not. This is not verified, but it raises the urgency of the fix.
- `deletePaymentRecord` exists in the context but no screen calls it, even though the PRD marks single record delete as done.

Not deciding means users keep losing history by accident, web users cannot delete at all, and edit failures stay invisible.

## Options considered

### Option 1: Shared confirmation, one database function, honest errors
One reusable confirmation and delete hook used by every screen. A Supabase function removes or detaches history and deletes the bill in one step. Context methods throw so callers can show errors, and the edit form guards unsaved changes.

**Pros**:
- One behavior everywhere, works on web.
- All or nothing delete; history choice is safe.
- Matches the project rule that context methods throw and callers catch.

**Cons**:
- One SQL snippet must be run in Supabase before the app ships.
- Touches every caller of `updateBill` and `deleteBill`.

### Option 2: Two client calls in a safe order
Keep the phone doing detach or delete history, then delete the bill. No database change.

**Pros**:
- No SQL to run.

**Cons**:
- A failure between the two calls leaves history without a bill, or a bill without history.
- Needs more client code to recover.

### Option 3: Change the foreign key to detach automatically
`transactions.bill_id` becomes `ON DELETE SET NULL`. Keep history is then one call.

**Pros**:
- Keep history needs no function.

**Cons**:
- Delete history still needs a second call, so it is still not all or nothing.
- A foreign key change affects every other delete path, including account deletion.


## Rationale

The forces in Context point one way. The current two call delete in history.tsx can already strand data, and the engineer chose a *keep or delete history* confirmation, which makes a half finished delete worse because the user trusts the choice they made. A single database function is the only option where both choices are all or nothing. `SECURITY INVOKER` keeps your row level security in force, so a user can only delete their own bills; the Supabase skill warns against `SECURITY DEFINER` for exactly this reason. Option 3 was rejected because it changes behavior for account deletion and still needs a second call.

[context/AGENTS.md](../../../context/AGENTS.md) documents "context methods throw; callers handle catch" as the intended pattern, but the code does not follow it today. This change makes the code match, so callers can show errors. A `Modal` based dialog replaces `Alert.alert` because the latter is an empty function on web and cannot carry three choices reliably on Android. Plain `Modal` follows the pattern already used in [RecurrenceWarningModal.tsx](../../../components/bill-form/RecurrenceWarningModal.tsx). A Paper `Dialog` was rejected because the edit screen is a native modal, and a Paper `Portal` renders behind it on iOS.

Recommendations settled here, with the runner up:
- **Throw, not return a flag**: runner up is a boolean result. Throwing matches the convention and keeps `try/catch` in callers.
- **Roll back by reinserting at the original index**: runner up is restoring a full snapshot, which can overwrite unrelated changes made in the meantime.
- **Count shown in the dialog comes from a count query when it opens**: runner up is counting from History data already loaded, which is stale and absent from the Bills screen. If the count fails, the dialog opens with wording that does not mention a number.
- **Edit screen delete is an outlined, error coloured button below Cancel; after a successful delete it goes back with no extra message** (the bill leaving the list is the feedback). Lists show a "Bill deleted" snackbar.
- **Unsaved change detection compares `buildBillPayload(values, true)` now with the same payload captured once, one render after the bill loads and the form's fill effects settle**. The form recomputes some values (due date, installment totals and end date) right after load, so comparing to the raw `Bill` row would look changed on open. Runner up is a dirty flag set on any input, which wrongly prompts after a change is undone.
- **Unsaved changes guard uses `usePreventRemove` plus turning off the iOS swipe to dismiss while dirty, and a `beforeunload` warning on web**. Browser back cannot be intercepted by Expo Router, so it is a stated limit in AC-9.

