# 0003. Clear bill status from existing flags

**Date**: 2026-11-21
**Status**: In Progress

## Summary

Bills already have Paid and Cleared switches, but the app only shows "overdue" or "due soon" as a small badge, and the status filter cannot find overdue bills. Turning Paid off again also leaves the old payment record behind, so History and totals can be wrong. This spec shows one clear status on every bill (Overdue, Due soon, Upcoming, Paid, Cleared), worked out from the flags and the due date, with no new database column. It also makes Paid and undo honest: the payment record and the bill always agree.

## Context

The status of a bill is spread over three places. Two saved flags (`isPaid`, `isCleared`) live on the bill. Overdue and due soon are worked out in `getBillAlertStatus` in `utils/date.ts` and shown only as a badge on the Bills tab. A separate color helper, `getBillStatusColor`, uses a different day rule (`Math.ceil` against the current time) than the badge rule (midnight comparison), so the color and the badge can disagree around the due date.

The paid flow has three gaps. `recordTransaction` swallows its own errors, so the switch can say Paid while History has no record. Turning Paid off does not remove the record it created, so a toggle on and off can double count in totals. The two flags are independent, so a bill can be Cleared and not Paid. Records are kept one per bill per day: paying and then clearing upgrades the same record from PAID to CLEARED. That "today" check uses the UTC date, which differs from the user's local day in the evening for most time zones.

Status filters only offer All, Paid and Unpaid (`BillStatusFilter` in `hooks/useBillFilters.ts`, rendered by `components/FilterBar.tsx`). The Home tab hides settled bills but does not call attention to overdue ones.

## Requirements

**User stories**:

- As a user, I want to see at a glance whether each bill is overdue, due soon, upcoming, paid or cleared, so I know what needs my attention.
- As a user, I want to filter my bills to just the overdue ones, so I can deal with them first.
- As a user, I want undoing a payment to fully undo it, so my history and totals stay correct.
- As a user, I want the app to tell me when a payment did not save, so I never believe a bill is paid when it is not.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):

- **AC-1**: Every bill card on the Bills list shows one status pill with a text label, an icon and a color. The five states are Overdue, Due soon, Upcoming, Paid and Cleared. The state is never shown by color alone.
- **AC-2**: Status is derived, not stored, using the device's local day. A bill that is not Paid and not Cleared is **Overdue** when its due date is before today, **Due soon** when its due date is today through `upcomingReminderDays` days ahead (today counts as Due soon, not Overdue), and **Upcoming** otherwise. A projected future occurrence of a recurring bill uses its own occurrence date.
- **AC-3**: A bill with Cleared on shows **Cleared**. A bill with Paid on and Cleared off shows **Paid**. A legacy bill with Cleared on and Paid off shows **Cleared** and counts as settled everywhere, with no database change.
- **AC-4**: The Bills status filter offers **All, Overdue, Due soon, Upcoming, Paid**. Paid includes Cleared bills. The filter uses the same derivation as AC-2.
- **AC-5**: Cleared implies Paid. Checking Payment Cleared on an unpaid bill marks it Paid first (same record and installment steps as the Paid switch), then Cleared. While Cleared is on, the Paid switch cannot be turned off, and it tells the user to uncheck Payment Cleared first. The add bill form follows the same rule.
- **AC-6**: Turning Paid on saves a PAID payment record and the bill change as one honest step. If either part fails, the bill stays unpaid, any record just created is removed, and the user sees an error message. The switch never shows Paid for a failed save.
- **AC-7**: Turning Paid off (when Cleared is off) removes the PAID record created for that bill on the user's local today, and steps an installment bill's paid count back. History and totals no longer include that payment. A record dated on an earlier day is never removed by an undo. If no PAID record exists for the local today (the payment was made on an earlier day), turning Paid off is blocked: the bill stays Paid and the user sees a message that a payment from an earlier day cannot be undone here. Removing that record needs payment record delete (scope item 11), which no screen offers yet, so until it exists such a bill stays Paid until Reset All Statuses. Unchecking Payment Cleared changes today's CLEARED record back to PAID so a later undo can find it; a CLEARED record from an earlier day is left alone.
- **AC-8**: If removing the record fails during an undo, the bill goes back to Paid, nothing is lost, and the user sees an error message.
- **AC-9**: The Home tab shows an overdue summary row at the top, with the number of overdue bills and their total amount. It counts all unpaid bills whose due date is before today, regardless of the period filter, search or category on Home. The row is hidden when nothing is overdue.
- **AC-10**: Tapping the overdue summary row opens the Bills tab with the status filter set to Overdue.
- **AC-11**: A screen reader announces each bill's status as text, for example "Overdue". The Paid switch exposes a hint when it is locked by Cleared, and the summary row reads as a button with its count and amount.
- **AC-12**: Reset All Statuses keeps its current behavior: it clears the paid and cleared flags and leaves all payment records in History.
- **AC-13**: Saving the edit bill form with Is Paid (or Is Cleared) turned on, when it was off, records the same payment record as the Paid switch and Payment Cleared checkbox. If the record cannot be written, the save stops, the bill is not marked paid, and the user stays on the form with an error. Status controls on the Bills list show the real failure message in a snackbar. (Added after spec 0002 testing found paid bills with no History record. Built early in `hooks/useBillForm.ts` and `app/(tabs)/bills.tsx`.)

