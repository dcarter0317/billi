# 0012. Bill reminders on the device

**Date**: 2026-12-14
**Status**: In Progress

## Summary

Billi reminds you about bills with notifications that your phone schedules for itself. No server sends them. This spec writes down what is already built (a reminder before the due date and one on the due day, at 9:00, for the next 30 days). It also settles four open questions: the schedule now refreshes when the app comes back to the front on a new day, tapping a reminder opens that bill, a "Mark paid" button on the reminder pays it, and the feature stays local, so it is called bill reminders and not push notifications. The time of day stays fixed at 9:00.

## Requirements

**User stories**:
- As a user, I want a reminder before a bill is due and again on the due day so that I do not miss a payment.
- As a user, I want to tap a reminder and land on that bill so that I can act on it.
- As a user, I want to mark a bill paid right from its reminder so that I do not have to hunt for it in the app.
- As a user, I want reminders to stay correct when I pay, edit or delete a bill, or change my settings.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):
- **AC-1** (built): For every bill occurrence that is not settled and falls in the next 30 days, the app schedules a "Bill due today" reminder at 9:00 local time on the due date. When "reminder days" is above 0, it also schedules a "Bill coming up" reminder at 9:00 that many days before. The text reads "<title> · <currency><amount>", with "is due in N day(s)" on the early reminder. Only reminders still in the future are scheduled.
- **AC-2** (built): An occurrence counts as settled when the bill is Paid or Cleared and the occurrence is the bill's current due date, or when it is an Installments bill with every installment paid. Settled occurrences get no reminder.
- **AC-3** (built): At most 60 reminders are scheduled, soonest first, because iOS keeps only 64 pending local notifications.
- **AC-4** (built): With Notifications switched off, or with the system permission denied, nothing is scheduled and anything already scheduled is cancelled. Switching Notifications on asks for permission and explains in Settings if it is denied. Because Notifications is on by default, a new user is also asked for the system permission the first time the app opens (this is how it is built today and it stays). On web nothing is scheduled and nothing is asked.
- **AC-5** (partly built): The schedule is rebuilt from scratch when the bills list, the Notifications switch, the reminder days or the currency change, waiting 1 second so a burst of changes schedules once (built). **New:** it is also rebuilt when the local day changes, including when the app comes back to the front on a new day, so the 60 reminder window moves forward for someone who only opens the app now and then. The day change comes from `useLocalDay`, so a return to the front on the same day does not rebuild. **New:** scheduling waits until the bills have loaded (`hasLoaded` is true). Today a failed first load leaves the bills list empty, and a rebuild a second later would cancel every reminder. With the gate, an offline launch keeps the reminders that are already scheduled. The gate covers only scheduling: with Notifications off or the permission denied, the cancel still runs at once, so AC-4 holds after an offline launch too.
- **AC-6** (new): Every reminder carries the bill id and the due date of its occurrence. Tapping the reminder opens that bill's edit screen. If the bill no longer exists, the app opens the Bills tab and says "That bill no longer exists."
- **AC-7** (new): Every reminder has a "Mark paid" action button. Pressing it brings the app to the front and marks that occurrence paid through the same pay flow the Bills screen uses (spec 0003, so the payment record and the bill stay in agreement). On success a message says "<title> marked paid". If the bill no longer exists, "Mark paid" takes the same path as a tap in AC-6: the Bills tab opens and says "That bill no longer exists." The bill is looked up before the pay flow is called, because the pay flow returns quietly when the bill is missing.
- **AC-8** (new): "Mark paid" never undoes a payment and never claims a success that did not happen. If that occurrence is already Paid or Cleared (or an Installments bill is finished), the message says "<title> is already marked paid" and nothing changes. If the reminder is for an earlier day than the bill's current due day, or for a day that is no longer one of the bill's due days (a stale reminder left in the notification tray, after the bill moved on because it was paid, or its date, days or repeat setting were edited, or an Installments bill ended before that day), the message says "This reminder is out of date. Open the Bills tab to see <title>." and nothing changes. If the reminder is for a later day and any earlier due day of the bill is still unpaid (the current due day, or a day that falls between the current due day and the reminder day, as on a weekly bill), the message says "<title> has an earlier due date that is not paid yet. Open the Bills tab to pay it first." and nothing changes, so no occurrence is skipped without a record. A later day reminder pays only when the current due day is Paid or Cleared and the reminder day is the very next occurrence after it. In all of these the pay flow is not called. If the pay fails, the message says it could not be saved and to try again from the Bills tab.
- **AC-9** (new): A reminder tapped while the app is closed is handled once the bills have loaded and the user is past the lock screen and the welcome screen. It is handled once only, so the next launch does not repeat it.
- **AC-10** (kept): Deleting a bill leaves no scheduled reminder for it, and a failed delete leaves its reminders (spec 0002 AC-6). Nothing else about bills, status or History changes. Reminders already delivered to the notification tray are not removed (see Consequences); AC-6 and AC-8 make sure pressing one is safe.
- **AC-11** (new): The docs match the app afterwards: `services/AGENTS.md` and `hooks/` notes describe the day change refresh, the load gate and the tap handling, the scope item is named "Bill reminders", and `PRD.md` row "Push Notifications" says reminders are local and that overdue bills get no reminder.

