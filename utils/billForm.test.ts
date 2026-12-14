import { describe, it, expect } from 'vitest';
import {
    MONTH_NAMES,
    needsMonth,
    calculateNextDueDate,
    calculateInstallmentCount,
    describeRecurrence,
    buildBillPayload,
    type BillFormValues,
} from './billForm';

// Dates are naive local dates, so every date here is built from local parts.
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d);
const fmt = (d: Date) =>
    `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${d.getFullYear()}`;
const JAN = 0, FEB = 1, MAR = 2, NOV = 10, DEC = 11;

describe('MONTH_NAMES and needsMonth', () => {
    it('lists the 12 full month names in order', () => {
        // covers: AC-1
        expect(MONTH_NAMES).toHaveLength(12);
        expect(MONTH_NAMES[0]).toBe('January');
        expect(MONTH_NAMES[11]).toBe('December');
    });

    it('asks for a month only on Every Year and Every Quarter', () => {
        // covers: AC-1, AC-8
        expect(needsMonth('Every Year')).toBe(true);
        expect(needsMonth('Every Quarter')).toBe(true);
        for (const other of ['One Time', 'Every Month', 'Every Week', 'Twice a Week', 'Twice a Month', 'Every Other Week', 'Installments']) {
            expect(needsMonth(other), other).toBe(false);
        }
    });
});

describe('calculateNextDueDate with a month: Every Year', () => {
    it('lands on next year when the chosen month has passed', () => {
        // covers: AC-3
        expect(fmt(calculateNextDueDate([15], 'Every Year', MAR, day(2026, 12, 6)))).toBe('03-15-2027');
    });

    it('stays in this year when the chosen date is still ahead', () => {
        // covers: AC-3
        expect(fmt(calculateNextDueDate([15], 'Every Year', DEC, day(2026, 12, 6)))).toBe('12-15-2026');
    });

    it('counts today as still due', () => {
        // covers: AC-3 (today or later)
        expect(fmt(calculateNextDueDate([6], 'Every Year', DEC, day(2026, 12, 6)))).toBe('12-06-2026');
    });

    it('moves to next year the day after the date passes', () => {
        // covers: AC-3
        expect(fmt(calculateNextDueDate([15], 'Every Year', MAR, day(2026, 3, 16)))).toBe('03-15-2027');
    });

    it('clamps day 30 to February 28 in a normal year, with no error', () => {
        // covers: AC-4
        expect(fmt(calculateNextDueDate([30], 'Every Year', FEB, day(2026, 12, 6)))).toBe('02-28-2027');
    });

    it('clamps day 30 to February 29 in a leap year', () => {
        // covers: AC-4
        expect(fmt(calculateNextDueDate([30], 'Every Year', FEB, day(2027, 12, 6)))).toBe('02-29-2028');
    });

    it('keeps February 29 itself in a leap year', () => {
        // covers: AC-4
        expect(fmt(calculateNextDueDate([29], 'Every Year', FEB, day(2027, 12, 6)))).toBe('02-29-2028');
    });
});

