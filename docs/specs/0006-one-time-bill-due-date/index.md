# 0006. Let a One Time bill pick its real due date

**Date**: 2026-12-04
**Status**: In Progress

## Summary

A One Time bill is due on one specific date, but the form only asks for a day of the month, so you can never choose the month or year. This spec swaps that day grid for a full date picker, shows the exact date back to you in one line, and makes the picker work in the web build too (it shows nothing there today). No database change is needed, and bills you already saved keep their dates.

## Requirements

**User stories**:
- As a user adding a One Time bill, I want to pick its exact due date so that the bill is due when I really owe it, even months from now.
- As a user catching up on a bill I forgot, I want to enter a date that has already passed so that it shows as overdue right away.
- As a user on the web version, I want the date picker to work so that I can add the bill at all.
- As a user with a One Time bill already saved, I want it to open, show and save with the same date so that nothing moves without my say.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):
- **AC-1**: When the occurrence is One Time, the form shows a "Due Date" field in place of the Due Day grid. It shows the date as MM-DD-YYYY, and a new bill starts on today's date. Tapping it opens a full date picker (month, day and year).
- **AC-2**: The date the user picks is exactly the date saved as the bill's due date, including a date in a later year. The form never recomputes it from a day of the month.
- **AC-3**: A date in the past is accepted with no error and no extra warning. The bill then shows as Overdue by the status rule in spec 0003.
- **AC-4**: One summary line under the field reads "Due once on MM-DD-YYYY." and updates as soon as the date changes. It keeps the live region behavior from spec 0005, so a screen reader announces it.
- **AC-5**: A new One Time bill is saved with `due_days` empty. There is no migration and no new stored value.
- **AC-6**: A One Time bill saved before this change opens with its saved due date, shows that date in the field and in the picker, and can be saved without the date changing unless the user picks a new one.
- **AC-7**: On web the picker is the browser's own date input and works. Clearing the input is ignored (the previous date stays). A picked date is read as a local date, so it never lands a day early or late because of the time zone. The installment start date picker also works on web as a result.
- **AC-8**: Switching the occurrence to One Time keeps the date already on the form. Switching from One Time to a recurring type clears the days, and the date follows the existing next due rule once the user picks days.
- **AC-9**: Every other occurrence behaves as before: its day picker, day count rules, summary line and next due date are unchanged.

## Decision

**Chosen option**: Option 1: Full date picker for One Time

One Time bills pick their due date with the existing date picker, which gains a web version using the browser's date input, and the date picked is saved as is.

**Implementation skills**: `expo-router` (`expo/skills`, `.claude/skills/expo-router/`) · `vercel-react-native-skills` (`vercel-labs/agent-skills`, `.claude/skills/vercel-react-native-skills/`) · `typescript-advanced-types` (`wshobson/agents`, `.claude/skills/typescript-advanced-types/`)

## Feature design

**Data model sketch**:
No change. `bills.due_date` (text, MM-DD-YYYY) is the One Time source of truth. `bills.due_days` (`integer[]`, nullable) is saved as `[]` for a new One Time bill and is not read for it. Existing rows are untouched until the user saves an edit.

**State transitions**:
Unchanged. Status stays derived by `utils/billStatus.ts` from the Paid and Cleared flags and the due date.

**API surface**:
No new calls. The existing add and update payload carries `dueDate` and `dueDays`.

**Value sourcing** (every value each action produces, computes, or displays names where it comes from):
| Action | Value produced / displayed | Source |
|---|---|---|
| Open a new One Time bill | Starting date in the field | derived from today's local date (the form's initial `date` state) |
| Open an existing One Time bill | Date in the field and picker | DB column `due_date`, parsed by `parseDate` |
| Pick a date (phone) | New due date | input from the system picker |
| Pick a date (web) | New due date | input from the browser date input, text `YYYY-MM-DD` read as a local date (year, month, day parts, never `new Date(string)`) |
| Summary line | "Due once on MM-DD-YYYY." | derived from the form date through `formatDate` |
| Save | `dueDate` | the form date, formatted by `formatDate` |
| Save | `dueDays` | decided in this spec: `[]` for One Time |
| Overdue state after a past date | Status | derived by `getBillStatus` (spec 0003) |

