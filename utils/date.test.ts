import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Bill } from '../context/BillContext';
import { clampToMonth, formatDate, getBillOccurrencesInInterval, getChosenDay, getChosenDays, isRepeating } from './date';

// Spec 0008: repeats keep the chosen day after a short month.
const bill = (over: Partial<Bill>): Bill => ({
    id: 'b1',
    title: 'Test',
    amount: '10',
    dueDate: '01-30-2027',
    isPaid: false,
    isCleared: false,
    category: 'Other',
    occurrence: 'Every Month',
    dueDays: [30],
    ...over,
});

const range = (b: Bill, startMdY: [number, number, number], endMdY: [number, number, number]) =>
    getBillOccurrencesInInterval(
        b,
        new Date(startMdY[2], startMdY[0] - 1, startMdY[1]),
        new Date(endMdY[2], endMdY[0] - 1, endMdY[1]),
    ).map(formatDate);

describe('getChosenDay', () => {
    const anchor = (m: number, d: number, y = 2027) => new Date(y, m - 1, d);

    it('reads the single due_days day when the saved date is that day or a clamp of it', () => {
        expect(getChosenDay(bill({ dueDays: [30] }), anchor(1, 30))).toBe(30);
        expect(getChosenDay(bill({ dueDays: [30] }), anchor(2, 28))).toBe(30);
        expect(getChosenDay(bill({ dueDays: [31] }), anchor(4, 30))).toBe(31);
    });

    it('falls back to the saved date day when due_days is empty, has several values, or disagrees', () => {
        expect(getChosenDay(bill({ dueDays: [] }), anchor(2, 28))).toBe(28);
        expect(getChosenDay(bill({ dueDays: undefined }), anchor(2, 28))).toBe(28);
        expect(getChosenDay(bill({ dueDays: [15, 30] }), anchor(2, 28))).toBe(28);
        expect(getChosenDay(bill({ dueDays: [15] }), anchor(3, 20))).toBe(20);
        // 28 is not the last day of March, so it is not a clamp of 30
        expect(getChosenDay(bill({ dueDays: [30] }), anchor(3, 28))).toBe(28);
        expect(getChosenDay(bill({ dueDays: [0] }), anchor(3, 20))).toBe(20);
        expect(getChosenDay(bill({ dueDays: [32] }), anchor(3, 20))).toBe(20);
    });

    it('reads Installments from the start date, else the saved date', () => {
        const inst = { occurrence: 'Installments' as const, dueDays: [] };
        expect(getChosenDay(bill({ ...inst, installmentStartDate: '01-31-2027' }), anchor(2, 28))).toBe(31);
        expect(getChosenDay(bill({ ...inst, installmentStartDate: undefined }), anchor(2, 28))).toBe(28);
        expect(getChosenDay(bill({ ...inst, installmentStartDate: '' }), anchor(2, 28))).toBe(28);
    });

    it('trusts the saved date when it disagrees with the Installments start date', () => {
        const inst = { occurrence: 'Installments' as const, dueDays: [], installmentStartDate: '01-31-2027' };
        // 15 is neither the start day nor a clamp of it, so the user moved the due date
        expect(getChosenDay(bill(inst), anchor(2, 15))).toBe(15);
        // 28 is not the last day of March, so it is not a clamp of 31
        expect(getChosenDay(bill(inst), anchor(3, 28))).toBe(28);
        // the same day, and a clamped short month, still read the start day
        expect(getChosenDay(bill(inst), anchor(3, 31))).toBe(31);
        expect(getChosenDay(bill(inst), anchor(4, 30))).toBe(31);
    });
});

describe('clampToMonth', () => {
    it('limits the day to the month length, leap years included', () => {
        expect(formatDate(clampToMonth(2027, 1, 30))).toBe('02-28-2027');
        expect(formatDate(clampToMonth(2028, 1, 30))).toBe('02-29-2028');
        expect(formatDate(clampToMonth(2027, 3, 31))).toBe('04-30-2027');
        expect(formatDate(clampToMonth(2027, 2, 31))).toBe('03-31-2027');
    });
});

