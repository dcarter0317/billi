# Billi Scope

**Product:** Personal finance app for bill management, budgeting, and expense tracking across mobile and web.

**Build approach:** Tracer Bullet (complete real features end to end, then thicken each segment).

**Workflow:** Alpha (after `/develop`, run `/check verify`; no separate test suite or review by default).

## At a Glance

| Order | Feature                                        | Phase         | Status      |
| ----- | ---------------------------------------------- | ------------- | ----------- |
| —     | Authentication (Clerk)                         | Foundation    | existing    |
| —     | Database & API (Supabase)                      | Foundation    | existing    |
| —     | Core UI framework & theming                    | Foundation    | existing    |
| —     | Design system (React Native Paper)             | Foundation    | existing    |
| 1     | Enhanced bill creation & validation            | Slice 1       | done        |
| 2     | Edit and delete bills                          | Slice 1       | done        |
| 3     | Bill status management                         | Slice 1       | in-progress |
| 4     | Pay period recurrence clarity                  | Slice 1       | done        |
| 5     | Bill reminders                                 | Slice 2       | in-progress |
| 6     | Data export & backup                           | Slice 3       | planned     |
| 7     | Performance & offline support                  | Cross-cutting | planned     |
| 8     | Accessibility (WCAG) improvements              | Cross-cutting | planned     |
| 9     | Database SQL under version control             |               | done        |
| 10    | Honest add bill saves                          | Slice 1       | done        |
| 11    | Delete single payment records                  | Slice 1       | in-progress |
| 12    | One Time bill due date                         | Slice 1       | done        |
| 13    | Month for quarterly and yearly bills           | Slice 1       | done        |
| 14    | Keep the chosen day after a short month        | Slice 1       | done        |
| 15    | Twice a Month reads both chosen days           | Slice 1       | done        |
| 16    | Every Other Week skips weeks at a clock change | Slice 1       | done        |
| 17    | Repeating bills read as One Time               | Slice 1       | in-progress |

## Foundation

Already built and stable. Auth via Clerk, database via Supabase, Expo + React Native Paper for UI.

## Slice 1: Enhanced Bill Management

**Intent:** Improve the core bill creation and management workflow. Provide clearer forms, better error feedback, make editing and deleting bills seamless, and simplify pay period configuration so users understand recurrence options easily.

**Done when:** User can create a bill with clear form validation and helpful error messages; edit an existing bill; delete a bill with confirmation; understand and configure their pay period type (weekly, biweekly, semi-monthly, monthly, etc.) without confusion; see bill status (pending, paid, overdue) clearly in the UI.

- [x] Design: `/architect` Enhanced bill creation [0001](../specs/0001-enhanced-bill-creation.md)
- [x] Build it: `/develop` Enhanced bill creation
  - [x] Validation foundation (utils/validation.ts, form-level validation, test edge cases) — AC-1, AC-2, AC-6, AC-11
  - [x] Form fields & feedback (character counters, caution hints, inline errors) — AC-1, AC-2
  - [x] Recurrence flow clarity (improved modals, helper text) — AC-4
  - [x] Installment UX (auto-calculation, cross-field validation) — AC-5, AC-6
  - [x] Save flow & error handling (form validation before submit, loading states, retry logic, confirmation dialogs) — AC-8, AC-9, AC-10
- [x] Verify it: `/check verify` bill creation works and feels smooth
- [x] Test it: `/test` Enhanced bill creation · `utils/validation.test.ts` (AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-11)
- [x] Design: `/architect` Bill editing and deletion [0002](../specs/0002-bill-edit-delete/index.md)
- [x] Build it: `/develop` Bill editing and deletion
  - [x] Delete foundation (database function, context delete with rollback, shared dialog on the Bills list) — AC-1, AC-3, AC-4, AC-5, AC-11
  - [x] Delete everywhere and dialog detail (payment count, installments line, accessibility, History, edit screen button) — AC-1, AC-2, AC-5, AC-10, AC-13
  - [x] Honest edit saves (updateBill throws, hasLoaded, real error messages, bill no longer exists) — AC-7, AC-8, AC-10, AC-11
  - [x] Unsaved changes guard on the edit screen — AC-9
  - [x] Payment record delete, reminders check, accessibility pass — AC-6, AC-12, AC-13 (closed with follow ups: AC-12 moved to feature 11; a real reminder firing, the failed delete reminder case and spoken screen reader output are "device pass pending"; two SQL checks wait for the spec 0004 baseline)
