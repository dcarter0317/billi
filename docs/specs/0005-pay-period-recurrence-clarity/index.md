# 0005. Make recurrence and pay period choices clear

**Date**: 2026-12-04
**Status**: In Progress

## Summary

People pick a bill occurrence from a flat list of 9 names with no explanation, and they set their pay period with a menu where "Bi-Weekly" and "Semi-monthly" look alike. This spec groups the occurrence list with a short hint on each row, tightens the day picker so each occurrence asks for the right number of days, and shows a plain sentence on the form saying what will happen. It also explains each pay period option, shows the current pay period, and fixes the pay period math so "Current Pay Period" really contains today. No database change and no stored value changes.

## Requirements

**User stories**:

- As a user adding a bill, I want each occurrence explained in plain words so I pick the right one the first time.
- As a user, I want the day picker to ask for exactly the days that occurrence needs so I cannot make a choice the app cannot schedule.
- As a user, I want the form to tell me in a sentence what my bill will do and when it is next due, so I can catch a wrong pick before saving.
- As a user, I want my pay period options explained and my current pay period shown, so I know the filters match my real pay schedule.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):

- **AC-1**: The Occurrence picker shows the 9 types in groups, in this order: Once (One Time), Weekly (Every Week, Every Other Week, Twice a Week), Monthly (Every Month, Twice a Month, Every Quarter), Yearly (Every Year), Payment plan (Installments). Each row shows the type name and one short hint line. The saved value of each type is unchanged.
- **AC-2**: The day picker enforces the day count for each occurrence: exactly 1 day for Every Week, Every Other Week, Every Month, Every Quarter and Every Year; exactly 2 days for Twice a Week and Twice a Month; Installments and One Time keep their current behavior. The hint at the top of the picker says the exact count, for example "Pick 1 weekday". The word "day(s)" no longer appears. Picking a different day for a 1 day type replaces the old choice; picking a third day for a 2 day type replaces the earliest pick.
- **AC-3**: A bill saved before this change with more days than its occurrence now allows is left alone: it opens, displays and can be saved without changing its days. The new day count rule applies only once the user edits the due days of that bill.
- **AC-4**: The form shows one summary line under the due day field, in plain words, updated live. Examples: "Repeats every other week on Friday. Next due 12-12-2026." and "Repeats on the 1st and 15th of every month. Next due 12-15-2026." The line says "Pick the days to see when this repeats." until the required days are chosen. The line is also exposed to screen readers as one text item.
- **AC-5**: Pay Period settings show a one line description under each of the four options (Weekly: paid every week. Bi-Weekly: paid every 2 weeks. Semi-monthly: paid twice a month on two set days. Monthly: paid once a month). The menu items and the closed field both show the description or the chosen name consistently.
- **AC-6**: The "Start Date" label reads "A pay period start" with the helper "Pick any day a pay period began. We count forward from it." It is still hidden for semi-monthly.
- **AC-7**: Pay Period settings show a line "Your current pay period: <start> to <end>" using the same dates the Current Pay Period filter uses, in MM-DD-YYYY.
- **AC-8**: `getPayPeriodInterval` returns the period that contains today for offset 0, the one before it for offset -1 and the one after it for offset 1, counting forward or backward from the saved start. This holds for weekly, bi-weekly, monthly and semi-monthly. A start date in the future still gives the correct current period by counting backward. Periods never overlap and never leave a gap.
- **AC-9**: For semi-monthly with days d1 and d2 (d1 less than d2), the periods are d1 through the day before d2, and d2 through the day before d1 of the next month. When a day does not exist in a short month (for example the 31st in April), the last day of that month is used.
- **AC-10**: The semi-monthly day fields show an inline error "Second day must be after the first" when day 2 is not later than day 1. The pair is not saved to preferences while it is invalid, and the field keeps the last valid pair when the user leaves it.
- **AC-11**: The Last, Current and Next Pay Period filters on Bills and Home use the corrected intervals from AC-8 and AC-9. The monthly labels (Last Month, This Month, Next Month) are unchanged.
- **AC-12**: Every new or changed control has a screen reader label that includes its hint or summary text, none of the new hints or states rely on color alone, and text follows the system text size.
- **AC-13**: No database migration, no new stored value, and no change to existing bill rows. Existing bills with every occurrence type still load, display and save as before.