describe('Every Month keeps the chosen day (AC-1, AC-3)', () => {
    it('returns to the 30th after February', () => {
        const b = bill({ dueDate: '02-28-2027' });
        expect(range(b, [2, 1, 2027], [5, 31, 2027])).toEqual(['02-28-2027', '03-30-2027', '04-30-2027', '05-30-2027']);
    });

    it('shows February 29 in a leap year', () => {
        const b = bill({ dueDate: '01-30-2028' });
        expect(range(b, [1, 1, 2028], [3, 31, 2028])).toEqual(['01-30-2028', '02-29-2028', '03-30-2028']);
    });

    it('keeps the 31st through 30 day months', () => {
        const b = bill({ dueDate: '01-31-2027', dueDays: [31] });
        expect(range(b, [1, 1, 2027], [5, 31, 2027])).toEqual([
            '01-31-2027', '02-28-2027', '03-31-2027', '04-30-2027', '05-31-2027',
        ]);
    });

    it('still lands on the chosen day after a clamped occurrence was paid (saved date is the clamp)', () => {
        // The bill was advanced to 02-28 by paying; due_days still says 30.
        const b = bill({ dueDate: '02-28-2027', isPaid: true });
        expect(range(b, [3, 1, 2027], [4, 30, 2027])).toEqual(['03-30-2027', '04-30-2027']);
    });
});

describe('fallback to the saved date (AC-2, AC-6)', () => {
    it('behaves as before with empty or several due_days', () => {
        expect(range(bill({ dueDate: '02-28-2027', dueDays: [] }), [2, 1, 2027], [4, 30, 2027]))
            .toEqual(['02-28-2027', '03-28-2027', '04-28-2027']);
        expect(range(bill({ dueDate: '02-28-2027', dueDays: [15, 30] }), [2, 1, 2027], [4, 30, 2027]))
            .toEqual(['02-28-2027', '03-28-2027', '04-28-2027']);
    });

    it('trusts the saved date when due_days disagrees with it', () => {
        expect(range(bill({ dueDate: '03-20-2027', dueDays: [15] }), [3, 1, 2027], [5, 31, 2027]))
            .toEqual(['03-20-2027', '04-20-2027', '05-20-2027']);
    });
});

describe('Every Quarter (AC-1)', () => {
    it('returns to the 30th after a short month', () => {
        const b = bill({ occurrence: 'Every Quarter', dueDate: '02-28-2027' });
        expect(range(b, [2, 1, 2027], [11, 30, 2027])).toEqual(['02-28-2027', '05-30-2027', '08-30-2027', '11-30-2027']);
    });
});

describe('Every Year (AC-4)', () => {
    const yearly = (dueDate: string) => bill({ occurrence: 'Every Year', dueDate, dueDays: [29] });

    it('stays in February in a non leap year and uses the 29th in a leap year', () => {
        expect(range(yearly('02-28-2027'), [1, 1, 2027], [12, 31, 2029])).toEqual(['02-28-2027', '02-29-2028', '02-28-2029']);
    });

    it('never rolls over to March 1', () => {
        const result = range(yearly('02-29-2028'), [1, 1, 2028], [12, 31, 2031]);
        expect(result).toEqual(['02-29-2028', '02-28-2029', '02-28-2030', '02-28-2031']);
        expect(result.some(d => d.startsWith('03-'))).toBe(false);
    });

    it('clamps day 31 in a 30 day month', () => {
        const b = bill({ occurrence: 'Every Year', dueDate: '04-30-2027', dueDays: [31] });
        expect(range(b, [1, 1, 2027], [12, 31, 2028])).toEqual(['04-30-2027', '04-30-2028']);
    });
});

