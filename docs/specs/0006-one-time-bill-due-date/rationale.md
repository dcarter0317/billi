# 0006. Rationale: One Time bill due date

Decision record for [spec 0006](./index.md).

## Context

The add and edit bill screen treats One Time like a monthly bill. It shows the "Due Day" grid (1 to 31) and works out a date from the chosen day. Before PR #12 the saved date was always today, whatever day you picked. PR #12 changed it to the next time that day comes around, which is better but still wrong in kind: a One Time bill needs a real calendar date, such as March 15 next year, or a date that has already passed because you are logging a bill you forgot. The scope entry for this feature (12) still describes the older "comes out as today" behavior.

What is true in the code today: `calculateNextDueDate` in `utils/billForm.ts` has a One Time branch added by PR #12. `describeRecurrence` says "Due once on the 15th". `validateDueDate` already allows any date, past or future. The `due_days` column is `integer[]` and nullable, and only weekly recurrence in `utils/date.ts` reads it, so One Time does not depend on it. This was read from the code. I have not yet seen the One Time form in the running app, so that check belongs to the build.

A date picker already exists, `DatePickerModal`, used for the installment start date. It wraps `@react-native-community/datetimepicker`, which has no web version: on web it renders nothing and only logs a warning. The project is built for iOS, Android and web, so any new use of that picker needs a web answer, and the installment start date has the same gap today.

## Options considered

### Option 1: Full date picker for One Time

Reuse `DatePickerModal` for One Time so the user picks the exact date. Add a web branch to that component so it also works in the browser.

**Pros**:
- Expresses any real date, past or future, in one control.
- Reuses a component that already exists, and fixes the installment start date on web.
- The date is the single source of truth, so there is no second copy to keep in sync.

**Cons**:
- A new piece to build for web (a browser date input inside the modal).
- Phones and web use different controls, so they look a little different.

### Option 2: Day grid plus a month choice

Keep the day grid and add a month list, with the year implied as the next time that date comes.

**Pros**:
- Looks familiar next to the monthly types.

**Cons**:
- More taps than one date picker.
- Cannot say a date more than a year away or a date in the past year.
- Still needs a rule for the year.

### Option 3: Keep the day only picker

Leave the form as PR #12 left it: next time the chosen day comes around.

**Pros**:
- No work.

**Cons**:
- The user still cannot choose the month or year, and the summary reads "Due once on the 15th" which is vague for a bill due once.

## Rationale

A One Time bill has exactly one date, so the date is the real value and the day of month is only a lossy copy of it. The old grid forced the form to guess a month and year, which is why it first produced today and later the next occurrence. Letting the user pick the date removes the guess. It also makes the "forgot to log it" case work, since `validateDueDate` already allows past dates and spec 0003 already shows such a bill as Overdue.

Option 2 adds taps and still cannot say a far date, and option 3 leaves the original gap. The web branch is needed because the library renders nothing on web. A browser date input needs no new dependency, which matches the project preference for reuse. A cross platform library or a typed text field were weighed and rejected as heavier for one picker (see the design conversation: native input on web was the chosen pick).

Saving `due_days` empty for new One Time bills avoids a second copy of the date that could disagree with it. Nothing reads `due_days` for One Time, so this loses nothing.

