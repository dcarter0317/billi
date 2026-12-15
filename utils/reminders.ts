import type { Bill } from '../context/BillContext';
import { formatDate, getBillOccurrencesInInterval, parseDate } from './date';

// Kept apart from services/notifications.ts, which loads react-native and expo-notifications and so cannot run under Vitest.

export const HORIZON_DAYS = 30;
export const REMINDER_HOUR = 9;
// iOS keeps at most 64 pending local notifications
export const MAX_SCHEDULED = 60;
export const REMINDER_CATEGORY = 'bill-reminder';
export const MARK_PAID_ACTION = 'mark-paid';

/** What a reminder carries so a tap or the "Mark paid" button can act on it (spec 0012). */
export interface ReminderData {
    billId: string;
    /** The occurrence date, written like bill.dueDate (MM-DD-YYYY) */
    dueDate: string;
}

export interface Reminder {
    at: Date;
    title: string;
    body: string;
    data: ReminderData;
}

const atReminderHour = (day: Date, daysBefore: number) => {
    const d = new Date(day);
    d.setDate(d.getDate() - daysBefore);
    d.setHours(REMINDER_HOUR, 0, 0, 0);
    return d;
};

const isFinishedInstallments = (bill: Bill) =>
    bill.occurrence === 'Installments' &&
    bill.totalInstallments != null && (bill.paidInstallments || 0) >= bill.totalInstallments;

/** Reminders for every unpaid occurrence in the next 30 days, soonest first. */
export function buildReminders(bills: Bill[], reminderDays: number, currencySymbol: string, now = new Date()): Reminder[] {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + HORIZON_DAYS + reminderDays);

    const reminders: Reminder[] = [];
    for (const bill of bills) {
        if (isFinishedInstallments(bill)) continue;

        const currentDue = parseDate(bill.dueDate);
        currentDue.setHours(0, 0, 0, 0);
        const detail = `${bill.title} · ${currencySymbol}${bill.amount}`;

        for (const due of getBillOccurrencesInInterval(bill, start, end)) {
            // isPaid and isCleared only describe the current due date
            const settled = (bill.isPaid || bill.isCleared) && due.getTime() === currentDue.getTime();
            if (settled) continue;

            const data: ReminderData = { billId: bill.id, dueDate: formatDate(due) };
            if (reminderDays > 0) {
                reminders.push({
                    at: atReminderHour(due, reminderDays),
                    title: 'Bill coming up',
                    body: `${detail} is due in ${reminderDays} ${reminderDays === 1 ? 'day' : 'days'}`,
                    data,
                });
            }
            reminders.push({ at: atReminderHour(due, 0), title: 'Bill due today', body: detail, data });
        }
    }

    return reminders
        .filter(r => r.at > now)
        .sort((a, b) => a.at.getTime() - b.at.getTime())
        .slice(0, MAX_SCHEDULED);
}

export type MarkPaidOutcome = 'missing' | 'already-paid' | 'stale' | 'earlier-unpaid' | 'pay';

const midnight = (d: Date) => {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
};

/**
 * Decides what "Mark paid" on a reminder may do (spec 0012, AC-8). It only ever pays: anything else
 * leaves the bill alone. `toggleBillStatus` toggles and moves the bill for a different date, so the
 * caller must call it only on `pay`. Days are compared as dates, never as raw text.
 */
export function decideMarkPaid(bill: Bill | undefined, reminderDueDate: string): MarkPaidOutcome {
    if (!bill) return 'missing';
    if (isFinishedInstallments(bill)) return 'already-paid';

    const reminderDay = midnight(parseDate(reminderDueDate));
    const currentDay = midnight(parseDate(bill.dueDate));
    if (Number.isNaN(reminderDay.getTime()) || Number.isNaN(currentDay.getTime())) return 'stale';

    const reminderTime = reminderDay.getTime();
    const currentTime = currentDay.getTime();
    const currentSettled = bill.isPaid || bill.isCleared;

    if (reminderTime < currentTime) return 'stale';

    if (reminderTime === currentTime) return currentSettled ? 'already-paid' : 'pay';

    // A later day must still be one of the bill's due days (the date, days or repeat setting may have changed)
    if (getBillOccurrencesInInterval(bill, reminderDay, reminderDay).length === 0) return 'stale';

    // Paying does not move dueDate forward, so an unpaid day can sit between the paid current day and a later reminder
    if (!currentSettled) return 'earlier-unpaid';
    const dayAfterCurrent = new Date(currentDay);
    dayAfterCurrent.setDate(dayAfterCurrent.getDate() + 1);
    const next = getBillOccurrencesInInterval(bill, dayAfterCurrent, reminderDay)[0];
    return next && next.getTime() === reminderTime ? 'pay' : 'earlier-unpaid';
}

export const MARK_PAID_MISSING_MESSAGE = 'That bill no longer exists.';
export const markPaidMessage = {
    done: (title: string) => `${title} marked paid`,
    alreadyPaid: (title: string) => `${title} is already marked paid`,
    stale: (title: string) => `This reminder is out of date. Open the Bills tab to see ${title}.`,
    earlierUnpaid: (title: string) => `${title} has an earlier due date that is not paid yet. Open the Bills tab to pay it first.`,
    failed: (title: string) => `Could not save the payment for ${title}. Try again from the Bills tab.`,
};
