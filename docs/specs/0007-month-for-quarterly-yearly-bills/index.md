# 0007. Ask for the month on Every Quarter and Every Year bills

**Date**: 2026-12-06
**Status**: In Progress

## Summary

Every Quarter and Every Year bills only ask for a day of the month, so the app quietly starts them this month or next and you can never say "my insurance is due every March". This spec adds a Month field above the day field for those two types, defaulting to the current month. The date math already works from the saved due date, so there is no database change, and bills you already saved keep their dates.

## Requirements

**User stories**:
- As a user with a yearly bill (a car registration due in March), I want to pick the month so the bill lands on the right month, not whichever month I happen to add it.
- As a user with a quarterly bill (estimated tax due Jan, Apr, Jul and Oct), I want to pick the first month so every later due date lands in the right months.

**Acceptance criteria** (the contract, each one independently checkable):
- **AC-1**: When the occurrence is Every Year or Every Quarter, the form shows a Month field directly above the due day field. It lists the 12 full month names, January to December. The label reads "Due month" for Every Year and "First month" for Every Quarter. No other occurrence shows the field.
- **AC-2**: A new bill opens with the Month field set to the current month. A user who never touches it gets the same date as today's behavior.
- **AC-3**: The saved due date follows the chosen month and day. Every Year: the earliest date that is today or later with the chosen month and day. Every Quarter: the earliest date that is today or later among the chosen month and the three months after it, repeated (the chosen month, then each third month after it). Example on 12-06-2026: Every Year, March, 15th saves 03-15-2027; Every Quarter, January, 15th saves 01-15-2027; Every Quarter, February, 15th, on 02-10-2026 saves 02-15-2026.
- **AC-4**: When the chosen day does not exist in the month, the last day of that month is used, with no error. Every Year, February, 30th saves 02-28 (02-29 in a leap year).
- **AC-5**: The summary line under the due day field names the months. Every Year: "Repeats on the 15th of March once a year. Next due 03-15-2027." Every Quarter: "Repeats on the 15th in January, April, July, and October. Next due 01-15-2027." Until a day is picked the line says "Pick the days to see when this repeats." The line is still one text item for screen readers.
- **AC-6**: Editing an existing Every Year or Every Quarter bill shows the month of its saved due date in the Month field. Saving without touching the month, the day or the occurrence leaves the saved due date unchanged.
- **AC-7**: Changing the month on an existing bill recomputes the due date and, on save, shows the existing confirmation, titled "Change Due Date?" for these two types. Cancel puts the month, the days and the date back to the saved values.
- **AC-8**: Switching the occurrence to or from Every Year or Every Quarter shows or hides the Month field. The month value is kept while switching (it starts as the saved due date's month on an edit, else the current month), and the days are cleared as they are today.
- **AC-9**: No database change. `due_date` stays the only copy of the month and `due_days` still holds the one chosen day. Bills already saved are not changed, and the other seven occurrence types behave exactly as before.
- **AC-10**: The Month field has an accessibility label that includes its current value, works with a screen reader on phone and web, and uses the same picker sheet already used for Occurrence.

## Decision

**Chosen option**: Option 1: Month picker plus the day grid

Add a Month field for Every Year and Every Quarter, default it to the current month, and work the saved due date out from the month and day. For Every Quarter the month means the first month of the cycle.

**Implementation skills**: `expo-router` (`expo/skills`, `.claude/skills/expo-router/`) · `typescript-advanced-types` (`wshobson/agents`, `.claude/skills/typescript-advanced-types/`) · `vercel-react-native-skills` (`vercel-labs/agent-skills`, `.claude/skills/vercel-react-native-skills/`)

## Feature design

**Data model sketch**: no change. `bills.due_date` holds the next due date (which carries the month) and `bills.due_days` holds the one chosen day. The month is never stored on its own. On edit it is read back from `due_date`. A quarterly bill's saved date is always inside its own cycle, so the same cycle comes back.

**State transitions**: none added.

**API surface**: none added. The bill payload (`buildBillPayload`) is unchanged: `dueDate` comes from the worked out date and `dueDays` is `[day]`.

**Form logic** (all pure helpers in `utils/billForm.ts`, state in `hooks/useBillForm.ts`, field in `app/add-bill.tsx`):
- `MONTH_NAMES`: the 12 full names, in order.
- `needsMonth(occurrence)`: true for Every Year and Every Quarter.
- `calculateNextDueDate(days, occurrence, month?, today?)`: gains an optional month (0 to 11) and an optional `today` (defaults to now, so it can be checked on a fixed date). With a month, Every Year picks the earliest date from this year, else next year, that is today or later. Every Quarter checks the cycle months (month, +3, +6, +9, wrapping at 12) for this year and next, and picks the earliest that is today or later. The day is clamped to the month length. Without a month the function behaves as today.
- `describeRecurrence(occurrence, dueDays, nextDue, month?)`: names the month, or the four cycle months, as in AC-5.
- `useBillForm`: new `dueMonth` state, initialised from the saved due date's month on edit, else the current month. The existing effect that recomputes the date now also depends on `dueMonth`, and changing the month marks the days as edited, the same way changing a day does today.

**Value sourcing**:
| Action | Value produced / displayed | Source |
|---|---|---|
| Month field | Selected month | `dueMonth` form state, starting from the month of `editingBill.dueDate` on edit, else the current month at form open |
| Month field | Label ("Due month" or "First month") | `occurrence` |
| Save | `due_date` | `calculateNextDueDate(dueDays, occurrence, dueMonth, today)` where today is the device's local date at that moment (same as the existing function) |
| Save | `due_days` | the one picked day, as today |
| Summary line | Cycle months and next due date | `dueMonth`, `dueDays`, and the same worked out date |
| Edit warning | Whether the month changed | month of `editingBill.dueDate` compared with `dueMonth` |
| Later occurrences | Day of month | day of the saved `due_date` (see Consequences) |

**Key invariants**:
- For these two types the saved `due_date` is never before today, and its day is never past the end of its month.
- Reading the month back from the saved `due_date` and recomputing with the same day gives the same date until the date passes.
- Without a month the date math is exactly what it is today for every other occurrence.

**Security model**: unchanged. Bills stay private to their owner through the existing row level security. No new data is read or written.

**Critical test scenarios**:
- Happy path: new Every Year bill, March, 15th, on 12-06-2026 saves 03-15-2027 and the line reads as in AC-5, verifies **AC-1**, **AC-3**, **AC-5**.
- Default: a new bill with the Month field untouched matches today's date result, verifies **AC-2**.
- Quarter cycle: Every Quarter, February, 15th, on 12-06-2026 saves 02-15-2027, and on 03-20-2026 saves 05-15-2026, verifies **AC-3**.
- Short month: Every Year, February, 30th saves 02-28 (and 02-29 in 2028), verifies **AC-4**.
- Edit unchanged: open a saved Every Year bill, save with no changes, the date stays the same and no warning shows, verifies **AC-6**.
- Edit month: change the month on a saved bill, the date moves and the "Change Due Date?" warning shows, Cancel restores everything, verifies **AC-7**.
- Switching: Every Month to Every Year shows the field and back hides it, verifies **AC-8**.
- Regression: One Time, weekly, monthly and Installments bills save the same dates as before, verifies **AC-9**.
- Screen reader: the Month field reads its label and value on phone and web, verifies **AC-10**.

## Build plan

Tracer Bullet (from the scope header): the first task is a thin thread from the date math to the saved date, then the rest is thickened.

1. [x] **Date math thread** (`utils/billForm.ts`): add `MONTH_NAMES`, `needsMonth`, the month and `today` parameters on `calculateNextDueDate`, and the month aware `describeRecurrence`. Check the AC-3 and AC-4 examples with a throwaway script on fixed dates, including a leap year and the wrap from December to January. Satisfies **AC-3**, **AC-4**, **AC-5**.
2. [x] **Month field end to end** (`hooks/useBillForm.ts`, `app/add-bill.tsx`): `dueMonth` state, the effect dependency, the Month field above the due day field using `PickerModal`, show and hide on occurrence change, and the label per type. Add a bill on a phone and on web and see the saved date. Satisfies **AC-1**, **AC-2**, **AC-6**, **AC-8**.
3. [x] **Edit path and warning** (`hooks/useBillForm.ts`, `components/bill-form/RecurrenceWarningModal.tsx`): include a month change in the recurrence changed check, the "Change Due Date?" title and text for these two types, and restore the month on Cancel. Satisfies **AC-7**.
4. [x] **Polish and docs** (`app/add-bill.tsx`, `utils/AGENTS.md`, `docs/specs/0005-pay-period-recurrence-clarity/index.md`): accessibility label and value, a regression pass on the other seven types, update the day rules note in `utils/AGENTS.md`, and tick the matching follow up in spec 0005. Satisfies **AC-9**, **AC-10**.

## Consequences

**Positive**:
- Yearly and quarterly bills can start in the month the user actually owes them.
- No migration, no new column, no new dependency.
- Existing bills and the other seven types are untouched.

**Negative / tradeoffs**:
- One more field on the form for two types.
- Later occurrences use the day of the saved `due_date`. A bill clamped to the 28th in February keeps the 28th in later months, even though `due_days` holds 30. This is a limit of the existing repeat math, not new, and is flagged in Follow-up.
- A quarterly bill picked in a month that has already passed this cycle starts at the next cycle month, so the chosen month and the saved month can differ. The summary line shows the real next due date to make this visible.

**Neutral**:
- `calculateNextDueDate` gains optional parameters and keeps its old behavior without them.

## Follow-up

- [ ] Repeat math uses the saved date's day, so a bill clamped to a short month stays on the clamped day in later months. Decide whether the repeat code should read `due_days` for the intended day (its own small fix).
- [x] `utils/AGENTS.md` day rules note needs the month rule once this ships (included in build task 4).
- [ ] Scope row 13 should list the build tasks above once this spec is confirmed.