## Decision

**Chosen option**: Option 1: Local reminders scheduled on the device, extended with a refresh on a new day, a tap that opens the bill, and a "Mark paid" action.

Keep scheduling on the device with `expo-notifications`, no server push. Add a refresh when the local day changes (and a load gate), put the bill id and due date in each reminder, and handle taps and the "Mark paid" button inside the running app.

**Implementation skills**: `expo-router` (`expo/skills`, `.claude/skills/expo-router/`) · `clerk-expo` (`clerk/skills`, `.claude/skills/clerk-expo/`)

## Feature design

**Data model sketch**:
No change and no migration. The two settings already exist as columns on the preferences row and as local preferences: `notifications_enabled` (`notificationsEnabled`, default true) and `upcoming_warning_window` (`upcomingReminderDays`, default 2, choices in Settings). The 9:00 reminder hour and the 30 day window stay constants, now in `utils/reminders.ts` with `buildReminders`.

**State transitions**:
A reminder has no stored state. The schedule is a pure function of the bills and the settings, rebuilt whole each time (cancel all, then schedule). A tap response is handled once, then cleared.

**Interface surface** (app code, no new endpoints):
| Piece | Change | Key inputs | Key outputs | Key errors |
|---|---|---|---|---|
| `buildReminders` and its constants, moved to `utils/reminders.ts` (new, with `utils/reminders.test.ts` beside it) | Move the pure function out of `services/notifications.ts`, which loads `react-native` and `expo-notifications` and so cannot run under Vitest. Add `data: { billId, dueDate }` to each reminder, where `dueDate` is the occurrence date written with `formatDate` (`MM-DD-YYYY`, the same text as `bill.dueDate`) | bills, reminder days, currency symbol, now | reminders with title, body, time, data | none |
| `decideMarkPaid` (new, same file `utils/reminders.ts`) | Pure check that returns `missing`, `already-paid`, `stale`, `earlier-unpaid` or `pay` for a bill and a reminder date. Compares days with `parseDate`, not raw text | the bill or undefined, the reminder `dueDate` | one of the five outcomes | none |
| `scheduleBillReminders` in `services/notifications.ts` (stays, now a thin layer) | Pass `data` and `categoryIdentifier: 'bill-reminder'` in the content | reminders | scheduled notifications | throws on schedule failure, caught by the hook |
| `registerReminderActions` (new, same file) | On native, register the `bill-reminder` category with one action `mark-paid`, titled "Mark paid", `opensAppToForeground: true`. Called once before the first schedule | none | category registered | caught and logged |
| `useBillReminders` hook | Skip the scheduling path until `hasLoaded` from `useBills` is true, and list it in the effect inputs so the first good load triggers one. The cancel path (Notifications off or permission denied) does not wait for `hasLoaded`. Also depend on `useLocalDay()` (it already listens to `AppState` and changes only when the local day changes), so the same debounced rebuild runs on a new day. No second `AppState` listener | `hasLoaded`, `useLocalDay` value | schedule rebuilt, or left as it is while bills are not loaded | caught and logged, as today |
| `useReminderResponse` (new hook, `hooks/useReminderResponse.ts`) | Read `Notifications.useLastNotificationResponse()`. Once bills have loaded and the user is signed in and past the lock and the welcome screen, handle it: default tap opens the bill, `mark-paid` runs `decideMarkPaid` and then pays it. Then `clearLastNotificationResponseAsync`. Mounted next to `useBillReminders` in `app/_layout.tsx` | the response | navigation or a pay call, then a message | pay failure maps to the AC-8 text |
| Settings screen | Rename the description text to match "Bill reminders". No logic change | none | none | none |

