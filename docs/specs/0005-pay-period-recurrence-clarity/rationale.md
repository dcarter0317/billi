# Rationale: 0005. Make recurrence and pay period choices clear

Decision record for spec 0005. The build spec is in [index.md](./index.md).

## Context

> ⚠️ Premise note: the scope line says "simplify the 8 occurrence type picker", but the picker has 9 types and cutting any of them would break bills that already use them. The real problem is that the names are unexplained and the day picker is loose, not that there are too many. This spec keeps all 9 stored values and makes them understandable.

Billi has two places where users describe repeating dates, and they use overlapping words.

The bill form (`app/add-bill.tsx`) has an Occurrence field that opens a flat list from `OCCURRENCES` in `utils/billForm.ts`: One Time, Every Month, Every Week, Twice a Week, Twice a Month, Every Other Week, Every Quarter, Every Year, Installments. Rows show only the name. The day picker (`components/bill-form/DayPickerModal.tsx`) then shows weekdays or days of the month. For Every Other Week, Every Quarter and Every Year the picker lets you select any number of days and only says "Select day(s)", although each of these repeats once per cycle. Nothing on the form says in plain words what the bill will do.

The Pay Period settings (`components/PayPeriodSettings.tsx`, on the profile screen) offer weekly, bi-weekly, monthly and semi-monthly in a menu with no descriptions. "Start Date" reads as the date a person started a job. The two semi-monthly days are free text with no check that day 2 comes after day 1.

The pay period math also has a fault. `getPayPeriodInterval` in `utils/date.ts` (used by `hooks/useBillFilters.ts` for the Last, Current and Next Pay Period filters) applies the offset to the saved anchor date, not to today. So for weekly, bi-weekly and monthly periods "Current Pay Period" is always the period that starts on the saved Start Date, and it only moves when the user re-saves that date. For semi-monthly, the second period ends on the last day of the month, which leaves the days before the first pay day uncovered (with days 15 and 30, the 1st to the 14th belong to no period).

Constraints: stored occurrence values are capitalized strings that existing bills and `utils/AGENTS.md` depend on, and pay period values are lowercase strings kept in preferences. Dates are naive local dates in MM-DD-YYYY. Bill status is derived in `utils/billStatus.ts` and must not be re-derived in screens (spec 0003).

## Options considered

### Option 1: Grouped picker with hints, tighter day rules, live summary, and corrected pay period math

Keep the single picker and the 9 stored values. Add groups and hints, make the day picker enforce counts, add a summary line, explain the pay period options, and fix the interval math so the current period is real.

**Pros**:
- Smallest change that answers the confusion, with no new screens and no data change.
- Fixes the math the new "current pay period" line depends on.
- Every existing bill keeps working.

**Cons**:
- The picker is still a list of 9, only easier to read.
- Changing the interval math changes what the period filters show for people who never re-saved their start date.

### Option 2: Two step picker (how often, then the variant)

First choose Once, Weekly, Monthly, Yearly or Installments, then a second choice for the variant.

**Pros**:
- Never more than 5 or 6 choices at once.

**Cons**:
- Two taps and two modals for every bill, and a new state to keep in the form hook.
- The variants (every other week, twice a month) are the part people find hard, and they would still be hidden behind a second step.

### Option 3: Keep the flat list, add helper text under the field

Add one static line of help text below the Occurrence field.

**Pros**:
- Cheapest.

**Cons**:
- The confusing names stay in the list, and one static line cannot explain 9 types.
- Does nothing for the day picker or for pay period.

## Rationale

The confusion lives in wording and in an unclear day picker, not in the number of types, and the stored types are load bearing: bills, the status helper and the projection code in `utils/date.ts` all read them. Grouping and hints change only what the user sees. The two step picker (Option 2) would add taps for the common case and still hide the hard variants. The static help text (Option 3) cannot carry nine explanations.

The pay period math fix is in scope because the new "current pay period" line would otherwise show a stale period, and because the filters already mislead people today. It is one function with clear rules, and AC-8 and AC-9 make it checkable.

**RECOMMEND items settled here** (pick, why, runner up):
- **Where the hint text lives**: one `OCCURRENCE_INFO` table in `utils/billForm.ts` (group, hint, day rule) so the picker, the day picker and the summary share it. Runner up: separate maps per component, rejected because the rules would drift apart.
- **Picker component**: extend `PickerModal` with optional `groups` and per option `hint` props, instead of a new modal, so the category picker keeps working unchanged. Runner up: a new `OccurrencePickerModal`.
- **Summary wording**: built by a pure `describeRecurrence(occurrence, dueDays, nextDue)` in `utils/billForm.ts`, so it can be checked without the UI.
- **Pay period guidance text**: a `PAY_PERIOD_OPTIONS` table in `utils/date.ts` (value, label, description) used by the settings menu, to keep lowercase values in one place.
- **Day 2 equal to day 1 for semi-monthly**: treated as invalid, same error as an earlier day 2.
- **No recalculation of existing bills**: bill due dates do not depend on the pay period, only the filter windows do, so the old "no recalc on change" note in `utils/AGENTS.md` does not block this work.

