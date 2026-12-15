# 0012 Rationale: Bill reminders on the device

## Context

Billi had no way to prompt a user before a bill came due, and the status pill and the Home summary only help when the app is already open. Local reminders were built first, with no spec, using `expo-notifications` (`services/notifications.ts`, `hooks/useBillReminders.ts`). That left decisions unwritten, and the scope item for notifications asked for more than was built: push notifications and "mark paid from a notification".

The forces that shaped the decision:
- The team is one engineer, the stack is Expo with Clerk and Supabase, and there is no server code of their own to run on a schedule.
- iOS keeps at most 64 pending local notifications, so a long window needs a refresh strategy.
- The pay flow in `BillContext` already keeps a bill and its payment record in agreement (spec 0003). A reminder action must reuse it, not copy it.
- A notification action cannot reach the signed in user's token while the app is closed, because Clerk and Supabase are set up in the running app.
- The PRD says "push notifications", but the built behavior is local, so the name and the scope drifted apart.

Not deciding leaves the cap going stale, taps going nowhere, and the scope claiming work that no one has designed.

## Options considered

The first build was made without comparing alternatives. The engineer confirmed they did not weigh any, and chose local scheduling because it needs no backend work or push tokens. Options considered at the original decision were not documented at decision time. The options below are the ones weighed now.

### Option 1: Local reminders on the device, extended

Schedule reminders on the phone, rebuild the schedule when the local day changes (which includes coming to the front on a new day), carry the bill id in each reminder, handle taps and a "Mark paid" action inside the running app.

**Pros**:
- No server, no push tokens, no credentials. Works offline.
- Bill data stays on the device.
- Reuses the existing pay flow and edit route.

**Cons**:
- Cap of 60, and it only refreshes when the app runs.
- Nothing on web or on a device that has not opened the app.

### Option 2: Server push (Expo push service, or a database scheduled job that sends pushes)

A backend decides what to send and when, and a push service delivers it.

**Pros**:
- Reaches a user who never opens the app. No 64 notification limit.
- Can work across devices and could reach web.

**Cons**:
- Needs push tokens stored per device, a scheduler, credentials for the push services, and handling of stale tokens.
- Sends bill titles and amounts through a third party.
- Does not work offline, and is a lot of new moving parts for one engineer.

### Option 3: Local reminders plus a background refresh task

Same as Option 1, plus `expo-background-task` so the schedule refreshes without the user opening the app.

**Pros**:
- Closes the stale cap gap even if the app stays closed.

**Cons**:
- The operating system decides when background tasks run, so the guarantee is weak, and it adds a native module and platform limits.
- The task cannot easily use the signed in session, so it would need bills cached outside the app's state.

## Decision record for the four open questions

| Question | Chosen | Runner up | Why |
|---|---|---|---|
| When to top up past the 60 cap | When the local day changes (including a return to the front on a new day), on top of changes | A background task | Cheap, reliable, and fixes the common case. The background task only guesses at when it runs. |
| What a tap does | Open the bill's edit screen, plus a "Mark paid" action button | Open the bill only | The scope asked to close the loop from a notification. The action opens the app, so it needs no background token. |
| How "Mark paid" runs | `opensAppToForeground: true`, handled in the running app | Run in the background with a task manager | Background code would need the Clerk token and a fresh Supabase client with no bills in memory, and a failure would be silent. |
| Local or push | Stay local, and name it "Bill reminders" | Add a push path later in this spec | Matches why it was built and avoids a design for a need no one has yet. A later spec can add push. |
| Time of day | Fixed 9:00 local | A setting | One less column, migration and picker. Easy to add if people ask. |

The engineer picked each recommended option above.

## Rationale

Option 1 is the right size for the forces. The team is one engineer with no server, the data is personal money data the engineer would rather not send to a push service, and the gap that hurts (a stale cap) is fixed by a cheap refresh on a new day. Server push solves a problem nobody has shown yet (users who never open the app) and costs a scheduler, tokens and credentials. A background task is the middle path, but the operating system decides when it runs, so it adds a native dependency without a firm guarantee.

The "Mark paid" action opens the app on purpose. The pay flow needs the signed in session, the loaded bills and the error handling from spec 0003. Running that in a headless background context would fail quietly when the token is stale, and an honest failure matters more here than saving one tap. Putting `billId` and the occurrence `dueDate` in each reminder gives the handler everything it needs without a lookup by title.

`toggleBillStatus` toggles, so a reminder for an already paid bill could undo a payment if it called it blindly. The spec therefore requires an "already paid" check first. That one rule is the main reason the action is specified at all, not left to the build.

The engineer expressed no preference that conflicts with this. Their stated reason for local scheduling (no backend work, no push tokens) is the same reason this spec keeps it.
