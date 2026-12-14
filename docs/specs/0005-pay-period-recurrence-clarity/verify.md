# Verify: Pay period recurrence clarity · spec 0005 · updated 2026-12-04
_Steps derived from spec 0005 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._
## UI / manual
- [x] Add Bill → tap Occurrence → expect 5 groups in order (Once, Weekly, Monthly, Yearly, Payment plan), each row with a hint line, selected row shows a check → AC-1
- [x] Pick Every Other Week → open the day picker → expect "Pick 1 weekday"; tap Mon then Fri → only Fri stays selected → AC-2
- [x] Pick Twice a Month → tap 1, 15, 20 → expect 15 and 20 selected (earliest dropped), hint "Pick 2 days"; no "day(s)" text anywhere → AC-2
- [x] Twice a Month with only 1 day → Save → expect the "Pick 2 days" error and no save → AC-2
- [x] Edit a bill saved with 2 days on Every Other Week → Save without touching days → expect days unchanged; then edit days → 1 day rule applies → AC-3 (web 2026-12-14, see the second web run)
- [x] Pick Every Other Week + Friday → expect "Repeats every other week on Friday. Next due <date>."; clear days → expect "Pick the days to see when this repeats." → AC-4
- [x] Twice a Month with 1 and 15 → expect "Repeats on the 1st and 15th of every month. Next due <date>." → AC-4
- [x] Profile → Pay Period Settings → open Occurrence → expect all 4 options with a description each, closed field shows name plus description → AC-5
- [x] Choose Weekly, Bi-Weekly, Monthly → expect label "A pay period start" with the helper text; choose Semi-monthly → expect it hidden → AC-6
- [x] Expect "Your current pay period: <start> to <end>" for each schedule, matching the Bills tab Current Pay Period filter → AC-7, AC-11 (web 2026-12-14, all four schedules)
- [x] Set weekly start 6 months ago → Bills tab: Current contains today, Last ends the day before Current starts, Next starts the day after it ends → AC-8, AC-11 (web: a start 11 months back, Dec 10 to Dec 16; the exact 6 month case is in `utils/payPeriod.test.ts`)
- [x] Set weekly start in the future → Current still contains today → AC-8
- [ ] Semi-monthly 15 and 30 → check Current/Last/Next across a month: no gap, no overlap, 1st to 14th covered → AC-9
- [x] Semi-monthly day 31 with today in April → period boundary uses the 30th → AC-9 (web, device date faked to 04-20 and 04-30)
- [x] Semi-monthly Day 1 = 20, Day 2 = 10 → expect "Second day must be after the first"; leave the field → pair returns to last saved; Day 2 = 20 shows the same error → AC-10 (web 2026-12-14: Day 1 = 20 with Day 2 = 15, and Day 2 = Day 1; see the web run)
- [x] Home and Bills: Last Month, This Month, Next Month labels unchanged → AC-11
- [ ] Screen reader: picker rows read name plus hint, day buttons read selected state, summary line and pay period line read as one item, error is announced → AC-12
- [ ] Largest system text size: new hints and descriptions wrap, nothing clipped; error and selected states also show text or a border, not color only → AC-12
- [x] Open, view and save an existing bill of each of the 9 occurrence types → expect unchanged values; no migration was added → AC-13 (web, see the second web run for the one exception)
## Commands
- [x] `npx tsc --noEmit -p .` → no errors (2026-12-14) → AC-13
- [x] `git status supabase/` → no changes (2026-12-14) → AC-13
## Value sourcing checks
- [ ] Occurrence picker hint and group → from `OCCURRENCE_INFO`; change a hint there and see it in the picker → AC-1
- [ ] Day picker count and hint → from the same table; the 9 types match the spec list → AC-2
- [ ] Summary next due date → equals the form's Next Due Date field (Every Month) → AC-4
- [ ] Pay period option text → from `PAY_PERIOD_OPTIONS`, stored values stay lowercase after choosing each → AC-5, AC-13
- [x] Current pay period line → change the device date forward past a period end, reopen: line moves with no re-save → AC-7, AC-8 (web, faked date)
- [x] Semi-monthly valid pair → rule d1 < d2, d1 = d2 also errors → AC-10 (the math side ignores an invalid pair, locked in `utils/payPeriod.test.ts`; the inline error is still a UI step)
## Automated run 2026-12-14 (Vitest, `utils/payPeriod.test.ts`, 13 tests; full suite 169 passing)
- Weekly and bi-weekly: current period holds today (also on its first and last day), Last and Next are the adjacent periods, a start in the future counts backward → AC-8
- Monthly: periods run start day to the day before the next start day, a start on the 31st clamps short months with no gap → AC-8
- Semi-monthly 15 and 30: d1 to the day before d2, then d2 to the day before d1; April has no gap and 1st to 14th is covered; day 31 uses the 30th in April and the 28th in February; result does not depend on the saved start → AC-9
- Every day across a daylight saving change and a year end: offset 0 contains the day, Last ends the day before Current starts, Next starts the day after it ends → AC-8, AC-11 (filter math only)
- An invalid semi-monthly pair falls back to the start date → AC-10 (guard only)
- Not covered by these tests: every item under UI / manual (pickers, summary line, settings screen, screen reader, text size), which still needs a device or web run

