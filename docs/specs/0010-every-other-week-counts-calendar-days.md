# 0010. Count Every Other Week parity in calendar days

**Date**: 2026-12-12
**Status**: Accepted

## Summary

An Every Other Week bill skips the wrong weeks after the spring clock change. A Monday bill started March 1, 2027 shows March 1 and March 22, and misses March 15 and March 29. This spec makes the code count whole calendar days instead of milliseconds, using a helper that already exists in the same file. Nothing is saved to the database and no screen changes.

## Context

`getBillOccurrencesInInterval` (`utils/date.ts`) decides which weeks an Every Other Week bill shows by taking the millisecond gap between a candidate day and the bill's saved due date, dividing by 24 hours and rounding down. The week that holds the spring clock change is 23 hours short. Every candidate after it lands just under a whole day, so `Math.floor` drops the count by one and the on and off weeks swap for the rest of the year (until the autumn change shifts them back).

This was already wrong before spec 0008. It was found while writing the 0008 tests (scope item 16). The rest of the weekly code is not affected: Every Week and Twice a Week do not use the day count, and the loop moves with `setDate`, which counts calendar days. The bi weekly Installments also add 14 calendar days with `setDate`.

The same file already has `daysBetween(a, b)`, which counts whole calendar days with `Date.UTC` and is used by the pay period code, so the fix needs no new idea.

## Requirements

**User stories**:
- As a user with an Every Other Week bill, I want the same weeks to show all year, so a clock change does not move my bill by a week.

**Acceptance criteria** (the contract, each one independently checkable):
- **AC-1**: A Monday Every Other Week bill with a saved due date of 03-01-2027 shows 03-01, 03-15 and 03-29 when the range is 03-01 to 03-31 (the March 2027 case from the scope row), and shows 03-01, 03-15, 03-29, 04-12 and 04-26 when the range runs to the end of April.
- **AC-2**: The same bill across the autumn change shows the same weeks as a plain 14 day step. A Monday bill saved on 10-25-2027 shows 10-25, 11-08 and 11-22 in a range through 11-30.
- **AC-3**: Every date shown for an Every Other Week bill is a whole multiple of 14 days (counting calendar days) after the bill's saved due date, for a bill that spans both clock changes in one range.
- **AC-4**: An Every Other Week bill with more than one weekday in `due_days` still counts the on and off weeks in blocks of 7 days from the saved due date, exactly as today. The weeks are not moved to a fixed calendar week.
- **AC-5**: Every Week, Twice a Week, One Time, Every Month, Every Quarter, Every Year, Twice a Month and Installments produce exactly the same occurrences as before.
- **AC-6**: No database change and no form change. Nothing is written, so a bill is corrected on the next load.
- **AC-7**: `utils/AGENTS.md` notes that the Every Other Week parity counts calendar days.

## Options considered

### Option 1: Count calendar days with `daysBetween`

Chosen. Replace the millisecond sum with `daysBetween(a, candidate)`, then keep the existing `Math.floor(days / 7) % 2 === 0` check. The helper builds both days at UTC midnight from their local year, month and day, so a clock change cannot move the answer.

### Option 2: Round the millisecond gap

Rejected. Swapping `Math.floor` for `Math.round` would work for a one hour shift, but it still assumes a day is 24 hours, and it is the same fragile idea that caused this bug.

### Option 3: Count from the calendar week

Rejected for this spec. Weeks would start on a fixed day, which changes which dates show for existing bills. That is a separate decision, not a clock change fix.

## Decision

**Chosen option**: Option 1: Count calendar days with `daysBetween`

In the Every Other Week branch of `getBillOccurrencesInInterval`, take `diffDays` from `daysBetween(a, candidate)` instead of the millisecond gap. Keep the 7 day block rule and the loop as they are.

**Implementation skills**: `typescript-advanced-types` (`wshobson/agents`, `.claude/skills/typescript-advanced-types/`)

## Rationale

The helper is already in the file and is already trusted for pay period math, so the fix is one line with no new code to review. It also keeps AC-4: only how the days are counted changes, not which weeks are on, so no existing bill moves except the ones the clock change was breaking. The autumn change already gave the right weeks (the extra hour never pushes the count below a whole day), so the tests pin it to stop a later change breaking it.

## Build plan

1. [x] **Use calendar days** (`utils/date.ts`): in the Every Other Week parity check, replace the millisecond `diffDays` with `daysBetween(a, candidate)`. Satisfies **AC-1**, **AC-2**, **AC-3**, **AC-4**, **AC-5**, **AC-6**.
2. [x] **Tests** (`utils/date.test.ts`): a new `describe` that sets `process.env.TZ` to `America/New_York` in `beforeAll` and restores it in `afterAll`, then covers the March 2027 case, the autumn 2027 case, a range spanning both changes, and a bill with two weekdays. Run the March case once without the fix and confirm it fails, so the test is known to catch the bug. Verifies **AC-1** to **AC-4**.
3. [x] **Docs** (`utils/AGENTS.md`, scope item 16 and its status). Satisfies **AC-7**.

## Consequences

**Positive**:
- Every Other Week shows the same weeks all year, in any timezone with a clock change.

**Negative / tradeoffs**:
- A bill whose weeks were swapped by the old bug now shows the other weeks after the spring change. That is the fix, and it only changes the display.

**Neutral**:
- Verified by unit tests, for the same reason as specs 0008 and 0009: the dates that matter are in March, which the app cannot show yet, and a phone check would add nothing beyond the date math.

## Follow-up

- [ ] If the `TZ` change does not take effect inside the test run, set `test.env.TZ` in a `vitest.config.ts` instead. No such file exists today.
