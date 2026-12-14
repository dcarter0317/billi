import { describe, it, expect } from 'vitest';
import {
    OCCURRENCES,
    OCCURRENCE_INFO,
    OCCURRENCE_GROUPS,
    getOrdinalSuffix,
    getRequiredDayCount,
    getDayPickerHint,
    toggleDueDay,
    describeRecurrence,
    calculateNextDueDate,
    calculateInstallmentEndDate,
    calculateRemainingBalance,
    buildBillPayload,
    isWeekly,
    type BillFormValues,
} from './billForm';

// Spec 0005 (day rules, grouped picker, summary line) and spec 0006 (One Time) coverage.
// Spec 0007 month rules live in billForm.test.ts.
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d);
const fmt = (d: Date) =>
    `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${d.getFullYear()}`;

describe('occurrence table and picker groups', () => {
    it('shows the 9 types in the five groups, in order', () => {
        // covers: AC-1 (spec 0005)
        expect(OCCURRENCE_GROUPS.map(g => g.title)).toEqual(['Once', 'Weekly', 'Monthly', 'Yearly', 'Payment plan']);
        expect(OCCURRENCE_GROUPS.map(g => g.options)).toEqual([
            ['One Time'],
            ['Every Week', 'Every Other Week', 'Twice a Week'],
            ['Every Month', 'Twice a Month', 'Every Quarter'],
            ['Every Year'],
            ['Installments'],
        ]);
    });

    it('lists every occurrence exactly once across the groups, and each has a hint', () => {
        // covers: AC-1 (spec 0005)
        const grouped = OCCURRENCE_GROUPS.flatMap(g => g.options);
        expect([...grouped].sort()).toEqual([...OCCURRENCES].sort());
        expect(new Set(grouped).size).toBe(9);
        for (const o of OCCURRENCES) expect(OCCURRENCE_INFO[o].hint.length, o).toBeGreaterThan(0);
    });
});

describe('getRequiredDayCount', () => {
    it('asks for exactly 1 day on the one day types', () => {
        // covers: AC-2 (spec 0005)
        for (const o of ['Every Week', 'Every Other Week', 'Every Month', 'Every Quarter', 'Every Year']) {
            expect(getRequiredDayCount(o), o).toBe(1);
        }
    });

    it('asks for exactly 2 days on the two day types', () => {
        // covers: AC-2 (spec 0005)
        expect(getRequiredDayCount('Twice a Week')).toBe(2);
        expect(getRequiredDayCount('Twice a Month')).toBe(2);
    });

    it('does not ask for an exact count on One Time, Installments or an unknown value', () => {
        // covers: AC-2 (spec 0005)
        expect(getRequiredDayCount('One Time')).toBeNull();
        expect(getRequiredDayCount('Installments')).toBeNull();
        expect(getRequiredDayCount('Whenever')).toBeNull();
    });
});

describe('isWeekly', () => {
    it('is true only for the weekday based types', () => {
        expect(isWeekly('Every Week')).toBe(true);
        expect(isWeekly('Every Other Week')).toBe(true);
        expect(isWeekly('Twice a Week')).toBe(true);
        for (const o of ['One Time', 'Every Month', 'Twice a Month', 'Every Quarter', 'Every Year', 'Installments']) {
            expect(isWeekly(o), o).toBe(false);
        }
    });
});

describe('getDayPickerHint', () => {
    it('says the exact count with the right noun', () => {
        // covers: AC-2 (spec 0005)
        expect(getDayPickerHint('Every Week')).toBe('Pick 1 weekday');
        expect(getDayPickerHint('Twice a Week')).toBe('Pick 2 weekdays');
        expect(getDayPickerHint('Every Month')).toBe('Pick 1 day');
        expect(getDayPickerHint('Twice a Month')).toBe('Pick 2 days');
    });

    it('falls back to a free pick for Installments, and never shows "day(s)"', () => {
        // covers: AC-2 (spec 0005)
        expect(getDayPickerHint('Installments')).toBe('Pick the day it is due');
        for (const o of OCCURRENCES) expect(getDayPickerHint(o), o).not.toContain('day(s)');
    });
});

