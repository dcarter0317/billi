import type { Bill } from '../context/BillContext';
import { formatDate } from './date';
import { formatAmount } from './currency';

export type Occurrence = NonNullable<Bill['occurrence']>;

export const OCCURRENCES: Occurrence[] = [
    'One Time', 'Every Month', 'Every Week', 'Twice a Week', 'Twice a Month',
    'Every Other Week', 'Every Quarter', 'Every Year', 'Installments',
];
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** True when due days are weekdays (0 to 6) rather than days of the month (1 to 31). */
export const isWeekly = (occurrence: string) => occurrence.includes('Week');

export function getOrdinalSuffix(day: number): string {
    if (day > 3 && day < 21) return 'th';
    switch (day % 10) {
        case 1: return 'st';
        case 2: return 'nd';
        case 3: return 'rd';
        default: return 'th';
    }
}

export interface OccurrenceInfo {
    /** Short line shown under the name in the occurrence picker */
    hint: string;
    /** Exact number of due days to pick, or null when the picker does not ask for an exact count */
    days: 1 | 2 | null;
}

/** One table for the occurrence picker, the day picker and the summary line, so their rules cannot drift apart. */
export const OCCURRENCE_INFO: Record<Occurrence, OccurrenceInfo> = {
    'One Time': { hint: 'Due once, on a single day', days: null },
    'Every Week': { hint: 'Repeats every week on the same day', days: 1 },
    'Every Other Week': { hint: 'Repeats every 2 weeks on the same day', days: 1 },
    'Twice a Week': { hint: 'Repeats on 2 days every week', days: 2 },
    'Every Month': { hint: 'Repeats on the same day each month', days: 1 },
    'Twice a Month': { hint: 'Repeats on 2 days each month, like the 1st and 15th', days: 2 },
    'Every Quarter': { hint: 'Repeats every 3 months on the same day', days: 1 },
    'Every Year': { hint: 'Repeats once a year', days: 1 },
    'Installments': { hint: 'A set number of payments until it is paid off', days: null },
};

/** The groups shown in the occurrence picker, in order. */
export const OCCURRENCE_GROUPS: { title: string; options: Occurrence[] }[] = [
    { title: 'Once', options: ['One Time'] },
    { title: 'Weekly', options: ['Every Week', 'Every Other Week', 'Twice a Week'] },
    { title: 'Monthly', options: ['Every Month', 'Twice a Month', 'Every Quarter'] },
    { title: 'Yearly', options: ['Every Year'] },
    { title: 'Payment plan', options: ['Installments'] },
];

/** Exact number of due days an occurrence needs, or null when it does not ask for an exact count. */
export function getRequiredDayCount(occurrence: string): 1 | 2 | null {
    return OCCURRENCE_INFO[occurrence as Occurrence]?.days ?? null;
}

/** How many days the picker should ask for, shown at the top of the picker. */
export function getDayPickerHint(occurrence: string): string {
    const count = getRequiredDayCount(occurrence);
    const noun = isWeekly(occurrence) ? 'weekday' : 'day';
    if (count === 1) return `Pick 1 ${noun}`;
    if (count === 2) return `Pick 2 ${noun}s`;
    return `Pick the ${noun} it is due`;
}

/**
 * Toggles a due day, enforcing how many days each occurrence needs. A 1 day type always becomes just the
 * tapped day. A 2 day type drops the earliest pick when a third is chosen. Other types toggle freely.
 * Returns the days in pick order; sort a copy to display or save them.
 * Only called when the user edits the days, so a saved bill with extra days is left alone until then.
 */
export function toggleDueDay(dueDays: number[], day: number, occurrence: string): number[] {
    const count = getRequiredDayCount(occurrence);
    if (count === 1) return [day];
    let next = [...dueDays];
    if (next.includes(day)) {
        next = next.filter(d => d !== day);
    } else {
        next.push(day);
        if (count === 2) {
            // The list keeps pick order, so the first item is the earliest pick
            while (next.length > 2) next.shift();
        }
    }
    return next;
}

