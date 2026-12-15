import React, { createContext, useContext, useState, ReactNode, useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseDate, formatDate } from '../utils/date';
import { getCurrencySymbol, formatAmount } from '../utils/currency';
import { supabase } from '../services/supabase';
import { useUser } from './UserContext';
import { waitForInitialization } from '../services/supabase';

export interface Bill {
    id: string;
    title: string;
    amount: string;
    dueDate: string;
    isPaid: boolean;
    isCleared: boolean;
    clearedDate?: string;
    category: string;
    order?: number;
    recurrenceDay?: number; // Kept for legacy/migration
    occurrence?: 'Every Month' | 'Every Week' | 'Twice a Week' | 'Twice a Month' | 'Every Other Week' | 'Every Quarter' | 'Every Year' | 'One Time' | 'Installments';
    dueDays?: number[]; // 1-31 for months, 0-6 for weeks
    totalInstallments?: number;
    paidInstallments?: number;
    totalInstallmentAmount?: string;
    installmentStartDate?: string;
    installmentEndDate?: string;
    installmentRecurrence?: 'bi-weekly' | 'monthly';
    remainingBalance?: string;
    // paymentHistory removed; use transactions table instead
    notes?: string;
    isRecurring?: boolean;
}

/** Thrown when a bill no longer exists on the server (or locally). */
export class BillNotFoundError extends Error {
    constructor() {
        super('This bill no longer exists');
        this.name = 'BillNotFoundError';
    }
}

export interface DeleteBillOptions {
    /** true: detach payment records (bill_id becomes null); false: delete them with the bill. */
    keepHistory: boolean;
}

export interface RecordTransactionOptions {
    /** true: if a payment record already exists for today, leave it untouched (used by bill edits). */
    preserveExisting?: boolean;
}

/** What recordTransaction did, so a later failure can put the History row back as it was. */
export interface RecordedTransaction {
    id: string;
    /** true: the row was created by this call. false: an existing row was kept or upgraded. */
    created: boolean;
    /** The row's values before an upgrade, to restore it. */
    previous?: { settlement_type: string; amount: string; transaction_date: string };
}

export const PAID_LOCKED_MESSAGE = 'Uncheck Payment Cleared first to turn off Paid.';
export const EARLIER_PAYMENT_MESSAGE = "This payment was made on an earlier day, so it can't be undone here.";

/** Start of the user's local day, for the one record per bill per day rule. */
const startOfLocalDay = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.toISOString();
};

interface BillContextType {
    bills: Bill[];
    loading: boolean;
    /** True once the first bills load (or cache read) has finished. */
    hasLoaded: boolean;
    /** Bumps whenever payment records change, so screens that show them can refetch. */
    transactionsVersion: number;
    error: string | null;
    /** Returns the created bill, or null when the add failed (the error is on `error`). */
    addBill: (bill: Omit<Bill, 'id'>) => Promise<Bill>;
    /** `knownBill` is for a caller holding a bill this render of the provider has not seen yet (one just added). */
    updateBill: (id: string, updates: Partial<Bill>, knownBill?: Bill) => Promise<void>;
    deleteBill: (id: string, options: DeleteBillOptions) => Promise<void>;
    toggleBillStatus: (id: string, providedDueDate?: string) => Promise<void>;
    toggleClearStatus: (id: string, providedDueDate?: string) => Promise<void>;
    resetAllStatuses: () => Promise<void>;
    setBills: (bills: Bill[]) => Promise<void>;
    refreshBills: () => Promise<void>;
    /** Removes one payment record by id. True if a row was removed, false if none matched. Throws on failure. */
    deletePaymentRecord: (recordId: string) => Promise<boolean>;
    /** Writes a History row for a PAID or CLEARED action. Throws on failure. */
    recordTransaction: (bill: Bill, type: 'PAID' | 'CLEARED', options?: RecordTransactionOptions) => Promise<RecordedTransaction | null>;
    /** Puts a record made by recordTransaction back as it was (best effort, never throws). */
    revertRecord: (record: RecordedTransaction | null) => Promise<void>;
    /** Turns today's CLEARED record for a bill back into PAID (an edit unchecked Cleared). Returns what it changed, or null if there was none. */
    demoteClearedRecord: (billId: string) => Promise<RecordedTransaction | null>;
}

