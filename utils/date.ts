import { Bill } from '../context/BillContext';

export const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
];

// Data format: MM-DD-YYYY
// Data format: MM-DD-YYYY or ISO string or Date object
export const parseDate = (date: any): Date => {
    if (!date) return new Date();
    if (date instanceof Date) return date;

    // Handle numeric timestamps or numeric strings
    if (typeof date === 'number') return new Date(date);
    if (typeof date === 'string' && /^\d+$/.test(date.trim())) {
        return new Date(parseInt(date.trim(), 10));
    }

    const str = String(date).trim();

    // 1. Try ISO-like YYYY-MM-DD or YYYY/MM/DD
    const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
        return new Date(parseInt(isoMatch[1], 10), parseInt(isoMatch[2], 10) - 1, parseInt(isoMatch[3], 10));
    }

    // 2. Try MM-DD-YYYY or MM/DD/YYYY
    const usMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (usMatch) {
        return new Date(parseInt(usMatch[3], 10), parseInt(usMatch[1], 10) - 1, parseInt(usMatch[2], 10));
    }

    // Fallback to native Date parser
    const parsed = new Date(str);
    if (!isNaN(parsed.getTime())) return parsed;

    // Last resort: try replacing all hyphens with slashes
    const slashed = new Date(str.replace(/-/g, '/'));
    if (!isNaN(slashed.getTime())) return slashed;

    console.warn(`[parseDate] Failed to parse: "${date}". Returning today.`);
    return new Date();
};

/** Years a date input may commit. Typing a year passes through 0002, 0020, 0202 on the way to 2027, and those must never be saved. */
export const DATE_INPUT_MIN_YEAR = 1900;
export const DATE_INPUT_MAX_YEAR = 2100;

/** Reads a browser date input value (YYYY-MM-DD) as a local date, or null when empty, invalid or outside the year window. Never uses new Date(string), which reads UTC. */
export const parseDateInput = (value: string): Date | null => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return null;
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (year < DATE_INPUT_MIN_YEAR || year > DATE_INPUT_MAX_YEAR) return null;
    const date = new Date(2000, 0, 1);
    date.setFullYear(year, month - 1, day);
    if (isNaN(date.getTime()) || date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
    return date;
};

