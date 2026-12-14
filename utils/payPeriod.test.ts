import { describe, expect, it } from 'vitest';
import { getPayPeriodInterval, isPayPeriodValue, toPayPeriodValue, type PayPeriodValue } from './date';

// Spec 0005 AC-8, AC-9: the current pay period contains today, periods never overlap or leave a gap.
const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);
const ymd = (x: Date) => `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`;
const span = (start: Date, end: Date) => `${ymd(start)}..${ymd(end)}`;
const interval = (...args: Parameters<typeof getPayPeriodInterval>) => {
    const { start, end } = getPayPeriodInterval(...args);
    return span(start, end);
};

// Walk every day in a range and check offsets -1, 0, 1 are contiguous and offset 0 holds the day
const expectContiguous = (anchor: Date, occurrence: PayPeriodValue, days: number[] | undefined, from: Date, to: Date) => {
    for (let t = new Date(from); t <= to; t = d(t.getFullYear(), t.getMonth() + 1, t.getDate() + 1)) {
        const last = getPayPeriodInterval(anchor, occurrence, -1, days, t);
        const cur = getPayPeriodInterval(anchor, occurrence, 0, days, t);
        const next = getPayPeriodInterval(anchor, occurrence, 1, days, t);
        expect(cur.start <= t && t <= cur.end, `${ymd(t)} inside current`).toBe(true);
        expect(ymd(new Date(last.end.getTime() + 1000)), `${ymd(t)} last meets current`).toBe(ymd(cur.start));
        expect(ymd(new Date(cur.end.getTime() + 1000)), `${ymd(t)} current meets next`).toBe(ymd(next.start));
    }
};

describe('weekly and bi-weekly (AC-8)', () => {
    it('weekly: the period holding today, counted from a start months ago', () => {
        // Start Mon 2026-06-01, today Wed 2026-12-16 → 28 weeks + 2 days → period starts 12-14
        expect(interval(d(2026, 6, 1), 'weekly', 0, undefined, d(2026, 12, 16))).toBe('2026-12-14..2026-12-20');
        expect(interval(d(2026, 6, 1), 'weekly', -1, undefined, d(2026, 12, 16))).toBe('2026-12-7..2026-12-13');
        expect(interval(d(2026, 6, 1), 'weekly', 1, undefined, d(2026, 12, 16))).toBe('2026-12-21..2026-12-27');
    });
    it('weekly: today on the first and last day of a period', () => {
        expect(interval(d(2026, 6, 1), 'weekly', 0, undefined, d(2026, 12, 14))).toBe('2026-12-14..2026-12-20');
        expect(interval(d(2026, 6, 1), 'weekly', 0, undefined, d(2026, 12, 20))).toBe('2026-12-14..2026-12-20');
    });
    it('weekly: a start in the future counts backward', () => {
        expect(interval(d(2027, 3, 3), 'weekly', 0, undefined, d(2026, 12, 16))).toBe('2026-12-16..2026-12-22');
        expect(interval(d(2027, 3, 3), 'weekly', 0, undefined, d(2026, 12, 15))).toBe('2026-12-9..2026-12-15');
    });
    it('bi-weekly: 14 day periods', () => {
        expect(interval(d(2026, 11, 20), 'bi-weekly', 0, undefined, d(2026, 12, 16))).toBe('2026-12-4..2026-12-17');
        expect(interval(d(2026, 11, 20), 'bi-weekly', 1, undefined, d(2026, 12, 16))).toBe('2026-12-18..2026-12-31');
    });
    it('no gap and no overlap across a daylight saving change and a year end', () => {
        expectContiguous(d(2026, 6, 1), 'weekly', undefined, d(2026, 10, 25), d(2027, 1, 20));
        expectContiguous(d(2027, 3, 3), 'bi-weekly', undefined, d(2026, 10, 25), d(2027, 1, 20));
    });
});