describe('toggleDueDay', () => {
    it('replaces the old pick on a 1 day type', () => {
        // covers: AC-2 (spec 0005)
        expect(toggleDueDay([5], 12, 'Every Month')).toEqual([12]);
        expect(toggleDueDay([], 3, 'Every Week')).toEqual([3]);
    });

    it('keeps the tapped day on a 1 day type even if it was already picked', () => {
        // covers: AC-2 (spec 0005): tapping again must not leave the picker empty
        expect(toggleDueDay([12], 12, 'Every Month')).toEqual([12]);
    });

    it('adds up to 2 days on a 2 day type, keeping pick order', () => {
        // covers: AC-2 (spec 0005)
        expect(toggleDueDay([], 15, 'Twice a Month')).toEqual([15]);
        expect(toggleDueDay([15], 1, 'Twice a Month')).toEqual([15, 1]);
    });

    it('drops the earliest pick when a third is chosen on a 2 day type', () => {
        // covers: AC-2 (spec 0005)
        expect(toggleDueDay([15, 1], 20, 'Twice a Month')).toEqual([1, 20]);
        expect(toggleDueDay([1, 4], 6, 'Twice a Week')).toEqual([4, 6]);
    });

    it('lets a 2 day type unpick a day', () => {
        expect(toggleDueDay([1, 15], 1, 'Twice a Month')).toEqual([15]);
    });

    it('toggles freely for Installments', () => {
        expect(toggleDueDay([1, 2, 3], 4, 'Installments')).toEqual([1, 2, 3, 4]);
        expect(toggleDueDay([1, 2, 3], 2, 'Installments')).toEqual([1, 3]);
    });

    it('does not change the list it was given', () => {
        const days = [15, 1];
        toggleDueDay(days, 20, 'Twice a Month');
        expect(days).toEqual([15, 1]);
    });
});

describe('getOrdinalSuffix', () => {
    it('handles st, nd, rd and th, including the teens', () => {
        const cases: [number, string][] = [
            [1, 'st'], [2, 'nd'], [3, 'rd'], [4, 'th'], [11, 'th'], [12, 'th'], [13, 'th'],
            [21, 'st'], [22, 'nd'], [23, 'rd'], [30, 'th'], [31, 'st'],
        ];
        for (const [n, suffix] of cases) expect(getOrdinalSuffix(n), String(n)).toBe(suffix);
    });
});

describe('describeRecurrence', () => {
    it('describes Every Other Week with the full weekday', () => {
        // covers: AC-4 (spec 0005)
        expect(describeRecurrence('Every Other Week', [5], day(2026, 12, 11)))
            .toBe('Repeats every other week on Friday. Next due 12-11-2026.');
    });

    it('describes Twice a Month with ordinals, sorted', () => {
        // covers: AC-4 (spec 0005)
        expect(describeRecurrence('Twice a Month', [15, 1], day(2026, 12, 15)))
            .toBe('Repeats on the 1st and 15th of every month. Next due 12-15-2026.');
    });

    it('describes Twice a Week and Every Week', () => {
        // covers: AC-4 (spec 0005)
        expect(describeRecurrence('Twice a Week', [4, 1], day(2026, 12, 7)))
            .toBe('Repeats every week on Monday and Thursday. Next due 12-07-2026.');
        expect(describeRecurrence('Every Week', [3], day(2026, 12, 9)))
            .toBe('Repeats every week on Wednesday. Next due 12-09-2026.');
    });

    it('asks for days until the required count is picked', () => {
        // covers: AC-4 (spec 0005)
        const ask = 'Pick the days to see when this repeats.';
        expect(describeRecurrence('Every Month', [], day(2026, 12, 6))).toBe(ask);
        expect(describeRecurrence('Twice a Month', [1], day(2026, 12, 6))).toBe(ask);
        expect(describeRecurrence('Twice a Week', [1], day(2026, 12, 6))).toBe(ask);
    });

    it('describes One Time from its date, with no days needed', () => {
        // covers: spec 0006 (One Time reads the date)
        expect(describeRecurrence('One Time', [], day(2026, 12, 25))).toBe('Due once on 12-25-2026.');
    });

    it('says nothing for Installments', () => {
        expect(describeRecurrence('Installments', [1], day(2026, 12, 6))).toBe('');
    });
});

