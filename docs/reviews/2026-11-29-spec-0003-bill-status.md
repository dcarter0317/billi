# Review, spec-0003-bill-status, 2026-11-29

**Reviewed by**: claude-opus-5-5 (author model not stated)
**Scope**: 17 files, branch spec-0003-bill-status vs main (merge base bb596ac)
**Verdict**: Changes requested

## Summary
The branch adds a pure status helper (`utils/billStatus.ts`), a five state pill, new status filters, a Home overdue row, and reworks pay, undo and clear so the bill and its History row are written with compensation. The derivation matches AC-2 and AC-3 on every edge input tried, and the pay/undo compensation order matches the spec's invariants. Three data integrity problems remain: the AC-7 "earlier day payments cannot be undone" guard can be bypassed through a Cleared check/uncheck cycle (and the legacy uncheck path adds a duplicate History row); paying two occurrences of one bill on the same day merges them into one History row that a later undo then deletes; and the add bill fallback after a failed record write never runs because of a stale closure, so the user is told "added as unpaid" while the bill is saved as Paid with no record.

## Major

### 🟠 AC-7 earlier day guard is bypassable, and History double counts, `context/BillContext.tsx:690`, `context/BillContext.tsx:716`, `hooks/useBillForm.ts:331`, `hooks/useBillForm.ts:337`
**Problem**: The undo guard only asks "is there a PAID row dated today" (`findTodaysRecord`, line 611). Clearing a bill that was paid on an earlier day writes a brand new CLEARED row today (`recordTransaction` finds no row today, so it inserts at line 314). Traced vector: day 1 Paid on (row R1 PAID, day 1). Day 2 check Cleared (R2 CLEARED inserted, day 2). Day 2 uncheck Cleared (`demoteClearedRecord` turns R2 into PAID). Day 2 Paid off: `findTodaysRecord` returns R2, the bill goes unpaid, R2 is deleted, R1 stays. The payment was made on an earlier day, yet the undo succeeds, and the bill now shows unpaid while History still holds the day 1 payment. Paying again adds a third row. Before the undo, History shows R1 and R2 for one payment, and `history.tsx:103` and `index.tsx:130` sum every row whatever its type, so totals count it twice. The legacy uncheck path (line 716, and `useBillForm.ts:337`) does the same thing: a legacy bill cleared on an earlier day gets a new PAID row today on uncheck, which double counts with its old CLEARED row and then becomes undoable.
**Why it matters**: It breaks the spec invariant "a bill's Paid state and its PAID or CLEARED record for the current cycle agree", breaks the AC-7 rule that a record from an earlier day blocks undo, and breaks the headline promise that History and totals can be trusted. The edit form reaches the same state (`useBillForm.ts:331` inserts a CLEARED row when there is no row today).
**Suggested fix**: Developer call. Options: (a) when the bill is already Paid, Cleared should upgrade the bill's latest PAID row (any day), not insert a new row, and Cleared should never insert when a payment row already exists for the current cycle. (b) Have the undo guard refuse when an earlier day PAID or CLEARED row exists for the bill since its last unpaid state. (c) Store the record id on the bill, which the spec already names as the clean fix. For a legacy bill, unchecking Cleared should become Paid with no new row when an earlier CLEARED row exists (AC-3 already counts it as settled).

### 🟠 Same day payments of two occurrences merge into one row, and undo deletes it, `context/BillContext.tsx:279-312`, `context/BillContext.tsx:569-580`, `context/BillContext.tsx:611-624`
**Problem**: In a period view (for example a weekly bill under This pay period), the Bills tab lists the base occurrence and projected ones. Pay the base (R1 PAID, today). Pay the next projected occurrence: `isVirtual` advances the bill and `recordTransaction` finds R1 (its lookup has no type filter and only matches bill and day), so it UPDATEs R1 instead of inserting. Two payments, one History row. Undoing the second payment then finds R1 through `findTodaysRecord` and deletes it, so History holds no record of the first payment, which really happened. The one row per bill per day rule existed before this branch. What is new is the undo that deletes that row.
**Why it matters**: Users who catch up on overdue weekly or biweekly bills on one day lose History rows silently. The spec documents the merge tradeoff only for the Reset All case (Consequences), not for paying several occurrences.
**Suggested fix**: When `toggleBillStatus` advances to a projected occurrence, insert a new row rather than reuse today's row (for example, skip the existing row lookup on the realized path, or scope it to the occurrence's due date). Escalate whether the one row per day rule should stay at all now that undo deletes rows.

### 🟠 Add bill fallback never runs, user gets a false "added as unpaid" message, `hooks/useBillForm.ts:360`
**Problem**: When adding a bill as Paid or Cleared, if `recordTransaction` fails, the code calls `updateBill(created.id, { isPaid: false, ... })`. `updateBill` is the closure captured at the render where `submit` started, and its `bills` (`BillContext.tsx:446`) does not hold the new bill (the optimistic and real rows were added by `setBillsState` after that render). So `updateBill` throws `BillNotFoundError` at line 447 before it touches the server. The inner catch only logs it. The bill stays Paid (or Cleared) in Supabase with no History row, and the snackbar shows `ADD_RECORD_FAILED_MESSAGE` ("Bill added as unpaid ..."), which is false.
**Why it matters**: This is the exact state the block exists to prevent ("Do not leave a paid bill with no record"), and the user is told the opposite of what happened. With no row for today, that bill's Paid switch then blocks undo with the "earlier day" message.
**Suggested fix**: Do not route the fallback through `updateBill`'s state lookup. Either have `addBill` take the payment intent and do the record write and fallback inside the context against the server row, or add a context method that updates by id without needing the bill in the closure state. Better still, insert the bill as unpaid, write the record, then mark it paid (the same order as the toggle).