const BillContext = createContext<BillContextType | undefined>(undefined);

const STORAGE_KEY = 'billi_bills_data';

export function BillProvider({ children }: { children: ReactNode }) {

    const [bills, setBillsState] = useState<Bill[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [hasLoaded, setHasLoaded] = useState(false);
    const [transactionsVersion, setTransactionsVersion] = useState(0);

    const { user, isSignedIn, isLoaded } = useUser();

    interface DbBill {
        id: string;
        user_id: string;
        title: string;
        amount: number;
        due_date: string;
        is_paid: boolean;
        is_cleared: boolean;
        cleared_date: string | null;
        category: string;
        order: number;
        occurrence: string | null;
        due_days: number[] | null;
        total_installments: number | null;
        paid_installments: number | null;
        is_recurring: boolean;
        notes: string | null;
        total_installment_amount: number | null;
        installment_start_date: string | null;
        installment_end_date: string | null;
        installment_recurrence: string | null;
        remaining_balance: number | null;
    }

    const formatOptionalAmount = (value: number | null | undefined): string | undefined => {
        if (value === null || value === undefined) return undefined;
        return formatAmount(value);
    };
    const mapDbBillToLocal = (dbBill: DbBill): Bill => ({
        id: dbBill.id,
        title: dbBill.title,
        amount: formatAmount(dbBill.amount),
        dueDate: formatDate(parseDate(dbBill.due_date)),
        isPaid: dbBill.is_paid || false,
        isCleared: dbBill.is_cleared || false,
        clearedDate: dbBill.cleared_date ? formatDate(parseDate(dbBill.cleared_date)) : undefined,
        category: dbBill.category,
        order: dbBill.order || 0,
        occurrence: (dbBill.occurrence as Bill['occurrence']) ?? undefined,
        dueDays: dbBill.due_days || [],
        totalInstallments: dbBill.total_installments ?? undefined,
        paidInstallments: dbBill.paid_installments ?? undefined,
        isRecurring: dbBill.is_recurring || false,
        notes: dbBill.notes || '',
        totalInstallmentAmount: formatOptionalAmount(dbBill.total_installment_amount),
        installmentStartDate: dbBill.installment_start_date ? formatDate(parseDate(dbBill.installment_start_date)) : undefined,
        installmentEndDate: dbBill.installment_end_date ? formatDate(parseDate(dbBill.installment_end_date)) : undefined,
        installmentRecurrence: (dbBill.installment_recurrence as Bill['installmentRecurrence']) ?? undefined,
        remainingBalance: formatOptionalAmount(dbBill.remaining_balance),
    });

    const toDbDate = (dateStr: string): string => {
        const d = parseDate(dateStr);
        // Use local date components, NOT toISOString() which converts to UTC
        // and can shift the date ±1 day depending on timezone
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    };

    const mapLocalBillToDb = (bill: Partial<Bill>, userId: string): Partial<DbBill> => {
        const db: any = { user_id: userId };
        if (bill.title !== undefined) db.title = bill.title;
        if (bill.amount !== undefined) db.amount = parseFloat(bill.amount);
        if (bill.dueDate !== undefined) db.due_date = toDbDate(bill.dueDate);
        if (bill.isPaid !== undefined) db.is_paid = bill.isPaid;
        if (bill.isCleared !== undefined) db.is_cleared = bill.isCleared;
        if (bill.clearedDate !== undefined) db.cleared_date = bill.clearedDate ? toDbDate(bill.clearedDate) : null;
        if (bill.category !== undefined) db.category = bill.category;
        if (bill.occurrence !== undefined) db.occurrence = bill.occurrence;
        if (bill.dueDays !== undefined) db.due_days = bill.dueDays;
        if (bill.totalInstallments !== undefined) db.total_installments = bill.totalInstallments;
        if (bill.paidInstallments !== undefined) db.paid_installments = bill.paidInstallments;
        if (bill.isRecurring !== undefined) db.is_recurring = bill.isRecurring;
        if (bill.notes !== undefined) db.notes = bill.notes;
        if (bill.order !== undefined) db.order = bill.order;
        if (bill.totalInstallmentAmount !== undefined) db.total_installment_amount = bill.totalInstallmentAmount ? parseFloat(bill.totalInstallmentAmount) : null;
        if (bill.installmentStartDate !== undefined) db.installment_start_date = bill.installmentStartDate ? toDbDate(bill.installmentStartDate) : null;
        if (bill.installmentEndDate !== undefined) db.installment_end_date = bill.installmentEndDate ? toDbDate(bill.installmentEndDate) : null;
        if (bill.installmentRecurrence !== undefined) db.installment_recurrence = bill.installmentRecurrence;
        if (bill.remainingBalance !== undefined) db.remaining_balance = bill.remainingBalance ? parseFloat(bill.remainingBalance) : null;
        return db;
    };

    // Each load gets a number; a load that finishes after a newer one started belongs to a
    // previous account (or an older refresh) and must not touch the state
    const loadSeq = useRef(0);

    const refreshBills = async () => {
        if (!isLoaded || (isSignedIn && !user)) {
            return;
        }
        const seq = ++loadSeq.current;
        const isCurrent = () => seq === loadSeq.current;
        setLoading(true);
        let loadedOk = false;
        try {
            if (isSignedIn && user) {
                await waitForInitialization();
                const { data, error } = await supabase
                    .from('bills')
                    .select('*')
                    .order('order', { ascending: true });

                if (error) throw error;
                if (!isCurrent()) return;
                if (data) {
                    setBillsState(data.map(mapDbBillToLocal));
                    loadedOk = true;
                    return;
                }
            }

            const stored = await AsyncStorage.getItem(STORAGE_KEY);
            if (!isCurrent()) return;
            if (stored) {
                setBillsState(JSON.parse(stored));
            } else {
                setBillsState([]);
            }
            loadedOk = true;
        } catch (err: any) {
            if (!isCurrent()) return;
            console.error('Error loading bills detail:', err.message, err.code, err);
            setError('Failed to load bills.');
        } finally {
            if (isCurrent()) setLoading(false);
            // A failed first load must not count as loaded, or the edit screen would
            // wrongly report "this bill no longer exists"
            if (loadedOk) setHasLoaded(true);
        }
    };

    const saveBillsToStorage = async (newBills: Bill[]) => {
        try {
            await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(newBills));
        } catch (err) {
            console.error('Error saving bills:', err);
        }
    };

    // Looks up today's (local day) payment record of one type for a bill. Throws if the lookup fails.
    const findTodaysRecord = async (billId: string, type: 'PAID' | 'CLEARED'): Promise<string | null> => {
        await waitForInitialization();
        const { data, error } = await supabase
            .from('transactions')
            .select('id')
            .eq('bill_id', billId)
            .eq('settlement_type', type)
            .gte('transaction_date', startOfLocalDay())
            .limit(1);
        if (error) throw error;
        return data?.[0]?.id ?? null;
    };

    // Saves the payment record for a bill. One record per bill per local day: a second action the same
    // day upgrades that record. Returns what it did so a later failure can put the row back; null when
    // signed out (no records are kept). Throws if the record could not be written.
    const recordTransaction = async (
        bill: Bill,
        type: 'PAID' | 'CLEARED',
        options: RecordTransactionOptions = {}
    ): Promise<RecordedTransaction | null> => {
        if (!isSignedIn || !user) return null;

        try {
            await waitForInitialization();
            const { data: existingRows, error: fetchError } = await supabase
                .from('transactions')
                .select('id, settlement_type, amount, transaction_date')
                .eq('bill_id', bill.id)
                .gte('transaction_date', startOfLocalDay())
                .limit(1);
            if (fetchError) throw fetchError;

            const existing = existingRows?.[0] ?? null;

            // An edit must not rewrite a payment record that already exists
            if (existing && options.preserveExisting) return { id: existing.id, created: false };

            if (existing) {
                const { error: updateError } = await supabase
                    .from('transactions')
                    .update({
                        settlement_type: type,
                        amount: parseFloat(bill.amount),
                        transaction_date: new Date().toISOString()
                    })
                    .eq('id', existing.id);
                if (updateError) throw updateError;
                setTransactionsVersion(v => v + 1);
                return {
                    id: existing.id,
                    created: false,
                    previous: {
                        settlement_type: existing.settlement_type,
                        amount: existing.amount,
                        transaction_date: existing.transaction_date,
                    },
                };
            }

            const { data: inserted, error: insertError } = await supabase
                .from('transactions')
                .insert({
                    user_id: user.id,
                    bill_id: bill.id,
                    title: bill.title,
                    amount: parseFloat(bill.amount),
                    category: bill.category,
                    settlement_type: type,
                    notes: bill.notes
                })
                .select('id')
                .single();
            if (insertError) throw insertError;
            setTransactionsVersion(v => v + 1);
            return { id: inserted.id, created: true };
        } catch (err) {
            console.error(`Failed to record ${type} transaction:`, err);
            throw err;
        }
    };

    // Unchecking Cleared: today's CLEARED record goes back to PAID so a later undo can find it.
    // A CLEARED record from an earlier day is left alone. Throws if it could not be changed.
    const demoteClearedRecord = async (billId: string): Promise<RecordedTransaction | null> => {
        if (!isSignedIn || !user) return null;
        await waitForInitialization();
        const { data, error } = await supabase
            .from('transactions')
            .select('id, settlement_type, amount, transaction_date')
            .eq('bill_id', billId)
            .eq('settlement_type', 'CLEARED')
            .gte('transaction_date', startOfLocalDay())
            .limit(1);
        if (error) throw error;
        const row = data?.[0];
        if (!row) return null;
        const { error: updateError } = await supabase
            .from('transactions')
            .update({ settlement_type: 'PAID' })
            .eq('id', row.id);
        if (updateError) throw updateError;
        setTransactionsVersion(v => v + 1);
        return {
            id: row.id,
            created: false,
            previous: { settlement_type: row.settlement_type, amount: row.amount, transaction_date: row.transaction_date },
        };
    };

    // Puts a payment record back the way it was (delete one we created, restore one we changed).
    // Best effort: it runs after a failure, so it must never throw over the original error.
    const revertRecord = async (record: RecordedTransaction | null) => {
        if (!record) return;
        try {
            await waitForInitialization();
            if (record.created) {
                const { error } = await supabase.from('transactions').delete().eq('id', record.id);
                if (error) throw error;
            } else if (record.previous) {
                const { error } = await supabase.from('transactions').update(record.previous).eq('id', record.id);
                if (error) throw error;
            }
            setTransactionsVersion(v => v + 1);
        } catch (err) {
            console.error('Could not put the payment record back after a failed update:', err);
        }
    };

    useEffect(() => {
        // A different account (or sign out) means the bills in memory are not known to be current
        setHasLoaded(false);
        refreshBills();
    }, [isLoaded, isSignedIn, user?.id]);

    const addBill = async (bill: Omit<Bill, 'id'>): Promise<Bill> => {
        setLoading(true);
        setError(null);

        // Optimistic UI update: Create a temporary bill
        const tempId = `temp-${Math.random().toString(36).substr(2, 9)}`;
        const optimisticBill: Bill = {
            id: tempId,
            ...bill as any,
            order: bills.length // Add to end for now
        };

        // Update local state immediately
        setBillsState(prev => [...prev, optimisticBill]);

        try {
            if (isSignedIn && user) {
                await waitForInitialization();
                const localBill: Omit<Bill, 'id'> = {
                    ...bill,
                    dueDate: formatDate(parseDate(bill.dueDate)),
                    clearedDate: bill.clearedDate ? formatDate(parseDate(bill.clearedDate)) : undefined
                };
                const dbBill = mapLocalBillToDb(localBill, user.id);
                const { data, error: insertError } = await supabase
                    .from('bills')
                    .insert(dbBill)
                    .select()
                    .single();

                if (insertError) throw insertError;

                if (data) {
                    // Replace temp bill with real one from DB
                    const realBill = mapDbBillToLocal(data);
                    setBillsState(prev => prev.map(b => b.id === tempId ? realBill : b));
                    return realBill;
                }
                throw new Error('Bill was not returned after insert.');
            }
            const newId = Math.random().toString(36).substr(2, 9);
            const updatedBills = bills.map(b => b.id === tempId ? { ...b, id: newId } : b);
            setBillsState(updatedBills);
            await saveBillsToStorage(updatedBills);
            return { ...optimisticBill, id: newId };
        } catch (err: any) {
            console.error('Error adding bill:', err);
            setError(err.message || 'Failed to add bill.');
            // Rollback optimistic update
            setBillsState(prev => prev.filter(b => b.id !== tempId));
            throw err;
        } finally {
            setLoading(false);
        }
    };

    const updateBill = async (id: string, updates: Partial<Bill>, knownBill?: Bill) => {
        const originalBill = bills.find(b => b.id === id) ?? knownBill;
        if (!originalBill) throw new BillNotFoundError();

        // Optimistic UI
        setBillsState(prev => prev.map(b => b.id === id ? { ...b, ...updates } : b));

        try {
            if (isSignedIn && user) {
                await waitForInitialization();
                const dbUpdates = mapLocalBillToDb(updates, user.id);
                delete (dbUpdates as any).id;
                delete dbUpdates.user_id;

                const { data, error } = await supabase
                    .from('bills')
                    .update(dbUpdates)
                    .eq('id', id)
                    .select('id');

                if (error) throw error;
                // Supabase reports no error when zero rows match (bill deleted elsewhere).
                if (!data || data.length === 0) throw new BillNotFoundError();
            } else {
                const updatedBills = bills.map(b => b.id === id ? { ...b, ...updates } : b);
                await saveBillsToStorage(updatedBills);
            }
        } catch (err) {
            if (err instanceof BillNotFoundError) {
                setBillsState(prev => prev.filter(b => b.id !== id));
                throw err;
            }
            console.error('Error updating bill:', err);
            // Rollback
            setBillsState(prev => prev.map(b => b.id === id ? originalBill : b));
            setError('Failed to update bill.');
            throw err;
        }
    };

    const deleteBill = async (id: string, { keepHistory }: DeleteBillOptions) => {
        const index = bills.findIndex(b => b.id === id);
        const billToDelete = index >= 0 ? bills[index] : undefined;

        // Optimistic UI: remove from local state if present
        if (billToDelete) {
            setBillsState(prev => prev.filter(b => b.id !== id));
        }

        try {
            if (!isSignedIn || !user) throw new Error('Not signed in.');
            await waitForInitialization();
            const { error } = await supabase.rpc('delete_bill', {
                p_bill_id: id,
                p_keep_history: keepHistory,
            });

            if (error) {
                if (error.code === 'P0002') {
                    // Already deleted elsewhere: that is the outcome the user wanted.
                    await refreshBills();
                    setTransactionsVersion(v => v + 1);
                    return;
                }
                throw error;
            }
            setTransactionsVersion(v => v + 1);
        } catch (err) {
            console.error('Error deleting bill:', err);
            // Roll back by reinserting at the original position
            if (billToDelete) {
                setBillsState(prev => {
                    if (prev.some(b => b.id === id)) return prev;
                    const next = [...prev];
                    next.splice(Math.min(index, next.length), 0, billToDelete);
                    return next;
                });
            }
            setError('Failed to delete bill.');
            throw err;
        }
    };

    // Paying a projected future occurrence first moves the bill to that date. If the payment then
    // fails, these put the bill back so a failed action does not leave it on the wrong date.
    const snapshotOccurrence = (bill: Bill) => ({
        dueDate: bill.dueDate,
        isPaid: bill.isPaid,
        isCleared: bill.isCleared,
        clearedDate: bill.clearedDate ?? '',
    });

    // The bill as it is after a projected occurrence was advanced to: that date, unpaid and uncleared
    const realizedOccurrence = (bill: Bill, nextDate: Date): Bill => ({
        ...bill,
        dueDate: formatDate(nextDate),
        isPaid: false,
        isCleared: false,
        clearedDate: undefined,
    });

    const restoreOccurrence = async (id: string, previous: ReturnType<typeof snapshotOccurrence>) => {
        try {
            await updateBill(id, previous);
        } catch (restoreError) {
            console.error('Could not restore the bill after a failed payment:', restoreError);
        }
    };

    // Turns Paid on or off, keeping the bill and its payment record in agreement (spec 0003).
    // Pay: save the record, then update the bill; if the bill update fails the record is put back.
    // Undo: update the bill, then remove today's PAID record; if that fails the bill goes back to Paid.
    // `realized` is the bill as it stands after a projected occurrence was advanced to (the state closure
    // still holds the old bill, so the follow up call must be handed the new one).
    const toggleBillStatus = async (id: string, providedDueDate?: string, realized?: Bill) => {
        const bill = realized ?? bills.find((b: Bill) => b.id === id);
        if (!bill) return;

        const isVirtual = providedDueDate && providedDueDate !== bill.dueDate;

        // If it's a virtual occurrence from the future, we "realize" it by advancing the bill first
        if (isVirtual) {
            const nextDate = parseDate(providedDueDate);
            const previous = snapshotOccurrence(bill);
            await updateBill(id, {
                dueDate: formatDate(nextDate),
                isPaid: false,
                isCleared: false,
                clearedDate: undefined
            });
            try {
                // Recursively call for the newly advanced bill
                return await toggleBillStatus(id, undefined, realizedOccurrence(bill, nextDate));
            } catch (err) {
                await restoreOccurrence(id, previous);
                throw err;
            }
        }

        // Cleared implies Paid: Paid cannot be turned off while Cleared is on
        if (bill.isCleared) throw new Error(PAID_LOCKED_MESSAGE);

        if (!bill.isPaid) {
            const updates: Partial<Bill> = { isPaid: true };
            if (bill.occurrence === 'Installments') {
                const currentPaid = bill.paidInstallments || 0;
                const total = bill.totalInstallments || Infinity;
                if (currentPaid < total) updates.paidInstallments = currentPaid + 1;
            }

            const record = await recordTransaction(bill, 'PAID');
            try {
                await updateBill(id, updates);
            } catch (err) {
                await revertRecord(record);
                throw err;
            }
            return;
        }

        // Undo. Signed in, the PAID record from the user's local today is the proof being removed.
        let recordId: string | null = null;
        if (isSignedIn && user) {
            recordId = await findTodaysRecord(id, 'PAID');
            if (!recordId) throw new Error(EARLIER_PAYMENT_MESSAGE);
        }

        const updates: Partial<Bill> = { isPaid: false };
        if (bill.occurrence === 'Installments') {
            const currentPaid = bill.paidInstallments || 0;
            if (currentPaid > 0) updates.paidInstallments = currentPaid - 1;
        }
        await updateBill(id, updates);

        if (recordId) {
            try {
                await deletePaymentRecord(recordId);
            } catch (err) {
                // Put the bill back to Paid so it still matches the record that stayed
                try {
                    await updateBill(id, { isPaid: true, paidInstallments: bill.paidInstallments });
                } catch (restoreError) {
                    console.error('Could not put the bill back to Paid after a failed undo:', restoreError);
                }
                throw err;
            }
        }
    };

    // Deletes one payment record by its id. Works for records with no bill (kept after a bill delete).
    // Returns false when no row matched (already removed, or not the user's row). Throws on failure;
    // on success tells transaction screens to refetch.
    const deletePaymentRecord = async (recordId: string): Promise<boolean> => {
        await waitForInitialization();
        const { data, error } = await supabase
            .from('transactions')
            .delete()
            .eq('id', recordId)
            .select('id');
        if (error) {
            console.error('Error deleting payment record:', error);
            throw error;
        }
        // Refetch either way: when nothing matched, the screen's list is out of date
        setTransactionsVersion(v => v + 1);
        return (data?.length ?? 0) > 0;
    };

    // Turns Cleared on or off. Cleared implies Paid: checking it on an unpaid bill runs the Paid steps first.
    const toggleClearStatus = async (id: string, providedDueDate?: string, realized?: Bill) => {
        const bill = realized ?? bills.find((b: Bill) => b.id === id);
        if (!bill) return;

        const isVirtual = providedDueDate && providedDueDate !== bill.dueDate;

        if (isVirtual) {
            const nextDate = parseDate(providedDueDate);
            const previous = snapshotOccurrence(bill);
            await updateBill(id, {
                dueDate: formatDate(nextDate),
                isPaid: false,
                isCleared: false,
                clearedDate: undefined
            });
            try {
                return await toggleClearStatus(id, undefined, realizedOccurrence(bill, nextDate));
            } catch (err) {
                await restoreOccurrence(id, previous);
                throw err;
            }
        }

        if (!bill.isCleared) {
            const wasPaid = bill.isPaid;
            const updates: Partial<Bill> = { isPaid: true, isCleared: true, clearedDate: formatDate(new Date()) };
            if (!wasPaid && bill.occurrence === 'Installments') {
                const currentPaid = bill.paidInstallments || 0;
                const total = bill.totalInstallments || Infinity;
                if (currentPaid < total) updates.paidInstallments = currentPaid + 1;
            }

            // Paid steps first (a PAID record), then the same day upgrade to CLEARED
            const paidRecord = wasPaid ? null : await recordTransaction(bill, 'PAID');
            let clearedRecord: RecordedTransaction | null = null;
            try {
                clearedRecord = await recordTransaction(bill, 'CLEARED');
                await updateBill(id, updates);
            } catch (err) {
                await revertRecord(clearedRecord);
                await revertRecord(paidRecord);
                throw err;
            }
            // NOTE: no auto-advancement here. The bill stays on the current month as Paid and Cleared until
            // 1. the user interacts with the NEXT month (handled by isVirtual above)
            // 2. the user resets statuses.
            return;
        }

        // Uncheck Cleared: the bill stays Paid, and today's CLEARED record goes back to PAID so a later
        // undo can find it. A CLEARED record from an earlier day is left alone. A legacy bill (Cleared on,
        // Paid off) becomes Paid here, so it also gets the Paid steps: a PAID record and an installment.
        const legacy = !bill.isPaid;
        const updates: Partial<Bill> = { isPaid: true, isCleared: false, clearedDate: '' };
        if (legacy && bill.occurrence === 'Installments') {
            const currentPaid = bill.paidInstallments || 0;
            const total = bill.totalInstallments || Infinity;
            if (currentPaid < total) updates.paidInstallments = currentPaid + 1;
        }

        // Record first: if it fails nothing has changed yet. If the bill update then fails, the record is put back.
        let record = await demoteClearedRecord(id);
        if (!record && legacy) record = await recordTransaction(bill, 'PAID');
        try {
            await updateBill(id, updates);
        } catch (err) {
            await revertRecord(record);
            throw err;
        }
    };

    const resetAllStatuses = async () => {
        const updatedBills = bills.map((b: Bill) => ({ ...b, isPaid: false, isCleared: false, clearedDate: undefined }));
        setBillsState(updatedBills);

        try {
            if (isSignedIn && user) {
                await waitForInitialization();
                const { error } = await supabase
                    .from('bills')
                    .update({
                        is_paid: false,
                        is_cleared: false,
                        cleared_date: null
                    })
                    .eq('user_id', user.id);

                if (error) throw error;
            } else {
                await saveBillsToStorage(updatedBills);
            }
        } catch (err) {
            console.error('Error resetting statuses:', err);
        }
    };

    const setBills = async (newBills: Bill[]) => {
        const updatedWithOrder = newBills.map((b, index) => ({ ...b, order: index }));
        setBillsState(updatedWithOrder);

        try {
            if (isSignedIn && user) {
                // Persist order to Supabase
                // We can use upsert if we provide IDs and user_id
                const dbBills = updatedWithOrder.map(b => ({
                    ...mapLocalBillToDb(b, user.id),
                    id: b.id // Ensure we keep the same ID
                }));

                await waitForInitialization();
                const { error } = await supabase
                    .from('bills')
                    .upsert(dbBills);

                if (error) throw error;
            } else {
                await saveBillsToStorage(updatedWithOrder);
            }
        } catch (err) {
            console.error('Error setting bills/order:', err);
        }
    };


    return (
        <BillContext.Provider value={{
            bills,
            loading,
            hasLoaded,
            transactionsVersion,
            error,
            addBill,
            updateBill,
            deleteBill,
            toggleBillStatus,
            toggleClearStatus,
            resetAllStatuses,
            setBills,
            refreshBills,
            deletePaymentRecord,
            recordTransaction,
            revertRecord,
            demoteClearedRecord,
        }}>
            {children}
        </BillContext.Provider>
    );
}

export function useBills() {
    const context = useContext(BillContext);
    if (context === undefined) {
        throw new Error('useBills must be used within a BillProvider');
    }
    return context;
}
