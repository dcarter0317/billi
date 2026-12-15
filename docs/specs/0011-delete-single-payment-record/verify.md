# Verify: Delete a single payment record from History · spec 0011 · updated 2026-12-14
_Steps derived from spec 0011 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

How the steps marked done were run: the web build (`npm run web`, Chrome) signed in to the live account, using only rows named ZZ-TEST, plus plain SQL on the local Supabase stack (`npm run db:start`) for Reset. Records and test bills that were deleted along the way stay deleted.

## UI / manual (done on web, 2026-12-14)
- [x] History, tap the three dot button on a record row → menu shows "Delete payment record" and "Delete bill", and the full text fits on one line → AC-1, AC-9
- [x] Menu, "Delete bill" → the old delete bill dialog opens with its three choices → AC-1
- [x] A row built from a paid bill with no record keeps its trash icon, named "Delete <title>" → AC-2
- [x] Delete a bill with "keep history" → its record now shows a trash icon named "Delete payment record" instead of the menu → AC-2
- [x] Menu, "Delete payment record" on a record whose bill is Paid → dialog reads "Delete the payment record for <title> (<amount>) from <date>?" and "The bill stays marked Paid."; Cancel shows a focus ring → AC-3
- [x] Confirm on that record → "Payment record deleted" shows, the bill stays, and the bill's own row takes the record's place → AC-3, AC-4, AC-8
- [x] Confirm on a record with no bill → record is gone, other rows unchanged, Paid total drops by exactly that amount → AC-4, AC-5, AC-8
- [x] Turn the network off, then confirm → dialog stays open with "Couldn't delete this payment record. Check your connection and try again.", buttons work again, row stays after Cancel → AC-6
- [x] Open the dialog in two tabs, delete the record in one, then confirm in the other → "That payment record was already removed." and the list refreshes → AC-7
- [x] Pay a bill today, then Undo Paid → bill goes back to unpaid, today's record is gone, History has no row for it → AC-10
- [x] Delete a bill with "Delete bill and history" → bill and records gone → AC-10

## UI / manual (still to run: screen reader and large text, AC-9)
Run these on a phone or an emulator where the screen reader really speaks: VoiceOver on an iPhone, or TalkBack on Android. The iOS simulator is poor at VoiceOver, so a real device is better. On Mac you can also use VoiceOver with Safari on the web build. Use a Paid test bill with at least one record (a ZZ-TEST bill) and tick each line as you go.

Web run 2026-12-14 (Chrome, read from the page's accessibility tree, no screen reader was speaking, so the lines below stay unticked): the row button is named "Actions for <title>"; the menu has two items in order, "Delete payment record" then "Delete bill"; the dialog has role dialog, aria-modal true, the name "Delete payment record?" and the full text including "The bill stays marked Paid."; while the delete runs both buttons are disabled (aria-disabled true, dimmed) and the first reads "Deleting…"; the error shows as "Error: Couldn't delete this payment record. Check your connection and try again." in bold red with role alert and aria-live assertive; after the network came back the same confirm deleted the record and the bill's own row took its place. **One failure (AC-3):** when the dialog opens, keyboard focus is on the red "Delete payment record" button, not Cancel (seen twice, after 1 and 2 seconds, and in the focus ring). The spec and `components/DeletePaymentRecordDialog.tsx` say Cancel has the default focus, and the 2026-12-14 note above says Cancel showed a focus ring. Run `/debug` on it before ticking the dialog announcement line below. The test bill was deleted afterwards.

Fixed in commit c42c1f2 (the closing menu took focus back after Cancel got it, then the dialog's focus trap moved it to the red button; `hooks/useDefaultFocus.ts` now puts it back on Cancel). Re-run on web 2026-12-14 with a fresh page load: History, Actions for PPL, "Delete payment record" → focus is on Cancel inside the dialog after 3 seconds, the focus ring is on Cancel, and Shift+Tab still moves focus to "Delete payment record" and stays there. Nothing was deleted. This covers the web part of AC-3 default focus only; the spoken screen reader lines below still need a device.

- [ ] Screen reader on. Swipe to a record row's three dot button → it reads "Actions for <title>, button" → AC-9
- [ ] Activate it → the menu opens and its two items read "Delete payment record" and "Delete bill", in that order → AC-9
- [ ] Choose "Delete payment record" → the dialog is announced with its text (title, amount, date and, if the bill is Paid, "The bill stays marked Paid."), and the screen reader lands on Cancel first → AC-3, AC-9
- [ ] Swipe through the dialog → you can only reach the dialog, not the History list behind it, and "Delete payment record" then Cancel read as buttons → AC-9
- [ ] Turn the network off (airplane mode), confirm the delete → the error "Couldn't delete this payment record. Check your connection and try again." is spoken as soon as it appears, without you moving focus → AC-6, AC-9
- [ ] While the delete runs, both buttons read as unavailable (dimmed) and a second tap does nothing → AC-6, AC-9
- [ ] Look at the error with the screen reader off → it starts with the word "Error:" and is not only red, so it still reads without color → AC-9
- [x] A record with no bill: its trash icon reads "Delete payment record" (not just "button") → AC-2, AC-9
- [x] Largest system text size (run 2026-12-14 on the iPhone 16e simulator, iOS 26.2, driven with simctl and mouse events): menu and dialog at the largest standard size → both menu items fit on one line, the dialog and its buttons fit with nothing cut off. At the largest accessibility size the dialog first grew taller than the screen with the title cut off and both buttons unreachable. That was fixed (text now scrolls, the buttons stay pinned and wrap, the title is capped at 2x) and rechecked → title fits, text scrolls, "Delete payment record" and Cancel are both fully visible and tappable → AC-9
- [x] Dark theme and light theme (Settings in the app) → dialog text, the red button and the error text are all readable in both → AC-9
- [ ] Android only: press the system back button with the dialog open → the dialog closes like Cancel and nothing is deleted → AC-3

Found on the simulator and not part of this spec: at the largest accessibility text size the History screen itself (title, total card and filters) fills the whole screen and the list does not scroll, so no row can be reached. The Bills screen clips its filter chips the same way. The delete bill dialog uses the same fixed height layout as the old record dialog did, so it likely overflows too. These are worth their own follow up.

## Commands
- [x] Local stack: replay Reset All Statuses as seed user A (`npm run db:reset`, then `update public.bills set is_paid = false, is_cleared = false, cleared_date = null where user_id = 'user_seed_a'` as role `authenticated` with `{"sub":"user_seed_a"}`) → user A's bills all unpaid, user B's bills and every payment record unchanged → AC-10
- [x] Local stack (2026-12-14): as seed user B, `delete from public.transactions where id = '<a user A record id>' returning id` (role `authenticated`, `{"sub":"user_seed_b"}`) → zero rows returned, so the app would show "That payment record was already removed." → AC-7
- [x] `npx tsc --noEmit`, `npm run lint`, `npm test` → all clean, 181 tests pass → AC-5, AC-10

## Acceptance-criteria coverage
- AC-1 … steps 1, 2 · AC-2 … steps 3, 4, plus the trash icon label step · AC-3 … steps 5, 6, plus the dialog announcement and Android back steps · AC-4 … steps 6, 7 · AC-5 … step 7 and typecheck · AC-6 … step 8, plus the spoken error and in flight steps · AC-7 … step 9 and the user B SQL step · AC-8 … steps 6, 7 · AC-9 … the whole screen reader and large text group, plus steps 1 and 5 · AC-10 … steps 10, 11 and the Reset SQL step · AC-11 … docs, read `context/AGENTS.md`, spec 0002 follow ups and ADD-15 in `PRD.md`
