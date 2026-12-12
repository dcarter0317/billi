import { describe, expect, it } from 'vitest';
import { daysUntilDue, getBillStatus, isOverdue, isSettled } from './billStatus';

// Local noon on 2026-12-12, so every date below is compared on the local day (spec 0003).
const today = new Date(2026, 11, 12, 12, 0, 0);
const bill = (dueDate: string, isPaid = false, isCleared = false) => ({ dueDate, isPaid, isCleared });

describe('getBillStatus', () => {
    it('shows Overdue for yesterday, Due soon for today, Upcoming past the window', () => {
        expect(getBillStatus(bill('12-11-2026'), 3, today)).toBe('overdue');
        expect(getBillStatus(bill('12-12-2026'), 3, today)).toBe('dueSoon');
        expect(getBillStatus(bill('12-15-2026'), 3, today)).toBe('dueSoon');
        expect(getBillStatus(bill('12-16-2026'), 3, today)).toBe('upcoming');
    });

    it('moves the Due soon boundary with the reminder days', () => {
        expect(getBillStatus(bill('12-17-2026'), 3, today)).toBe('upcoming');
        expect(getBillStatus(bill('12-17-2026'), 5, today)).toBe('dueSoon');
        expect(getBillStatus(bill('12-12-2026'), 0, today)).toBe('dueSoon');
        expect(getBillStatus(bill('12-13-2026'), 0, today)).toBe('upcoming');
    });

    it('Cleared wins over Paid, and a legacy Cleared unpaid bill shows Cleared', () => {
        expect(getBillStatus(bill('12-01-2026', true, true), 3, today)).toBe('cleared');
        expect(getBillStatus(bill('12-01-2026', false, true), 3, today)).toBe('cleared');
        expect(getBillStatus(bill('12-01-2026', true, false), 3, today)).toBe('paid');
    });

    it('follows the local day: just after midnight is a new day, 23:59 is not', () => {
        const late = new Date(2026, 11, 12, 23, 59, 59);
        const early = new Date(2026, 11, 13, 0, 0, 1);
        expect(getBillStatus(bill('12-12-2026'), 3, late)).toBe('dueSoon');
        expect(getBillStatus(bill('12-12-2026'), 3, early)).toBe('overdue');
    });
});

describe('daysUntilDue', () => {
    it('counts whole local days, negative once past', () => {
        expect(daysUntilDue('12-12-2026', today)).toBe(0);
        expect(daysUntilDue('12-15-2026', today)).toBe(3);
        expect(daysUntilDue('12-10-2026', today)).toBe(-2);
    });

    it('stays whole across a month and year boundary', () => {
        expect(daysUntilDue('01-01-2027', today)).toBe(20);
    });
});

describe('isOverdue / isSettled', () => {
    it('only unpaid, uncleared bills before today are overdue', () => {
        expect(isOverdue(bill('12-11-2026'), 3, today)).toBe(true);
        expect(isOverdue(bill('12-11-2026', true), 3, today)).toBe(false);
        expect(isOverdue(bill('12-11-2026', false, true), 3, today)).toBe(false);
        expect(isOverdue(bill('12-12-2026'), 3, today)).toBe(false);
    });

    it('treats paid and cleared as settled', () => {
        expect(isSettled('paid')).toBe(true);
        expect(isSettled('cleared')).toBe(true);
        expect(isSettled('overdue')).toBe(false);
    });
});