/** A local date as a browser date input value (YYYY-MM-DD). */
export const toDateInputValue = (date: Date): string => {
    if (!date || isNaN(date.getTime())) return '';
    return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

export const formatDate = (date: Date): string => {
    if (!date || isNaN(date.getTime())) return '';
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const year = date.getFullYear();
    return `${month}-${day}-${year}`;
};

/**
 * Returns the start and end date for the anchor month range.
 * @param anchorDate The anchor date to align the range
 * @param offset Number of months to shift (default 0)
 */
export function getAnchorMonthRange(anchorDate: Date, offset = 0): { start: Date; end: Date } {
    const now = new Date();
    const anchorDay = anchorDate.getDate();
    let targetMonth = now.getMonth();
    let targetYear = now.getFullYear();
    if (now.getDate() < anchorDay) {
        targetMonth -= 1;
        if (targetMonth < 0) {
            targetMonth = 11;
            targetYear -= 1;
        }
    }
    targetMonth += offset;
    while (targetMonth < 0) {
        targetMonth += 12;
        targetYear -= 1;
    }
    while (targetMonth > 11) {
        targetMonth -= 12;
        targetYear += 1;
    }
    const start = new Date(targetYear, targetMonth, anchorDay);
    if (start.getDate() !== anchorDay) {
        start.setDate(0);
    }
    const end = new Date(start.getFullYear(), start.getMonth() + 1, start.getDate());
    if (end.getDate() !== start.getDate()) {
        end.setDate(0);
    }
    end.setDate(end.getDate() - 1);
    end.setHours(23, 59, 59, 999);
    return { start, end };
}



const daysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();

/** The date in the given month with the day limited to that month's length (day 31 in April is April 30). */
export const clampToMonth = (year: number, month: number, day: number): Date =>
    new Date(year, month, Math.min(day, daysInMonth(year, month)));

/**
 * The day of the month a repeating bill should land on (spec 0008). A short month clamps the saved
 * due date (the 30th becomes February 28), so the repeat must not copy the clamped day.
 * Installments read the installment start date, which is never clamped.
 * Every Month, Quarter and Year read the one day in `dueDays`.
 * Either way the chosen day only counts while the saved date agrees with it (the same day, or the last
 * day of a month too short for it). Otherwise the saved date's day wins, so a due date the user moved
 * is not undone.
 */
export const getChosenDay = (bill: Pick<Bill, 'occurrence' | 'dueDays' | 'installmentStartDate'>, anchor: Date): number => {
    const anchorDay = anchor.getDate();
    let chosen: number | undefined;
    if (bill.occurrence === 'Installments') {
        chosen = bill.installmentStartDate ? parseDate(bill.installmentStartDate).getDate() : undefined;
    } else {
        const days = bill.dueDays ?? [];
        chosen = days.length === 1 ? days[0] : undefined;
    }
    if (chosen === undefined || !Number.isInteger(chosen) || chosen < 1 || chosen > 31) return anchorDay;
    const lastDay = daysInMonth(anchor.getFullYear(), anchor.getMonth());
    if (anchorDay === chosen || (chosen > lastDay && anchorDay === lastDay)) return chosen;
    return anchorDay;
};

/**
 * The two days of the month a Twice a Month bill should land on (spec 0009), in order.
 * Reads the two distinct days in `dueDays`, but only while the saved date agrees with one of them (the same
 * day, or the last day of a month too short for it). Otherwise it keeps the old rule: the saved date's day
 * and that day plus 15 (minus 15 past the 15th).
 */
export const getChosenDays = (bill: Pick<Bill, 'dueDays'>, anchor: Date): number[] => {
    const anchorDay = anchor.getDate();
    const legacy = () => [anchorDay, anchorDay + 15 > 30 ? anchorDay - 15 : anchorDay + 15].sort((x, y) => x - y);
    const days = bill.dueDays ?? [];
    if (days.length !== 2 || days[0] === days[1]) return legacy();
    if (!days.every(d => Number.isInteger(d) && d >= 1 && d <= 31)) return legacy();
    const lastDay = daysInMonth(anchor.getFullYear(), anchor.getMonth());
    const agrees = days.some(d => d === anchorDay || (d > lastDay && anchorDay === lastDay));
    return agrees ? [...days].sort((x, y) => x - y) : legacy();
};

/**
 * Whether a bill repeats (spec 0013). The occurrence decides: any set occurrence other than One Time repeats.
 * The saved `isRecurring` flag is read only for a bill with no occurrence, which is One Time unless the flag is true.
 */
export const isRepeating = (bill: Pick<Bill, 'occurrence' | 'isRecurring'>): boolean =>
    bill.occurrence ? bill.occurrence !== 'One Time' : bill.isRecurring === true;

/**
 * Returns all occurrences of a bill that fall within the given [start, end] interval.
 */
export const getBillOccurrencesInInterval = (bill: Bill, start: Date, end: Date): Date[] => {
    const occurrence = bill.occurrence;
    const isRecurring = isRepeating(bill);
    const anchorDate = parseDate(bill.dueDate);
    const results: Date[] = [];

    // Normalize dates to midnight for comparison
    const s = new Date(start); s.setHours(0, 0, 0, 0);
    const e = new Date(end); e.setHours(23, 59, 59, 999);
    const a = new Date(anchorDate); a.setHours(0, 0, 0, 0);

    if (!isRecurring) {
        if (a >= s && a <= e) return [a];
        return [];
    }

    // For recurring bills, we need to find instances between s and e.
    // We already have some logic in getRecurringDueDateForMonth, but let's make it robust.

    if (occurrence === 'Every Year') {
        const yearStart = s.getFullYear();
        const yearEnd = e.getFullYear();
        const chosenDay = getChosenDay(bill, a);
        for (let y = yearStart; y <= yearEnd; y++) {
            const candidate = clampToMonth(y, a.getMonth(), chosenDay);
            if (candidate >= s && candidate <= e && candidate >= a) {
                results.push(candidate);
            }
        }
    } else if (occurrence === 'Every Quarter') {
        const anchorDay = getChosenDay(bill, a);
        let candidate = new Date(a);
        while (candidate <= e) {
            if (candidate >= s && candidate >= a) {
                results.push(new Date(candidate));
            }
            // Move three months then clamp to the chosen day
            candidate = clampToMonth(candidate.getFullYear(), candidate.getMonth() + 3, anchorDay);
        }
    } else if (occurrence === 'Every Month' || occurrence === 'Installments') {
        const anchorDay = getChosenDay(bill, a);
        let candidate = new Date(a);
        const instEndDate = bill.installmentEndDate ? parseDate(bill.installmentEndDate) : undefined;
        const instRecurrence = occurrence === 'Installments' ? (bill.installmentRecurrence || 'monthly') : 'monthly';

        while (candidate <= e && (!instEndDate || candidate <= instEndDate)) {
            if (candidate >= s && candidate >= a) {
                results.push(new Date(candidate));
            }

            if (instRecurrence === 'bi-weekly') {
                candidate.setDate(candidate.getDate() + 14);
            } else {
                // Monthly with clamping
                candidate = clampToMonth(candidate.getFullYear(), candidate.getMonth() + 1, anchorDay);
            }
        }
    } else if (occurrence === 'Twice a Month') {
        const days = getChosenDays(bill, a);

        let curr = new Date(s.getFullYear(), s.getMonth(), 1);
        const loopEnd = new Date(e.getFullYear(), e.getMonth() + 1, 1);

        while (curr < loopEnd) {
            // Two days that clamp to the same last day of a short month are one occurrence, not two
            const seen = new Set<number>();
            for (const d of days) {
                const candidate = clampToMonth(curr.getFullYear(), curr.getMonth(), d);
                if (seen.has(candidate.getDate())) continue;
                seen.add(candidate.getDate());
                if (candidate >= s && candidate <= e && candidate >= a) {
                    results.push(candidate);
                }
            }
            curr.setMonth(curr.getMonth() + 1);
        }
    } else if (occurrence === 'Every Week' || occurrence === 'Twice a Week' || occurrence === 'Every Other Week') {
        const weekdays = (bill.dueDays && bill.dueDays.length > 0) ? bill.dueDays : [a.getDay()];

        let candidate = new Date(a);

        // Optimization: jump closer to 's'
        if (occurrence !== 'Every Other Week' && s > candidate) {
            const diff = s.getTime() - candidate.getTime();
            const weeksToJump = Math.floor(diff / (7 * 24 * 60 * 60 * 1000));
            candidate.setDate(candidate.getDate() + (weeksToJump * 7));
        }

        while (candidate <= e) {
            if (weekdays && weekdays.includes(candidate.getDay())) {
                if (candidate >= s && candidate >= a) {
                    // Check parity for Every Other Week
                    if (occurrence === 'Every Other Week') {
                        // Calendar days, not milliseconds: the spring clock change makes one day 23 hours long (spec 0010)
                        const diffDays = daysBetween(a, candidate);
                        if (Math.floor(diffDays / 7) % 2 === 0) {
                            results.push(new Date(candidate));
                        }
                    } else {
                        results.push(new Date(candidate));
                    }
                }
            }
            candidate.setDate(candidate.getDate() + 1);
        }
    }

    // Deduplicate and Sort
    return Array.from(new Set(results.map(d => d.getTime())))
        .sort((a, b) => a - b)
        .map(t => new Date(t));
};

export type PayPeriodValue = 'weekly' | 'bi-weekly' | 'monthly' | 'semi-monthly';

// One place for the pay period values (stored lowercase in preferences), their labels and the plain
// words shown under each option in Pay Period settings.
export const PAY_PERIOD_OPTIONS: { value: PayPeriodValue; label: string; description: string }[] = [
    { value: 'weekly', label: 'Weekly', description: 'Paid every week' },
    { value: 'bi-weekly', label: 'Bi-Weekly', description: 'Paid every 2 weeks' },
    { value: 'semi-monthly', label: 'Semi-monthly', description: 'Paid twice a month on two set days' },
    { value: 'monthly', label: 'Monthly', description: 'Paid once a month' },
];

// True for one of the four stored pay period values (exact match, lowercase)
export const isPayPeriodValue = (value: unknown): value is PayPeriodValue =>
    PAY_PERIOD_OPTIONS.some(o => o.value === value);

// Reads a pay period value saved by an older client or by hand: ignores case and surrounding spaces
// ('Weekly' is 'weekly'). Null when it is still not one of the four, so the caller picks the fallback.
export const toPayPeriodValue = (raw: unknown): PayPeriodValue | null => {
    if (typeof raw !== 'string') return null;
    const value = raw.trim().toLowerCase();
    return isPayPeriodValue(value) ? value : null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

const midnight = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// Whole days from a to b on the calendar (both at local midnight), safe across daylight saving changes
const daysBetween = (a: Date, b: Date): number =>
    Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY_MS);

// The given day of a month, or the last day of that month when it does not exist (the 31st in April).
// `month` may be outside 0 to 11, the Date constructor rolls it into the right year.
const clampedDay = (year: number, month: number, day: number): Date => {
    const last = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(day, last));
};

