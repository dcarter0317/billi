import type { Bill } from '../context/BillContext';
import { parseDate } from './date';
import type { Transaction } from '../types';

/** The one status a bill shows everywhere (spec 0003). Derived, never stored. */
export type BillStatus = 'overdue' | 'dueSoon' | 'upcoming' | 'paid' | 'cleared';

/** Fields the status needs, so a projected occurrence can be passed with its own date and flags. */
type StatusInput = Pick<Bill, 'isPaid' | 'isCleared' | 'dueDate'>;

const DAY_MS = 24 * 60 * 60 * 1000;

const localMidnight = (date: Date) => {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
};

/** Whole days from today to the due date (negative once it is past), on the device's local day. */
export const daysUntilDue = (dueDate: string, today: Date = new Date()): number =>
    Math.round((localMidnight(parseDate(dueDate)).getTime() - localMidnight(today).getTime()) / DAY_MS);

/**
 * Derives the display status. Order: Cleared, Paid, Overdue (due before today),
 * Due soon (today up to `dueSoonDays` days ahead), otherwise Upcoming.
 * A legacy bill with Cleared on and Paid off shows Cleared.
 */
export const getBillStatus = (bill: StatusInput, dueSoonDays: number, today: Date = new Date()): BillStatus => {
    if (bill.isCleared) return 'cleared';
    if (bill.isPaid) return 'paid';
    const days = daysUntilDue(bill.dueDate, today);
    if (days < 0) return 'overdue';
    if (days <= dueSoonDays) return 'dueSoon';
    return 'upcoming';
};

/** Cleared and Paid bills both count as settled. */
export const isSettled = (status: BillStatus) => status === 'paid' || status === 'cleared';

/** Unpaid and not cleared with a due date before today. */
export const isOverdue = (bill: StatusInput, dueSoonDays: number, today: Date = new Date()) =>
    getBillStatus(bill, dueSoonDays, today) === 'overdue';

export const BILL_STATUS_META: Record<BillStatus, { label: string; icon: string }> = {
    overdue: { label: 'Overdue', icon: 'alert-circle' },
    dueSoon: { label: 'Due soon', icon: 'clock-alert-outline' },
    upcoming: { label: 'Upcoming', icon: 'calendar-clock' },
    paid: { label: 'Paid', icon: 'check-circle' },
    cleared: { label: 'Cleared', icon: 'check-all' },
};

/** Status colors by theme. Color never carries the meaning alone: the pill also has a label and icon. */
export const getBillStatusColor = (status: BillStatus, theme: any): string => {
    switch (status) {
        case 'overdue':
            return theme.dark ? theme.colors.error : '#B71C1C';
        case 'dueSoon':
            return theme.dark ? theme.colors.warning : '#E65100';
        case 'upcoming':
            return theme.colors.onSurfaceVariant;
        default:
            return theme.dark ? theme.colors.success : '#1B5E20';
    }
};

/** Shown when a protected record's trash button is pressed (spec 0011). */
export const PROTECTED_RECORD_MESSAGE =
    "This record backs the bill's Paid status. Turn Paid off on the Bills list to remove it.";

/**
 * A payment record is protected while its bill still exists, the bill is Paid or Cleared,
 * and the record is the bill's newest one (spec 0011). Deleting it would leave the flag on
 * with no record behind it. Records with no bill (history kept after a delete) are never
 * protected. A tie on the newest time protects both, so the rule errs on the safe side.
 */
export const isProtectedRecord = (
    record: Pick<Transaction, 'id' | 'bill_id' | 'transaction_date'>,
    bill: Pick<Bill, 'isPaid' | 'isCleared'> | undefined,
    allRecords: Pick<Transaction, 'id' | 'bill_id' | 'transaction_date'>[],
): boolean => {
    if (!record.bill_id || !bill || !(bill.isPaid || bill.isCleared)) return false;
    const time = new Date(record.transaction_date).getTime();
    return !allRecords.some(other =>
        other.id !== record.id &&
        other.bill_id === record.bill_id &&
        new Date(other.transaction_date).getTime() > time);
};