describe('calculateNextDueDate with a month: Every Quarter', () => {
    it('picks the first cycle month when it is next year', () => {
        // covers: AC-3 (Jan, Apr, Jul, Oct all passed by December)
        expect(fmt(calculateNextDueDate([15], 'Every Quarter', JAN, day(2026, 12, 6)))).toBe('01-15-2027');
    });

    it('counts the chosen month itself while it is still ahead', () => {
        // covers: AC-3
        expect(fmt(calculateNextDueDate([15], 'Every Quarter', FEB, day(2026, 2, 10)))).toBe('02-15-2026');
    });

    it('moves to the next cycle month once the chosen month has passed', () => {
        // covers: AC-3 (Feb, May, Aug, Nov cycle)
        expect(fmt(calculateNextDueDate([15], 'Every Quarter', FEB, day(2026, 3, 20)))).toBe('05-15-2026');
    });

    it('rolls into next year when the whole cycle has passed', () => {
        // covers: AC-3
        expect(fmt(calculateNextDueDate([15], 'Every Quarter', FEB, day(2026, 12, 6)))).toBe('02-15-2027');
    });

    it('wraps the cycle past December (Nov, Feb, May, Aug)', () => {
        // covers: AC-3
        expect(fmt(calculateNextDueDate([15], 'Every Quarter', NOV, day(2026, 12, 6)))).toBe('02-15-2027');
    });

    it('wraps the other way when the first month is December (Dec, Mar, Jun, Sep)', () => {
        // covers: AC-3
        expect(fmt(calculateNextDueDate([15], 'Every Quarter', DEC, day(2026, 12, 20)))).toBe('03-15-2027');
    });

    it('clamps day 31 to the last day of a short cycle month', () => {
        // covers: AC-4 (Nov 30, Feb 28, May 31, Aug 31)
        expect(fmt(calculateNextDueDate([31], 'Every Quarter', NOV, day(2026, 12, 6)))).toBe('02-28-2027');
    });

    it('never returns a date before today', () => {
        // covers: AC-3 invariant: the saved date is never in the past
        for (let month = 0; month < 12; month++) {
            for (const dayOfMonth of [1, 15, 28, 31]) {
                const today = day(2026, 7, 20);
                const result = calculateNextDueDate([dayOfMonth], 'Every Quarter', month, today);
                expect(result.getTime(), `month ${month}, day ${dayOfMonth}`).toBeGreaterThanOrEqual(today.getTime());
            }
        }
    });
});

describe('calculateNextDueDate without a month (behavior must not change)', () => {
    const today = day(2026, 12, 6); // a Sunday

    it('keeps Every Month on the chosen day this month when it is ahead', () => {
        // covers: AC-9
        expect(fmt(calculateNextDueDate([15], 'Every Month', undefined, today))).toBe('12-15-2026');
    });

    it('rolls Every Month into next month once the day has passed', () => {
        // covers: AC-9
        expect(fmt(calculateNextDueDate([5], 'Every Month', undefined, today))).toBe('01-05-2027');
    });

    it('keeps Every Week on the next matching weekday', () => {
        // covers: AC-9 (Wednesday is day 3)
        expect(fmt(calculateNextDueDate([3], 'Every Week', undefined, today))).toBe('12-09-2026');
    });

    it('keeps Installments on the first picked day of the current month', () => {
        // covers: AC-9
        expect(fmt(calculateNextDueDate([9], 'Installments', undefined, today))).toBe('12-09-2026');
    });

    it('treats Every Year and Every Quarter without a month like a monthly bill', () => {
        // covers: AC-2, AC-9: the old behavior is what an untouched field gives
        expect(fmt(calculateNextDueDate([15], 'Every Year', undefined, today))).toBe('12-15-2026');
        expect(fmt(calculateNextDueDate([15], 'Every Quarter', undefined, today))).toBe('12-15-2026');
    });

    it('ignores a month passed for an occurrence that does not use one', () => {
        // covers: AC-9
        expect(fmt(calculateNextDueDate([15], 'Every Month', MAR, today))).toBe('12-15-2026');
    });

    it('gives an untouched current month the same date as no month at all', () => {
        // covers: AC-2
        const withMonth = calculateNextDueDate([15], 'Every Year', today.getMonth(), today);
        const without = calculateNextDueDate([15], 'Every Year', undefined, today);
        expect(fmt(withMonth)).toBe(fmt(without));
    });
});