describe('monthly Installments (AC-5)', () => {
    const plan = (over: Partial<Bill> = {}) =>
        bill({
            occurrence: 'Installments',
            dueDays: [],
            installmentRecurrence: 'monthly',
            installmentStartDate: '01-31-2027',
            installmentEndDate: '06-30-2027',
            dueDate: '02-28-2027',
            ...over,
        });

    it('returns to the 31st after a short month', () => {
        expect(range(plan(), [2, 1, 2027], [5, 31, 2027])).toEqual(['02-28-2027', '03-31-2027', '04-30-2027', '05-31-2027']);
    });

    it('uses the saved date day when there is no start date', () => {
        expect(range(plan({ installmentStartDate: undefined }), [2, 1, 2027], [4, 30, 2027]))
            .toEqual(['02-28-2027', '03-28-2027', '04-28-2027']);
    });

    it('keeps a due date the user moved off the start day', () => {
        expect(range(plan({ dueDate: '02-15-2027' }), [2, 1, 2027], [5, 31, 2027]))
            .toEqual(['02-15-2027', '03-15-2027', '04-15-2027', '05-15-2027']);
    });

    it('leaves bi weekly plans alone', () => {
        const b = plan({ installmentRecurrence: 'bi-weekly', installmentStartDate: '01-31-2027', dueDate: '02-14-2027' });
        expect(range(b, [2, 1, 2027], [3, 15, 2027])).toEqual(['02-14-2027', '02-28-2027', '03-14-2027']);
    });
});

describe('other types are unchanged (AC-7)', () => {
    it('One Time returns its own date only', () => {
        const b = bill({ occurrence: 'One Time', isRecurring: false, dueDate: '02-28-2027', dueDays: [] });
        expect(range(b, [1, 1, 2027], [12, 31, 2027])).toEqual(['02-28-2027']);
    });

    it('Every Week and Every Other Week follow the weekday', () => {
        const wk = bill({ occurrence: 'Every Week', dueDate: '03-01-2027', dueDays: [1] });
        expect(range(wk, [3, 1, 2027], [3, 22, 2027])).toEqual(['03-01-2027', '03-08-2027', '03-15-2027', '03-22-2027']);
        // January, so no daylight saving change falls inside the range
        const bi = bill({ occurrence: 'Every Other Week', dueDate: '01-04-2027', dueDays: [1] });
        expect(range(bi, [1, 4, 2027], [2, 1, 2027])).toEqual(['01-04-2027', '01-18-2027', '02-01-2027']);
    });

    it('Twice a Month without two chosen days is still first day and first day plus 15', () => {
        const b = bill({ occurrence: 'Twice a Month', dueDate: '03-05-2027', dueDays: [] });
        expect(range(b, [3, 1, 2027], [4, 30, 2027])).toEqual(['03-05-2027', '03-20-2027', '04-05-2027', '04-20-2027']);
    });
});

// Spec 0009: Twice a Month reads both chosen days.
describe('getChosenDays', () => {
    const anchor = (m: number, d: number, y = 2027) => new Date(y, m - 1, d);
    const twice = (dueDays: number[]) => bill({ occurrence: 'Twice a Month', dueDays });

    it('reads both days in order when the saved date is one of them', () => {
        expect(getChosenDays(twice([1, 20]), anchor(3, 20))).toEqual([1, 20]);
        expect(getChosenDays(twice([1, 20]), anchor(3, 1))).toEqual([1, 20]);
        expect(getChosenDays(twice([25, 10]), anchor(3, 25))).toEqual([10, 25]);
    });

    it('accepts a clamped saved date', () => {
        expect(getChosenDays(twice([15, 30]), anchor(2, 28))).toEqual([15, 30]);
    });

    it('falls back to the saved day and that day plus 15 without two valid chosen days', () => {
        expect(getChosenDays(twice([]), anchor(3, 5))).toEqual([5, 20]);
        expect(getChosenDays(twice([5]), anchor(3, 5))).toEqual([5, 20]);
        expect(getChosenDays(twice([5, 10, 20]), anchor(3, 5))).toEqual([5, 20]);
        expect(getChosenDays(twice([5, 5]), anchor(3, 5))).toEqual([5, 20]);
        expect(getChosenDays(twice([0, 40]), anchor(3, 5))).toEqual([5, 20]);
        expect(getChosenDays(twice([1.5, 20]), anchor(3, 20))).toEqual([5, 20]);
        expect(getChosenDays(twice([25, 10]), anchor(3, 25))).toEqual([10, 25]);
    });

    it('falls back when the saved date is none of the chosen days', () => {
        expect(getChosenDays(twice([1, 20]), anchor(3, 8))).toEqual([8, 23]);
        // 28 is not the last day of March, so it is not a clamp of 30
        expect(getChosenDays(twice([15, 30]), anchor(3, 28))).toEqual([13, 28]);
    });
});

