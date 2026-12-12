# 0008. Keep the chosen day after a short month

**Date**: 2026-12-12
**Status**: Accepted

## Summary

A monthly bill set for the 30th is shown on February 28, and then on the 28th for every month after. This spec makes the repeat dates read the day you chose, so the bill goes back to the 30th in March. The chosen day is already saved (in `due_days`, and for installments in the start date), so there is no database change and no form change.

## Context

The repeat code in `getBillOccurrencesInInterval` (`utils/date.ts`) takes the day of the month from the bill's saved `due_date` for Every Month, Every Quarter and monthly Installments. When a short month clamps the date (30th becomes Feb 28), that clamped day is what later months copy. Paying a projected occurrence goes through `toggleBillStatus` (`context/BillContext.tsx`), which saves the clamped date as the bill's new `due_date`, so the clamp also becomes permanent.

Every Year has a related gap: it builds each year's date with `new Date(year, month, day)`. For a Feb 29 bill, a non leap year rolls over to March 1 instead of staying in February.

The chosen day is not lost. Spec 0007 keeps it in `due_days` (one day for Every Month, Every Quarter and Every Year). Installments keep no day list, but they keep the user's own `installmentStartDate`, which is never clamped. Spec 0007 flagged this as a follow up (scope item 14).

## Requirements

**User stories**:
- As a user with a bill due on the 30th, I want it to return to the 30th after February, so my list matches the real due day.
- As a user with a yearly bill on February 29, I want non leap years to show February 28, not March 1.

**Acceptance criteria** (the contract, each one independently checkable):
- **AC-1**: For Every Month and Every Quarter, with chosen day 30 and a saved due date of 02-28, the occurrences after it fall on the 30th, or the last day of a shorter month: 03-30, 04-30 (Every Month) and 05-30 (Every Quarter). In a leap year February shows 02-29.
- **AC-2**: The chosen day comes from `due_days` only when it holds exactly one value from 1 to 31 and the saved due date's day equals that value or is the last day of its month (a clamp). In any other case (empty `due_days`, several values, or a saved day that is neither) the day is read from the saved due date, as it is today.
- **AC-3**: After a projected occurrence of a clamped bill is paid (so `due_date` becomes 02-28 or any other clamped date), the occurrences after it still land on the chosen day. No change to the payment code is needed, and `due_days` is never rewritten.
- **AC-4**: Every Year with chosen day 29 and month February shows 02-28 in a non leap year and 02-29 in a leap year, and never March 1. Other months with a missing day (day 31 in April) use the last day of that month.
- **AC-5**: Monthly Installments read the day from `installmentStartDate`, so a plan started on the 31st returns to the 31st after a short month. If the start date is missing or empty, or the saved due date disagrees with it (a due date the user moved to another day), the saved due date's day is used. Bi weekly Installments are unchanged.
- **AC-6**: No database change and no form change. A bill that is already clamped in the database corrects its later occurrences on the next load, with no write.
- **AC-7**: One Time, Every Week, Twice a Week, Every Other Week and Twice a Month produce exactly the same occurrences as before.
- **AC-8**: `utils/AGENTS.md` describes the new rule, and the 0007 gotcha that says a clamped day stays clamped is removed.

## Decision

**Chosen option**: Option 1: Read the chosen day, with a safe fallback

Add one helper that returns the chosen day for a bill (rule in AC-2 and AC-5), and use it in `getBillOccurrencesInInterval` in place of the saved date's day. Clamp each built date to its month's length, which also fixes the Every Year Feb 29 rollover.

**Implementation skills**: `typescript-advanced-types` (`wshobson/agents`, `.claude/skills/typescript-advanced-types/`)

## Feature design

**Data model sketch**: no change. `bills.due_date`, `bills.due_days` and `bills.installment_start_date` already hold everything needed.

**State transitions**: none.

**API surface**: none. All changes are in pure date code that runs on the device.

**Helper** (in `utils/date.ts`, next to `getBillOccurrencesInInterval`):
- `getChosenDay(bill, anchor)` returns a number from 1 to 31.
  - Installments: the day of `installmentStartDate` when it is set and the saved date agrees with it (same day, or the last day of a short month), else `anchor.getDate()`.
  - Every Month, Every Quarter, Every Year: let `d` be the single `due_days` value (valid 1 to 31). If there is exactly one, and `anchor.getDate()` equals `d` or equals the last day of the anchor's month with `d` larger than that last day, return `d`. Otherwise return `anchor.getDate()`.
- `clampToMonth(year, month, day)` returns the date with the day limited to the month's length. It replaces the unclamped `new Date(y, month, day)` in the Every Year branch.

**Value sourcing**:
| Action | Value produced / displayed | Source |
|---|---|---|
| Build an occurrence | Day of month | `getChosenDay`: `bill.dueDays[0]` (month based types) or `bill.installmentStartDate` (Installments), else the saved `due_date` day |
| Build an occurrence | Month and year | the saved `due_date` (the anchor), stepped by the occurrence's own interval |
| Build an occurrence | Length of the month | the calendar (`new Date(year, month + 1, 0).getDate()`), so leap years are handled by JS |
| Pay a projected occurrence | New `due_date` | the occurrence date, as today (`due_days` untouched) |

**Key invariants**:
- An occurrence's day is never greater than its month's length.
- With no clamp in play (chosen day equals the saved day) the occurrences equal today's.
- `getChosenDay` never reads a day from `due_days` that disagrees with the saved date by more than a clamp.

**Security model**: unchanged. No new data is read or written.

