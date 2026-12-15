# Utils: Date & Currency Helpers

## Overview

Utility functions for date calculations, pay period logic, and currency formatting. The date utilities handle complex pay period interval calculations, bill recurrence logic, and date formatting in MM-DD-YYYY format throughout the app.

## Key files

| File | Owns |
|---|---|
| `date.ts` | Pay period calculations, bill recurrence (9 types, `getChosenDay`, `getChosenDays` and `clampToMonth` for the repeat day), interval detection, date parsing/formatting, browser date input helpers (`parseDateInput` reads YYYY-MM-DD as a local date, never `new Date(string)`) |
| `currency.ts` | Currency symbol lookup (USD/EUR), amount formatting |
| `validation.ts` | Field and form validators for bills; each returns `{ isValid, error?, hint? }` |
| `billStatus.ts` | The one bill status rule (`getBillStatus`: overdue, due soon, upcoming, paid, cleared), the status labels and icons, and the status colors |
| `billForm.ts` | Bill form types and constants (`OCCURRENCES`, `OCCURRENCE_INFO`, `OCCURRENCE_GROUPS`, `WEEKDAYS`), day count rules, `describeRecurrence` summary, due date and installment end date helpers, payload builder |

## Conventions

- **Date format**: MM-DD-YYYY string for all storage and comparisons (not ISO 8601)
- **Pay period math** (spec 0005): `getPayPeriodInterval(start, occurrence, offset, semiMonthlyDays, today)` counts from the saved start to `today` (pass `useLocalDay()`), so offset 0 is the period containing today, -1 the one before, 1 the one after. Periods never overlap or leave a gap. Semi-monthly periods run from one pay day to the day before the next, with short months clamped; an invalid pair (day 2 not after day 1) falls back to the start date. `PAY_PERIOD_OPTIONS` in `date.ts` holds the values, labels and descriptions
- **Day rules** (spec 0005): `OCCURRENCE_INFO` gives each occurrence its picker hint and exact day count (1 day: Every Week, Every Other Week, Every Month, Every Quarter, Every Year; 2 days: Twice a Week, Twice a Month; One Time and Installments free). `toggleDueDay` applies it only when the user edits days, so a bill saved with extra days is left alone. `validateRecurrence` rejects too few days, never too many, and only once the user has edited the days (`daysEdited`). `toggleDueDay` returns days in pick order so the earliest pick is dropped; `buildBillPayload` sorts them for saving. A loaded bill keeps its saved due date until the user changes the days or the occurrence; One Time is the exception (spec 0006): the user picks its exact date, which is saved as is, `buildBillPayload` writes `dueDays` as `[]` for it, `describeRecurrence` reads "Due once on MM-DD-YYYY." from the date, and the recurrence change warning ignores days for it. **Month rule** (spec 0007): Every Year and Every Quarter also show a Month field (`needsMonth`, `MONTH_NAMES`). `calculateNextDueDate(days, occurrence, month?, today?)` picks the earliest date that is today or later in that month (Every Year) or in the cycle months, the chosen month then each third month (Every Quarter), clamping the day to the month length. The month is never stored: it is read back from the saved `due_date`, and a month change on an existing bill counts as a recurrence change ("Change Due Date?"). **Chosen day rule** (spec 0008): `getBillOccurrencesInInterval` gets the repeat day from `getChosenDay(bill, anchor)`, not from the saved date, so a 30th bill clamped to February 28 returns to the 30th in March. Every Month, Quarter and Year read the single `due_days` day and Installments read `installmentStartDate`, but only while the saved date is that day or the last day of a month too short for it; anything else (empty, several values, a missing start date, a real mismatch such as a due date the user moved) falls back to the saved date's day. `clampToMonth(year, month, day)` builds each date, which also stops a Feb 29 yearly bill rolling to March 1. **Twice a Month** (spec 0009) reads both chosen days from `getChosenDays(bill, anchor)`: the two different days in `due_days`, only while the saved date is one of them (or the last day of a month too short for one); otherwise the saved date's day and that day plus 15. Two days that clamp to the same date show once. **Every Other Week** (spec 0010) counts its on and off weeks in calendar days with `daysBetween`, never milliseconds, because the spring clock change makes a day 23 hours long and a millisecond count then swaps the weeks
- **Whether a bill repeats comes from its occurrence** (spec 0013): call `isRepeating(bill)` in `date.ts`, never read `bill.isRecurring` for this. Any set occurrence other than One Time repeats; the saved `is_recurring` flag is read only for a bill with no occurrence (One Time unless the flag is true). The current form never sets the flag and `mapDbBillToLocal` loads it as `false`, so trusting it made repeating bills show one date. `getBillOccurrencesInInterval` and the Recurring badge (not shown for Installments) both use the helper
- **Bill recurrence types**: 9 occurrence strings match Bill.occurrence exactly, capitalized as shown: 'One Time', 'Every Month', 'Every Week', 'Twice a Week', 'Twice a Month', 'Every Other Week', 'Every Quarter', 'Every Year', 'Installments'
- **Pay period values**: a separate set, stored lowercase in preferences: 'weekly', 'bi-weekly', 'monthly', 'semi-monthly'; new values must be lowercase
- **One source for the values**: `PayPeriodValue`, `PAY_PERIOD_OPTIONS`, `isPayPeriodValue` and `toPayPeriodValue` live in `date.ts`; `UserPreferencesContext`, `PayPeriodSettings` and `getPayPeriodInterval` use that type, so a new pay period value is added in one place (and in the README type table). A value from the database or from local storage goes through `toPayPeriodValue`, which fixes its case and spaces; if it is still not one of the four, the cloud load uses 'bi-weekly' and the local load keeps the default
- **Bill status is derived, never stored** (spec 0003): call `getBillStatus(bill, upcomingReminderDays, today)` instead of comparing dates in a component. It compares on the device's local midnight; Cleared wins over Paid, and a legacy Cleared bill with Paid off shows Cleared. Pass the date from `hooks/useLocalDay` into memos so they recompute at midnight. The old `getBillAlertStatus` and `getBillStatusColor` in `date.ts` are gone
- **No timezone handling**: all dates are naive (local time); no UTC conversion
- **Validation results**: validators return a result object instead of throwing; `hooks/useBillForm.ts` debounces them per field and runs `validateBillForm` on save
- **Occurrence list lives in `billForm.ts`**: `Occurrence` is derived from the `Bill['occurrence']` union in `context/BillContext.tsx`, so a new occurrence type needs three edits: add it to that union first, then to `OCCURRENCES` in `billForm.ts`, then update the `date.ts` recurrence logic (and the 9 type list above)