// Returns the start and end dates for a pay period based on user preferences.
// offset 0 is the period that contains `today`, -1 the one before it, 1 the one after it. Periods are
// counted forward or backward from the saved start, so they never overlap and never leave a gap.
export function getPayPeriodInterval(
    payPeriodStart: string | number | Date,
    payPeriodOccurrence: PayPeriodValue,
    offset: number = 0,
    semiMonthlyDays?: number[],
    today: Date = new Date()
): { start: Date; end: Date } {
    const anchor = midnight(parseDate(payPeriodStart));
    const now = midnight(today);
    const occurrence = payPeriodOccurrence;
    let start: Date, end: Date;

    if (occurrence === 'weekly' || occurrence === 'bi-weekly') {
        const length = occurrence === 'weekly' ? 7 : 14;
        const index = Math.floor(daysBetween(anchor, now) / length) + offset;
        start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + index * length);
        end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + length - 1);
    } else if (occurrence === 'monthly') {
        const anchorDay = anchor.getDate();
        // Period n starts on the anchor day of month (anchor month + n), clamped for short months
        const startOf = (n: number) => clampedDay(anchor.getFullYear(), anchor.getMonth() + n, anchorDay);
        let n = (now.getFullYear() - anchor.getFullYear()) * 12 + (now.getMonth() - anchor.getMonth());
        if (now < startOf(n)) n -= 1;
        n += offset;
        start = startOf(n);
        const next = startOf(n + 1);
        end = new Date(next.getFullYear(), next.getMonth(), next.getDate() - 1);
    } else if (occurrence === 'semi-monthly' && semiMonthlyDays && semiMonthlyDays.length === 2 && semiMonthlyDays[0] < semiMonthlyDays[1]) {
        const [d1, d2] = semiMonthlyDays;
        // Period p starts on d1 (even p) or d2 (odd p) of month floor(p / 2), counted from year 0.
        // A period runs to the day before the next one starts, so the whole month is covered.
        const startOf = (p: number) => {
            const month = Math.floor(p / 2);
            return clampedDay(Math.floor(month / 12), ((month % 12) + 12) % 12, p % 2 === 0 ? d1 : d2);
        };
        const monthIndex = now.getFullYear() * 12 + now.getMonth();
        let p = monthIndex * 2;
        if (now >= startOf(p + 1)) p += 1;
        else if (now < startOf(p)) p -= 1;
        p += offset;
        start = startOf(p);
        const next = startOf(p + 1);
        end = new Date(next.getFullYear(), next.getMonth(), next.getDate() - 1);
    } else {
        // Unknown schedule or an invalid semi-monthly pair: just return the anchor date as both start and end
        start = new Date(anchor);
        end = new Date(anchor);
    }
    // Normalize times
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
    return { start, end };
};
