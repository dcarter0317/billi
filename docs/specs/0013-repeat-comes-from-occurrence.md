# 0013. Read whether a bill repeats from its occurrence, not from a saved flag

**Date**: 2026-12-14
**Status**: In Progress

## Summary

Some repeating bills are treated as One Time bills, so only their current due date shows. The cause is a flag, `is_recurring`, that the current add bill form never sets. This spec makes the code work out "does this bill repeat" from the bill's occurrence (the Every Month, Every Quarter and similar choice), which is always saved, and stops reading the flag. No migration, no form change and no data is rewritten.

## Context

`getBillOccurrencesInInterval` (`utils/date.ts:169`) decides whether a bill repeats with `bill.isRecurring ?? (occurrence !== 'One Time')`. The `??` only falls back to the occurrence when the flag is missing. A bill loaded from Supabase never has it missing: `mapDbBillToLocal` (`context/BillContext.tsx:155`) turns the column into `dbBill.is_recurring || false`, and that also runs on the row that comes back from an insert. So a signed in bill with the flag off is read as One Time and returns one date.

Nothing sets the flag any more. A search of the app code finds no place that writes `isRecurring`, the add and edit form does not send it, `is_recurring` is `DEFAULT false` (`supabase/migrations/20261130065525_remote_schema.sql:18`), and the `bills` table has no triggers.

A read only count on the project database on 2026-12-14 (counts only, no titles or amounts):

| Occurrence | `is_recurring` | Bills |
|---|---|---|
| Every Month | true | 40 |
| Every Month | false | 2 |
| Every Quarter | true | 2 |
| Every Quarter | false | 1 |
| Installments | false | 1 |
| One Time | false | 5 |

Older bills were saved by code that set the flag, so most repeating bills work. The 3 repeating bills with the flag off, and every repeating bill created from now on, do not. A probe of an Every Month bill due Dec 20 over Dec 14 to Feb 28 returned all three dates with the flag missing or true, and only Dec 20 with it false.

The same function feeds the Bills screen (`app/(tabs)/bills.tsx:118`), the Home screen (`app/(tabs)/index.tsx:89` and `:103`) and the reminders (`services/notifications.ts:76`). The "Recurring" badge on the Bills screen (`app/(tabs)/bills.tsx:187`) reads the flag directly, so it is also missing for those bills.

The bug was found in round 5 of the review of spec 0012 (bill reminders), where it makes next month's reminder missing for an affected bill and stops the planned "Mark paid" rules for a later day from ever running. This spec is the fix, kept apart because it changes the Bills and Home screens as well.

## Requirements

**User stories**:
- As a user with a repeating bill, I want its next due dates to show on the Bills and Home screens and in reminders, however and whenever the bill was saved.
- As a user, I want a One Time bill to stay a single date.

**Acceptance criteria** (the contract, each one independently checkable):
- **AC-1**: `getBillOccurrencesInInterval` returns the same dates for an Every Month bill whether `isRecurring` is missing, `false` or `true`. The probe case (due 12-20-2026, range 12-14-2026 to 02-28-2027) returns 12-20, 01-20 and 02-20 in all three.
- **AC-2**: A One Time bill returns only its own date, whether `isRecurring` is missing, `false` or `true`.
- **AC-3**: The same holds for Every Week, Every Other Week, Twice a Week, Twice a Month, Every Quarter, Every Year and Installments: the dates come from the occurrence only. An Installments bill with the flag off now returns its installment schedule.
- **AC-4**: A bill with no occurrence set is treated as One Time, unless `isRecurring` is `true`. This keeps bills saved before occurrences existed behaving as they do.
- **AC-5**: The "Recurring" badge on the Bills screen shows for a bill whose occurrence repeats, and not for One Time. It still does not show for Installments, which is how it looks today.
- **AC-6**: A bill shaped the way it looks after loading from Supabase (flag `false`, occurrence Every Month) shows its next month on the Bills and Home screens and gets a reminder for it (spec 0012 AC-1).
- **AC-7**: No database change, no form change and no data is rewritten. The `is_recurring` column stays and is no longer read for this decision, so the 3 affected bills are corrected on the next load.
- **AC-8**: `utils/AGENTS.md` says that whether a bill repeats comes from its occurrence and not from the saved flag.

## Options considered

### Option 1: Work out "repeats" from the occurrence

Chosen. One small helper in `utils/date.ts` answers the question from `occurrence`, and the date code and the badge both use it. The occurrence is required by the form, always saved and always loaded, so there is one source of truth.

### Option 2: Make the form write the flag, and backfill the 3 rows

Rejected. It keeps two sources of truth that can drift apart again (an edit that changes the occurrence has to remember to change the flag), it needs a migration, and the bills already loaded in an open app stay wrong until a reload.

### Option 3: Backfill the 3 rows only

Rejected. It fixes today's rows but every new repeating bill breaks the same way.

## Decision

**Chosen option**: Option 1: Work out "repeats" from the occurrence

Add `isRepeating(bill)` to `utils/date.ts`: true when the occurrence is set and is not One Time, otherwise true only when `isRecurring` is `true`. Use it in `getBillOccurrencesInInterval` in place of the `??` line, and use it for the badge (still excluding Installments). Leave the column and the `isRecurring` field on the type alone.

**Implementation skills**: `typescript-advanced-types` (`wshobson/agents`, `.claude/skills/typescript-advanced-types/`)

## Build plan

1. [x] **Helper and date code** (`utils/date.ts`): add `isRepeating`, use it in `getBillOccurrencesInInterval`. Satisfies **AC-1**, **AC-2**, **AC-3**, **AC-4**, **AC-7**.
2. [x] **Tests** (`utils/date.test.ts`): for each occurrence, the same dates with the flag missing, `false` and `true` (build the bill the way `mapDbBillToLocal` does); One Time with the flag `true`; a bill with no occurrence. Run the probe case once without the fix and confirm it fails. Verifies **AC-1** to **AC-4**.
3. [x] **Badge** (`app/(tabs)/bills.tsx`): show it from `isRepeating`, not for Installments. Satisfies **AC-5**.
4. [ ] **Check the screens and reminders** with a bill that has the flag off: next month on the Bills and Home screens, and a reminder for it once spec 0012 lands. Satisfies **AC-6**.
5. [x] **Docs** (`utils/AGENTS.md`). Satisfies **AC-8**.

## Consequences

**Positive**:
- Repeating bills show their future dates and get their reminders however they were saved.
- One source of truth, so the problem cannot come back from the form.

**Negative / tradeoffs**:
- The 3 affected bills, and the Installments bill, change on screen: they gain future dates. This is the fix, but a user may notice it.
- The `is_recurring` column stays but is meaningless. Dropping it needs its own migration and spec.

**Neutral**:
- Spec 0012 depends on this for its monthly examples and its "Mark paid" rules for a later day. Build this first, or at the same time.

## Follow-up

- [ ] Decide later whether to drop the `is_recurring` column and the `isRecurring` field (a separate spec and migration).
- [ ] Confirm with a freshly created repeating bill that the flag is saved as `false` today (the code trace and the database counts point to it, but a new bill was not created for this spec).
