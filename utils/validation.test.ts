import { describe, it, expect } from 'vitest';
import {
    validateTitle,
    validateAmount,
    validateDueDate,
    validateCategory,
    validateRecurrence,
    validateInstallments,
    validateInstallmentDates,
    validateNotes,
    validateBillForm,
} from './validation';

// Dates are naive local dates, so every date here is built from local parts.
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d);

describe('validateTitle', () => {
    it('rejects empty and whitespace only titles', () => {
        // covers: AC-1
        expect(validateTitle('')).toEqual({ isValid: false, error: 'Title is required' });
        expect(validateTitle('   ').isValid).toBe(false);
    });

    it('accepts exactly 100 characters and rejects 101', () => {
        // covers: AC-1, AC-11
        expect(validateTitle('a'.repeat(100)).isValid).toBe(true);
        const result = validateTitle('a'.repeat(101));
        expect(result.isValid).toBe(false);
        expect(result.error).toBe('Title must not exceed 100 characters');
    });
});

describe('validateAmount', () => {
    it('requires a value', () => {
        // covers: AC-1, AC-2
        expect(validateAmount('').error).toBe('Amount is required');
        expect(validateAmount('  ').isValid).toBe(false);
    });

    it('rejects text, negatives and zero with their own messages', () => {
        // covers: AC-2
        expect(validateAmount('abc').error).toBe('Amount must be a valid number');
        expect(validateAmount('-50').error).toBe('Amount must be positive');
        expect(validateAmount('0').error).toBe('Amount must be greater than zero');
        expect(validateAmount('0.00').error).toBe('Amount must be greater than zero');
    });

    it('rejects more than two decimal places and a second decimal point', () => {
        // covers: AC-1, AC-2
        expect(validateAmount('12.345').error).toBe('Max 2 decimal places');
        expect(validateAmount('12.34.56').error).toBe('Max 2 decimal places');
    });

    it('accepts one or two decimals and comma grouped numbers', () => {
        // covers: AC-2
        expect(validateAmount('12.3').isValid).toBe(true);
        expect(validateAmount('12.34').isValid).toBe(true);
        expect(validateAmount('1,250.50').isValid).toBe(true);
    });

    it('shows a non blocking caution at 50,000 and above, none below', () => {
        // covers: AC-2
        const high = validateAmount('75,000');
        expect(high.isValid).toBe(true);
        expect(high.hint).toBe('High amount; confirm this is correct');
        expect(validateAmount('50000').hint).toBeDefined();
        expect(validateAmount('49999.99').hint).toBeUndefined();
        expect(validateAmount('40,000').hint).toBeUndefined();
    });
});

describe('validateDueDate', () => {
    it('rejects a missing or invalid date', () => {
        // covers: AC-3
        expect(validateDueDate(new Date('nope'), true).error).toBe('Due date is required');
    });

    it('accepts past and future dates inside the year window', () => {
        // covers: AC-3
        expect(validateDueDate(day(2001, 5, 1), true).isValid).toBe(true);
        expect(validateDueDate(day(2090, 5, 1), true).isValid).toBe(true);
    });

    it('rejects a changed date outside 1900 to 2100', () => {
        expect(validateDueDate(day(1899, 12, 31), true).isValid).toBe(false);
        expect(validateDueDate(day(2101, 1, 1), true).isValid).toBe(false);
        expect(validateDueDate(day(1900, 1, 1), true).isValid).toBe(true);
        expect(validateDueDate(day(2100, 12, 31), true).isValid).toBe(true);
    });

    it('lets an existing bill keep an unchanged date outside the window', () => {
        const old = day(1850, 3, 3);
        expect(validateDueDate(day(1850, 3, 3), false, old).isValid).toBe(true);
        expect(validateDueDate(day(1850, 3, 4), false, old).isValid).toBe(false);
    });
});

describe('validateCategory and validateNotes', () => {
    it('requires a category of at most 100 characters', () => {
        // covers: AC-7
        expect(validateCategory('').error).toBe('Category is required');
        expect(validateCategory('Utilities').isValid).toBe(true);
        expect(validateCategory('x'.repeat(101)).isValid).toBe(false);
    });

    it('allows empty notes and caps them at 500 characters', () => {
        // covers: AC-11
        expect(validateNotes('').isValid).toBe(true);
        expect(validateNotes('n'.repeat(500)).isValid).toBe(true);
        expect(validateNotes('n'.repeat(501)).error).toBe('Notes must not exceed 500 characters');
    });
});

