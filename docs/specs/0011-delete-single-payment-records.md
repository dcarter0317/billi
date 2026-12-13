# 0011. Delete single payment records from History

**Date**: 2026-12-12
**Status**: Accepted

## Summary

The PRD says you can delete one payment record, but no screen lets you. This spec adds that to the History tab. The trash button on a record row will delete that record, not the whole bill, and records that still prove a bill is Paid are protected with a clear message. It also makes records left behind by "keep history" removable, which is impossible today.

## Context

PRD item ADD-15 ("Delete individual payment records") is marked Done. The function exists: `deletePaymentRecord` in `context/BillContext.tsx` throws on failure and refetches History. Only the Paid undo calls it, and only for today's record. No screen offers it on its own (spec 0002 AC-12 fixed the function and left the screen as a follow up).

History rows today (`app/(tabs)/history.tsx`) have a trash button, but it opens the Delete bill dialog. On a payment record row that is surprising: the user points at a record and the bill is what goes. Records whose bill was deleted with "keep history" have `bill_id` null, so they get no button at all and stay forever. A wrong or duplicate record on a live bill also cannot be fixed.

History also draws a row for any bill that is Paid or Cleared but has no record (older bills). Those rows are the bill itself, not a record.

Bill status comes from the Paid and Cleared flags (`utils/billStatus.ts`). Deleting the record that proves a current Paid state would leave the flag on with nothing behind it, and History would redraw the bill as a row without a record.

## Requirements

**User stories**:
- As a user, I want to delete one wrong or duplicate payment record from History so that my history is accurate.
- As a user, I want to remove old records left behind after I deleted a bill and kept its history.
- As a user, I want the trash on a record to delete the record, not my bill.

**Acceptance criteria** (the contract, each one independently checkable):
- **AC-1**: On History, every payment record row (a row loaded from `transactions`) has a trash button. Pressing it opens a "Delete payment record?" dialog that names the record, its amount and its date, with Cancel focused first.
- **AC-2**: Confirming deletes only that record. The bill, its Paid and Cleared flags and its other records stay as they were. History refetches and the row disappears, and a success message shows.
- **AC-3**: A record whose `bill_id` is null (its bill was deleted with history kept) can be deleted the same way.
- **AC-4**: A record is protected when its bill still exists, the bill is Paid or Cleared, and the record is the newest record of that bill. The trash button still shows. Pressing it opens no delete dialog and shows "This record backs the bill's Paid status. Turn Paid off on the Bills list to remove it."
- **AC-5**: Older records of a Paid bill, and every record of an unpaid bill, can be deleted.
- **AC-6**: Rows built from a Paid or Cleared bill that has no record show no trash button. The Delete bill dialog is no longer reachable from History. Bills are still deleted from the Bills list and the edit screen.
- **AC-7**: Deleting a record of an Installments bill does not change the bill's paid installments count. The dialog says so for Installments bills.
- **AC-8**: If the delete fails, the dialog stays open with a clear error and the record stays. Confirm can be pressed again. A record that is already gone counts as deleted.
- **AC-9**: The dialog and the protected message are readable by a screen reader (named dialog, Cancel focused first, the button says which record it deletes).
- **AC-10**: Every other History behavior is unchanged: filters, search, totals, the rows built from bills, and the Paid undo on the Bills list.
- **AC-11**: The PRD wording for ADD-15 is corrected to say where it lives (History tab), and spec 0002 AC-12's follow up is closed.

## Options considered

### Option 1: Surface it on the History rows

Make the row trash button delete the record, add a dialog and a protection rule. Lists every record, including orphans.

**Pros**:
- The only screen that lists all records, so orphans become reachable.
- Reuses the function and the dialog pattern that already exist.

**Cons**:
- Changes what the row trash does, so the bill delete entry point leaves History.
- Needs the protection rule so a Paid bill is never left without proof.

### Option 2: Only correct the PRD

Mark ADD-15 not planned. No code.

**Pros**:
- No work and no new risk.

**Cons**:
- Orphaned records stay forever, and wrong records cannot be fixed.
- Leaves the misleading bill delete on record rows.

### Option 3: Delete from the edit screen payment list

Add a delete control beside each record on the installment bill edit screen.

**Pros**:
- Close to the bill the record belongs to.

**Cons**:
- Orphans have no bill, so they stay unreachable.
- Only installment bills show a payment list there.

## Decision

**Chosen option**: Option 1: Surface it on the History rows

The History trash button deletes the payment record behind the row, with a confirmation dialog and a protection rule for the record that backs a bill's current Paid or Cleared state.

**Implementation skills**: `vercel-react-native-skills` (`vercel-labs/agent-skills`, `.claude/skills/vercel-react-native-skills/`) · `supabase` (`supabase/agent-skills`, `.claude/skills/supabase/`)

## Rationale

Orphaned records (`bill_id` null) only appear in History, so History is the one place that can reach every record. Records and bills are different things on that screen, and the same icon doing a different job on a record row is a trap, so the button follows the row. Bill deletion keeps its two homes (Bills list, edit screen) from spec 0002.

The protection rule comes from how status works: Paid is a flag, and its proof is the newest record. Letting that record go would break the match between flag and record that spec 0003 built. Showing the button and explaining on tap beats hiding it, because users otherwise cannot tell why one row has a trash and its neighbour does not. Older records have no effect on the flag, so they are safe to delete.