**Key invariants**:
- The saved due date for a One Time bill is the date the user sees in the field, never recomputed from a day of month.
- A loaded bill keeps its saved date until the user picks a new one (same rule as spec 0005 for the days).
- The picker never produces a date shifted by a time zone.

**Security model**:
Nothing new. Bills are already read and written only for the signed in user through the existing Clerk and Supabase setup. No compliance scope is touched.

**Edge cases and failure handling** (settled here, not left to the build):
- Web input cleared: ignore the change and keep the previous date.
- Web input holds a date outside the range JavaScript can show: ignored the same way (the parse yields an invalid date, which is dropped).
- An invalid `Date` reaching validation: `validateDueDate` returns "Due date is required" (add a check for an invalid date, not only a missing one).
- A One Time bill edited and saved: `due_days` is written as `[]`. The recurrence change warning ignores `due_days` when the occurrence is One Time, so an old `[15]` does not trigger it.
- Leap day and month ends: the date comes straight from the picker, so no clamping is involved.

**Critical test scenarios** (each maps to an acceptance criterion in ## Requirements):
- Happy path: add a One Time bill, pick a date next March, save, reopen, and see the same date, verifies **AC-1**, **AC-2**, **AC-5**
- Past date: pick last month's date, save, and see the bill listed as Overdue, verifies **AC-3**
- Summary: change the date and see the line update, verifies **AC-4**
- Legacy bill: open a saved One Time bill with `due_days` of `[15]`, save without touching the date, the date is unchanged and no recurrence warning appears, verifies **AC-6**
- Web: pick a date in the browser, clear the input (no change), pick the 1st and the 31st (no day shift), verifies **AC-7**
- Occurrence switch: One Time to Every Month and back, verifies **AC-8**
- Regression: the other eight occurrence types still show their day picker and summary, verifies **AC-9**

## Build plan

Order follows the project approach, Tracer Bullet (a thin working path first, then thicken it).

1. [x] Thin thread on phones: in `app/add-bill.tsx` show a "Due Date" field for One Time that opens `DatePickerModal` and sets the form date; in `hooks/useBillForm.ts` stop the days based date effect for One Time and save `dueDays` as `[]`, satisfies **AC-1**, **AC-2**, **AC-5**
2. [x] Summary line: in `utils/billForm.ts`, make `describeRecurrence` read "Due once on MM-DD-YYYY." from the date for One Time (before the "pick the days" check), and remove the One Time branch PR #12 added to `calculateNextDueDate`, satisfies **AC-4**
3. [x] Web: add a web branch to `components/bill-form/DatePickerModal.tsx` using the browser date input inside the existing modal shell, parse as a local date, ignore empty and invalid input, satisfies **AC-7**
4. [x] Existing bills and switching: keep the saved date on load, make the recurrence change check ignore `due_days` for One Time, and carry the date across occurrence switches, satisfies **AC-6**, **AC-8**
5. [x] Validation: make `validateDueDate` reject an invalid `Date`, satisfies **AC-2**
6. Accessibility and docs: field label with value, screen reader read of the summary, update `utils/AGENTS.md` (One Time rule, web picker), tick scope feature 12, then verify in the app on a phone build and on web, including the regression pass on the other occurrence types, satisfies **AC-3**, **AC-9**

## Consequences

**Positive**:
- A One Time bill carries its real date, including far dates and already late bills.
- The date picker works on web, which also fixes the installment start date there.
- One source of truth for the date, no hidden copy to drift.

**Negative / tradeoffs**:
- Web and phones use different pickers, so they look different.
- Saving an edited One Time bill rewrites its `due_days` to empty (nothing reads it, but the stored value does change).
- The browser date input varies a little by browser.

**Neutral**:
- No migration, no new dependency, no new stored value.
- `calculateNextDueDate` loses its One Time branch from PR #12, and spec 0005's hint "Due once, on a single day" stays accurate.

## Follow-up

- [ ] Run the One Time form in the app before building (this spec was written from the code and from a run of the monthly types, not from a run of One Time itself)
- [ ] Feature 13 (month for Every Quarter and Every Year) stays a separate decision and may reuse this date picker
- [ ] Update the scope text for feature 12, which still says the date "comes out as today" (PR #12 changed that)
