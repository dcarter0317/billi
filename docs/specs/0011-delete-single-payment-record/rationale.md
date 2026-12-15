# 0011. Delete a single payment record from History

Decision record for spec 0011. The build spec is in [index.md](./index.md).

## Context

The product requirements list "Delete individual payment records" (ADD-15) as done, but it is not. Spec 0002 made the `deletePaymentRecord` function honest (it throws on failure and refreshes the transactions), then left the screen for later because no screen calls it (AC-12 of spec 0002, scope item 11).

Today the History screen shows two kinds of rows. Most are payment records from the `transactions` table. A bill that is marked Paid or Cleared but has no record is also shown as a row built from the bill itself. Every row with a linked bill has a trash icon, and that icon deletes the whole bill through the delete bill dialog. A record whose bill was deleted with "keep history" has no bill id, so it has no icon at all and cannot be removed by any route.

The function itself has two gaps. It needs the bill id as well as the record id, so it cannot delete a record that has no bill. And it reports success even when no row matched, because the database call returns no error for a delete that removed nothing.

One more fact shapes the design. History adds a row for every Paid or Cleared bill that has no record. If someone deletes the only record of a bill that is still Paid, a row for that bill appears in its place. That is the existing rule for paid bills without records, and this spec keeps it.

## Options considered

### Option 1: Surface it in History with a two choice menu

Replace the trash icon on record rows with a menu: "Delete payment record" and "Delete bill". Record rows with no bill get one trash icon for the record. The function drops the bill id and reports whether a row was removed.

**Pros**:
- Fixes the real gap: records left behind by "keep history" can be removed.
- The icon stops hiding that it deletes a whole bill.
- Reuses the existing function, the dialog style and the delete policy already on `transactions`.

**Cons**:
- One extra tap to reach "Delete bill" from History (the Bills list and edit screen still have it directly).
- A new dialog and a small hook to build and keep accessible.

### Option 2: Correct the PRD only

Change ADD-15 to "not built" and leave the screens as they are.

**Pros**:
- No code at all.

**Cons**:
- Records kept after a bill delete can never be removed.
- A wrong record can only be fixed by deleting its whole bill.

### Option 3: Delete from the edit screen only

Add a delete action to the installment payment list on the edit screen (ADD-14).

**Pros**:
- The user is already looking at one bill's payments.

**Cons**:
- Records with no bill have no edit screen, so the orphan problem stays.
- Only installment bills show that list, so most records could not be removed.

## Rationale

The gap is concrete. Spec 0002 added "keep history" on purpose, and that choice creates records with no bill, and History is the only place they appear. A fix that lives anywhere else (the edit screen) cannot reach them, and correcting the PRD leaves them stuck. So the action belongs in History.

The menu beats a second icon on the row because a phone row is already crowded, and two trash style icons next to each other invite the wrong tap on an action that cannot be undone. It beats changing the one icon to mean "record" because that would quietly move bill delete away from the screen where users have learned to find it.

Leaving the bill alone when its record is deleted (the engineer's choice) is the safest rule: turning Paid off would also have to undo the due date for recurring bills and the paid count for installments, and spec 0003 already owns that logic through Undo Paid. The dialog says plainly that the bill stays Paid so the result is no surprise.
