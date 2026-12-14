# Verify: One Time bill due date · spec 0006 · updated 2026-12-06
_Steps derived from spec 0006 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._
## UI / manual
- [x] Add bill, Occurrence One Time → a "Due Date" field shows today as MM-DD-YYYY, no Due Day grid; tap it and see a full month/day/year picker → AC-1
- [x] Pick a date next March, save, reopen the bill → same date in the field and picker (new bill saved with `due_days` empty in the DB) → AC-2, AC-5
- [x] Pick a date last month, save → no error or warning, bill listed as Overdue → AC-3
- [x] Change the date → the line "Due once on MM-DD-YYYY." updates at once and a screen reader announces it → AC-4
- [x] Open a saved One Time bill with `due_days` `[15]`, save without touching the date → date unchanged, no recurrence warning → AC-6
- [x] On web, pick a date with the browser input → date set; clear the input → previous date stays; pick the 1st and the 31st → no day shift → AC-7
- [x] On web, open the installment start date picker → it works → AC-7
- [x] Switch One Time to Every Month and back → the date stays while on One Time; days are cleared on the recurring type → AC-8
- [x] Open each of the other eight occurrence types → day picker, summary line and next due date behave as before → AC-9
- [x] Value sourcing: vary the device time zone and pick the last day of a month → saved date equals the picked date → AC-2, AC-7
- [x] On web, type a full year with the keyboard (for example 01312027, then 11152026) → the field keeps the whole year, never 0002 or 0027 → AC-7 (web 2026-12-05, real keystrokes, 1st and 31st also checked)
- [x] A year outside 1900 to 2100 is not accepted → AC-2, AC-7 (2026-12-05: the web input ignores it, and `validateDueDate` returned the error "Due date year must be between 1900 and 2100" for 1899, 2101 and year 27, and accepted 1900, 2100 and 2027)
- [x] On an Android phone, the picker stops at 1 Jan 1900 and 31 Dec 2100 → AC-7 (2026-12-06, emulator API 36, see the Android run below)
- [x] On an iPhone, the picker stops at 1 Jan 1900 and 31 Dec 2100 → AC-7 (2026-12-13, iPhone 17 simulator iOS 26.2, see the iPhone run below)
## Commands
- [x] `npx tsc --noEmit` → no errors (run during build, run again 2026-12-05) → AC-2
- [x] `npx eslint` on `DatePickerModal.tsx`, `utils/date.ts`, `utils/validation.ts` → no errors (2026-12-05; the repo wide `npm run lint` has one older error in `WelcomeScreen.tsx`, not part of this spec)
## Re-run 2026-12-05 (web, after the year window change)
- New One Time bill saved with a past date (11-15-2026) → no error or warning, DB `due_date` 2026-11-15, `due_days` `[]`, Home overdue count went from 3 to 4 and back to 3 after the test bill was deleted → AC-2, AC-3, AC-5
- Summary line updated to "Due once on 11-15-2026." as the date was typed → AC-4
- Reopened the saved bill → same date in the field → AC-2
- Switched to Every Month (Due Day showed "Select days", Next Due Date kept 11-15-2026), then back to One Time (date kept) → AC-8
- Throwaway bills were removed with the in app Delete bill button, and the database shows no `ZZ_VERIFY` rows or transactions left
## Android run 2026-12-06 (emulator API 36, dev build on SDK 57, `main` after #13 and #14)
- Add Bill, One Time → Due Date shows 12-06-2026 and "Due once on 12-06-2026."; tapping it opens the native calendar on Sun, Dec 6 → AC-1
- Year list starts at 1900 and ends at 2100 → AC-7
- January 1900 has no previous-month arrow; December 2100 has no next-month arrow, and 31 is the last day shown → AC-7
- Picked 1 Jan 1900 and 31 Dec 2100 → the field showed 01-01-1900 and 12-31-2100, and the summary line followed → AC-4, AC-7
- Left the form without saving, so no test bill was created; the home screen kept its 3 overdue bills ($1100.01)
- Not covered here: the iPhone picker, and saving a bill from the phone
## iPhone run 2026-12-13 (iPhone 17 simulator, iOS 26.2, dev build com.billi.app, `feat/0011` branch on top of `main`)
- Add Bill, One Time → Due Date shows 12-13-2026 and "Due once on 12-13-2026."; tapping it opens the iOS wheel picker (month, day, year) → AC-1
- Scrolled the year wheel up, then kept flicking: the field stopped at 12-31-2100 and the years after it (2101 and later) show dimmed → AC-7
- Scrolled the year wheel down: the field stopped at 01-01-1900 and 1899 and earlier show dimmed; the summary line followed both times → AC-4, AC-7
- Left the form without saving, so no bill was created (database check: no bill dated 1900-01-01 or 2100-12-31)
- Not covered here: saving a bill from either phone (the Android run did not either; the save was checked on web)
## Acceptance-criteria coverage
- AC-1 … step 1 · AC-2 … steps 2, 10 · AC-3 … step 3 · AC-4 … step 4 · AC-5 … step 2 · AC-6 … step 5 · AC-7 … steps 6, 7, 10, 11, 12, 13, 14 · AC-8 … step 8 · AC-9 … step 9