## Minor

### 🟡 Edit form marking Cleared on a bill paid today leaves the row as PAID, `hooks/useBillForm.ts:328-331`
**Problem**: With `preserveExisting`, checking Is Cleared in the edit form on a bill already paid today returns the existing PAID row unchanged, so History says PAID for a Cleared bill. The list checkbox upgrades the same row to CLEARED. AC-13 says the edit records "the same payment record as the Paid switch and Payment Cleared checkbox".
**Why it matters**: The edit and the list now produce different History for the same action. This comes from a conflict between spec 0002 (edits never change a History row) and AC-13.
**Suggested fix**: Escalate to the developer: decide whether upgrading today's own row to CLEARED counts as changing a past row. Record the decision in the spec.

### 🟡 The status busy guard is React state, not a ref, `app/(tabs)/bills.tsx:39-44`
**Problem**: `statusBusy` is read from the render closure. Two taps landing before a re-render (the Paid switch and then the Cleared checkbox of the same bill) both see `false` and run two compensating flows at once, which is the overlap the comment says it prevents. `useBillForm` already uses a `submitting` ref for this reason. Reset All Statuses is not blocked while a toggle is running either.
**Suggested fix**: Add a `useRef` guard alongside the state (the state can still drive `disabled`), and disable Reset while busy.

### 🟡 Home overdue count and the Bills Overdue filter can disagree, `app/(tabs)/index.tsx:158-165`, `app/(tabs)/bills.tsx:112-128`
**Problem**: Home counts base bills only. In a period view, the Bills Overdue filter also counts projected occurrences (shown unpaid) of a bill whose base row is Paid. Example: a monthly bill paid for October, viewed in December, shows the December 1 occurrence as Overdue on Bills, and Home does not count it. Tapping the Home row resets the view to All period, where no projections show, so the two agree only in that view.
**Suggested fix**: Decide which count AC-9 means and use the same source for both, or state the difference in the spec.

### 🟡 Compensation can leave the screen out of step with the server, `context/BillContext.tsx:446-479`, `context/BillContext.tsx:626-631`
**Problem**: When a restore `updateBill` fails, the rollback sets local state to the closure's `originalBill`. After an undo whose record delete failed, that rollback shows Paid while the server holds unpaid. After an occurrence advance, it shows the old date while the server holds the new one. The spec accepts best effort compensation, but the screen then disagrees with the server until a refresh and gives no signal.
**Suggested fix**: On a failed compensation, call `refreshBills()` (or show a "refresh needed" error) so the screen reflects the server.

### 🟡 Add submit reports success when the bill insert failed (already present before this branch, on a touched path), `hooks/useBillForm.ts:349-368`
**Problem**: `addBill` returns `null` on failure. The code then still runs `setSaved(true)`, shows "Bill added" and leaves the screen.
**Suggested fix**: Treat `created === null` as a failure and show `error`.

## Nits
- ⚪ `app/add-bill.tsx:10`, `PAID_LOCKED_MESSAGE` imported but unused (new lint warning).
- ⚪ `app/(tabs)/bills.tsx:130`, `app/(tabs)/index.tsx:165`, `today` is only used as a recompute trigger (lint flags it as unneeded). Passing a Date derived from it into `getBillStatus` would make the dependency real and keep the derivation pure.
- ⚪ `context/BillContext.tsx:279-284`, the existing row lookup has no `order` and no type filter. If a day has several rows (legacy UTC day rows, a race), it picks one at random.
- ⚪ `utils/billStatus.ts:30`, an empty or unparseable `dueDate` falls through `parseDate` to "now" and shows Due soon. This is harmless because validation blocks such dates, but it is worth knowing.
- ⚪ `app/(tabs)/bills.tsx:258`, the Payment Cleared checkbox has no `accessibilityLabel` naming the bill, unlike the Paid switch.
- ⚪ `context/BillContext.tsx:600`, `updateBill` is optimistic, so the switch shows Paid while the request is pending and then rolls back. AC-6 says "never shows Paid for a failed save". This holds once the save settles, but not while it is in flight.

## Strengths
- The pay and undo orders match the spec invariants exactly: record then bill on pay, bill then record on undo. `revertRecord` restores the previous type, amount and date of an upgraded row, and the two reverts in `toggleClearStatus` run in the correct reverse order.
- `getBillStatus` is pure and small, uses `Math.round` on local midnights (DST safe, checked across the March and November 2026 changes in America/New_York), and gives the correct result for yesterday, today, today with a 0 day window, +2, +3, legacy Cleared with Paid off, and Paid with a past due date.
- `parseBillStatusFilter` rejects unknown, cased, array and prototype key inputs (falls back to All).
- `useLocalDay` recomputes status at midnight and on returning to the foreground.
- Reset All Statuses is byte identical to main (AC-12).

## Test coverage
There is no test runner in the project (TESTS = none-yet). None of the compensation branches (record insert fails, bill update fails after the record, delete fails during undo, restore fails) or the multi day sequences above are exercised by anything other than manual `/check verify`. These are the paths where the defects above live, so they most need automated tests once a runner exists. A pure unit suite for `utils/billStatus.ts` and a mocked Supabase suite for `BillContext` toggles would cover most of it. The `transactions` schema is not in `supabase/migrations` (the directory is empty), so the `transaction_date` column type behind the `gte(startOfLocalDay())` comparison could not be verified (it must be timestamptz for the local day boundary to hold).
