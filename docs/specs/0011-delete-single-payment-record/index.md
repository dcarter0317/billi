# 0011. Delete a single payment record from History

**Date**: 2026-12-14
**Status**: In Progress

## Summary

You can now remove one payment record from History without deleting the bill it belongs to. Each History row that is a real payment record gets a small menu with two choices, "Delete payment record" and "Delete bill". The old trash icon only ever deleted the whole bill, so the menu also makes that choice clear. Records left behind after "Delete bill, keep history" can finally be removed too. No database change is needed.

## Requirements

**User stories**:
- As a user, I want to remove one wrong or duplicate payment record from History so that my Paid total and history are correct without losing the bill.
- As a user, I want to remove a record that was kept after I deleted its bill so that old history does not pile up forever.
- As a user, I want it to be clear whether I am deleting a record or the whole bill so that I never lose a bill by accident.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):
- **AC-1**: In History, a row built from a payment record that still has a bill shows a menu button instead of the trash icon. The menu has two choices: "Delete payment record" and "Delete bill". "Delete bill" opens the same delete bill dialog as today.
- **AC-2**: A row built from a paid bill that has no record keeps its trash icon, which deletes the bill as today. A payment record with no bill (kept after a bill delete) shows a trash icon labeled "Delete payment record", which opens the record confirmation. In signed out mode the rows show no record actions, because they have no records.
- **AC-3**: "Delete payment record" opens a confirmation dialog (not `Alert.alert`) that names the bill title, the amount and the settled date, for example "Delete the payment record for Rent ($1,200.00) from Dec 3, 2026?". If the bill still exists and is marked Paid or Cleared, the dialog adds "The bill stays marked Paid." (or "Cleared"). The actions are "Delete payment record" and "Cancel", and Cancel has the default focus.
- **AC-4**: Confirming removes only that one record. Every other record and the bill itself are unchanged. History refreshes, and the Paid total is worked out again from the rows then shown.
- **AC-5**: Deleting works for a record that has no bill. The function takes the record id alone.
- **AC-6**: If the delete fails, the dialog stays open with the message "Couldn't delete this payment record. Check your connection and try again.", the row stays in the list, and the user can try again or cancel. While a delete is running both buttons are disabled so a second tap cannot send a second request.
- **AC-7**: If the record was already removed (the delete matched no row, for example it was deleted on another device), the dialog closes, History refreshes, and a message says "That payment record was already removed."
- **AC-8**: After a successful delete, a message says "Payment record deleted".
- **AC-9**: Every new control has a screen reader label. The menu button reads "Actions for <title>", the dialog is announced with its text, an error is announced when it appears, nothing relies on color alone, and text follows the system text size.
- **AC-10**: Nothing else changes. Deleting a bill (both ways), Undo Paid (which removes today's record), Reset All Statuses, and the Paid total for rows that were not touched behave as before.
- **AC-11**: The docs match the app afterwards: ADD-15 in `PRD.md` is true, the spec 0002 follow up items for this are ticked, and `context/AGENTS.md` describes the new function shape.

<!-- Every task in ## Build plan references the AC(s) it satisfies, and every scenario in Critical test scenarios maps to an AC. -->

## Decision

**Chosen option**: Option 1: Surface it in History with a two choice menu

Add a "Delete payment record" action to History, with its own confirmation dialog, and change `deletePaymentRecord` to work from the record id alone and to say whether it removed a row.

## Feature design

**Data model sketch**:
No change. The `transactions` table already has what is needed: `id`, `bill_id` (empty for records kept after a bill delete), `title`, `amount`, `category`, `transaction_date`, `settlement_type`. No migration.

**State transitions**:
None for the record. The bill's Paid and Cleared flags are not touched by this action.

**Interface surface** (app code, no new endpoints):
| Piece | Change | Key inputs | Key outputs | Key errors |
|---|---|---|---|---|
| `deletePaymentRecord` in `context/BillContext.tsx` | Takes the record id only. Deletes from `transactions` where `id` matches and asks for the deleted row back. | `recordId: string` | `Promise<boolean>`: true if a row was removed, false if none matched | Throws the database error |
| Undo Paid path in `BillContext` (the one existing caller) | Call with the record id only, ignore the boolean. | record id from `findTodaysRecord` | none | unchanged: failure puts the bill back to Paid |
| `useDeletePaymentRecord` hook (new, `hooks/useDeletePaymentRecord.ts`) | Same shape as `useDeleteBill`: `target`, `deleting`, `error`, `message`, `requestDelete`, `cancel`, `confirm`. | a `Transaction` and the matching bill if found | success, already removed, or error message | database error maps to the AC-6 text |
| `DeletePaymentRecordDialog` (new component) | Confirmation with default focus on Cancel, in the style of `DeleteBillDialog`. | hook state | dialog | none |
| History row (`app/(tabs)/history.tsx`) | Paper `Menu` on record rows that have a bill. Trash icon kept for bill only rows. Trash icon labeled "Delete payment record" for records with no bill. | the row | opens the right flow | none |

**Value sourcing**:
| Action | Value produced / displayed | Source |
|---|---|---|
| Open confirmation | Bill title and amount | The `Transaction` row in History (`title`, `amount`) |
| Open confirmation | Settled date text | The row's `transaction_date`, formatted with `formatDate` as the row already does |
| Open confirmation | Currency symbol | `preferences.currency` through `getCurrencySymbol` |
| Open confirmation | "The bill stays marked Paid/Cleared" line | `bills.find` by the row's `bill_id`, then its `isPaid` and `isCleared` flags. No line if the bill is not found or neither flag is set |
| Delete | Which row to remove | The row's `id` (the record id) |
| After delete | Fresh list and total | `transactionsVersion` bumps in `BillContext`, which History already watches |
| Already removed check | Whether a row was removed | The rows returned by the delete call (empty means none matched) |

**Key invariants**:
- Only the one row with the given id is removed. No query ever deletes by bill id here.
- The bill row is never changed by this action.
- A second tap while a delete is running does nothing (same in flight guard as `useDeleteBill`).
- Success is only reported after the database confirms the row was removed. "Already removed" is its own message, not a success.

**Security model**:
Signed in users only, since signed out mode has no records. The existing row level policy "Users can delete own transactions" limits the delete to the user's own rows, so the function does not need to add a user filter. One check is still worth running: with the local seed users, user B cannot delete a record of user A (the delete matches zero rows, which shows as "already removed"). No compliance scope.

**Critical test scenarios** (each maps to an acceptance criterion in ## Requirements):
- Happy path: a bill with three records, delete the middle one from the menu, the other two and the bill stay, the total drops by that amount, and "Payment record deleted" shows, verifies **AC-1, AC-3, AC-4, AC-8**
- Orphan: delete a bill with "keep history", then delete one kept record from its trash icon, verifies **AC-2, AC-5**
- Bill still Paid: delete the only record of a Paid bill, the dialog said the bill stays Paid, and History shows the bill's own row afterwards, verifies **AC-3, AC-4**
- Failure: turn the network off, confirm, the dialog stays open with the error and the row stays, then turn it on and retry successfully, verifies **AC-6**
- Already gone: delete the same record on two devices, the second shows "That payment record was already removed.", verifies **AC-7**
- Wrong user: with seed user B, try to delete one of user A's records, nothing is removed, verifies **AC-7** and the security model
- Regression: delete a bill both ways, Undo Paid on a bill paid today, and Reset All Statuses all behave as before, verifies **AC-10**
- Screen reader and large text: the menu button, menu items, dialog and error are read in order, nothing is clipped, verifies **AC-9**

## Build plan

Ordered as a Tracer Bullet: first one thin working path from the History row to a deleted record, then the edge cases and polish.

1. Change `deletePaymentRecord` to take the record id only and return whether a row was removed (select the deleted row back); update the type in the context interface and the one Undo Paid caller; add unit level coverage where the repo has it, satisfies **AC-5, AC-7, AC-10**
2. Add `useDeletePaymentRecord` and `DeletePaymentRecordDialog` with the confirmation text, the Paid or Cleared line, Cancel as default focus and the in flight guard, satisfies **AC-3, AC-6**
3. Wire History: menu on record rows with a bill, labeled trash icon on records with no bill, existing trash on bill only rows, refresh and total after delete, success message, satisfies **AC-1, AC-2, AC-4, AC-8**
4. Failure and already removed handling: error text in the dialog and the retry path, "already removed" message with a refresh, satisfies **AC-6, AC-7**
5. Accessibility pass: labels and hints, error announcement, text size, no color only cues on web, iOS and Android, satisfies **AC-9**
6. Regression check on bill delete, Undo Paid and Reset All Statuses, satisfies **AC-10**
7. Docs: `context/AGENTS.md` (new function shape and the History action), tick the follow up items in spec 0002, make sure ADD-15 in `PRD.md` reads true, satisfies **AC-11**

## Consequences

**Positive**:
- Records left behind by "keep history" can be removed, and a wrong record can be fixed without losing the bill.
- The delete icon no longer hides that it removes a whole bill.
- The function now reports a delete that matched nothing, which closes a quiet false success.
- No database change, so no migration risk.

**Negative / tradeoffs**:
- Deleting a bill from History takes one more tap.
- Deleting the only record of a Paid bill leaves the bill Paid, so History shows its own row for it. The dialog says so, but it can still surprise someone who expects the row to vanish.
- A deleted record cannot be brought back. There is no undo, only the confirmation.

**Neutral**:
- Payment records are still not editable. Fixing a wrong amount means delete and re add the payment through the bill.
- The edit screen's installment list does not get a delete action in this spec.

## Follow-up

- [ ] Decide later whether the edit screen's installment payment list (ADD-14) should also offer delete
- [ ] Decide later whether editing a record's amount or date is needed (not covered here)
- [ ] Spec 0002 follow up: the failed delete reminder case and spoken screen reader output are still "device pass pending" and are separate from this spec

_Context, options considered and rationale are in [rationale.md](./rationale.md)._