## Decision

**Chosen option**: Option 1: Grouped picker with hints, tighter day rules, live summary, and corrected pay period math.

Keep all stored values, make the form say what each choice means, and make the current pay period actually contain today.

**Implementation skills**: `expo-router` (`expo/skills`, `.claude/skills/expo-router/`) · `vercel-react-native-skills` (`vercel-labs/agent-skills`, `.claude/skills/vercel-react-native-skills/`) · `typescript-advanced-types` (`wshobson/agents`, `.claude/skills/typescript-advanced-types/`)

## Feature design

**Data model sketch**: no change. `bills.occurrence`, `bills.due_days` and `user_preferences.pay_period_start`, `pay_period_occurrence`, `pay_period_semi_monthly_days` stay as they are. New code lives only in `utils/` (pure helpers), the two screens, and small component changes.

**State transitions**: none.

**API surface**: no new endpoint or database call. Reads use existing `BillContext` and `UserPreferencesContext` values.

**Value sourcing**:

| Action | Value produced / displayed | Source |
|---|---|---|
| Occurrence picker | Group and hint text per type | `OCCURRENCE_INFO` in `utils/billForm.ts` (new, decided here) |
| Day picker | Exact day count and hint | `OCCURRENCE_INFO` day rule |
| Summary line | Recurrence sentence | `describeRecurrence(occurrence, dueDays, nextDue)` from the form's `occurrence` and `dueDays` |
| Summary line | Next due date | `form.date`, already set by `calculateNextDueDate` in `hooks/useBillForm.ts` |
| Summary line | Weekday names and ordinal suffixes | `WEEKDAYS` and `getOrdinalSuffix` in `utils/billForm.ts` |
| Pay Period settings | Option descriptions | `PAY_PERIOD_OPTIONS` in `utils/date.ts` (new, decided here) |
| Pay Period settings | Current pay period dates | `getPayPeriodInterval(payPeriodStart, payPeriodOccurrence, 0, payPeriodSemiMonthlyDays)` with today from `hooks/useLocalDay`, formatted by `formatDate` |
| Interval math | "Today" | The device's local day, passed in as a parameter (default `new Date()`), no timezone handling, as in `utils/AGENTS.md` |
| Semi-monthly validation | Valid pair | The two day fields in `PayPeriodSettings`; rule d1 < d2 |

**Key invariants**:
- Stored occurrence strings and pay period strings never change.
- `getPayPeriodInterval` periods for a given schedule never overlap and never leave a gap, and the current period always contains today.
- A bill that exists before this change is never rewritten by the new day rules.
- Bill status is still derived only by `utils/billStatus.ts`.

**Security model**: unchanged. Preferences and bills stay protected by the existing Clerk JWT and Supabase row level security. No new data is stored or sent.

**Configuration required**: none.