## Options considered

### Option 1: Derive status from the existing flags and due date

Keep `isPaid` and `isCleared` as the only saved state. A single helper works out the display state from the flags, the due date and the reminder days setting.

**Pros**:

- No migration and no database change, and nothing to go out of date at midnight.
- Fixes the color and badge disagreement by using one rule.

**Cons**:

- Overdue cannot be queried in the database, so filtering happens in the app. Fine at personal bill volumes.

### Option 2: Save a status column on each bill

Add a `status` column and keep it current whenever bills change.

**Pros**:

- Easy to read and query.

**Cons**:

- Overdue changes with time, not with user action, so the value drifts without a scheduled job.
- Needs a migration, and SQL is not under version control yet (scope item 9).

### Option 3: Drop Cleared, keep only Paid

**Pros**:

- Simplest model.

**Cons**:

- Removes a feature already built and used, and changes History and totals.

## Decision

**Chosen option**: Option 1: Derive status from the existing flags and due date

Show five derived states from `isPaid`, `isCleared`, the due date and `upcomingReminderDays`, make Cleared imply Paid, and make paying and undoing keep the bill and its payment record in agreement.

**Implementation skills**: `expo-router` (`expo/skills`, `.claude/skills/expo-router/`) · `supabase` (`supabase/agent-skills`, `.claude/skills/supabase/`) · `typescript-advanced-types` (`wshobson/agents`, `.claude/skills/typescript-advanced-types/`) · `vercel-react-native-skills` (`vercel-labs/agent-skills`, `.claude/skills/vercel-react-native-skills/`)

## Rationale

The status the user cares most about, overdue, depends on today's date, so saving it invites stale data and needs a job to refresh it. Deriving it from two flags that already exist costs no migration, which matters because SQL is not yet kept in the repo. The existing reminder days setting already defines "soon" for the badge, so reusing it keeps one number for the user to understand.

Cleared implies Paid because two independent flags can contradict each other, and the payment record already treats clearing as an upgrade of the paid record. Removing the record on undo follows the same logic: the record is the proof of payment, so it should exist exactly when the bill is Paid. The runner up for finding the record, storing a record id on the bill, would be exact but needs a new column; matching the PAID record from the user's local today is enough because records are one per bill per day.

## Feature design

**Data model sketch**: No schema change. `bills.is_paid`, `bills.is_cleared` and `bills.cleared_date` stay as they are. `transactions` stays as it is (`id`, `user_id`, `bill_id`, `title`, `amount`, `category`, `settlement_type` of PAID or CLEARED, `notes`, `transaction_date`).

**State derivation** (a pure helper, for example `getBillStatus(bill, today, dueSoonDays, occurrenceDate?)` in `utils/`, replacing the day logic in `getBillAlertStatus` and `getBillStatusColor`):

| Order | Condition                                                  | State    |
| ----- | ---------------------------------------------------------- | -------- |
| 1     | `isCleared`                                                | Cleared  |
| 2     | `isPaid`                                                   | Paid     |
| 3     | due date before today                                      | Overdue  |
| 4     | due date within today to today plus `upcomingReminderDays` | Due soon |
| 5     | otherwise                                                  | Upcoming |

