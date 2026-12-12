# 0009. Twice a Month reads both chosen days

**Date**: 2026-12-12
**Status**: Accepted

## Summary

A Twice a Month bill lets you pick two days, like the 1st and the 20th, but the repeat dates ignore the second pick. They take the saved date's day and add 15, so a bill set for the 1st and 20th whose saved date is the 20th repeats on the 20th and the 5th. This spec makes the repeat dates read both chosen days, with the old rule as a fallback. It finishes the follow up left open by spec 0008 (scope item 15).

## Context

`getBillOccurrencesInInterval` (`utils/date.ts`) built the two days of a Twice a Month bill as `d1 = saved date's day` and `d2 = d1 + 15` (or `d1 - 15` past the 30th). The form saves the two picks in `due_days` and sets the saved date to the earliest pick that is still ahead (`calculateNextDueDate`), so the saved date is always one of the two chosen days. The first day was therefore right, and the second was right only when the two picks happened to be 15 days apart (the 5th and 20th, the 10th and 25th). Any other pair was wrong from the first repeat: 1st and 20th showed the 1st and the 16th, 15th and 30th showed the 15th and the last day of a 30 day month only by luck.

Spec 0008 left this alone on purpose (its AC-7 kept Twice a Month unchanged) and listed it as a follow up to decide.

## Requirements

**User stories**:
- As a user with a bill due on the 1st and the 20th, I want it to repeat on the 1st and the 20th, so my list matches what I picked.

**Acceptance criteria**:
- **AC-1**: A Twice a Month bill whose `due_days` holds two different days from 1 to 31 repeats on exactly those two days each month, in date order, as long as the saved date is one of them or the last day of a month too short for one of them.
- **AC-2**: A chosen day past the end of a short month clamps to its last day (30th in February is the 28th) and returns to the chosen day the next month. Two chosen days that clamp to the same date show one occurrence, not two.
- **AC-3**: Any other bill keeps the old rule, the saved date's day and that day plus 15 (minus 15 past the 30th): `due_days` empty, with one value, with more than two, with a repeated day, with a value outside 1 to 31, or when the saved date is none of the chosen days.
- **AC-4**: No database change and no form change. No other occurrence type changes.
- **AC-5**: `utils/AGENTS.md` describes the rule.

## Decision

Add `getChosenDays(bill, anchor)` in `utils/date.ts`, the two day counterpart of spec 0008's `getChosenDay`, and use it for Twice a Month. It trusts `due_days` only while the saved date agrees with it, so an older or hand edited bill whose days and date disagree keeps the dates it shows today.

## Build plan

1. [x] **`getChosenDays` and the Twice a Month loop** (`utils/date.ts`): read both days, clamp each with `clampToMonth`, drop a duplicate date. Satisfies **AC-1**, **AC-2**, **AC-3**.
2. [x] **Tests** (`utils/date.test.ts`): `getChosenDays` cases (both days, other day as anchor, clamped anchor, each fallback) and the occurrence cases (1st and 20th, 15th and 30th across February, 30th and 31st in February, a disagreeing bill). Verifies **AC-1** to **AC-3**.
3. [x] **Docs** (`utils/AGENTS.md`, spec 0008 follow up, scope item 15). Satisfies **AC-5**.

## Consequences

- A Twice a Month bill picked with two days that are not 15 apart now shows its real second day from the next load on. Nothing is written to the database, so it corrects itself like the clamped bills in spec 0008.
- The spec 0008 AC-7 line "Twice a Month produces exactly the same occurrences as before" holds only for bills without two valid chosen days. For a pair that was not 15 apart the old dates were wrong, which is the fix.
- Verified by unit tests, for the same reason as spec 0008: the dates that matter are in a short month the app cannot show yet.

## Options considered

### Option 1: Read both chosen days, with a safe fallback

Chosen. Fixes every pair, leaves odd data alone, no database change.

### Option 2: Leave the first day plus 15 rule

Rejected. It shows the wrong second day for any pair not 15 apart, and the form lets the user pick any pair.

### Option 3: Trust `due_days` with no agreement check

Rejected. A bill whose saved date was moved off its chosen days would be pulled back to them with no warning, the problem spec 0008 avoided for Every Month and Installments.