- [x] Verify it: `/check verify` edit and delete flows (see docs/specs/0002-bill-edit-delete/verify.md; open items listed above)
- [x] Design: `/architect` Bill status management [0003](../specs/0003-bill-status-management/index.md)
- [x] Build it: `/develop` Bill status management · code in `utils/billStatus.ts`, `components/BillStatusPill.tsx`, `context/BillContext.tsx`, `app/(tabs)/bills.tsx`, `app/(tabs)/index.tsx`
  - [x] Status helper, card pill, filter options (derived states, legacy flags, Overdue filter) — AC-1, AC-2, AC-3, AC-4
  - [x] Cleared implies Paid, locked Paid switch, add bill form rule — AC-5, AC-11
  - [x] Honest pay and undo (record errors, remove today's record, compensation) — AC-6, AC-7, AC-8
  - [x] Home overdue summary row, deep link, accessibility pass, reset unchanged — AC-9, AC-10, AC-11, AC-12
- [ ] Verify it: `/check verify` status tracking is reliable
- [x] Design: `/architect` Pay period recurrence clarity [0005](../specs/0005-pay-period-recurrence-clarity/index.md)
- [x] Build it: `/develop` Pay period recurrence clarity · code in `utils/date.ts`, `utils/billForm.ts`, `components/PayPeriodSettings.tsx`, `components/bill-form/`, `app/add-bill.tsx`
  - [x] Pay period math: the current period contains today, semi-monthly gap fix, Last/Current/Next filters — AC-8, AC-9, AC-11
  - [x] Pay Period settings guidance: option descriptions, "A pay period start" label, current period line, semi-monthly day check — AC-5, AC-6, AC-7, AC-10
  - [x] Occurrence info and day rules: exact day counts, legacy bills left alone — AC-2, AC-3
  - [x] Grouped occurrence picker with hints and the live summary line — AC-1, AC-4
  - [x] Accessibility pass, regression check on all 9 types, update `utils/AGENTS.md` — AC-12, AC-13
- [x] Verify it: `/check verify` users can configure pay period and recurrence without confusion (web runs 2026-12-14, accepted without a real screen reader or phone text size run, see `verify.md`)

### 9. Database SQL under version control · done

Spec 0002 adds a `delete_bill` database function, but the repo ignores `*.sql`, so database changes live only in the Supabase editor.
**Done when:** every database function and table change is kept in the repo and can be replayed on a fresh project.

- [x] `/architect` Where database SQL lives (spec follow up from 0002) [0004](../specs/0004-database-sql-version-control.md)
- [x] Build it: `/develop` Database SQL under version control
  - [x] CLI setup (exact pinned CLI, `supabase init`, Postgres 17, gitignore exceptions) — AC-4, AC-5
  - [x] Baseline from production (backups, history repair, `db pull`, local replay, inventory match, drift allowlist) — AC-1, AC-2, AC-3
  - [x] Seed data and RLS isolation check — AC-6
  - [x] Scripts and guards (`db-drift.mjs`, seven `db:*` scripts, history guard proof) and `supabase/README.md` — AC-5, AC-7, AC-8
- [x] Verify it: `/check verify` database rebuilds from the repo and drift is caught (2026-12-14: local replay clean, seed RLS counts, drift and history guard against production, see the report in chat)

**Deferred** (from spec 0004, blocks nothing):

- `early_access.user_id` is `uuid` but Clerk ids are text; fix the column or drop the table, as its own migration
- `bills.user_id` and `transactions.user_id` allow empty; consider `not null`
- Generate TypeScript types from the schema to replace hand written row types

### 10. Honest add bill saves · done

The add bill screen showed "Bill added" even when the add failed (the false success was fixed in PR #8; this item finishes it with a clear add error and the unsaved changes prompt).
**Done when:** a failed add shows a real error and keeps the form, and leaving a filled form asks first.

- [x] `/develop` Honest add bill saves · code in `hooks/useBillForm.ts` (`describeSaveFailure` picks the error message, the unsaved changes guard now covers add with a baseline taken on the first render)
- [x] `/check verify` failed adds are visible (web run 2026-12-06 passed; Android back passed 2026-12-12 on emulator API 36: back on a filled add form shows "Discard changes?", Keep editing keeps the text, Discard returns Home with no bill created; iOS swipe passed 2026-12-12 on iPhone 17 simulator (iOS 26.5): dragging the filled add sheet down shows "Discard changes?" and the sheet stays open, Keep editing keeps the text, Discard returns to Bills with the Paid Total unchanged at $3813.82; tab close warning passed 2026-12-12 on web in Chrome: no warning on a pristine add form, and with a payee typed the page blocks leaving with the browser's "Leave site?" dialog; successful retry add passed 2026-12-12 on web: with the first save forced to fail, a red banner said to try again and the form kept its details, then the retry saved exactly one bill, and the test bill was deleted afterwards)

### 11. Delete single payment records · in-progress

The PRD marks deleting one payment record as done, but no screen calls it. Orphaned history records also cannot be removed one at a time.
**Done when:** you have decided whether to surface it, and a user can delete one payment record if you did.

- [x] Design: `/architect` Surface payment record delete, or correct the PRD [0011](../specs/0011-delete-single-payment-record/index.md) (decided 2026-12-14: surface it in History with a two choice menu)
- [x] Build it: `/develop` Delete a single payment record from History
  - [x] Function by record id and the confirmation dialog with its hook — AC-3, AC-5, AC-6, AC-7, AC-10 (code in `context/BillContext.tsx`, `hooks/useDeletePaymentRecord.ts`, `components/DeletePaymentRecordDialog.tsx`)
  - [x] History wiring: row menu, trash icon for records with no bill, refresh, messages — AC-1, AC-2, AC-4, AC-8 (code in `app/(tabs)/history.tsx`)
  - [x] Accessibility pass, regression check, docs (`context/AGENTS.md`, spec 0002 follow ups, PRD ADD-15) — AC-9, AC-10, AC-11 (web regression, largest text size and docs done; the spoken screen reader steps, theme check and Android back are still open in `docs/specs/0011-delete-single-payment-record/verify.md` for `/check verify`)
- [ ] Verify it: `/check verify` one record can be deleted from History, including a record kept after a bill delete

### 12. One Time bill due date · done (from spec 0005)

A One Time bill shows a Due Day picker but no date picker. Its due date was always today, and since PR #12 it is the next time the chosen day comes around, so the user still cannot pick a month, a year or a past date. The date picker also renders nothing on web.
**Done when:** a One Time bill lets the user pick its real due date.

- [x] Design: `/architect` How a One Time bill picks its date [0006](../specs/0006-one-time-bill-due-date/index.md)
- [x] Build it: `/develop` One Time bill due date (code in `components/bill-form/DatePickerModal.tsx`, `hooks/useBillForm.ts`, `utils/billForm.ts`)
  - [x] Date field and picker on phones, save as picked, existing bills and occurrence switching — AC-1, AC-2, AC-3, AC-5, AC-6, AC-8
  - [x] "Due once on MM-DD-YYYY" summary line and invalid date check — AC-2, AC-4
  - [x] Web date input in `DatePickerModal` (also fixes installment start date on web) — AC-7
  - [x] Accessibility pass, `utils/AGENTS.md`, regression check on the other eight types — AC-9
- [x] Verify it: `/check verify` a One Time bill keeps the exact date, on a phone and on web (web done 2026-12-05; Android done 2026-12-06; iPhone 17 simulator done 2026-12-13: picker stops at 1 Jan 1900 and 31 Dec 2100; saving a bill from a phone was not run)

### 13. Month for quarterly and yearly bills · done (from spec 0005)

Every Quarter and Every Year only ask for a day of the month, not which month.
**Done when:** you have decided whether they need a month, and the form asks for it if so.

- [x] Design: `/architect` Which month quarterly and yearly bills start in [0007](../specs/0007-month-for-quarterly-yearly-bills/index.md)
- [x] Build it: `/develop` Month for quarterly and yearly bills (code in `utils/billForm.ts`, `hooks/useBillForm.ts`, `app/add-bill.tsx`)
  - [x] Date math thread: month aware next due date and summary line, checked on fixed dates — AC-3, AC-4, AC-5
  - [x] Month field end to end: state, field above the day grid, show and hide on occurrence change — AC-1, AC-2, AC-6, AC-8
  - [x] Edit path: month change counts as a recurrence change, "Change Due Date?" warning, Cancel restores — AC-7
  - [x] Accessibility, `utils/AGENTS.md`, regression check on the other seven types — AC-9, AC-10
- [x] Verify it: `/check verify` a yearly and a quarterly bill land on the chosen month, on a phone and on web (web done 2026-12-06 and 2026-12-13; phone screen reader confirmed 2026-12-13)

### 14. Keep the chosen day after a short month · done (from spec 0007)

The repeat math reads the day from the saved due date, so a bill clamped to February 28 stays on the 28th in later months even though the chosen day is 30.
**Done when:** a bill returns to its chosen day after a short month, and a yearly Feb 29 bill never lands on March 1.

- [x] Design: `/architect` Read the chosen day from `due_days` or accept the clamped day [0008](../specs/0008-keep-chosen-day-after-short-month.md)
- [x] Build it: `/develop` Keep the chosen day after a short month (code in `utils/date.ts`, tests in `utils/date.test.ts`)
  - [x] Chosen day thread: `getChosenDay`, `clampToMonth`, Every Month, first tests — AC-1, AC-2, AC-3
  - [x] Every Quarter and Every Year (Feb 29 fix) — AC-1, AC-4
  - [x] Monthly Installments read the start date's day — AC-5
  - [x] Regression on unchanged types, docs, spec 0007 follow up — AC-6, AC-7, AC-8
- [x] Verify it: `/check verify` a bill set for the 30th returns to the 30th after February, on a phone and on web (2026-12-12: accepted on the unit tests in `utils/date.test.ts`. The app's month filter only reaches the current year, so the clamped February case could not be run in the app; a normal 12-30 bill was checked on web)

### 15. Twice a Month reads both chosen days · done (from spec 0008)

Twice a Month builds its second day as the first day plus 15 and ignores `due_days`.
**Done when:** you have decided whether it should read both chosen days, and it does if so.

- [x] Design: `/architect` Read both chosen days for Twice a Month [0009](../specs/0009-twice-a-month-reads-both-days.md) (decided 2026-12-12: read both, with the old rule as the fallback)
- [x] Build it: `/develop` Twice a Month reads both chosen days (`getChosenDays` and the Twice a Month loop in `utils/date.ts`, tests in `utils/date.test.ts`)
- [x] Verify it: accepted on the unit tests in `utils/date.test.ts` (2026-12-12), for the same reason as item 14: the short month dates cannot be shown in the app yet

### 16. Every Other Week skips weeks at a clock change · done (from spec 0008)

`getBillOccurrencesInInterval` decides which weeks count for Every Other Week from a millisecond difference, so the spring daylight saving change (an hour lost) tips the whole day count down by one. In a March 2027 check a Monday bill started 03-01 showed 03-01 and 03-22 instead of 03-01, 03-15 and 03-29. It was there before spec 0008 and was only found while writing its tests.
**Done when:** Every Other Week shows the same weeks all year, across both clock changes.

- [x] Design: `/architect` Count Every Other Week parity in calendar days, not milliseconds [0010](../specs/0010-every-other-week-counts-calendar-days.md)
- [x] Build it: `/develop` Every Other Week counts calendar days (code in `utils/date.ts`, tests in `utils/date.test.ts`)
  - [x] Use `daysBetween` for the parity check — AC-1, AC-2, AC-3, AC-4, AC-5, AC-6
  - [x] Tests across both clock changes under `America/New_York` — AC-1, AC-2, AC-3, AC-4
  - [x] `utils/AGENTS.md` note — AC-7

### 17. Repeating bills read as One Time · in-progress (from the spec 0012 review)

Bills saved by the current form have `is_recurring` off, and `getBillOccurrencesInInterval` trusts that flag, so a repeating bill shows only its current due date on the Bills and Home screens and in reminders. Three repeating bills in the project database are affected today, and every new repeating bill will be. The fix reads whether a bill repeats from its occurrence.
**Done when:** A repeating bill shows its next due dates and gets its reminders however it was saved, and a One Time bill stays a single date.

- [x] Design: `/architect` Read whether a bill repeats from its occurrence [0013](../specs/0013-repeat-comes-from-occurrence.md)
- [ ] Build it: `/develop` Repeat comes from the occurrence (code in `utils/date.ts`, badge in `app/(tabs)/bills.tsx`, tests in `utils/date.test.ts`)
  - [x] `isRepeating` helper and the date code · AC-1, AC-2, AC-3, AC-4, AC-7
  - [x] Tests with the flag missing, false and true · AC-1, AC-2, AC-3, AC-4
  - [x] Recurring badge · AC-5
  - [ ] Check the screens and reminders with a flag off bill · AC-6
  - [x] `utils/AGENTS.md` note · AC-8
- [ ] Verify it: `/check verify` a bill with the flag off shows next month and a reminder

## Slice 2: Notifications & Reminders

**Intent:** Proactively notify users of upcoming bills and due dates. Let them set reminders, receive push notifications, and mark bills complete from notifications. This creates accountability and reduces missed payments.

**Done when:** User can enable bill reminders and choose how far in advance to be notified (e.g., 3 days before); receive local reminders on the device at 9:00 (kept local, spec 0012); tap a reminder to open the bill, or press "Mark paid" on it to mark the bill paid; reminder settings persist in user preferences.

- [x] Design: `/architect` Bill reminders, kept local on the device [0012](../specs/0012-bill-reminders/index.md) (decided 2026-12-14: stay local, refresh on a new day, tap opens the bill, "Mark paid" action opens the app, fixed 9:00)
- [x] `/develop` Local bill reminders, first build (local reminders for unpaid bills in the next 30 days, before the due date and on the due date) · code in `services/notifications.ts`, `hooks/useBillReminders.ts` · AC-1, AC-2, AC-3, AC-4, AC-5 (before the day change refresh)
- [ ] Build it: `/develop` Bill reminders, the rest of spec 0012
  - [x] Bill id and due date in each reminder, tap opens the bill, `useReminderResponse` · AC-6, AC-9
  - [x] "Mark paid" action with the already paid check and honest messages · AC-7, AC-8, AC-9
  - [ ] Day change refresh and load gate, off and denied paths, delete reminder regression · AC-4, AC-5, AC-10
  - [x] Docs and device pass notes (`services/AGENTS.md`, `PRD.md`, `verify.md`) · AC-11
- [ ] Verify it: `/check verify` reminders fire at the right times on a real iPhone and Android phone, and "Mark paid" closes the loop

## Slice 3: Data Management

**Intent:** Give users control over their data. Allow exporting bills and history, backing up preferences, and resetting the app if needed. Builds trust and provides escape hatch if they switch tools.

**Done when:** User can export all their bills as CSV or JSON; export/restore app settings and preferences; clear app cache; optional data reset; exports land as files they can save or share.

- [ ] `/architect` Data export (format, scope, file handling)
- [ ] `/develop` Export bills and history
- [ ] `/check verify` exports are complete and parseable
- [ ] `/develop` Export and restore preferences
- [ ] `/check verify` restore works correctly

## Cross-Cutting: Performance & Offline Support

**Intent:** Make the app responsive and functional even with poor connectivity. Cache bills locally, sync intelligently, keep the UI responsive during data operations.

**Done when:** App loads bills instantly from cache; sync happens in background without blocking UI; user can view cached bills offline; new bills drafted offline sync automatically when connectivity returns; no janky pauses or stalls.

Woven through Slices 1, 2, 3 during `/develop`:

- [ ] Local caching of bills and user data
- [ ] Background sync without UI blocking
- [ ] Offline read of cached data
- [ ] Graceful queue of offline-created bills

## Cross-Cutting: Accessibility (WCAG)

**Intent:** Make the app usable for everyone, including users with disabilities. Support screen readers, ensure proper contrast, allow keyboard navigation, support text sizing.

**Done when:** Screen reader reads all bill info correctly; buttons and inputs reachable via keyboard; text has sufficient color contrast (WCAG AA); pinch-to-zoom and system text size settings work; form labels and error messages are clear and associated with inputs.

Woven through Slices 1, 2, 3 during `/develop`:

- [ ] Screen reader testing and fixes
- [ ] Keyboard navigation through forms and lists
- [ ] Color contrast audit (WCAG AA minimum)
- [ ] Text sizing and zoom support
- [ ] Form accessibility (labels, error association)

---

## How to Use This Scope

1. **Slice 1** (Enhanced Bill Management) is the walking skeleton for this iteration. It touches the core loop end to end: create → view → edit → manage status. Ship it first.
2. **Slice 2** (Notifications) adds a new dimension to the loop: awareness and follow up.
3. **Slice 3** (Data Management) adds user control and portability.
4. **Cross-cutting** (Performance, Accessibility) are woven into each slice as they're built, not saved for the end.

Start with the first unticked box and work top to bottom. Use `/architect` when a feature needs a spec (design, data model, behavior decision); use `/develop` to build it; use `/check verify` to confirm it works.