**Value sourcing**:
| Action | Value produced / displayed | Source |
|---|---|---|
| Build a reminder | Time of day | constant `REMINDER_HOUR = 9`, device local time zone (decided here, spec 0012) |
| Build a reminder | Early reminder offset | `preferences.upcomingReminderDays` |
| Build a reminder | Currency symbol | `preferences.currency` through `getCurrencySymbol` |
| Build a reminder | Occurrence dates | `getBillOccurrencesInInterval(bill, start, end)` in `utils/date.ts` |
| Build a reminder | Bill id and occurrence date for the tap | the bill's `id`, and the occurrence `Date` formatted with `formatDate` (`MM-DD-YYYY`) |
| Open the bill on tap | Which screen and bill | route `/add-bill` with params `id` and `isEdit: 'true'` (the same params the Bills list pencil uses). It opens the bill as it is now, not the occurrence in the reminder |
| Open the bill on tap | Whether the bill still exists | `bills.find` by the id in the reminder data, after `hasLoaded` is true (spec 0002) |
| Mark paid | The bill and occurrence to pay | `toggleBillStatus(billId, dueDate)` in `BillContext` (spec 0003); the same call the Bills screen makes for a projected occurrence |
| Mark paid | Whether the bill exists | `decideMarkPaid`: no bill with that id gives `missing`, handled as in AC-6 |
| Mark paid | Which outcome applies | `decideMarkPaid`, in this order: no bill is `missing`; Installments fully paid is `already-paid`; a reminder day before the bill's current due day is `stale`; a later day that is not an occurrence of the bill (`getBillOccurrencesInInterval(bill, reminderDay, reminderDay)` is empty) is also `stale`; the same day with `isPaid` or `isCleared` is `already-paid`, and the same day unpaid is `pay`; a later day is `pay` only when the current due day is already Paid or Cleared and the reminder day is the first occurrence after the current due day (found with `getBillOccurrencesInInterval` from the day after the current due day up to the reminder day; this is the projected next occurrence, as on the Bills screen), otherwise `earlier-unpaid`. Paying does not move `dueDate` forward, so a weekly, every other week or twice a month bill can have unpaid days between the paid current day and a later reminder; those must not be skipped. Days are compared with `parseDate`, never as raw text. Checked before calling, because `toggleBillStatus` toggles, treats a different date as a projected occurrence and would move the bill, skipping or rewinding an occurrence |
| Mark paid | Message text | built from the bill's `title` in the app |
| Handle at launch | Whether the user is ready | `isAuthenticated` from `usePreferences` (past the lock), `hasLoaded` from `useBills`, and the user is signed in and past the welcome screen (`user` exists and `user.name !== 'User'`; `app/_layout.tsx` shows `WelcomeScreen` when the name is `'User'`, and a missing `user` must not count as ready). Until all three hold, the response is kept and not cleared, because no navigator exists to receive it |

**Key invariants**:
- The scheduled set always equals what `buildReminders` returns for the bills and settings at the last rebuild. Nothing is scheduled outside that function.
- Reminders are scheduled only on iOS and Android, only when Notifications is on and the system permission is granted.
- "Mark paid" only ever pays. It checks the bill exists and the occurrence is current and unpaid first, so a second press, an old reminder or a reminder for a deleted bill cannot undo a payment or claim a false success.
- A tap response is handled once. It is cleared after handling, success or failure.
- The reminder content carries no more than title, amount and the two ids needed to act on it.

**Security model**:
Local only. A reminder holds the bill title and amount on the lock screen, as any banner does; this is accepted (see Consequences). The pay action runs inside the app with the signed in user's own session, so the existing row level policies apply and nothing new is exposed. A notification action cannot run without opening the app, so there is no background access to the user's token. No compliance scope.