describe('monthly (AC-8)', () => {
    it('runs from the start day to the day before the next start day', () => {
        expect(interval(d(2026, 1, 10), 'monthly', 0, undefined, d(2026, 12, 16))).toBe('2026-12-10..2027-1-9');
        expect(interval(d(2026, 1, 10), 'monthly', 0, undefined, d(2026, 12, 9))).toBe('2026-11-10..2026-12-9');
        expect(interval(d(2026, 1, 10), 'monthly', -1, undefined, d(2026, 12, 16))).toBe('2026-11-10..2026-12-9');
        expect(interval(d(2026, 1, 10), 'monthly', 1, undefined, d(2026, 12, 16))).toBe('2027-1-10..2027-2-9');
    });
    it('a start in the future counts backward', () => {
        expect(interval(d(2027, 5, 10), 'monthly', 0, undefined, d(2026, 12, 16))).toBe('2026-12-10..2027-1-9');
    });
    it('a start on the 31st uses the last day of short months with no gap', () => {
        expectContiguous(d(2026, 1, 31), 'monthly', undefined, d(2026, 1, 31), d(2027, 3, 31));
    });
});

describe('semi-monthly (AC-9)', () => {
    it('days 15 and 30: d1 through the day before d2, then d2 through the day before d1', () => {
        expect(interval(d(2026, 1, 1), 'semi-monthly', 0, [15, 30], d(2026, 12, 20))).toBe('2026-12-15..2026-12-29');
        expect(interval(d(2026, 1, 1), 'semi-monthly', 0, [15, 30], d(2026, 12, 31))).toBe('2026-12-30..2027-1-14');
        expect(interval(d(2026, 1, 1), 'semi-monthly', 0, [15, 30], d(2026, 12, 5))).toBe('2026-11-30..2026-12-14');
    });
    it('days 15 and 30 cover every day of April with no gap, 1st to 14th included', () => {
        expectContiguous(d(2026, 1, 1), 'semi-monthly', [15, 30], d(2026, 3, 25), d(2026, 5, 5));
        expect(interval(d(2026, 1, 1), 'semi-monthly', 0, [15, 30], d(2026, 4, 3))).toBe('2026-3-30..2026-4-14');
    });
    it('day 31 in April uses the 30th, and in February the 28th', () => {
        expect(interval(d(2026, 1, 1), 'semi-monthly', 0, [15, 31], d(2026, 4, 30))).toBe('2026-4-30..2026-5-14');
        expect(interval(d(2026, 1, 1), 'semi-monthly', 0, [15, 31], d(2026, 2, 28))).toBe('2026-2-28..2026-3-14');
        expectContiguous(d(2026, 1, 1), 'semi-monthly', [15, 31], d(2026, 1, 1), d(2027, 2, 28));
    });
    it('does not depend on the saved start date', () => {
        expect(interval(d(2019, 7, 4), 'semi-monthly', 0, [1, 16], d(2026, 12, 20))).toBe(
            interval(d(2026, 12, 1), 'semi-monthly', 0, [1, 16], d(2026, 12, 20))
        );
    });
    it('an invalid pair (d1 not before d2) falls back to the start date', () => {
        expect(interval(d(2026, 1, 1), 'semi-monthly', 0, [20, 10], d(2026, 12, 20))).toBe('2026-1-1..2026-1-1');
    });
});

describe('isPayPeriodValue', () => {
    it('accepts the four stored values', () => {
        for (const v of ['weekly', 'bi-weekly', 'monthly', 'semi-monthly']) expect(isPayPeriodValue(v)).toBe(true);
    });
    it('rejects anything else, including other casing, empty and non-strings', () => {
        for (const v of ['Weekly', 'biweekly', '', null, undefined, 7]) expect(isPayPeriodValue(v)).toBe(false);
    });
});

describe('toPayPeriodValue', () => {
    it('keeps the four stored values', () => {
        for (const v of ['weekly', 'bi-weekly', 'monthly', 'semi-monthly']) expect(toPayPeriodValue(v)).toBe(v);
    });
    it('fixes the case and surrounding spaces of a value saved by an older client', () => {
        expect(toPayPeriodValue('Weekly')).toBe('weekly');
        expect(toPayPeriodValue('MONTHLY')).toBe('monthly');
        expect(toPayPeriodValue(' Bi-Weekly ')).toBe('bi-weekly');
        expect(toPayPeriodValue('Semi-Monthly')).toBe('semi-monthly');
    });
    it('is null for anything that is still not one of the four', () => {
        for (const v of ['biweekly', 'semi monthly', '', '   ', null, undefined, 7, {}]) expect(toPayPeriodValue(v)).toBeNull();
    });
});