All date comparisons use local midnight of the device, in line with the naive date convention in `utils/AGENTS.md`.

**State transitions**:

- Upcoming or Due soon or Overdue → Paid: Paid switch on.
- Paid → Cleared: Payment Cleared checked.
- Upcoming or Due soon or Overdue → Cleared: Payment Cleared checked (runs the Paid steps first).
- Cleared → Paid: Payment Cleared unchecked.
- Paid → Upcoming or Due soon or Overdue: Paid switch off (blocked while Cleared).
- Time passing moves unpaid bills between Upcoming, Due soon and Overdue with no write.

**Interface surface** (screens and context actions, there is no new endpoint):

| Surface                              | Change                                                                              | Key inputs                        | Key outputs                            | Key errors                                                   |
| ------------------------------------ | ----------------------------------------------------------------------------------- | --------------------------------- | -------------------------------------- | ------------------------------------------------------------ |
| `toggleBillStatus` in `BillContext`  | Pay and undo rules of AC-6, AC-7, AC-8                                              | bill id, optional occurrence date | resolves on success, throws on failure | record save failed, record delete failed, bill update failed |
| `toggleClearStatus` in `BillContext` | Cleared implies Paid (AC-5)                                                         | bill id, optional occurrence date | resolves or throws                     | same as above                                                |
| `recordTransaction`                  | Throws instead of swallowing errors, uses local day start for the one per day check | bill, type                        | record id                              | insert or update failed                                      |
| Bills tab bill card                  | Status pill (AC-1), locked Paid switch (AC-5)                                       | derived state                     | pill, switch state                     | none                                                         |
| `FilterBar` and `useBillFilters`     | New status options (AC-4), read an initial `status` route parameter (AC-10)         | status filter value               | filtered list                          | unknown parameter falls back to All                          |
| Home tab (`app/(tabs)/index.tsx`)    | Overdue summary row (AC-9, AC-10)                                                   | all bills, today                  | count, total amount                    | none                                                         |

**Value sourcing**:

| Action                  | Value produced / displayed | Source                                                                                                                                   |
| ----------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Status pill             | state                      | derived from `isPaid`, `isCleared`, due date (or occurrence date), per the derivation table                                              |
| Status pill             | "soon" window              | `preferences.upcomingReminderDays` in `UserPreferencesContext` (default 2)                                                               |
| Status pill and filters | "today"                    | device local date at render time                                                                                                         |
| Overdue summary row     | count                      | number of unpaid, uncleared bills with due date before today, from `bills` in `BillContext`                                              |
| Overdue summary row     | total amount               | sum of `parseFloat(bill.amount)` of those bills, formatted by the currency helper in `utils/currency.ts` with `preferences` currency     |
| Paid on                 | record to save             | bill `title`, `amount`, `category`, `notes`, type PAID, `user_id` from the signed in user                                                |
| Paid on                 | record date                | `transaction_date` set to the current time                                                                                               |
| Undo                    | record to remove           | the `transactions` row with `bill_id` equal to the bill, `settlement_type` PAID, and `transaction_date` on or after local start of today |
| Undo                    | installment count          | `paidInstallments` minus 1 (floor 0), as the code already does                                                                           |
| Overdue row tap         | filter to apply            | route parameter `status=overdue` read by `useBillFilters`                                                                                |

**Key invariants**:

- A bill's Paid state and its PAID or CLEARED record for the current cycle agree after every completed action.
- Cleared on always means Paid on.
- Status is never stored, so no write is needed when a day passes.
- The bill update and the record change succeed together or both are undone. Pay: save record, then update bill; if the bill update fails, remove the record just made. Undo: update bill, then remove the record; if the record removal fails, put the bill back to Paid.
- An undo never removes a record dated before the user's local today.
- Signed out use creates and removes no records (the existing guard stays); status still derives normally.

**Security model**: No change. Records and bills are read and written only for the signed in user through the existing Clerk token and Supabase row access. No new data is collected.

**Configuration required**: none.