## Web run 2026-12-14 (Expo web on localhost:8081, Chrome, signed in as the dev user)
- Occurrence picker: five groups in the spec order (Once, Weekly, Monthly, Yearly, Payment plan), a hint under every row, a check on the selected row; rows are exposed to assistive tech as "name. hint" → AC-1, AC-12
- Every Other Week: top hint "Pick 1 weekday"; Mon then Fri leaves only Fri, shown with a border and fill; summary "Repeats every other week on Friday. Next due 12-18-2026." (today is Mon 12-14) → AC-2, AC-4
- Twice a Month: top hint "Pick 2 days"; tapping 1, 15, 20 leaves 15 and 20; 1 and 15 gives "Repeats on the 1st and 15th of every month. Next due 12-15-2026."; "day(s)" does not appear on the form → AC-2, AC-4
- Twice a Month with one day: the line goes back to "Pick the days to see when this repeats."; Add Bill shows the toast "Pick 2 days for Twice a Month" and no bill is created → AC-2, AC-4
- Category picker still opens as a flat list → AC-1
- Pay Period settings: menu shows all four options with a description each and "(selected)" in text on the current one; the closed field reads "<name>. <description>" → AC-5
- Weekly, Bi-Weekly, Monthly show "A pay period start" with the helper; Semi-monthly hides it → AC-6
- Current period lines: Weekly 12-10 to 12-16, Bi-Weekly 12-03 to 12-16, Monthly 12-01 to 12-31, Semi-monthly (1 and 15) 12-01 to 12-14; all contain today → AC-7, AC-8, AC-9
- Home filters match the settings line and sit side by side with no gap: Weekly Last 12-03 to 12-09, Current 12-10 to 12-16, Next 12-17 to 12-23; Semi-monthly Last 11-15 to 11-30, Current 12-01 to 12-14, Next 12-15 to 12-31 → AC-11
- Semi-monthly error: Day 1 = 20 with Day 2 = 15 and Day 1 = Day 2 both show "Second day must be after the first" with red borders and the text; leaving the field returns the pair to the last valid pair (2 and 15 here, because typing "2" on the way to "20" had already saved a valid pair) → AC-10
- Settings were put back as found: Semi-monthly, days 1 and 15. A throwaway bill form (ZZ_VERIFY) was never saved
- **Finding (AC-12)**: when the semi-monthly pair is valid, the error text was still in the page at opacity 0 inside an `aria-live="polite"` region with no `aria-hidden`, so a screen reader could read "Second day must be after the first" when nothing was wrong. Fixed in the second web run
- Not covered by the web run: bi-weekly and monthly lines on Home and Bills, weekly start in the future, semi-monthly day 31 in April, device date change, legacy bill with extra days (AC-3), the 9 type regression on saved bills (AC-13), real screen reader, largest text size, Last Month, This Month and Next Month labels

