import { describe, it, expect } from 'vitest';
import { buildBillPayload, calculateInstallmentEndDate, BillFormValues } from './billForm';

// The add screen's unsaved changes guard compares this payload against the one from the blank form
const date = new Date(2026, 11, 12);
const blank: BillFormValues = {
    title: '', amount: '', date, category: '', isPaid: false, isCleared: false, occurrence: 'One Time',
    dueDays: [], notes: '', totalInstallments: '', paidInstallments: '0', installmentTotalAmount: '',
    installmentStartDate: date, installmentEndDate: '', installmentRecurrence: 'monthly',
};
const snapshot = (v: BillFormValues) => JSON.stringify(buildBillPayload(v, true));

describe('add form dirty check', () => {
    it('builds a payload for the blank form without throwing', () => {
        expect(() => buildBillPayload(blank, true)).not.toThrow();
    });

    it('is the same on every render of the blank form', () => {
        expect(snapshot({ ...blank })).toBe(snapshot(blank));
    });

    it('returns to not dirty after switching to Installments and back to One Time', () => {
        // The Installments effects fill the end date and the installment count while it is picked
        const filled: BillFormValues = {
            ...blank,
            occurrence: 'Installments',
            totalInstallments: '3',
            installmentEndDate: calculateInstallmentEndDate(date, '3', 'monthly'),
        };
        expect(snapshot(filled)).not.toBe(snapshot(blank));
        // Back to One Time: the leftover installment values stay in state but never reach the payload
        expect(snapshot({ ...filled, occurrence: 'One Time' })).toBe(snapshot(blank));
    });

    it('is dirty once the user types a title', () => {
        expect(snapshot({ ...blank, title: 'Rent' })).not.toBe(snapshot(blank));
    });
});