const joinWords = (parts: string[]): string =>
    parts.length <= 2 ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`;

export const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

/** True when the form asks for a month (spec 0007): Every Year and Every Quarter. */
export const needsMonth = (occurrence: string): boolean =>
    occurrence === 'Every Year' || occurrence === 'Every Quarter';

/** The four months of a quarterly cycle (0 to 11), the chosen first month then each third month after it. */
const quarterMonths = (first: number): number[] => [0, 3, 6, 9].map(step => (first + step) % 12);

export const FULL_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Plain words for what the bill will do, shown under the due day field. Pure, so it can be checked without the UI. */
export function describeRecurrence(occurrence: string, dueDays: number[], nextDue: Date, month?: number): string {
    const required = getRequiredDayCount(occurrence);
    const days = [...dueDays].sort((a, b) => a - b);
    if (occurrence === 'Installments') return '';
    if (occurrence === 'One Time') return `Due once on ${formatDate(nextDue)}.`;
    if (days.length === 0 || (required !== null && days.length < required)) {
        return 'Pick the days to see when this repeats.';
    }
    const weekdays = joinWords(days.map(d => FULL_WEEKDAYS[d] ?? ''));
    const monthDays = joinWords(days.map(d => `${d}${getOrdinalSuffix(d)}`));
    const next = ` Next due ${formatDate(nextDue)}.`;
    switch (occurrence) {
        case 'Every Week': return `Repeats every week on ${weekdays}.${next}`;
        case 'Every Other Week': return `Repeats every other week on ${weekdays}.${next}`;
        case 'Twice a Week': return `Repeats every week on ${weekdays}.${next}`;
        case 'Every Month': return `Repeats on the ${monthDays} of every month.${next}`;
        case 'Twice a Month': return `Repeats on the ${monthDays} of every month.${next}`;
        case 'Every Quarter':
            if (month !== undefined) return `Repeats on the ${monthDays} in ${joinWords(quarterMonths(month).map(m => MONTH_NAMES[m]))}.${next}`;
            return `Repeats on the ${monthDays} every 3 months.${next}`;
        case 'Every Year':
            if (month !== undefined) return `Repeats on the ${monthDays} of ${MONTH_NAMES[month]} once a year.${next}`;
            return `Repeats on the ${monthDays} once a year.${next}`;
        default: return '';
    }
}

/**
 * Next due date for the chosen days. Monthly style bills pick the next matching day, rolling into next month once the chosen days have passed.
 * With a month (0 to 11, spec 0007) Every Year and Every Quarter start in that month: the earliest date that is
 * today or later in the chosen month (Every Year) or in the cycle months (Every Quarter). Days past the end of a short month clamp.
 * `today` defaults to now so the math can be checked on fixed dates.
 */
export function calculateNextDueDate(days: number[], occurrence: string, month?: number, today: Date = new Date()): Date {
    const next = new Date(today);
    const sorted = [...days].sort((a, b) => a - b);

    if (month !== undefined && needsMonth(occurrence)) {
        const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        const months = occurrence === 'Every Year' ? [month] : quarterMonths(month);
        const candidates: Date[] = [];
        for (const year of [today.getFullYear(), today.getFullYear() + 1]) {
            for (const m of months) {
                const lastDay = new Date(year, m + 1, 0).getDate();
                candidates.push(new Date(year, m, Math.min(sorted[0], lastDay)));
            }
        }
        candidates.sort((a, b) => a.getTime() - b.getTime());
        return candidates.find(d => d >= startOfToday) ?? candidates[candidates.length - 1];
    }

    if (isWeekly(occurrence)) {
        const currentDay = today.getDay();
        const upcoming = sorted.find(d => d >= currentDay);
        if (upcoming !== undefined) {
            next.setDate(today.getDate() + (upcoming - currentDay));
        } else {
            next.setDate(today.getDate() + (7 - currentDay + sorted[0]));
        }
    } else if (occurrence === 'Installments') {
        // Bill lifecycle advances the date when the bill is paid
        next.setDate(sorted[0]);
    } else if (occurrence.includes('Month') || occurrence === 'Every Quarter' || occurrence === 'Every Year') {
        // Earliest chosen day still ahead (today counts), else the first chosen day next month.
        // Days past the end of a short month clamp to its last day.
        const at = (monthOffset: number, day: number): Date => {
            const lastDay = new Date(today.getFullYear(), today.getMonth() + monthOffset + 1, 0).getDate();
            return new Date(today.getFullYear(), today.getMonth() + monthOffset, Math.min(day, lastDay));
        };
        const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        const thisMonth = sorted.map(d => at(0, d)).find(d => d >= startOfToday);
        return thisMonth ?? at(1, sorted[0]);
    }
    return next;
}

/**
 * How many installments of `installmentAmount` it takes to cover `totalAmount`, rounded up, or null when
 * either amount is not a positive number. Amounts are compared in whole cents, because plain division
 * turns 6.78 / 1.13 into 6.000000000000001 and rounds that up to 7.
 */
export function calculateInstallmentCount(totalAmount: string, installmentAmount: string): number | null {
    const totalCents = Math.round(parseFloat(totalAmount) * 100);
    const installmentCents = Math.round(parseFloat(installmentAmount) * 100);
    if (!(totalCents > 0 && installmentCents > 0)) return null;
    return Math.ceil(totalCents / installmentCents);
}

/** Last installment date, formatted, or an empty string when the count is not valid. */
export function calculateInstallmentEndDate(
    start: Date,
    totalInstallments: string,
    recurrence: Bill['installmentRecurrence'],
): string {
    const count = parseInt(totalInstallments);
    if (!(count > 0)) return '';
    const end = new Date(start);
    if (recurrence === 'monthly') end.setMonth(end.getMonth() + (count - 1));
    else if (recurrence === 'bi-weekly') end.setDate(end.getDate() + (count - 1) * 14);
    return formatDate(end);
}

// Whole cents of an amount typed as text, 0 when it is blank or not a number
const toCents = (amount: string): number => Math.round((parseFloat(amount) || 0) * 100);

// Worked out in whole cents so the result has no floating point tail (6.78 - 1.13 * 3 is exactly 3.39)
export function calculateRemainingBalance(totalAmount: string, installmentAmount: string, paidInstallments: string): number {
    return (toCents(totalAmount) - toCents(installmentAmount) * (parseInt(paidInstallments) || 0)) / 100;
}

export interface BillFormValues {
    title: string;
    amount: string;
    date: Date;
    category: string;
    isPaid: boolean;
    isCleared: boolean;
    occurrence: Occurrence;
    dueDays: number[];
    notes: string;
    totalInstallments: string;
    paidInstallments: string;
    installmentTotalAmount: string;
    installmentStartDate: Date;
    installmentEndDate: string;
    installmentRecurrence: Bill['installmentRecurrence'];
}

/** Builds the bill saved to the database from the form values. */
export function buildBillPayload(v: BillFormValues, isEdit: boolean): Omit<Bill, 'id'> {
    const isInstallments = v.occurrence === 'Installments';
    return {
        title: v.title,
        amount: formatAmount(v.amount),
        dueDate: formatDate(v.date),
        category: v.category,
        isPaid: v.isPaid,
        isCleared: v.isCleared,
        occurrence: v.occurrence,
        // A One Time bill's date is the only copy of its due date, so no days are kept
        dueDays: v.occurrence === 'One Time' ? [] : [...v.dueDays].sort((a, b) => a - b),
        notes: v.notes,
        totalInstallments: isInstallments ? parseInt(v.totalInstallments) || 0 : undefined,
        paidInstallments: isInstallments ? parseInt(v.paidInstallments) || 0 : (isEdit ? undefined : 0),
        totalInstallmentAmount: isInstallments ? formatAmount(v.installmentTotalAmount) : undefined,
        installmentStartDate: isInstallments ? formatDate(v.installmentStartDate) : undefined,
        installmentEndDate: isInstallments ? v.installmentEndDate : undefined,
        installmentRecurrence: isInstallments ? v.installmentRecurrence : undefined,
        remainingBalance: isInstallments
            ? formatAmount(calculateRemainingBalance(v.installmentTotalAmount, v.amount, v.paidInstallments))
            : undefined,
    };
}