**Critical test scenarios** (each maps to an acceptance criterion in ## Requirements):
- Happy path: open the picker, see five groups with hints, pick Every Other Week, pick Friday, see "Repeats every other week on Friday. Next due ...", save, verifies **AC-1**, **AC-2**, **AC-4**.
- Day rules: Twice a Month accepts two days and replaces the earliest on a third pick; Every Quarter accepts one, verifies **AC-2**.
- Legacy bill: open a bill saved with two days on Every Other Week, save without touching days, days are unchanged; edit days and the one day rule applies, verifies **AC-3**.
- Pay period current: with a weekly start 6 months ago, Current Pay Period contains today and Last ends the day before it starts, verifies **AC-8**, **AC-11**.
- Semi-monthly: days 15 and 30 give periods that cover every day of April with no gap; day 31 in April uses the 30th, verifies **AC-9**.
- Invalid pair: day 1 = 20 and day 2 = 10 shows the inline error and keeps the last valid pair, verifies **AC-10**.
- Screen reader: picker rows, summary line and pay period line are read with their hint text, verifies **AC-12**.
- Regression: every one of the 9 occurrence types still loads and saves an existing bill unchanged, verifies **AC-13**.

## Build plan

Build approach: **Tracer Bullet** (project default in `AGENTS.md`). Each slice runs through helper, screen and check before the next.

1. [x] **Pay period math tracer** (`utils/date.ts`, `hooks/useBillFilters.ts`): make `getPayPeriodInterval` count from the saved start to today for all four schedules, with the semi-monthly gap fix and short month clamping. Pass the local day in. Check the Last, Current and Next filters on Bills and Home. Satisfies **AC-8**, **AC-9**, **AC-11**.
2. [x] **Pay Period settings guidance** (`components/PayPeriodSettings.tsx`, `utils/date.ts`): add `PAY_PERIOD_OPTIONS` descriptions, the "A pay period start" label and helper, the current period line, and the semi-monthly inline error with the invalid pair guard. Satisfies **AC-5**, **AC-6**, **AC-7**, **AC-10**.
3. [x] **Occurrence info and day rules** (`utils/billForm.ts`, `components/bill-form/DayPickerModal.tsx`): add `OCCURRENCE_INFO`, rework `toggleDueDay` and `getDayPickerHint` for exact counts, and keep legacy bills untouched until their days are edited. Satisfies **AC-2**, **AC-3**.
4. [x] **Grouped picker** (`components/bill-form/PickerModal.tsx`, `app/add-bill.tsx`): add optional groups and per row hints, wire the occurrence picker to `OCCURRENCE_INFO`, keep the category picker working. Satisfies **AC-1**.
5. [x] **Live summary line** (`utils/billForm.ts`, `app/add-bill.tsx`): add `describeRecurrence` and show it under the due day field on add and edit. Satisfies **AC-4**.
6. [x] **Accessibility pass and docs** (`components/`, `app/`): labels, hints, text size and no color only cues for every new control; update `utils/AGENTS.md` (day rules, new tables, interval behavior). Satisfies **AC-12**, **AC-13**.

## Consequences

**Positive**:
- Users see what each occurrence means before they pick it, and the form confirms the result in a sentence.
- The period filters finally follow today, so "Current Pay Period" is true without re-saving the start date.
- One table drives the picker, the day picker and the summary, so the rules cannot drift apart.

**Negative / tradeoffs**:
- People who relied on the old behavior will see different Last, Current and Next results after the update. That is the intended correction, but it is a visible change.
- Legacy bills with extra days keep them, so the app has two states for a while: old bills that break the new rule and new bills that follow it.
- The picker grows taller because of the hint lines and group headers.

**Neutral**:
- No migration, no new dependency, no new stored value.
- `utils/AGENTS.md` needs updating: its pay period duplication note and its day picker notes change.

## Follow-up

- [x] One Time bills show a Due Day picker but no date picker, and `calculateNextDueDate` returns today for them, so a One Time bill's due date comes out as today. Decided and built in [spec 0006](../0006-one-time-bill-due-date/index.md).
- [x] Every Quarter and Every Year only ask for a day of the month. Decide whether they should also ask for a month (separate decision, not in this spec). Decided and built in [spec 0007](../0007-month-for-quarterly-yearly-bills/index.md).
- [x] `PayPeriodSettings` and `date.ts` both define the pay period values (the duplication noted in `utils/AGENTS.md`). Finished: `PayPeriodValue`, `PAY_PERIOD_OPTIONS` and `isPayPeriodValue` in `date.ts` are the only definitions, and `UserPreferencesContext` imports them instead of repeating the union and casting with `as any`.
- [x] Scope row 4 should list the build tasks above under "Pay period recurrence clarity" once this spec is confirmed. Already listed in `docs/scope/scope.md`.
