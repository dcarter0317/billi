import { describe, expect, it } from 'vitest';
import type { Bill } from '../context/BillContext';
import { buildReminders, decideMarkPaid, MAX_SCHEDULED } from './reminders';

// Spec 0012: reminders and the "Mark paid" rules.
const bill = (over: Partial<Bill>): Bill => ({
    id: 'b1',
    title: 'Rent',
    amount: '10.00',
    dueDate: '12-19-2026',
    isPaid: false,
    isCleared: false,
    category: 'Other',
    occurrence: 'One Time',
    dueDays: [],
    ...over,
});

// Monday 12-14-2026, 10:00 local
const NOW = new Date(2026, 11, 14, 10, 0, 0);
const at = (r: { at: Date }) => `${r.at.getMonth() + 1}-${r.at.getDate()} ${r.at.getHours()}:${String(r.at.getMinutes()).padStart(2, '0')}`;

describe('buildReminders', () => {
    it('gives an early and a due day reminder at 9:00 (AC-1)', () => {
        const r = buildReminders([bill({ dueDate: '12-19-2026' })], 2, '$', NOW);
        expect(r.map(x => [x.title, at(x)])).toEqual([
            ['Bill coming up', '12-17 9:00'],
            ['Bill due today', '12-19 9:00'],
        ]);
        expect(r[0].body).toBe('Rent · $10.00 is due in 2 days');
        expect(r[1].body).toBe('Rent · $10.00');
    });

    it('says "1 day" and skips the early reminder when reminder days is 0 (AC-1)', () => {
        expect(buildReminders([bill({})], 1, '$', NOW)[0].body).toContain('is due in 1 day');
        expect(buildReminders([bill({})], 0, '$', NOW).map(x => x.title)).toEqual(['Bill due today']);
    });

    it('drops reminders that are already in the past (AC-1)', () => {
        // due today: 9:00 today has passed at 10:00
        expect(buildReminders([bill({ dueDate: '12-14-2026' })], 0, '$', NOW)).toEqual([]);
    });

    it('carries the bill id and the occurrence date in MM-DD-YYYY (AC-6)', () => {
        const monthly = bill({ id: 'abc', dueDate: '12-15-2026', occurrence: 'Every Month', dueDays: [15] });
        // 2 reminder days: the 12-15 early reminder (12-13) is past, so 12-15 gives one and 01-15 gives two
        const r = buildReminders([monthly], 2, '$', NOW);
        expect(r.map(x => x.data)).toEqual([
            { billId: 'abc', dueDate: '12-15-2026' },
            { billId: 'abc', dueDate: '01-15-2027' },
            { billId: 'abc', dueDate: '01-15-2027' },
        ]);
    });

    it('skips the paid current due date but keeps the next occurrence, even with the flag off (AC-2, spec 0013)', () => {
        const paid = bill({
            dueDate: '12-15-2026', occurrence: 'Every Month', dueDays: [15], isPaid: true, isRecurring: false,
        });
        const r = buildReminders([paid], 2, '$', NOW);
        expect(r.map(x => x.data.dueDate)).toEqual(['01-15-2027', '01-15-2027']);
    });

    it('gives a finished Installments bill no reminders (AC-2)', () => {
        const done = bill({
            occurrence: 'Installments', totalInstallments: 3, paidInstallments: 3,
            installmentStartDate: '10-19-2026', installmentEndDate: '12-19-2026', installmentRecurrence: 'monthly',
        });
        expect(buildReminders([done], 2, '$', NOW)).toEqual([]);
    });

    it('schedules at most 60, the soonest (AC-3)', () => {
        const many = Array.from({ length: 40 }, (_, i) => bill({
            id: `b${i}`, dueDate: `12-${String(15 + (i % 14)).padStart(2, '0')}-2026`,
        }));
        const r = buildReminders(many, 2, '$', NOW);
        expect(r).toHaveLength(MAX_SCHEDULED);
        const all = buildReminders(many.slice(0, 40), 2, '$', NOW);
        expect(all.map(x => x.at.getTime())).toEqual([...all.map(x => x.at.getTime())].sort((a, b) => a - b));
    });
});