describe('validateRecurrence', () => {
    it('requires an occurrence', () => {
        expect(validateRecurrence('', []).error).toBe('Occurrence type is required');
    });

    it('requires a due day for recurring bills but not One Time or Installments', () => {
        // covers: AC-4
        expect(validateRecurrence('Every Month', []).error).toBe(
            'At least one due day is required for recurring bills'
        );
        expect(validateRecurrence('One Time', []).isValid).toBe(true);
        expect(validateRecurrence('Installments', []).isValid).toBe(true);
    });

    it('needs both days for a two day type once the days are edited', () => {
        // covers: AC-4
        expect(validateRecurrence('Twice a Month', [5]).error).toBe('Pick 2 days for Twice a Month');
        expect(validateRecurrence('Twice a Week', [1]).error).toBe('Pick 2 weekdays for Twice a Week');
        expect(validateRecurrence('Twice a Month', [5, 20]).isValid).toBe(true);
    });

    it('lets a legacy bill with fewer days save when the days are untouched', () => {
        expect(validateRecurrence('Twice a Month', [5], false).isValid).toBe(true);
    });
});

describe('validateInstallments', () => {
    it('requires both amounts', () => {
        // covers: AC-5
        expect(validateInstallments('', '100', '0', '12').error).toBe(
            'Total amount and per-installment amount are required'
        );
        expect(validateInstallments('1200', '', '0', '12').isValid).toBe(false);
    });

    it('rejects amounts that are not above zero', () => {
        expect(validateInstallments('0', '100', '0', '12').error).toBe('Total amount must be greater than zero');
        expect(validateInstallments('1200', '-5', '0', '12').error).toBe(
            'Per-installment amount must be greater than zero'
        );
    });

    it('rejects paid installments above the total, allows equal', () => {
        // covers: AC-6
        expect(validateInstallments('1200', '100', '13', '12').error).toBe('Paid installments cannot exceed total');
        expect(validateInstallments('1200', '100', '12', '12').isValid).toBe(true);
    });
});

describe('validateInstallmentDates', () => {
    it('requires both dates', () => {
        expect(validateInstallmentDates(day(2026, 1, 1), '').error).toBe('Start and end dates are required');
    });

    it('rejects an end before the start, allows the same day or later', () => {
        // covers: AC-6
        expect(validateInstallmentDates(day(2026, 3, 10), '03-09-2026').error).toBe(
            'End date cannot be before start date'
        );
        expect(validateInstallmentDates(day(2026, 3, 10), '03-10-2026').isValid).toBe(true);
        expect(validateInstallmentDates(day(2026, 3, 10), '04-10-2026').isValid).toBe(true);
    });
});

describe('validateBillForm', () => {
    const valid = {
        title: 'Rent',
        amount: '1200',
        dueDate: day(2026, 6, 1),
        category: 'Housing',
        occurrence: 'Every Month',
        dueDays: [1],
        notes: '',
    };

    it('passes a valid bill with no errors', () => {
        // covers: AC-1
        expect(validateBillForm(valid, true)).toEqual({ isValid: true, errors: {} });
    });

    it('collects every field error at once, keyed by field', () => {
        // covers: AC-1, AC-11
        const result = validateBillForm(
            { ...valid, title: '', amount: '-1', category: '', dueDays: [], notes: 'n'.repeat(501) },
            true
        );
        expect(result.isValid).toBe(false);
        expect(Object.keys(result.errors).sort()).toEqual(['amount', 'category', 'notes', 'occurrence', 'title']);
    });

    it('checks installment fields only for an Installments bill', () => {
        // covers: AC-5, AC-6
        const installments = {
            ...valid,
            occurrence: 'Installments',
            dueDays: [],
            totalInstallmentAmount: '1200',
            installmentAmount: '100',
            paidInstallments: '13',
            totalInstallments: '12',
            installmentStartDate: day(2026, 3, 10),
            installmentEndDate: '03-01-2026',
        };
        const result = validateBillForm(installments, true);
        expect(result.errors.installments).toBe('Paid installments cannot exceed total');
        expect(result.errors.installmentDates).toBe('End date cannot be before start date');

        // The same junk on a monthly bill is ignored
        expect(validateBillForm({ ...installments, occurrence: 'Every Month', dueDays: [1] }, true).isValid).toBe(true);
    });

    it('skips the day count check for untouched days on an edit', () => {
        const legacy = { ...valid, occurrence: 'Twice a Month', dueDays: [5] };
        expect(validateBillForm(legacy, false, false).isValid).toBe(true);
        expect(validateBillForm(legacy, false, true).errors.occurrence).toBeDefined();
    });
});