Installment progress is left alone because deleting a record is cleanup of history, not an undo of a payment. Changing progress silently from the History tab would surprise users.

## Feature design

**Data model sketch**: no change. `transactions` already has `id`, `user_id`, `bill_id` (nullable), `title`, `amount`, `transaction_date`, `settlement_type`. No migration.

**State transitions**: none on bills. A record is deleted for good (no soft delete, no undo).

**API surface** (client calls, no new endpoint):
| Action | Call | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| Delete one record | `deletePaymentRecord(billId \| null, recordId)` in `BillContext` | record id, bill id or null | none, then refetch via `transactionsVersion` | Clerk JWT, row policy "Users can delete own transactions" | network or policy error, thrown |

`deletePaymentRecord` changes from `(billId: string, recordId: string)` to accept `billId: string | null`. With an id it keeps the `.eq('bill_id', billId)` guard. With null it uses `.is('bill_id', null)`. Zero rows deleted is not an error (idempotent).

**Value sourcing**:
| Action | Value produced / displayed | Source |
|---|---|---|
| Show trash on a row | Whether the row is a payment record | `'transaction_date' in item` (the existing check in `history.tsx`) |
| Protected check | The record's bill | `bills.find(b => b.id === record.bill_id)` from `useBills()`; none found means not protected |
| Protected check | The bill's current state | `bill.isPaid \|\| bill.isCleared` |
| Protected check | Newest record of the bill | max `transaction_date` among the loaded `transactions` with the same `bill_id` (one record per bill per day, so no ties) |
| Dialog text | Title, amount, date | the record's `title`, `amount`, `transaction_date`; currency symbol from `usePreferences()`; formatted with `formatAmount` and `formatDate` |
| Installments line | Whether the bill is Installments | `bill.occurrence === 'Installments'` for a record with a found bill; no line for orphans |
| Refetch | New History list | `transactionsVersion` bump already done by `deletePaymentRecord` |

**Key invariants**:
- A bill that is Paid or Cleared keeps its newest record. The check runs in the client before the dialog opens, and again with the freshest `bills` at confirm time.
- Deleting a record never edits a bill.
- The protection rule is one pure function, `isProtectedRecord(record, bill, allRecords)`, kept next to `utils/billStatus.ts` and unit tested (not in the screen, per the AGENTS.md rule that status logic is not re derived in screens).

**Security model**: a user can delete only their own rows. Row level security on `transactions` already has "Users can delete own transactions". Signed out, History loads no records and shows no record rows, so no control appears. No compliance scope beyond the existing financial data handling.

**Critical test scenarios**:
- Happy path: delete an old record of an unpaid bill, the row goes, the bill is unchanged, verifies **AC-1**, **AC-2**, **AC-5**
- Orphan: delete a record left by "keep history", verifies **AC-3**
- Protected: the newest record of a Paid bill shows the message and nothing is deleted, verifies **AC-4**
- Older record of a Paid bill deletes fine, verifies **AC-5**
- Bill only rows show no trash, verifies **AC-6**
- Installments bill keeps its count, verifies **AC-7**
- Failure: network off, the dialog stays with an error, then retry works, verifies **AC-8**
- Screen reader: dialog name, Cancel focus, button label, verifies **AC-9**

## Build plan

Build approach is Tracer Bullet (from `AGENTS.md`): first one real thread from the button to the database, then the rules and polish.

1. **Delete thread**: `deletePaymentRecord` accepts a null bill id; History record rows open a new `DeletePaymentRecordDialog` (Cancel focused first, in progress state, error that keeps the dialog open) and delete for real, with a success snackbar. Satisfies **AC-1**, **AC-2**, **AC-3**, **AC-8**.
2. **Rows and bill delete**: the row trash is for records only; rows built from bills lose it; History stops rendering the Delete bill dialog and `useDeleteBill`. Satisfies **AC-6**, **AC-10**.
3. **Protection rule**: `isProtectedRecord` in `utils/billStatus.ts` with unit tests in `utils/billStatus.test.ts`; the protected message on tap; the re check at confirm time. Satisfies **AC-4**, **AC-5**.
4. **Installments line** in the dialog and a test that the count stays. Satisfies **AC-7**.
5. **Accessibility pass** on the dialog, the message and the button labels. Satisfies **AC-9**.
6. **Docs**: PRD ADD-15 wording, spec 0002 follow up ticked, `utils/AGENTS.md` and `context/AGENTS.md` notes. Satisfies **AC-11**.

## Consequences

**Positive**:
- Orphaned and wrong records can finally be removed.
- The trash icon on a record means the record.

**Negative / tradeoffs**:
- A bill can no longer be deleted from History. Users who did that go to the Bills list.
- Deleting a record is permanent, with no undo.
- The protection rule works from the records the History screen has loaded. A record not yet loaded is not considered, so the confirm time re check reads the freshest `bills` and `transactions` state.
- An Installments bill's count can disagree with its record count after a delete. That is accepted and stated in the dialog.

**Neutral**:
- No database change. `utils/billStatus.ts` gains one function.

## Follow-up

- [x] When built, tick the follow up in `docs/specs/0002-bill-edit-delete/index.md` ("Add a screen and button for deleting a single payment record") and point it at this spec.
- [ ] Decide later whether a protected record should offer "Turn Paid off" as a shortcut from History. Not in scope here.
