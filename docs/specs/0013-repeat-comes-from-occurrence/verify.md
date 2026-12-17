# Verify: Repeat comes from the occurrence · spec 0013 · updated 2026-12-16
_Steps derived from spec 0013 acceptance criteria. A step marked [x] was run on the web build (Chromium, signed in, local dev server) on 2026-12-16; the rest are still open._

Use bills named "ZZ-TEST …" in your real account and delete them afterwards. The add bill form never sets `is_recurring`, so every bill created through it is the flag off case.

## UI / manual
- [x] Add an Every Month bill through the form (due day 20), open Bills → it shows "Due 12-20-2026" and the **Recurring** badge → AC-5 (web 2026-12-16, "ZZ-TEST Monthly")
- [x] Add an Every Week bill (Saturday), open Home, tap **Next Pay Period** (01-01-2027 to 01-14-2027) → the bill is listed for 01-02-2027 and 01-09-2027, and Outstanding adds both → AC-3, AC-6 (web 2026-12-16: $8.88 = 2 × $3.33 + $2.22 for a monthly bill due 01-10-2027)
- [x] Bills screen shows the Recurring badge on the weekly and both monthly test bills → AC-5 (web 2026-12-16)
- [x] A One Time bill has no Recurring badge → AC-5 (web 2026-12-16: existing One Time bill Paypal)
- [x] An Installments bill has no Recurring badge → AC-5 (web 2026-12-16: existing bill AMEX, "0 of 12 payments made")
- [~] An Every Month bill saved with the flag off shows next month on the Bills and Home screens → AC-6 (web 2026-12-16: the weekly bill showed its projected dates on Home. A monthly projection was not seen, because the Bills month picker only offers months of 2026 and the Home Next Pay Period window (01-01-2027 to 01-14-2027) holds no 20th. Same code path as the weekly check)
- [ ] One of the 2 Every Month and 1 Every Quarter bills already in the database with the flag off now shows future dates → AC-6, AC-7
- [ ] A monthly bill saved with the flag off gets a reminder for next month (iOS or Android) → AC-6 (see spec 0012 verify.md)

## Commands
- [ ] `npm test` includes the `utils/date.test.ts` cases: same dates with the flag missing, `false` and `true` for each occurrence; One Time with the flag `true`; no occurrence → AC-1, AC-2, AC-3, AC-4 (not re-run here; 0012 verify.md records 211 passed on 2026-12-14)

## Docs
- [ ] `utils/AGENTS.md` says whether a bill repeats comes from its occurrence, not the saved flag → AC-8

## Cleanup
- The 3 ZZ-TEST bills were deleted (with history, none existed) and a search for "ZZ-TEST" found nothing (web 2026-12-16).

## Not covered
- AC-7 (no database change, no data rewritten) was not checked against the database.
- The Follow-up item in the spec, confirming a new bill saves `is_recurring = false`, was not checked. The web run did not read the database.

## Acceptance-criteria coverage
- AC-1, AC-2, AC-4 … unit tests only · AC-3 … weekly bill on Home (web), unit tests · AC-5 … badge steps (web) · AC-6 … weekly projection (web), monthly projection and reminder open · AC-7 … open · AC-8 … docs step open