## Second web run 2026-12-14 (same setup, plus SQL changes to the dev user's own profile and ten throwaway `ZZ_VERIFY` bills, all put back or deleted)
- **AC-12 fix**: `PayPeriodSettings.tsx` now keeps the live region mounted but fills it only while the pair is wrong. With a valid pair the region is empty (28px kept so the layout does not jump); with Day 1 = 20 and Day 2 = 15 it holds "Second day must be after the first" at full opacity
- Bi-Weekly on Home: Last 11-19 to 12-02, Current 12-03 to 12-16, Next 12-17 to 12-30, same as the settings line → AC-8, AC-11
- Monthly on Home: chips read Last Month, This Month, Next Month. With a start on the 10th they show 11-10 to 12-09, 12-10 to 01-09, 01-10 to 02-09, and the settings line says 12-10 to 01-09; with a start on the 1st they are the calendar months → AC-7, AC-8, AC-11
- Weekly with a start in the future (03-03-2027): Last 12-02 to 12-08, Current 12-09 to 12-15, Next 12-16 to 12-22 → AC-8, AC-11
- Semi-monthly 15 and 31, real date 12-14: Last 11-15 to 11-29, Current 11-30 to 12-14, Next 12-15 to 12-30 (the 31st becomes the 30th) → AC-9
- Semi-monthly 15 and 31, device date faked in the page (`Date` replaced, screens opened fresh): on 04-20 the line reads 04-15 to 04-29, on 04-30 it reads 04-30 to 05-14, with no re-save → AC-7, AC-8, AC-9
- Legacy Every Other Week bill with days Mon and Fri: opens showing "Mon, Fri" and "Repeats every other week on Monday and Friday. Next due 12-18-2026."; Update Bill with no change leaves `due_days` at `{1,5}`; opening the day picker shows "Pick 1 weekday" with both still selected, and tapping Tue leaves only Tue (not saved) → AC-3
- All nine occurrence types opened, showed the right fields and summary, and saved: Every Week, Every Other Week, Twice a Week, Every Month, Twice a Month, Every Quarter (First month field, "Repeats on the 20th in January, April, July, and October. Next due 01-20-2027."), Every Year (Due month field, "Repeats on the 20th of March once a year. Next due 03-20-2027."), One Time ("Due once on 02-11-2027."), Installments. After saving, `occurrence`, `due_days` and `due_date` were identical to what was seeded for every row → AC-13
- Two things changed on save that this spec did not cause: `notes` goes from null to an empty string (the app has always done this), and Installments recalculated `total_installments` from 6 to 7 because `Math.ceil(6.78 / 1.13)` is `ceil(6.000000000000001)` (`hooks/useBillForm.ts:164`). A copied installment bill with no Total Installment Amount is also blocked by the existing "Total amount and per-installment amount are required" check
- Text size (approximation only): page zoom at 200% on the occurrence picker and on Pay Period Settings, no text clipped or overflowing, hints wrap onto more lines. This is not the system text size
- Not covered: a real screen reader (VoiceOver or TalkBack), the real system text size on a phone, a weekly start exactly 6 months back and semi-monthly 15 and 30 across a whole month on screen (both are unit tested), the next due date compared with the Next Due Date field on Every Month

## Acceptance 2026-12-14
Spec 0005 was marked Accepted on the strength of the automated tests and the two web runs above. These steps were not run and stay open:
- A real screen reader (VoiceOver or TalkBack) and the real system text size on a phone → AC-12 (the web checks read the accessibility tree and used 200% page zoom instead)
- Semi-monthly 15 and 30 across a whole month on screen → AC-9 (covered by `utils/payPeriod.test.ts`)
- The three value sourcing checks for `OCCURRENCE_INFO` (picker hint, day picker count) and the Next Due Date comparison → AC-1, AC-2, AC-4 (the hints and counts were seen working on the form)
- Stored pay period values staying lowercase after choosing each option → AC-5, AC-13 (a value read back is normalized by `toPayPeriodValue`)

## Acceptance-criteria coverage
- AC-1 … picker steps · AC-2 … day picker and save steps · AC-3 … legacy bill step · AC-4 … summary steps · AC-5 … options step · AC-6 … label step · AC-7 … current line steps · AC-8 … weekly steps · AC-9 … semi-monthly steps · AC-10 … invalid pair steps · AC-11 … Bills and Home steps · AC-12 … screen reader and text size steps · AC-13 … regression and commands