**Configuration required**:
None. No new environment variables, credentials or packages (`expo-notifications` is already installed). iOS needs no push entitlement for local notifications.

**Critical test scenarios** (each maps to an acceptance criterion in ## Requirements):
- Happy path: with reminder days 2, a monthly bill due in 5 days gets two reminders, one at 9:00 three days from now and one at 9:00 on the due date, verifies **AC-1**
- Settled: a Paid bill's current due date gets no reminder, but its next month's occurrence does; a finished Installments bill gets none, verifies **AC-2**
- Cap: with enough bills to need more than 60, exactly 60 are scheduled and they are the soonest, verifies **AC-3**
- Off or denied: switch Notifications off, the scheduled set is empty; deny the permission, same, verifies **AC-4**
- New day: schedule, leave the app in the background past a day change, bring it back, the window has moved forward, verifies **AC-5**
- Offline launch: with reminders scheduled, turn the network off, force close and reopen the app signed in; after more than a second the scheduled reminders are still there. Close the app, turn the network back on and reopen it; once the bills load the reminders are rebuilt. With Notifications switched off, an offline launch still leaves nothing scheduled, verifies **AC-4, AC-5**
- Tap: tap a reminder with the app closed, the edit screen for that bill opens; delete the bill first and tap, the Bills tab opens with "That bill no longer exists.", verifies **AC-6, AC-9**
- Mark paid: press the action, the app opens, the bill shows Paid, History shows one record, and the message appears, verifies **AC-7**
- Press twice and old reminder: press "Mark paid" on a reminder for a bill already paid, nothing changes and the message says it is already paid, verifies **AC-8**
- Stale earlier reminder: pay a bill for Dec 20, pay the next occurrence so the bill moves to Jan 20, then press "Mark paid" on the Dec 20 reminder still in the tray; the bill stays Paid for Jan 20, History gets no new record and the message says the reminder is out of date, verifies **AC-8**
- No longer a due day: with the current day paid, edit a weekly bill to repeat monthly, or move a One Time bill's date earlier, then press "Mark paid" on an old later day reminder; nothing changes and the message says the reminder is out of date, not that an earlier due date is unpaid, verifies **AC-8**
- Edited date: edit an unpaid bill's due date to a later day, then press "Mark paid" on the old reminder; nothing changes and the message says the reminder is out of date, not "already marked paid", verifies **AC-8**
- Later reminder, earlier unpaid: with this month's occurrence unpaid, press "Mark paid" on next month's reminder; nothing changes and the message says the earlier due date is not paid yet, verifies **AC-8**
- Skipped day in between: a weekly bill is Paid for Dec 6 and Dec 13 was never paid; press "Mark paid" on the Dec 20 reminder; nothing changes and the message says the earlier due date is not paid yet, while the Dec 13 reminder pays normally, verifies **AC-8**
- Deleted bill: delete a bill, then press "Mark paid" on its delivered reminder; the Bills tab opens with "That bill no longer exists." and no "marked paid" message appears, verifies **AC-7, AC-8**
- Rules in isolation: `decideMarkPaid` returns `missing`, `already-paid` (same day paid or cleared, finished installments), `stale` (earlier day, or a later day that is no longer an occurrence after the date or repeat setting was edited, or past the end of an Installments bill), `earlier-unpaid` (later day with the current day unpaid, or with an unpaid day in between) and `pay` (same day unpaid, or the first occurrence after a paid current day) as listed, in `utils/reminders.test.ts`, verifies **AC-8**
- Pay fails: go offline, press the action, the message says it could not be saved and the bill is not Paid, verifies **AC-8**
- Once only: after handling a tap, close and reopen the app, nothing is handled again, verifies **AC-9**
- Regression: delete a bill with a reminder due today, no notification fires; a failed delete keeps its reminders, verifies **AC-10**
- Real device: a reminder actually fires at 9:00 on an iPhone and an Android phone, with the action button visible, verifies **AC-1, AC-7**

## Build plan

Ordered as a Tracer Bullet: first one reminder carrying its bill id through a tap, then the action, then the refresh and polish.

1. Move `buildReminders` and its constants into `utils/reminders.ts` and add `utils/reminders.test.ts` (the 9:00 time, early offset, settled and finished skipped, future only, cap of 60). Then add `data` (with the `MM-DD-YYYY` date) and the category id to each reminder and to the scheduled content, with a test that the data is present. Add `decideMarkPaid` and its tests (missing, already paid, stale earlier day, earlier unpaid including a skipped day in between on a weekly bill, finished installments, pay), satisfies **AC-1, AC-2, AC-3, AC-6, AC-8**
2. Add `useReminderResponse`: wait for `hasLoaded`, the lock and the welcome screen, open the edit screen on a default tap, send a missing bill to the Bills tab with its message, clear the response after handling, satisfies **AC-6, AC-9**
3. Register the `bill-reminder` category with the "Mark paid" action and handle it: `decideMarkPaid` first (missing goes the AC-6 way, the other outcomes show their messages without paying), then `toggleBillStatus`, then success and failure messages, satisfies **AC-7, AC-8, AC-9**
4. Add the day change refresh and the load gate to `useBillReminders`: take the value of `useLocalDay()` as a dependency of the existing debounced rebuild, no new listener, and skip scheduling (not the cancel path) until `hasLoaded` is true, satisfies **AC-4, AC-5**
5. Check the off, denied and web paths and the delete reminder case still hold, satisfies **AC-4, AC-10**
6. Docs: `services/AGENTS.md` (new data, category, day change refresh, load gate, tap handling), update the "Push Notifications" row in `PRD.md`, rename the scope item to "Bill reminders", satisfies **AC-11**
7. Device pass: a real reminder firing, the action button and the tap on an iPhone and an Android phone, recorded in `verify.md` for `/check verify`, satisfies **AC-1, AC-6, AC-7**

## Consequences

**Positive**:
- No backend, push tokens or credentials to run. It works offline and keeps working if the server is down.
- Bill titles and amounts never leave the device for a push service.
- One reminder carries the whole loop: see it, open the bill, or pay it.
- The schedule heals itself on each new day the app is used, so the 60 reminder cap stops going stale.

**Negative / tradeoffs**:
- The cap is 60 reminders, and the window only moves forward when the app runs. A user who never opens the app for weeks can run out of reminders.
- A bill whose due date has passed and is still unpaid gets no more reminders. The window starts today, and the early and due day reminders are all there is.
- Reminders already delivered stay in the notification tray after the bill is paid or deleted, because a rebuild cancels only scheduled ones. That is why a stale reminder is a normal case, and AC-6 and AC-8 make pressing one safe. Clearing delivered reminders by bill id (`dismissNotificationAsync`) is left for later.
- The refresh follows the local day, not every return to the front. Granting the system permission in the phone's Settings and coming back on the same day does not rebuild until the next day change or the next bill or setting change.
- The time is fixed at 9:00 local. Nobody can choose another time.
- Reminders exist only on the device that scheduled them. A new phone gets none until Billi is opened there. Web gets none.
- Every rebuild cancels and reschedules everything, so any other notification type would be wiped unless this is changed first.
- The "Mark paid" button opens the app, so it is a shortcut and not a one touch payment from the lock screen.
- Bill title and amount show on the lock screen.

**Neutral**:
- Spec 0003's "Due soon" window and the early reminder both read `upcomingReminderDays`, so one setting drives both.
- Real firing on a device can only be checked on a phone, not in the simulators' normal flow.

## Follow-up

- [ ] Build spec [0013](../0013-repeat-comes-from-occurrence.md) first or alongside this one. Bills saved by the current form have `isRecurring` off, so `getBillOccurrencesInInterval` returns only their current due date, which hides next month's reminder and stops the later day "Mark paid" rules from ever running.
- [ ] Server push stays out of scope. If it is ever wanted (reaching a user who never opens the app), write a new spec for it.
- [ ] Decision debt from the first build: the choice to schedule with `DATE` triggers (not repeating triggers) is recorded here. Repeating triggers do not fit bills with changing amounts and paid states.
- [ ] `docs/specs/0002-bill-edit-delete/verify.md` still lists a real firing and the failed delete case as "device pass pending"; the device pass in build task 7 can close both.

## Rationale

Reasoning and options: see [rationale.md](rationale.md).
