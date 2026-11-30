// Shared types used across multiple screens

export type FilterPeriod = 'last' | 'this' | 'next' | 'all' | 'monthly';
/** Status filter on the Bills tab. Paid includes Cleared bills. */
export type BillStatusFilter = 'all' | 'overdue' | 'dueSoon' | 'upcoming' | 'paid';

export const BILL_STATUS_FILTERS: BillStatusFilter[] = ['all', 'overdue', 'dueSoon', 'upcoming', 'paid'];

/** Reads a route parameter into a filter; anything unknown falls back to All. */
export const parseBillStatusFilter = (value: unknown): BillStatusFilter =>
    BILL_STATUS_FILTERS.includes(value as BillStatusFilter) ? (value as BillStatusFilter) : 'all';

export interface Transaction {
    id: string;
    user_id: string;
    bill_id: string | null;
    title: string;
    amount: string;
    category: string;
    transaction_date: string;
    settlement_type: 'PAID' | 'CLEARED';
    notes?: string;
}
