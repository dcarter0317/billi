# Verify: Bill reminders · spec 0012 · updated 2026-12-14
_Steps derived from spec 0012 acceptance criteria and its Value sourcing table. `/check verify` runs these; `/test` locks the durable ones._

Reminders only exist on iOS and Android, so most steps need a real phone or a simulator. Web schedules nothing. Use bills named "ZZ-TEST …" in your real account and delete them afterwards. Spec 0013 is built, so a monthly bill saved with the flag off now gets next month's reminder.

## UI / manual
- [~] Tap a reminder with the app closed → that bill's edit screen opens → AC-6, AC-9 (iOS simulator, iPhone 17, iOS 26.5, dev build, 2026-12-16: with the app in the background, a real scheduled local reminder and a simulated push (`xcrun simctl push`, data under `body`) each opened Edit Bill for the right bill when tapped. The app was in the background, not closed, so the cold start case is not checked. Two earlier taps on pushes with the data at the top level only brought the app forward on Home, which fits expo-notifications reading push data from `body`)
- [ ] Delete the bill first, then tap its reminder → the Bills tab opens with "That bill no longer exists." → AC-6
- [ ] Press "Mark paid" on a reminder → the app opens, the bill shows Paid, History has one record, and "<title> marked paid" appears → AC-7 (iOS simulator 2026-12-16: NOT verified. The app reported the `bill-reminder` category with the `mark-paid:Mark paid` action registered with iOS, but every press in the simulator opened Edit Bill instead and the bill stayed unpaid with no History record. It could not be established whether the button was pressed or the notification body. Needs a real device or a simulator run with the expanded notification confirmed on screen first)
- [ ] Press "Mark paid" on a reminder for a bill already Paid or Cleared → "<title> is already marked paid", nothing changes → AC-8
- [ ] Pay a bill for Dec 20, pay the next occurrence so it moves to Jan 20, then press "Mark paid" on the Dec 20 reminder still in the tray → "This reminder is out of date. Open the Bills tab to see <title>.", no new History record → AC-8
- [ ] Edit an unpaid bill's due date to a later day, then press "Mark paid" on the old reminder → the out of date message, not "already marked paid" → AC-8
- [ ] With the current day paid, change a weekly bill to repeat monthly (or move a One Time bill's date earlier), then press "Mark paid" on an old later day reminder → the out of date message → AC-8
- [ ] With this month's occurrence unpaid, press "Mark paid" on next month's reminder → "<title> has an earlier due date that is not paid yet. Open the Bills tab to pay it first.", nothing changes → AC-8
- [ ] A weekly bill is Paid for Dec 6 and Dec 13 was never paid: press "Mark paid" on the Dec 20 reminder → the earlier due date message; the Dec 13 reminder pays normally → AC-8
- [ ] Delete a bill, then press "Mark paid" on its delivered reminder → the Bills tab opens with "That bill no longer exists.", no "marked paid" message → AC-7, AC-8
- [ ] Go offline and press "Mark paid" → "Could not save the payment for <title>. Try again from the Bills tab.", the bill is not Paid → AC-8
- [ ] After handling a tap or button press, close and reopen the app → nothing is handled again → AC-9
- [ ] Tap a reminder while the lock screen or the welcome screen is showing → it is handled once you are past them and the bills have loaded → AC-9
- [ ] Schedule, leave the app in the background past midnight, bring it back → the 60 reminder window has moved forward; coming back on the same day does not rebuild → AC-5
- [ ] With reminders scheduled, go offline, force close and reopen signed in; after more than a second the reminders are still there. Reconnect and reopen: once the bills load they are rebuilt → AC-4, AC-5
- [ ] With Notifications off, an offline launch still leaves nothing scheduled → AC-4
- [ ] Switch Notifications off, then deny the system permission: nothing is scheduled in both cases. Switching on asks for permission and explains in Settings if denied → AC-4
- [ ] On web, nothing is scheduled and nothing is asked; the app loads with no console errors → AC-4
- [ ] Delete a bill that has a reminder due today → no notification fires for it; a failed delete keeps its reminders → AC-10
- [ ] A monthly bill saved with the flag off (as loaded from Supabase) gets a reminder for next month → AC-1 (spec 0013 AC-6)
- [ ] Real device: a reminder fires at 9:00 on an iPhone and on an Android phone, with the "Mark paid" button visible → AC-1, AC-7

## Commands
- [x] `npm test` → all tests pass, including `utils/reminders.test.ts` (18 tests: 9:00 time, early offset, settled and finished skipped, cap of 60, bill id and date in each reminder, and every `decideMarkPaid` outcome) → AC-1, AC-2, AC-3, AC-6, AC-8 (2026-12-14: 211 passed)
- [x] `npx tsc --noEmit` and `npm run lint` → clean → AC-6, AC-7, AC-8 (2026-12-14)

## Docs
- [x] `services/AGENTS.md` describes the data, category, day change refresh, load gate and tap handling; the PRD row says reminders are local and overdue bills get no reminder; the scope item is named "Bill reminders" → AC-11 (2026-12-14)

## Acceptance-criteria coverage
- AC-1 … device firing, flag off monthly bill, unit tests · AC-2 … unit tests · AC-3 … unit tests · AC-4 … off, denied, web, offline launch steps · AC-5 … new day and offline launch steps · AC-6 … tap and missing bill steps · AC-7 … Mark paid, deleted bill and device steps · AC-8 … the Mark paid outcome steps and unit tests · AC-9 … once only and lock screen steps · AC-10 … delete regression step · AC-11 … docs step