## Gotchas

- **Pay period recalc on setting change**: UserPreferencesContext holds the config, but no auto-recalc of bills when pay period is updated; existing bills keep their old due dates
- **Semi-monthly edge case**: 31st day on a 30-day month falls back to last day of month. With days like 30 and 31 in February both clamp to the 28th, so the first period is empty that month. Settings blocks a pair where day 2 is not after day 1
- **Installment end date**: auto-calculated from start date + (total installments * recurrence frequency); if recurrence is bi-weekly, 24 installments = ~1 year
- **Leap years**: date math doesn't account for leap years explicitly; relies on JS Date object
- **Currency rounding**: no explicit rounding on formatted amounts; uses JS string conversion
- **Bi-weekly vs semi-monthly confusable**: for bills, 'Twice a Month' is semi-monthly and 'Every Other Week' is the bi-weekly option; for pay periods, use 'semi-monthly' and 'bi-weekly'

## Related specs

- [0003 Bill status management](../docs/specs/0003-bill-status-management/index.md)
- [0006 One Time bill due date](../docs/specs/0006-one-time-bill-due-date/index.md): `DatePickerModal` has a web branch using the browser date input
- [0007 Month for quarterly and yearly bills](../docs/specs/0007-month-for-quarterly-yearly-bills/index.md)
- [0013 Repeat comes from the occurrence](../docs/specs/0013-repeat-comes-from-occurrence.md)
- [0005 Pay period recurrence clarity](../docs/specs/0005-pay-period-recurrence-clarity/index.md)

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
