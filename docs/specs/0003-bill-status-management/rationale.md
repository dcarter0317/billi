# Rationale: 0003. Clear bill status from existing flags

_Decision history for [spec 0003](./index.md). Not build input._

## Context

The status of a bill is spread over three places. Two saved flags (`isPaid`, `isCleared`) live on the bill. Overdue and due soon are worked out in `getBillAlertStatus` in `utils/date.ts` and shown only as a badge on the Bills tab. A separate color helper, `getBillStatusColor`, uses a different day rule (`Math.ceil` against the current time) than the badge rule (midnight comparison), so the color and the badge can disagree around the due date.

The paid flow has three gaps. `recordTransaction` swallows its own errors, so the switch can say Paid while History has no record. Turning Paid off does not remove the record it created, so a toggle on and off can double count in totals. The two flags are independent, so a bill can be Cleared and not Paid. Records are kept one per bill per day: paying and then clearing upgrades the same record from PAID to CLEARED. That "today" check uses the UTC date, which differs from the user's local day in the evening for most time zones.

Status filters only offer All, Paid and Unpaid (`BillStatusFilter` in `hooks/useBillFilters.ts`, rendered by `components/FilterBar.tsx`). The Home tab hides settled bills but does not call attention to overdue ones.

## Options considered

### Option 1: Derive status from the existing flags and due date

Keep `isPaid` and `isCleared` as the only saved state. A single helper works out the display state from the flags, the due date and the reminder days setting.

**Pros**:

- No migration and no database change, and nothing to go out of date at midnight.
- Fixes the color and badge disagreement by using one rule.

**Cons**:

- Overdue cannot be queried in the database, so filtering happens in the app. Fine at personal bill volumes.

### Option 2: Save a status column on each bill

Add a `status` column and keep it current whenever bills change.

**Pros**:

- Easy to read and query.

**Cons**:

- Overdue changes with time, not with user action, so the value drifts without a scheduled job.
- Needs a migration, and SQL is not under version control yet (scope item 9).

### Option 3: Drop Cleared, keep only Paid

**Pros**:

- Simplest model.

**Cons**:

- Removes a feature already built and used, and changes History and totals.

## Rationale

The status the user cares most about, overdue, depends on today's date, so saving it invites stale data and needs a job to refresh it. Deriving it from two flags that already exist costs no migration, which matters because SQL is not yet kept in the repo. The existing reminder days setting already defines "soon" for the badge, so reusing it keeps one number for the user to understand.

Cleared implies Paid because two independent flags can contradict each other, and the payment record already treats clearing as an upgrade of the paid record. Removing the record on undo follows the same logic: the record is the proof of payment, so it should exist exactly when the bill is Paid. The runner up for finding the record, storing a record id on the bill, would be exact but needs a new column; matching the PAID record from the user's local today is enough because records are one per bill per day.
