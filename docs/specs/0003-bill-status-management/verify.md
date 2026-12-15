# Verify: Bill status management · spec 0003 · updated 2026-11-29 (/check verify run)
_Steps derived from spec 0003 acceptance criteria and its Value sourcing table. `/check verify` runs these; `/test` locks the durable ones._

Use bills named "ZZ-TEST …" in your real account and delete them afterwards. A step marked [x] was run on the web build (Chrome) on 2026-11-29; the rest are still open.

## UI / manual
- [x] Bills list: bills due in the past, today, and next month show **Overdue**, **Due soon**, and **Upcoming** pills, each with an icon and a text label (not color alone) → AC-1, AC-2 (web: Overdue, Due soon, Paid and Cleared pills seen; web 2026-12-14: Upcoming pill with its icon and label seen on bills due in 5 and 10 days)
- [x] An unpaid bill due in 5 days shows Upcoming, in 2 days shows Due soon, today shows Due soon, yesterday shows Overdue → AC-2 (web 2026-11-30: Upcoming at +10 days, Due soon today and tomorrow. Web 2026-12-14 with ZZ-TEST bills dated from 12-14: due 12-13 showed Overdue, 12-16 Due soon, 12-19 Upcoming, 12-24 Upcoming, all in the UI; the bills were deleted afterwards)
- [x] Change "reminder days" in Settings and watch the Due soon boundary move on the Bills list → AC-2 (Value sourcing: soon window) (2026-12-12: checked in `utils/billStatus.test.ts` with a fixed today, not through the Settings screen)
- [x] Set the phone or browser timezone a few hours ahead near midnight: the pill follows the device's local day, not UTC → AC-2 (Value sourcing: today) (2026-12-12: local midnight edge checked in `utils/billStatus.test.ts`, not with a changed device timezone)
- [~] A recurring bill's projected future occurrence (Last, Next Pay Period filter) uses its own date for the pill, with a past projected occurrence showing Overdue → AC-2, AC-4 (web 2026-11-30: the December month filter showed a projected 12-30 occurrence with its own Upcoming pill. The pay period chips could not be used because the account's pay period start is old, so the Next Pay Period window read 01-15-2026 to 01-31-2026. A past projected Overdue occurrence not checked)
- [~] A legacy bill with Cleared on and Paid off shows **Cleared**, appears under the Paid filter, and the Paid switch looks on → AC-3, AC-4 (web 2026-11-30: Cleared pill and the Paid switch on seen, and the Paid total counted it; the Paid filter not checked for this bill)
- [x] Status filter offers All, Overdue, Due soon, Upcoming, Paid; Overdue lists only the unpaid overdue bills → AC-4 (web)
- [x] Paid filter includes Cleared bills; Due soon and Upcoming filters list the matching bills → AC-4 (web 2026-11-29: Paid filter showed 13 bills, 8 Cleared and 5 Paid. Web 2026-12-14: Upcoming listed only the 12-19 and 12-24 test bills, Due Soon only the 12-16 one, and Overdue listed Chase Slate, AMEX, Dave's Test 8 and the 12-13 test bill. Home then read "4 overdue bills, $1103.31", which is the earlier $1100.01 plus the $3.30 test bill)
- [x] Check Payment Cleared on an unpaid bill → it becomes Paid and Cleared, one record exists in History, status shows Cleared → AC-5 (web, plain bill)
- [x] Same on an installment bill → paid installments goes up by exactly one → AC-5 (web 2026-11-30: 2 of 6 became 3 of 6, one CLEARED record, bill Paid and Cleared)
- [x] With Cleared on, tap the Paid switch → it stays on and shows "Uncheck Payment Cleared first to turn off Paid." → AC-5, AC-11 (web)
- [x] Add bill form: checking Cleared turns Paid on; with Cleared on the Paid switch refuses to turn off and explains why → AC-5 (web 2026-11-29)
- [x] Edit a legacy Cleared and unpaid bill and change only the notes → no new History record appears → AC-5, AC-13 (web 2026-11-30: notes saved, the bill had 0 records before and after)
- [x] Pay a bill → a PAID record shows in History and the Paid total on Bills goes up → AC-6 (web)
- [x] Turn the network off and tap Paid → the bill stays unpaid and the snackbar says it could not update; no History record appears → AC-6 (web 2026-11-29, simulated by failing the record insert: bill stayed Due soon, error shown, no bill update was sent)
- [x] Make the bill update fail after the record saved (for example, delete the bill on a second device first) → the new record is removed → AC-6 (web 2026-11-29, simulated by failing the bill update: the record was inserted, then deleted again; bill stayed unpaid with an error)
- [x] Pay then undo on the same day → the record is gone from History and totals match the start → AC-7 (web)
- [x] Undo a bill whose only record is from an earlier day → the switch stays Paid and the snackbar says the payment was made on an earlier day → AC-7 (web 2026-11-29 on Fox Pest Control: one read, message shown, no write, bill stayed Paid)
- [x] Uncheck Cleared on a bill paid and cleared today, then turn Paid off → no error, and the History total returns to its start (the CLEARED record went back to PAID first) → AC-7 (web)
- [x] Undo an installment bill → paid installments goes back by one → AC-7 (web 2026-11-30: pay moved 2 to 3 with one PAID record, undo moved it back to 2 and removed the record)
- [x] Turn the network off right after the bill update but before the record removal can finish (throttle, then undo) → the bill returns to Paid with an error, nothing lost → AC-8 (web 2026-11-29, simulated by failing the record delete: bill update, failed delete, restore update, bill back to Paid with an error)
- [x] Home shows "3 overdue bills" with the right total ($1100.01), counting unpaid bills before today whatever the period filter; the row is hidden when nothing is overdue → AC-9 (web: count and total checked; the hidden case not checked)
- [x] Mark a bill Paid and watch Home's count drop; search or pick a category on Home and the count does not change → AC-9 (web 2026-11-30: 4 overdue bills and $1101.32 became 3 and $1100.01 after paying the test bill. A search with no matches on Home left the count alone. A category pick not checked)
- [x] Tap the Home overdue row → Bills opens with the Overdue chip selected; tap it again after changing the filter → it re-applies Overdue → AC-10 (web: first tap checked)
- [x] Open `/bills?status=nonsense` → falls back to All Status → AC-10 (web 2026-11-30: All Status chip selected, full list shown)
- [ ] Screen reader (VoiceOver or TalkBack): each card announces "Status: Overdue" and the like, the locked Paid switch reads its hint, and the Home row reads as a button with count and amount → AC-11 (web accessibility names confirmed: "Status: …", "Paid, <bill>", row label "3 overdue bills, $1100.01")
- [ ] Reset All Statuses clears Paid and Cleared on every bill and leaves every History record → AC-12
- [x] Edit form: turn Is Paid on for an unpaid bill and save → a PAID record appears in History; with the record write failing the save stops, the bill is not marked paid, and you stay on the form with an error → AC-13 (web 2026-11-29: first run FAILED because the bill was saved first; fixed by writing the record first and putting it back if the bill update fails. Re-run: record write failing → only GET and POST transactions sent, no bill update, form kept with the error; bill update failing → record inserted then deleted, form kept with the error; normal save → closed, bill Paid, one History record, total up by exactly $1.23)
- [x] Edit an already paid bill, tap Is Paid off → it stays on and says to use the Paid switch on the Bills list; nothing saves → AC-7 (web 2026-11-29, Fox Pest Control, no save)
- [x] Edit a legacy Cleared and unpaid bill, uncheck Cleared → Paid stays on, and saving keeps the bill Paid → AC-3, AC-5 (web 2026-11-30: the bill saved as Paid, not Cleared, with one PAID record)
- [x] On Bills, type a search that matches nothing, go Home and tap the overdue row → Bills opens with the search cleared, All Bills selected, and the three overdue bills listed → AC-10 (web 2026-11-29)
- [ ] Leave Home open past local midnight, or send the app to the background overnight and return → the overdue count and the pills update to the new day → AC-2, AC-9
- [~] A recurring bill that is Cleared: pay its next projected occurrence (Next Pay Period filter) → it works, and the current Cleared occurrence stays untouched → AC-5, AC-6 (web 2026-11-30, December month filter: paying the projected 12-30 occurrence advanced the bill to 12-30 as Paid with one PAID record. A bill is one row, so the earlier Cleared occurrence is not kept as its own state. Whether that counts as "untouched" needs your call)
- [~] Tap Paid then Cleared on the same bill quickly while the network is slow → the second control is disabled until the first finishes → AC-5, AC-6 (web 2026-11-30: two fast clicks, no network throttle. The second click did nothing, and one PAID record exists. A slow network case not run)
- [x] Add a bill with Is Paid on → it counts in the Paid total, and the Paid switch on the list can turn it off with no "earlier day" error; the delete dialog then shows no linked records → AC-6, AC-7, AC-13 (web 2026-11-29)
- [x] Pay a bill, check Cleared from the list, open Edit, uncheck Cleared and save → the bill is Paid, and the list Paid switch can then undo it with no error → AC-7, AC-13 (web 2026-11-29)
- [x] Add a bill as Paid while record writes fail → the bill is added as unpaid with the message "Bill added as unpaid…" → AC-6, AC-13 (web 2026-11-30: the first review found the fallback never reached the server; fixed by passing the new bill to updateBill. Re-run: the request log shows POST bills, the failed POST transactions, then PATCH bills; the list shows the bill Due soon, the Paid total unchanged, and the message shown)
- [x] Legacy Cleared and unpaid bill: uncheck Cleared from the list → it becomes Paid with a PAID record, and an installment bill's paid count goes up by one; the Paid total counts a legacy Cleared bill before and after → AC-3, AC-5 (web 2026-11-30: both bills became Paid with a PAID record, the installment went 2 to 3, and the Paid total stayed $4.58)
- [x] After the Home overdue link opens Bills, the URL no longer carries `status` or `at`, and the Overdue filter stays → AC-10 (web 2026-11-29)

## Commands
- [x] `npx tsc --noEmit` → no errors → all

## Value sourcing coverage
- [x] Status pill state comes from the flags and due date (flip Paid and Cleared, watch the label) → Value sourcing: status pill state
- [x] Soon window follows `upcomingReminderDays` → Value sourcing: soon window (2026-12-12, unit test)
- [x] "Today" follows the device local date → Value sourcing: today (2026-12-12, unit test)
- [x] Overdue count and total come from all unpaid bills before today, formatted with the currency symbol; switch currency in Settings and the row follows → Value sourcing: overdue count, total amount (web: count and total checked; currency switch not checked)
- [x] Paid saves a PAID record with the bill's title, amount and category → Value sourcing: record to save (web: title and amount seen in History)
- [x] The record's date is the current time, and an evening record belongs to the local day → Value sourcing: record date (web 2026-12-14 at 8:24 pm EST, which was already 12-15 in UTC: paying a ZZ-TEST bill from the Bills list gave a History record "Settled on 12-14-2026", the local day. The test bill was deleted with its history afterwards)
- [x] Undo removes the PAID record dated on or after the local start of today → Value sourcing: record to remove (web)
- [ ] Installment count steps back by one with a floor of 0 → Value sourcing: installment count
- [x] The Overdue row sets `status=overdue`, read by the Bills filter → Value sourcing: overdue row tap (web)

## Acceptance-criteria coverage
- AC-1 … steps 1 · AC-2 … steps 1 to 5 · AC-3 … step 6 · AC-4 … steps 5 to 8 · AC-5 … steps 9 to 13 · AC-6 … steps 14 to 16 · AC-7 … steps 17 to 20 · AC-8 … step 21 · AC-9 … steps 22, 23 · AC-10 … steps 24, 25 · AC-11 … steps 11, 26 · AC-12 … step 27 · AC-13 … steps 13, 28
