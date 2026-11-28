# Verify: Bill editing and deletion · spec 0002 · updated 2026-11-23
_Steps derived from spec 0002 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

Before you start: confirm production already has the `delete_bill` function and that `transactions.bill_id` allows empty (query `pg_proc` and `information_schema.columns`). Delete steps cannot pass without it. Do not paste the function into the Supabase SQL editor to "make sure": that replaces the live definition outside the migration history. If it is missing, add it as a migration (see [supabase/README.md](../../../supabase/README.md)) and try it on the local database first.

## UI / manual
- [x] Bills tab → tap delete on a bill with 3 payment records → dialog names the bill, shows the amount and "3 payment records are linked to it", offers Delete bill and history, Delete bill, keep history, Cancel → AC-1
- [x] Same dialog, turn the network off before it opens → dialog still opens with "This will also affect any payment records for this bill." and the same three actions → AC-1
- [x] Delete an installment bill with 3 of 12 paid → dialog shows "3 of 12 installments paid"; with no total set it shows "3 installments paid" → AC-2
- [x] Choose Delete bill, keep history → bill gone, History tab still lists its 3 records with the saved title, amount, category and date → AC-3, AC-5
- [x] Choose Delete bill and history → bill and its records both gone → AC-3
- [x] Turn the network off, delete a bill in the middle of the list → bill returns to the same position and the error "Couldn't delete this bill. Check your connection and try again." appears → AC-4
- [x] Delete a bill on one device, then delete the same bill on a second device that still shows it → no error, bill disappears, no ghost bill after a refresh → AC-4
- [x] Open edit on a bill → Delete bill button (edit mode only, not on Add Bill) → dialog appears on top of the modal on iOS → goes back with no "no longer exists" flash → AC-5, AC-10 (iOS Simulator, iPhone 17 Pro, 2026-11-26)
- [x] Run delete from the Bills list in a browser (web) → dialog appears and works → AC-5
- [x] History tab → delete icon on a row linked to a bill → same dialog, list refetches after → AC-5
- [~] Delete a bill that has a reminder due today → no notification fires; after a failed delete its reminder still exists → AC-6 (iOS Simulator 2026-11-26: reminder was scheduled for a monthly bill, and the scheduled set was empty after the delete. A real notification firing and the failed-delete case (offline) were not run)
- [x] Edit a monthly bill's amount → earlier History records keep their old amount → AC-7
- [x] Edit and save with the network off → stays on the form with your changes, shows "Couldn't save your changes. Check your connection and try again.", list unchanged, never "Bill updated" → AC-8
- [x] Open edit on a bill, delete it on another device, then save → "This bill no longer exists", bill removed from list, screen closes → AC-8, AC-10
- [x] Open edit by link on a cold start → no false "no longer exists" before bills load → AC-10
- [x] Open edit, change a field, press Cancel → Keep editing or Discard prompt; also via header back, Android system back, iOS swipe down (swipe is blocked while changed) → AC-9 (iOS Simulator 2026-11-26: Cancel, Keep editing, Discard and the blocked swipe all pass. The edit modal has no header back button. Android emulator 2026-11-28: system back on a clean form leaves with no prompt; after an edit it shows "Discard changes?" (the first back only closes the keyboard); Keep editing keeps the edit; Discard returns to the list with the saved amount unchanged)
- [x] Open edit, change a field, undo it, press Cancel → no prompt. Open edit and change nothing → no prompt → AC-9
- [x] Web: change a field, reload the tab → browser warning → AC-9 (Chrome, 2026-11-26: probed with a synthetic `beforeunload` event, since a real native dialog would block automation. Clean form: not intercepted. After one edit: intercepted. The native warning itself was not seen)
- [x] Double tap Save, and double tap a delete action → only one runs; Save stays disabled after success until the screen closes → AC-11
- [~] Screen reader on both dialogs → title, amount and consequences are read; Cancel (delete dialog) and Keep editing (discard dialog) are focused first; destructive buttons have their own labels → AC-13 (web default focus passed, see the step below. Web DOM check 2026-11-26: both dialogs are role=dialog, aria-modal=true, with body text naming bill, amount and consequences and per-button labels, but neither had an accessible name. Fixed 2026-11-26 with an aria-label on both Modals, rechecked on web for the delete dialog (name "Delete bill?", Cancel still focused); the discard dialog rechecked on web 2026-11-28: name "Discard changes?", aria-modal true, Keep editing focused. iOS Simulator tree 2026-11-26: both dialogs expose title, body text and each button as separate elements in reading order with the distinct labels. Spoken output with VoiceOver or TalkBack, and which element gets initial focus on native, are still unchecked)
- [x] Load the edit URL cold (full page load, no tapping through from the list) → header back, Discard after a change, and the close after a delete all land on the Home tab instead of doing nothing → AC-9, AC-10, AC-5 (added 2026-11-23 after review finding 1)
- [x] Open the delete dialog and the discard prompt on web, then read the focused element → Cancel and Keep editing have focus, not the first destructive button → AC-13 (added 2026-11-23 after review finding 2)

## Commands
- [x] `npx tsc --noEmit` → no errors → all
- [~] Cross user check, on the **local** database after `npm run db:reset` (never on production). The SQL editor runs as `postgres`, which skips row level security, so a plain call would really delete the other user's bill. Act as a user instead: `begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"user_seed_a","role":"authenticated"}', true); select public.delete_bill('<a bill id owned by user_seed_b>', true); rollback;` → raises "bill not found" (P0002) and nothing changes → AC-3 (it is not recorded which role the earlier pass ran as, so redo it locally once the seed data and baseline migration exist)
- [x] Make the function fail midway on a **local or throwaway** database (for example, temporarily raise an exception after the history step), then restore it by replaying the migration (`npm run db:reset`) → no history rows change → AC-3. Never leave the broken definition in place: bill deletes would keep failing

## Value sourcing coverage
- [x] Dialog title and amount come from the bill in context; from History with the bill missing from context they come from the transaction → Value sourcing: Delete dialog
- [x] Record count changes when you add or remove payments before opening the dialog (count query runs on open, not cached) → Value sourcing: record count
- [x] Installments line only appears for Installments bills with paid above 0 → Value sourcing: installments line
- [x] Amount in the dialog follows the currency preference (change currency in Settings, reopen the dialog) → Value sourcing: dialog amount
- [x] Rollback position matches the original index with a search or filter active → Value sourcing: rollback position
- [x] Open edit and wait; the dirty flag stays off until you change something (fill effects do not count), including for installment bills whose totals and end date recompute on load → Value sourcing: unsaved changes flag
- [x] "No longer exists" never shows during this screen's own delete, and only after the first bills load → Value sourcing: Bill no longer exists

## Acceptance-criteria coverage
- AC-1 … steps 1, 2 · AC-2 … step 3 · AC-3 … steps 4, 5, plus both SQL checks · AC-4 … steps 6, 7 · AC-5 … steps 4, 8, 9, 10 · AC-6 … step 11 · AC-7 … step 12 · AC-8 … steps 13, 14 · AC-9 … steps 16, 17, 18 · AC-10 … steps 8, 14, 15 · AC-11 … step 19 · AC-12 … not reachable from any screen (follow up); read `deletePaymentRecord` in `context/BillContext.tsx` · AC-13 … step 20