describe('calculateNextDueDate for weekly and monthly types', () => {
    const sunday = day(2026, 12, 6);

    it('counts today as the next weekday when it matches', () => {
        expect(fmt(calculateNextDueDate([0], 'Every Week', undefined, sunday))).toBe('12-06-2026');
    });

    it('wraps to next week once the chosen weekdays have passed', () => {
        // Friday 12-11, picks Monday and Thursday: next is Monday 12-14
        expect(fmt(calculateNextDueDate([1, 4], 'Twice a Week', undefined, day(2026, 12, 11)))).toBe('12-14-2026');
    });

    it('takes the earliest chosen weekday still ahead', () => {
        expect(fmt(calculateNextDueDate([1, 4], 'Twice a Week', undefined, sunday))).toBe('12-07-2026');
    });

    it('takes the earliest chosen month day still ahead for Twice a Month', () => {
        expect(fmt(calculateNextDueDate([1, 15], 'Twice a Month', undefined, sunday))).toBe('12-15-2026');
        expect(fmt(calculateNextDueDate([1, 5], 'Twice a Month', undefined, sunday))).toBe('01-01-2027');
    });

    it('clamps day 31 to the end of a short month', () => {
        expect(fmt(calculateNextDueDate([31], 'Every Month', undefined, day(2027, 2, 10)))).toBe('02-28-2027');
    });

    it('rolls from December into January of the next year', () => {
        expect(fmt(calculateNextDueDate([1], 'Every Month', undefined, day(2026, 12, 20)))).toBe('01-01-2027');
    });

    it('does not depend on the order the days were picked in', () => {
        expect(fmt(calculateNextDueDate([15, 1], 'Twice a Month', undefined, sunday)))
            .toBe(fmt(calculateNextDueDate([1, 15], 'Twice a Month', undefined, sunday)));
    });
});

describe('calculateInstallmentEndDate', () => {
    it('returns the last monthly installment date', () => {
        expect(calculateInstallmentEndDate(day(2026, 1, 15), '12', 'monthly')).toBe('12-15-2026');
    });

    it('returns the start date for a single installment', () => {
        expect(calculateInstallmentEndDate(day(2026, 1, 15), '1', 'monthly')).toBe('01-15-2026');
    });

    it('steps 14 days at a time for bi-weekly', () => {
        expect(calculateInstallmentEndDate(day(2026, 1, 1), '3', 'bi-weekly')).toBe('01-29-2026');
    });

    it('returns an empty string when the count is not a positive number', () => {
        for (const bad of ['', '0', '-3', 'abc']) {
            expect(calculateInstallmentEndDate(day(2026, 1, 15), bad, 'monthly'), bad).toBe('');
        }
    });
});