describe('describeRecurrence with a month', () => {
    it('names the month for Every Year', () => {
        // covers: AC-5
        expect(describeRecurrence('Every Year', [15], day(2027, 3, 15), MAR))
            .toBe('Repeats on the 15th of March once a year. Next due 03-15-2027.');
    });

    it('names the four cycle months for Every Quarter', () => {
        // covers: AC-5
        expect(describeRecurrence('Every Quarter', [15], day(2027, 1, 15), JAN))
            .toBe('Repeats on the 15th in January, April, July, and October. Next due 01-15-2027.');
    });

    it('lists the cycle in order from the chosen first month, wrapping past December', () => {
        // covers: AC-5
        expect(describeRecurrence('Every Quarter', [15], day(2027, 2, 15), NOV))
            .toBe('Repeats on the 15th in November, February, May, and August. Next due 02-15-2027.');
    });

    it('asks for a day until one is picked', () => {
        // covers: AC-5
        expect(describeRecurrence('Every Year', [], day(2026, 12, 6), MAR)).toBe('Pick the days to see when this repeats.');
        expect(describeRecurrence('Every Quarter', [], day(2026, 12, 6), JAN)).toBe('Pick the days to see when this repeats.');
    });

    it('keeps the old wording when no month is given', () => {
        // covers: AC-9
        expect(describeRecurrence('Every Year', [15], day(2026, 12, 15)))
            .toBe('Repeats on the 15th once a year. Next due 12-15-2026.');
        expect(describeRecurrence('Every Quarter', [15], day(2026, 12, 15)))
            .toBe('Repeats on the 15th every 3 months. Next due 12-15-2026.');
    });

    it('does not use the month for other occurrences', () => {
        // covers: AC-9
        expect(describeRecurrence('Every Month', [15], day(2026, 12, 15), MAR))
            .toBe('Repeats on the 15th of every month. Next due 12-15-2026.');
    });

    it('stays one string, so a screen reader reads a single line', () => {
        // covers: AC-5
        expect(typeof describeRecurrence('Every Year', [15], day(2027, 3, 15), MAR)).toBe('string');
    });
});

describe('buildBillPayload for a month bill', () => {
    const base: BillFormValues = {
        title: 'Car registration', amount: '120', date: day(2027, 3, 15), category: 'Other',
        isPaid: false, isCleared: false, occurrence: 'Every Year', dueDays: [15], notes: '',
        totalInstallments: '', paidInstallments: '0', installmentTotalAmount: '',
        installmentStartDate: day(2026, 12, 6), installmentEndDate: '', installmentRecurrence: 'monthly',
    };

    it('saves the worked out date and only the one chosen day, no extra month column', () => {
        // covers: AC-9: due_date carries the month, due_days holds the one day
        const payload = buildBillPayload(base, false);
        expect(payload.dueDate).toBe('03-15-2027');
        expect(payload.dueDays).toEqual([15]);
        expect(Object.keys(payload)).not.toContain('dueMonth');
    });

    it('saves a quarterly bill the same way', () => {
        // covers: AC-9
        const payload = buildBillPayload({ ...base, occurrence: 'Every Quarter', date: day(2027, 1, 15) }, false);
        expect(payload.dueDate).toBe('01-15-2027');
        expect(payload.dueDays).toEqual([15]);
    });

    it('reads the month back from the saved date, and the same day recomputes the same date', () => {
        // covers: AC-6 invariant: reading the month back gives the same date until it passes
        const saved = day(2027, 3, 15);
        const today = day(2026, 12, 6);
        const again = calculateNextDueDate([15], 'Every Year', saved.getMonth(), today);
        expect(fmt(again)).toBe(fmt(saved));
        const quarterly = calculateNextDueDate([15], 'Every Quarter', day(2027, 5, 15).getMonth(), day(2027, 3, 20));
        expect(fmt(quarterly)).toBe('05-15-2027');
    });
});

describe('calculateInstallmentCount', () => {
    it('does not round an exact split up (6.78 / 1.13 is 6, not 7)', () => {
        expect(calculateInstallmentCount('6.78', '1.13')).toBe(6);
    });
    it('rounds a part payment up', () => {
        expect(calculateInstallmentCount('100', '30')).toBe(4);
        expect(calculateInstallmentCount('10.01', '5')).toBe(3);
    });
    it('splits exact amounts evenly', () => {
        expect(calculateInstallmentCount('1200', '100')).toBe(12);
        expect(calculateInstallmentCount('0.3', '0.1')).toBe(3);
        expect(calculateInstallmentCount('4.35', '0.87')).toBe(5);
    });
    it('one payment covers a total that is smaller than or equal to it', () => {
        expect(calculateInstallmentCount('50', '50')).toBe(1);
        expect(calculateInstallmentCount('20', '50')).toBe(1);
    });
    it('returns null when an amount is empty, zero, negative or not a number', () => {
        expect(calculateInstallmentCount('', '5')).toBeNull();
        expect(calculateInstallmentCount('50', '')).toBeNull();
        expect(calculateInstallmentCount('0', '5')).toBeNull();
        expect(calculateInstallmentCount('50', '-5')).toBeNull();
        expect(calculateInstallmentCount('abc', '5')).toBeNull();
    });
});
