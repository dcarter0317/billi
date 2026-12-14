# Verify: Pay period recurrence clarity · spec 0005 · updated 2026-12-04
_Steps derived from spec 0005 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._
## UI / manual
- [ ] Add Bill → tap Occurrence → expect 5 groups in order (Once, Weekly, Monthly, Yearly, Payment plan), each row with a hint line, selected row shows a check → AC-1
- [ ] Pick Every Other Week → open the day picker → expect "Pick 1 weekday"; tap Mon then Fri → only Fri stays selected → AC-2
- [ ] Pick Twice a Month → tap 1, 15, 20 → expect 15 and 20 selected (earliest dropped), hint "Pick 2 days"; no "day(s)" text anywhere → AC-2
- [ ] Twice a Month with only 1 day → Save → expect the "Pick 2 days" error and no save → AC-2
- [ ] Edit a bill saved with 2 days on Every Other Week → Save without touching days → expect days unchanged; then edit days → 1 day rule applies → AC-3
- [ ] Pick Every Other Week + Friday → expect "Repeats every other week on Friday. Next due <date>."; clear days → expect "Pick the days to see when this repeats." → AC-4
- [ ] Twice a Month with 1 and 15 → expect "Repeats on the 1st and 15th of every month. Next due <date>." → AC-4
- [ ] Profile → Pay Period Settings → open Occurrence → expect all 4 options with a description each, closed field shows name plus description → AC-5
- [ ] Choose Weekly, Bi-Weekly, Monthly → expect label "A pay period start" with the helper text; choose Semi-monthly → expect it hidden → AC-6
- [ ] Expect "Your current pay period: <start> to <end>" for each schedule, matching the Bills tab Current Pay Period filter → AC-7, AC-11
- [ ] Set weekly start 6 months ago → Bills tab: Current contains today, Last ends the day before Current starts, Next starts the day after it ends → AC-8, AC-11
- [ ] Set weekly start in the future → Current still contains today → AC-8
- [ ] Semi-monthly 15 and 30 → check Current/Last/Next across a month: no gap, no overlap, 1st to 14th covered → AC-9
- [ ] Semi-monthly day 31 with today in April → period boundary uses the 30th → AC-9
- [ ] Semi-monthly Day 1 = 20, Day 2 = 10 → expect "Second day must be after the first"; leave the field → pair returns to last saved; Day 2 = 20 shows the same error → AC-10
- [ ] Home and Bills: Last Month, This Month, Next Month labels unchanged → AC-11
- [ ] Screen reader: picker rows read name plus hint, day buttons read selected state, summary line and pay period line read as one item, error is announced → AC-12
- [ ] Largest system text size: new hints and descriptions wrap, nothing clipped; error and selected states also show text or a border, not color only → AC-12
- [ ] Open, view and save an existing bill of each of the 9 occurrence types → expect unchanged values; no migration was added → AC-13
## Commands
- [x] `npx tsc --noEmit -p .` → no errors (2026-12-14) → AC-13
- [x] `git status supabase/` → no changes (2026-12-14) → AC-13
## Value sourcing checks
- [ ] Occurrence picker hint and group → from `OCCURRENCE_INFO`; change a hint there and see it in the picker → AC-1
- [ ] Day picker count and hint → from the same table; the 9 types match the spec list → AC-2
- [ ] Summary next due date → equals the form's Next Due Date field (Every Month) → AC-4
- [ ] Pay period option text → from `PAY_PERIOD_OPTIONS`, stored values stay lowercase after choosing each → AC-5, AC-13
- [ ] Current pay period line → change the device date forward past a period end, reopen: line moves with no re-save → AC-7, AC-8
- [ ] Semi-monthly valid pair → rule d1 < d2, d1 = d2 also errors → AC-10 (the math side ignores an invalid pair, locked in `utils/payPeriod.test.ts`; the inline error is still a UI step)
## Automated run 2026-12-14 (Vitest, `utils/payPeriod.test.ts`, 13 tests; full suite 169 passing)
- Weekly and bi-weekly: current period holds today (also on its first and last day), Last and Next are the adjacent periods, a start in the future counts backward → AC-8
- Monthly: periods run start day to the day before the next start day, a start on the 31st clamps short months with no gap → AC-8
- Semi-monthly 15 and 30: d1 to the day before d2, then d2 to the day before d1; April has no gap and 1st to 14th is covered; day 31 uses the 30th in April and the 28th in February; result does not depend on the saved start → AC-9
- Every day across a daylight saving change and a year end: offset 0 contains the day, Last ends the day before Current starts, Next starts the day after it ends → AC-8, AC-11 (filter math only)
- An invalid semi-monthly pair falls back to the start date → AC-10 (guard only)
- Not covered by these tests: every item under UI / manual (pickers, summary line, settings screen, screen reader, text size), which still needs a device or web run

## Acceptance-criteria coverage
- AC-1 … picker steps · AC-2 … day picker and save steps · AC-3 … legacy bill step · AC-4 … summary steps · AC-5 … options step · AC-6 … label step · AC-7 … current line steps · AC-8 … weekly steps · AC-9 … semi-monthly steps · AC-10 … invalid pair steps · AC-11 … Bills and Home steps · AC-12 … screen reader and text size steps · AC-13 … regression and commands
