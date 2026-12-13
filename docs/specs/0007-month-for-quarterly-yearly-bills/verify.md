# Verify: Month for quarterly and yearly bills · spec 0007 · updated 2026-12-06
_Steps derived from spec 0007 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual
- [x] Add bill, Occurrence Every Year → a "Due month" field shows above "Due Day", listing January to December → AC-1
- [x] Switch to Every Quarter → label reads "First month"; switch to Every Month, Every Week, One Time, Installments → no month field → AC-1, AC-8 (web 2026-12-06: Quarter shows "First month"; Every Month, Every Week, One Time, Installments forms show no month field)
- [x] Open a new Every Year bill and leave the month alone, pick day 15 → month shows the current month and the date matches today's behavior → AC-2 (web 2026-12-06: month stayed December, "Next due 12-15-2026", same as the no month rule)
- [x] Every Year, March, 15th (on 12-06-2026) → summary "Repeats on the 15th of March once a year. Next due 03-15-2027." and the bill saves 03-15-2027 → AC-3, AC-5
- [x] Every Quarter, January, 15th → "Repeats on the 15th in January, April, July, and October. Next due 01-15-2027." → AC-3, AC-5
- [x] Every Year, February, 30th → saves 02-28 with no error → AC-4 (web, local DB 2026-12-06: saved due_date 2027-02-28, due_days {30})
- [x] Before a day is picked the line reads "Pick the days to see when this repeats." → AC-5
- [x] Open a saved Every Year bill, change nothing, Save → no warning, due date unchanged → AC-6
- [x] Edit a saved bill, change the month → date moves, Save shows "Change Due Date?"; Cancel restores month, days and date → AC-7
- [x] Switch Every Month to Every Year and back → field shows then hides, month value kept, days cleared → AC-8
- [x] Save One Time, Every Week, Every Month, Twice a Month and Installments bills → same dates as before → AC-9 (web, local DB 2026-12-06: One Time 2026-12-06 {}, Every Week Wed 2026-12-09 {3}, Every Month 15th 2026-12-15 {15}, Twice a Month 1st+15th 2026-12-15 {1,15}, Installments 6 x 100 start 2026-12-06 end 2027-05-06 balance 600)
- [x] Screen reader on phone and on web reads "Due month, March" and opens the same bottom sheet as Occurrence → AC-10 (web 2026-12-13: accessibility tree showed button "Due month, March", sheet "Select Due Month"; phone 2026-12-13: engineer confirmed it reads "Due month, March")

## Commands
- [x] `npx tsc --noEmit` → no errors → AC-9
- [x] `npm run lint` → no errors → AC-9
- [x] Throwaway check of `calculateNextDueDate` on fixed dates (yearly Mar 15 on 12-06-2026 = 03-15-2027; quarterly Feb 15 on 03-20-2026 = 05-15-2026; Nov start wraps to 02-15-2027; Feb 30 = 02-28 and 02-29 in 2028) → AC-3, AC-4 (passed 2026-12-06)

## Value sourcing
- [x] Month field value on edit comes from the month of the saved due date (open a bill saved in May, field shows May) → AC-6
- [x] Label follows occurrence ("Due month" vs "First month") → AC-1
- [x] Save writes `due_date` from month and day and `due_days` as `[day]` only; no other column changes → AC-9 (web, local DB 2026-12-06: yearly March 15 saved 2027-03-15 with {15}; bills table has no month column)
- [x] Vary today around the day (before, on, after the chosen day this month) and check the saved date moves to the next valid year or cycle month → AC-3 (web with the page clock faked, Every Year December 15th: today 12-10 gives 12-15-2026, today 12-15 gives 12-15-2026, today 12-20 gives 12-15-2027; read from the form date that saves, earlier saves matched it)

## Acceptance-criteria coverage
- AC-1 … steps 1, 2, label · AC-2 … step 3 · AC-3 … steps 4, 5, fixed dates · AC-4 … step 6, fixed dates · AC-5 … steps 4, 5, 7 · AC-6 … steps 8, sourcing · AC-7 … step 9 · AC-8 … steps 2, 10 · AC-9 … steps 11, tsc, lint · AC-10 … step 12