describe('Twice a Month reads both chosen days (spec 0009)', () => {
    const twice = (over: Partial<Bill>) => bill({ occurrence: 'Twice a Month', ...over });

    it('uses a second day that is not 15 days after the first', () => {
        const b = twice({ dueDate: '03-01-2027', dueDays: [1, 20] });
        expect(range(b, [3, 1, 2027], [4, 30, 2027])).toEqual(['03-01-2027', '03-20-2027', '04-01-2027', '04-20-2027']);
    });

    it('is the same whichever of the two days the saved date is on', () => {
        const b = twice({ dueDate: '03-20-2027', dueDays: [1, 20] });
        expect(range(b, [3, 1, 2027], [4, 30, 2027])).toEqual(['03-20-2027', '04-01-2027', '04-20-2027']);
    });

    it('returns to the chosen day after a short month', () => {
        const b = twice({ dueDate: '01-15-2027', dueDays: [15, 30] });
        expect(range(b, [2, 1, 2027], [3, 31, 2027])).toEqual(['02-15-2027', '02-28-2027', '03-15-2027', '03-30-2027']);
    });

    it('shows one occurrence when both days clamp to the same last day', () => {
        const b = twice({ dueDate: '01-30-2027', dueDays: [30, 31] });
        expect(range(b, [2, 1, 2027], [3, 31, 2027])).toEqual(['02-28-2027', '03-30-2027', '03-31-2027']);
    });

    it('keeps the old dates for a bill saved with a day that disagrees with its days', () => {
        const b = twice({ dueDate: '03-08-2027', dueDays: [1, 20] });
        expect(range(b, [3, 1, 2027], [4, 30, 2027])).toEqual(['03-08-2027', '03-23-2027', '04-08-2027', '04-23-2027']);
    });
});

describe('Every Other Week counts calendar days (spec 0010)', () => {
    const original = process.env.TZ;
    beforeAll(() => { process.env.TZ = 'America/New_York'; });
    afterAll(() => {
        if (original === undefined) delete process.env.TZ;
        else process.env.TZ = original;
    });

    const biweekly = (over: Partial<Bill>) =>
        bill({ occurrence: 'Every Other Week', dueDate: '03-01-2027', dueDays: [1], ...over });

    it('is running in a zone with a clock change', () => {
        expect(new Date(2027, 2, 14, 12).getTimezoneOffset()).not.toBe(new Date(2027, 2, 13, 12).getTimezoneOffset());
    });

    it('shows every other Monday after the spring change (AC-1)', () => {
        expect(range(biweekly({}), [3, 1, 2027], [3, 31, 2027])).toEqual(['03-01-2027', '03-15-2027', '03-29-2027']);
        expect(range(biweekly({}), [3, 1, 2027], [4, 30, 2027])).toEqual([
            '03-01-2027', '03-15-2027', '03-29-2027', '04-12-2027', '04-26-2027',
        ]);
    });

    it('shows every other Monday across the autumn change (AC-2)', () => {
        expect(range(biweekly({ dueDate: '10-25-2027' }), [10, 25, 2027], [11, 30, 2027])).toEqual([
            '10-25-2027', '11-08-2027', '11-22-2027',
        ]);
    });

    it('keeps a 14 day step for a bill spanning both changes (AC-3)', () => {
        const dates = getBillOccurrencesInInterval(biweekly({}), new Date(2027, 0, 1), new Date(2027, 11, 31));
        expect(dates.length).toBeGreaterThan(20);
        const first = new Date(2027, 2, 1);
        dates.forEach((d, i) => {
            expect(formatDate(d)).toBe(formatDate(new Date(2027, 2, 1 + 14 * i)));
            expect(d >= first).toBe(true);
        });
    });

    it('counts weeks in blocks of 7 days from the saved date with two weekdays (AC-4)', () => {
        const b = biweekly({ dueDays: [1, 4] });
        expect(range(b, [3, 1, 2027], [3, 31, 2027])).toEqual([
            '03-01-2027', '03-04-2027', '03-15-2027', '03-18-2027', '03-29-2027',
        ]);
    });
});