**Critical test scenarios** (each maps to an acceptance criterion in ## Requirements):

- Happy path: an unpaid bill due in 5 days shows Upcoming, due in 2 days shows Due soon, due today shows Due soon, due yesterday shows Overdue, verifies **AC-1**, **AC-2**
- Happy path: change the reminder days setting and watch the Due soon boundary move, verifies **AC-2**
- Edge case: a legacy bill with Cleared on and Paid off shows Cleared and appears under the Paid filter, verifies **AC-3**, **AC-4**
- Happy path: the Overdue filter lists only unpaid overdue bills, including a projected occurrence of a recurring bill, verifies **AC-4**
- Happy path: checking Cleared on an unpaid installment bill ends Paid and Cleared, adds one record and one paid installment, verifies **AC-5**
- Edge case: with Cleared on, the Paid switch will not turn off and explains why, verifies **AC-5**, **AC-11**
- Failure case: pay with the record insert failing; the bill stays unpaid, an error is shown, verifies **AC-6**
- Failure case: pay with the bill update failing after the record saved; the record is removed, verifies **AC-6**
- Happy path: pay then undo on the same day; the record is gone and the totals match the start, verifies **AC-7**
- Edge case: a record from an earlier day survives an undo, verifies **AC-7**
- Failure case: undo with the record removal failing; the bill returns to Paid with an error, verifies **AC-8**
- Happy path: two overdue bills show a count of 2 and the right total on Home; a paid one is not counted; no overdue hides the row, verifies **AC-9**
- Happy path: tapping the row opens Bills filtered to Overdue, verifies **AC-10**
- Accessibility: a screen reader reads the pill text, the locked switch hint and the row, verifies **AC-11**
- Regression: Reset All Statuses still leaves History records, verifies **AC-12**

## Build plan

Tracer Bullet order (the project default): first a thin thread from rule to screen, then thicken.

1. Add the status helper and use it for the Bills card pill, replacing the badge day logic and the color helper's day rule, satisfies **AC-1**, **AC-2**, **AC-3**
2. Add the new status filter options and the `status` route parameter in `useBillFilters` and `FilterBar`, satisfies **AC-4**
3. Cleared implies Paid in `toggleClearStatus`, the locked Paid switch with its hint, and the same rule on the add bill form, satisfies **AC-5**, **AC-11**
4. Make `recordTransaction` throw and use local day start; rework `toggleBillStatus` with the pay and undo rules and compensation, show errors on the Bills card, satisfies **AC-6**, **AC-7**, **AC-8**
5. Add the Home overdue summary row and its link to the Bills tab, satisfies **AC-9**, **AC-10**
6. Accessibility pass on the pill, switch and summary row, and confirm Reset All Statuses is unchanged, satisfies **AC-11**, **AC-12**

## Consequences

**Positive**:

- One rule decides status everywhere, so color, pill, filter and Home agree.
- Overdue bills are easy to find from Home and from the filter.
- History and totals can be trusted after paying and undoing.

**Negative / tradeoffs**:

- Overdue filtering happens in the app, not the database. This is fine for personal bill counts but would need rework at large volumes.
- Undo only reaches the same local day's record. Undoing a payment made on an earlier day is not supported by this switch, and the user must use payment record delete (scope item 11) instead.
- Cleared implies Paid changes behavior for anyone who used the flags independently.
- After Reset All Statuses, paying the same bill again on the same day reuses that day's record (one record per bill per day), so an undo then removes it, including the History the reset kept. Accepted for now: paying again restores it. A record id stored on the bill would remove the ambiguity if this proves confusing.
- Pay and undo are two requests (the record, then the bill) with a best effort compensating step. If the connection is still down when the compensation runs, a record can be left without the bill change, or the reverse. A `pay_bill` database function that does both in one transaction (like `delete_bill`) would remove the gap; deferred until database SQL is under version control (spec 0004).

**Neutral**:

- No migration. A future saved status would need one, plus version controlled SQL (scope item 9).
- The one record per bill per day rule now uses the local day instead of the UTC day, so a few evening records may be grouped differently from before.

## Follow-up

- [ ] Scope item 11 (single payment record delete) now has another reason to be decided, because undo only covers today's record.
- [ ] After building, update `context/AGENTS.md` (the Gotchas about transactions and status toggles) and `utils/AGENTS.md` (the new status helper), which `/sync` can do.
