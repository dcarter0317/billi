# Rationale for 0007. Ask for the month on Every Quarter and Every Year bills

Decision record for spec 0007. The build spec is in [index.md](./index.md).

## Context

Scope feature 13, split out of spec 0005, which deliberately left this open.

- **How it works today.** Every Quarter and Every Year are repeated forward from the bill's saved due date (`getBillOccurrencesInInterval` in `utils/date.ts`). The month is already carried by that date, so the engine can handle any month.
- **The gap is only in the form.** `calculateNextDueDate` in `utils/billForm.ts` picks the next chosen day in this month, else next month, for every monthly style type. A yearly bill therefore always starts within a month of today, and a quarterly bill always starts this month or next.
- **Constraints.** Spec 0005 fixed the day rule at exactly 1 day for both types and shows a plain summary line. Spec 0006 showed the pattern for putting a date concept on the form without a new column. Dates are naive local dates (MM-DD-YYYY), with no time zones. Platform is phone and web through Expo.

## Options considered

### Option 1: Month picker plus the day grid

Add a Month field next to the existing day grid for Every Year and Every Quarter. The due date is worked out from the month and day, always today or later.

**Pros**:
- Keeps spec 0005's one day rule and the day grid unchanged.
- The saved date is never in the past, so a new bill never shows Overdue by mistake.
- No year to think about, and no new column.

**Cons**:
- One more field on the form for two occurrence types.
- A new rule for working out the next date from a month.

### Option 2: Full date picker like One Time

Replace the day grid with the date picker for both types, as spec 0006 did for One Time.

**Pros**:
- One control, and the component already exists.

**Cons**:
- A past date makes a repeating bill show Overdue from the day it is saved.
- The user must think about the year for a bill that repeats forever.
- Reopens the day rule from spec 0005.

### Option 3: Month for Every Year only

Add the month for yearly bills and leave quarterly alone.

**Pros**:
- Smallest change.

**Cons**:
- Quarterly bills keep starting this month or next, so the same gap stays open for the other type.

## Rationale

The engine already repeats these bills from the saved due date, so the only missing piece is a way to say which month, and the form is where the gap is (Context). A month plus the existing day grid fills it without touching the database or the day rule from spec 0005. A full date picker (Option 2) fits One Time, where a past date is a real overdue bill, but for a repeating bill a past date would show Overdue on day one and drag the year into a decision that has no year. Option 3 leaves the same gap on quarterly bills.

Decisions made on your behalf, with the runner up:
- **Quarter month meaning**: the chosen month is the first of the cycle, with the other three following every 3 months. Runner up: offer only three starting months; rejected because it hides which calendar months bills fall in.
- **Short months**: clamp to the last day, as monthly bills and semi monthly pay periods already do. Runner up: block with an error; rejected because a February 29 yearly bill could then never be saved.
- **Default month**: the current month, so ignoring the field changes nothing. Runner up: required and empty; rejected for the extra error state and tap on every new bill.
- **Picker control**: reuse `PickerModal` (a bottom sheet list) with the 12 names. Runner up: a month grid; rejected as a new component for a 12 item list.
- **Warning**: reuse the existing confirmation, because a month change reschedules every future bill just like a day change.