**Critical test scenarios** (`utils/date.test.ts`, fixed dates):
- Every Month, chosen 30, saved 02-28-2027: occurrences Mar 30, Apr 30, May 30, verifies **AC-1**.
- Every Month, chosen 30, saved 02-29-2028 (leap): Feb shows 02-29, March shows 03-30, verifies **AC-1**.
- Every Quarter, chosen 30, saved 02-28-2027: next is 05-30, verifies **AC-1**.
- Clamped saved date after paying: saved 02-28, `due_days` [30]: later occurrences on the 30th, verifies **AC-3**.
- Fallback: `due_days` empty, two values, or [15] with saved 03-20: day comes from the saved date, verifies **AC-2**.
- Every Year, day 29, February, years 2027 and 2028, verifies **AC-4**.
- Installments monthly, start 01-31-2027: Feb 28, Mar 31; no start date: saved day, verifies **AC-5**.
- Regression: One Time, weekly types and Twice a Month return the same dates as before the change, verifies **AC-7**.

## Build plan

Tracer Bullet (from the scope header): thread the rule through one type end to end, then thicken.

1. [x] **Chosen day thread** (`utils/date.ts`, `utils/date.test.ts`): add `getChosenDay` and `clampToMonth`, use them for Every Month, and add the first tests (AC-1, AC-2 fallback cases). Satisfies **AC-1**, **AC-2**, **AC-3**.
2. [x] **Every Quarter and Every Year** (`utils/date.ts`, tests): apply the helper to Every Quarter, and replace the unclamped Every Year date with `clampToMonth`. Satisfies **AC-1**, **AC-4**.
3. [x] **Monthly Installments** (`utils/date.ts`, tests): read the day from `installmentStartDate`. Satisfies **AC-5**.
4. [x] **Regression and docs** (`utils/date.test.ts`, `utils/AGENTS.md`, scope row 14, spec 0007 follow up): fixed date tests for the unchanged types, a pass on the Bills and Home screens for a clamped bill, and update the docs. Satisfies **AC-6**, **AC-7**, **AC-8**.

## Consequences

**Positive**:
- A bill returns to its chosen day after a short month, in both the lists and the Home totals.
- Fixes the Feb 29 yearly rollover to March 1.
- No migration and no form change. Bills that are already clamped fix themselves on the next load.

**Negative / tradeoffs**:
- The day now has two sources (`due_days`, with the saved date as the fallback), so a future change to how `due_days` is saved must keep the AC-2 rule in mind.
- A bill whose saved day and `due_days` truly disagree keeps today's behavior, so a damaged old bill is not repaired here.
- A paid clamped occurrence still shows as the clamped date (Feb 28) on that one month, because that is the real date it fell on.

**Neutral**:
- `getBillOccurrencesInInterval` gains a helper and keeps its signature.

## Follow-up

- [x] Twice a Month builds its second day as the first day plus 15 and ignores `due_days`. Decided 2026-12-12: it reads both chosen days, in spec [0009](0009-twice-a-month-reads-both-days.md), which changes AC-7 only for bills with two valid chosen days.
- [ ] After this ships, tick the clamp follow up in spec 0007 and update the gotcha in its Consequences.

## Verification

Decision 2026-12-12: verified by unit tests only, not by a run in the app. The repeat dates this spec changes fall in February and March 2027, and the app cannot show them today: the Select Month filter always uses the current year, the pay period filters reach only one period either side of today, and paying a bill does not advance its due date unless a future occurrence is shown to pay. A run in the app would need a faked clock or waiting until late February, and the logic is a pure date function, so the unit tests carry the proof.

- `utils/date.test.ts` (142 tests passing across the suite on `main`) covers AC-1 and AC-3 (Every Month and Every Quarter return to the 30th after February, including after a clamped occurrence was paid), AC-4 (a Feb 29 yearly bill stays in February in a non leap year), AC-5 (a plan started on the 31st returns to the 31st, and a due date the user moved keeps its day) and AC-7 (other types unchanged).
- Web on 2026-12-12: a monthly bill on the 30th saves with "Repeats on the 30th of every month. Next due 12-30-2026." (the form side only; the test bill was deleted afterwards).
- Not run: the phone and web `/check verify` from the PR test plan. Revisit in late February 2027 if a run on the real clock is wanted.

## Rationale

**Chosen**: Option 1, read the chosen day with a safe fallback. It meets the one thing the follow up asked for using data that is already saved and trusted, so there is no migration and no form work.

Why not the alternatives: accepting the clamp (Option 2) leaves a visible bug that gets worse each time a clamped occurrence is paid, since the clamp is saved. Writing the chosen day back into `due_date` when a month passes (Option 3) needs a write on every view and risks drift with a second device.

## Options considered

### Option 1: Read the chosen day, with a safe fallback

Use `due_days` (or the installment start date) as the source of the day, with the saved date as the fallback when they disagree.

**Pros**:
- Pure date code, no database or form change.
- Safe for old bills: unusual data keeps today's behavior.

**Cons**:
- Two sources for one value, guarded by one rule.

### Option 2: Accept the clamped day

Document that a clamped bill stays on the clamped day until edited.

**Pros**:
- No code change.

**Cons**:
- Visible wrong dates for every 29th, 30th and 31st bill, every year.

### Option 3: Write the chosen day back to `due_date`

Reset the saved date to the chosen day whenever a short month passes.

**Pros**:
- One source of the day (the saved date).

**Cons**:
- Needs a write on a read path, and two devices can fight over it.
