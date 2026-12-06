# Verify: One Time bill due date · spec 0006 · updated 2026-12-04
_Steps derived from spec 0006 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._
## UI / manual
- [ ] Add bill, Occurrence One Time → a "Due Date" field shows today as MM-DD-YYYY, no Due Day grid; tap it and see a full month/day/year picker → AC-1
- [ ] Pick a date next March, save, reopen the bill → same date in the field and picker (new bill saved with `due_days` empty in the DB) → AC-2, AC-5
- [ ] Pick a date last month, save → no error or warning, bill listed as Overdue → AC-3
- [ ] Change the date → the line "Due once on MM-DD-YYYY." updates at once and a screen reader announces it → AC-4
- [ ] Open a saved One Time bill with `due_days` `[15]`, save without touching the date → date unchanged, no recurrence warning → AC-6
- [ ] On web, pick a date with the browser input → date set; clear the input → previous date stays; pick the 1st and the 31st → no day shift → AC-7
- [ ] On web, open the installment start date picker → it works → AC-7
- [ ] Switch One Time to Every Month and back → the date stays while on One Time; days are cleared on the recurring type → AC-8
- [ ] Open each of the other eight occurrence types → day picker, summary line and next due date behave as before → AC-9
- [ ] Value sourcing: vary the device time zone and pick the last day of a month → saved date equals the picked date → AC-2, AC-7
## Commands
- [x] `npx tsc --noEmit` → no errors (run during build) → AC-2
## Acceptance-criteria coverage
- AC-1 … step 1 · AC-2 … steps 2, 10 · AC-3 … step 3 · AC-4 … step 4 · AC-5 … step 2 · AC-6 … step 5 · AC-7 … steps 6, 7, 10 · AC-8 … step 8 · AC-9 … step 9