// Spec 0013: whether a bill repeats comes from its occurrence, never from the saved flag.
describe('repeat comes from the occurrence (spec 0013)', () => {
    // A bill the way mapDbBillToLocal builds it: the flag is always a boolean, never missing.
    const flagStates: Array<[string, Partial<Bill>]> = [
        ['missing', { isRecurring: undefined }],
        ['false', { isRecurring: false }],
        ['true', { isRecurring: true }],
    ];

    it('probe case: Every Month due 12-20-2026 returns three dates with any flag (AC-1)', () => {
        for (const [, flag] of flagStates) {
            const b = bill({ dueDate: '12-20-2026', dueDays: [20], occurrence: 'Every Month', ...flag });
            expect(range(b, [12, 14, 2026], [2, 28, 2027])).toEqual(['12-20-2026', '01-20-2027', '02-20-2027']);
        }
    });

    it('One Time returns only its own date with any flag (AC-2)', () => {
        for (const [, flag] of flagStates) {
            const b = bill({ dueDate: '12-20-2026', dueDays: [], occurrence: 'One Time', ...flag });
            expect(range(b, [12, 14, 2026], [2, 28, 2027])).toEqual(['12-20-2026']);
        }
    });

    const cases: Array<[Bill['occurrence'], Partial<Bill>, number]> = [
        ['Every Week', { dueDays: [0] }, 12],
        ['Every Other Week', { dueDays: [0] }, 6],
        ['Twice a Week', { dueDays: [0, 3] }, 24],
        ['Twice a Month', { dueDays: [5, 20], dueDate: '12-20-2026' }, 4],
        ['Every Quarter', { dueDays: [20] }, 2],
        ['Every Year', { dueDays: [20] }, 1],
        ['Installments', { dueDays: [20], installmentStartDate: '12-20-2026', installmentEndDate: '06-20-2027', installmentRecurrence: 'monthly' }, 3],
    ];

    for (const [occurrence, extra, minCount] of cases) {
        it(`${occurrence} gives the same dates with the flag missing, false and true (AC-3)`, () => {
            const results = flagStates.map(([, flag]) =>
                range(bill({ dueDate: '12-20-2026', occurrence, ...extra, ...flag }), [12, 14, 2026], [6, 30, 2027]));
            expect(results[1]).toEqual(results[0]);
            expect(results[2]).toEqual(results[0]);
            expect(results[0].length).toBeGreaterThanOrEqual(minCount > 1 ? 2 : 1);
        });
    }

    it('Installments with the flag off returns its schedule (AC-3)', () => {
        const b = bill({
            dueDate: '12-20-2026', dueDays: [20], occurrence: 'Installments', isRecurring: false,
            installmentStartDate: '12-20-2026', installmentEndDate: '03-20-2027', installmentRecurrence: 'monthly',
        });
        expect(range(b, [12, 14, 2026], [6, 30, 2027])).toEqual(['12-20-2026', '01-20-2027', '02-20-2027', '03-20-2027']);
    });

    it('a bill with no occurrence is One Time unless the flag is true (AC-4)', () => {
        const none = (flag?: boolean) => bill({ dueDate: '12-20-2026', occurrence: undefined, isRecurring: flag });
        expect(range(none(undefined), [12, 14, 2026], [2, 28, 2027])).toEqual(['12-20-2026']);
        expect(range(none(false), [12, 14, 2026], [2, 28, 2027])).toEqual(['12-20-2026']);
        expect(isRepeating(none(undefined))).toBe(false);
        expect(isRepeating(none(false))).toBe(false);
        expect(isRepeating(none(true))).toBe(true);
    });

    it('isRepeating ignores the flag when an occurrence is set (AC-1, AC-2, AC-5)', () => {
        for (const [, flag] of flagStates) {
            expect(isRepeating(bill({ occurrence: 'Every Month', ...flag }))).toBe(true);
            expect(isRepeating(bill({ occurrence: 'One Time', ...flag }))).toBe(false);
        }
    });
});