describe('calculateRemainingBalance', () => {
    it('subtracts what has been paid from the total', () => {
        expect(calculateRemainingBalance('1200', '100', '3')).toBe(900);
    });

    it('treats blank or invalid fields as zero', () => {
        expect(calculateRemainingBalance('', '', '')).toBe(0);
        expect(calculateRemainingBalance('500', '', '4')).toBe(500);
        expect(calculateRemainingBalance('500', '100', 'x')).toBe(500);
    });

    it('can go below zero when overpaid, rather than hiding it', () => {
        expect(calculateRemainingBalance('100', '60', '2')).toBe(-20);
    });

    it('has no floating point tail on cent amounts', () => {
        expect(calculateRemainingBalance('6.78', '1.13', '3')).toBe(3.39);
        expect(calculateRemainingBalance('0.3', '0.1', '2')).toBe(0.1);
        expect(calculateRemainingBalance('19.99', '3.33', '6')).toBe(0.01);
        expect(calculateRemainingBalance('100.1', '33.37', '3')).toBe(-0.01);
    });

    it('is exactly zero when the installments add up to the total', () => {
        expect(calculateRemainingBalance('6.78', '1.13', '6')).toBe(0);
    });
});

describe('buildBillPayload', () => {
    const base: BillFormValues = {
        title: 'Rent', amount: '1500', date: day(2026, 12, 15), category: 'Housing',
        isPaid: false, isCleared: false, occurrence: 'Every Month', dueDays: [15], notes: 'n',
        totalInstallments: '', paidInstallments: '0', installmentTotalAmount: '',
        installmentStartDate: day(2026, 12, 6), installmentEndDate: '', installmentRecurrence: 'monthly',
    };

    it('formats the amount to two decimals and the date as MM-DD-YYYY', () => {
        const p = buildBillPayload(base, false);
        expect(p.amount).toBe('1500.00');
        expect(p.dueDate).toBe('12-15-2026');
    });

    it('saves due days sorted, without changing the form array', () => {
        const days = [20, 5];
        const p = buildBillPayload({ ...base, occurrence: 'Twice a Month', dueDays: days }, false);
        expect(p.dueDays).toEqual([5, 20]);
        expect(days).toEqual([20, 5]);
    });

    it('saves no due days for a One Time bill', () => {
        // covers: spec 0006 (the date is the only copy)
        const p = buildBillPayload({ ...base, occurrence: 'One Time', dueDays: [15] }, false);
        expect(p.dueDays).toEqual([]);
    });

    it('leaves installment fields out of a non installment bill', () => {
        // covers: AC-13 (spec 0005) no new stored values
        const p = buildBillPayload(base, false);
        expect(p.totalInstallments).toBeUndefined();
        expect(p.totalInstallmentAmount).toBeUndefined();
        expect(p.installmentStartDate).toBeUndefined();
        expect(p.installmentEndDate).toBeUndefined();
        expect(p.installmentRecurrence).toBeUndefined();
        expect(p.remainingBalance).toBeUndefined();
    });

    it('starts paidInstallments at 0 on add, but leaves it alone on edit', () => {
        expect(buildBillPayload(base, false).paidInstallments).toBe(0);
        expect(buildBillPayload(base, true).paidInstallments).toBeUndefined();
    });

    it('builds the installment fields for an Installments bill', () => {
        const p = buildBillPayload({
            ...base, occurrence: 'Installments', amount: '100', totalInstallments: '12', paidInstallments: '3',
            installmentTotalAmount: '1200', installmentEndDate: '11-06-2027',
        }, false);
        expect(p.totalInstallments).toBe(12);
        expect(p.paidInstallments).toBe(3);
        expect(p.totalInstallmentAmount).toBe('1200.00');
        expect(p.installmentStartDate).toBe('12-06-2026');
        expect(p.installmentEndDate).toBe('11-06-2027');
        expect(p.installmentRecurrence).toBe('monthly');
        expect(p.remainingBalance).toBe('900.00');
    });

    it('falls back to 0 for blank installment counts', () => {
        const p = buildBillPayload({ ...base, occurrence: 'Installments', totalInstallments: '', paidInstallments: '' }, false);
        expect(p.totalInstallments).toBe(0);
        expect(p.paidInstallments).toBe(0);
    });

    it('throws for an amount too large to format, so callers can catch it', () => {
        expect(() => buildBillPayload({ ...base, amount: '1e30' }, false)).toThrow(RangeError);
    });
});