describe('decideMarkPaid (AC-8)', () => {
    const weekly = (over: Partial<Bill> = {}) => bill({
        dueDate: '12-06-2026', occurrence: 'Every Week', dueDays: [0], isPaid: true, ...over,
    });
    const monthly = (over: Partial<Bill> = {}) => bill({
        dueDate: '12-20-2026', occurrence: 'Every Month', dueDays: [20], isRecurring: false, ...over,
    });

    it('missing when the bill is gone', () => {
        expect(decideMarkPaid(undefined, '12-20-2026')).toBe('missing');
    });

    it('same day: pay when unpaid, already paid when Paid or Cleared', () => {
        expect(decideMarkPaid(monthly(), '12-20-2026')).toBe('pay');
        expect(decideMarkPaid(monthly({ isPaid: true }), '12-20-2026')).toBe('already-paid');
        expect(decideMarkPaid(monthly({ isCleared: true }), '12-20-2026')).toBe('already-paid');
    });

    it('finished Installments is already paid', () => {
        const done = bill({ occurrence: 'Installments', totalInstallments: 2, paidInstallments: 2, isPaid: false });
        expect(decideMarkPaid(done, '12-19-2026')).toBe('already-paid');
    });

    it('an earlier day than the current due day is stale', () => {
        // paid Dec 20, moved on to Jan 20, then the Dec 20 reminder is pressed
        expect(decideMarkPaid(monthly({ dueDate: '01-20-2027', isPaid: true }), '12-20-2026')).toBe('stale');
    });

    it('an edited later date makes the old reminder stale, not already paid', () => {
        expect(decideMarkPaid(monthly({ dueDate: '12-27-2026' }), '12-20-2026')).toBe('stale');
    });

    it('a later day that is no longer a due day is stale', () => {
        // was weekly, now monthly on the 6th with the 6th paid: Dec 13 is not an occurrence
        expect(decideMarkPaid(monthly({ dueDate: '12-06-2026', dueDays: [6], isPaid: true }), '12-13-2026')).toBe('stale');
        // One Time bill whose date moved earlier
        expect(decideMarkPaid(bill({ dueDate: '12-10-2026', isPaid: true }), '12-19-2026')).toBe('stale');
    });

    it('a later day past the end of an Installments bill is stale', () => {
        const ended = bill({
            dueDate: '12-19-2026', occurrence: 'Installments', totalInstallments: 3, paidInstallments: 1, isPaid: true,
            installmentStartDate: '10-19-2026', installmentEndDate: '12-19-2026', installmentRecurrence: 'monthly',
        });
        expect(decideMarkPaid(ended, '01-19-2027')).toBe('stale');
    });

    it('a later day with the current day unpaid is earlier-unpaid', () => {
        expect(decideMarkPaid(monthly(), '01-20-2027')).toBe('earlier-unpaid');
    });

    it('a later day with an unpaid day in between is earlier-unpaid (weekly)', () => {
        // Dec 6 paid, Dec 13 never paid, Dec 20 reminder
        expect(decideMarkPaid(weekly(), '12-20-2026')).toBe('earlier-unpaid');
    });

    it('the first occurrence after a paid current day pays', () => {
        expect(decideMarkPaid(weekly(), '12-13-2026')).toBe('pay');
        // monthly bill saved with the flag off, as loaded from Supabase (spec 0013)
        expect(decideMarkPaid(monthly({ isPaid: true }), '01-20-2027')).toBe('pay');
    });

    it('compares dates, not text', () => {
        expect(decideMarkPaid(monthly({ dueDate: '12-20-2026' }), '12-9-2026')).toBe('stale');
    });
});
