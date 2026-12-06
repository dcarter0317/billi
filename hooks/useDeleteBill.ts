import { useEffect, useRef, useState } from 'react';
import { useBills, Bill } from '../context/BillContext';
import { useUser } from '../context/UserContext';
import { supabase, waitForInitialization } from '../services/supabase';

export const DELETE_FAILED_MESSAGE = "Couldn't delete this bill. Check your connection and try again.";

/** What the confirmation needs to know about the bill being deleted. */
export interface DeleteTarget {
    billId: string;
    title: string;
    amount: string;
    occurrence?: Bill['occurrence'];
    paidInstallments?: number;
    totalInstallments?: number;
}

/** How many payment records are linked to the bill. */
export type RecordCount =
    | { status: 'loading' }
    | { status: 'known'; count: number }
    | { status: 'unknown' };

export interface DeleteMessage {
    text: string;
    type: 'success' | 'error';
}

interface Options {
    /** Runs after a successful delete. */
    onDeleted?: () => void;
    /** Show "Bill deleted" after success. Turn off when the screen closes itself. */
    announceSuccess?: boolean;
}

/** Builds the confirmation target from a bill held in context. */
export function targetFromBill(bill: Bill): DeleteTarget {
    return {
        billId: bill.id,
        title: bill.title,
        amount: bill.amount,
        occurrence: bill.occurrence,
        paidInstallments: bill.paidInstallments,
        totalInstallments: bill.totalInstallments,
    };
}

/**
 * One delete flow for every screen: confirm, choose what happens to payment history,
 * delete, and report the result. `deleting` stays true after a success so a screen that is
 * closing itself can tell its own delete apart from a bill removed elsewhere.
 */
export function useDeleteBill({ onDeleted, announceSuccess = true }: Options = {}) {
    const { deleteBill } = useBills();
    const { isSignedIn } = useUser();

    const [target, setTarget] = useState<DeleteTarget | null>(null);
    const [recordCount, setRecordCount] = useState<RecordCount>({ status: 'loading' });
    const [deleting, setDeleting] = useState(false);
    const [message, setMessage] = useState<DeleteMessage | null>(null);

    const requestId = useRef(0);
    const inFlight = useRef(false);
    const onDeletedRef = useRef(onDeleted);
    useEffect(() => {
        onDeletedRef.current = onDeleted;
    }, [onDeleted]);

    const loadRecordCount = async (billId: string, request: number) => {
        let next: RecordCount;
        try {
            if (!isSignedIn) {
                next = { status: 'known', count: 0 };
            } else {
                await waitForInitialization();
                const { count, error } = await supabase
                    .from('transactions')
                    .select('id', { count: 'exact', head: true })
                    .eq('bill_id', billId);
                next = error || count === null ? { status: 'unknown' } : { status: 'known', count };
            }
        } catch {
            next = { status: 'unknown' };
        }
        if (request === requestId.current) setRecordCount(next);
    };

    const requestDelete = (nextTarget: DeleteTarget) => {
        if (inFlight.current) return;
        requestId.current += 1;
        setMessage(null);
        setDeleting(false);
        setRecordCount({ status: 'loading' });
        setTarget(nextTarget);
        void loadRecordCount(nextTarget.billId, requestId.current);
    };

    const cancel = () => {
        if (inFlight.current) return;
        requestId.current += 1;
        setTarget(null);
    };

    const confirm = async (keepHistory: boolean) => {
        if (!target || inFlight.current) return;
        inFlight.current = true;
        setDeleting(true);
        try {
            await deleteBill(target.billId, { keepHistory });
            setTarget(null);
            if (announceSuccess) setMessage({ text: 'Bill deleted', type: 'success' });
            onDeletedRef.current?.();
        } catch {
            setDeleting(false);
            setTarget(null);
            setMessage({ text: DELETE_FAILED_MESSAGE, type: 'error' });
        } finally {
            inFlight.current = false;
        }
    };

    return {
        target,
        recordCount,
        /** True from the moment the user confirms. Stays true after a success. */
        deleting,
        message,
        dismissMessage: () => setMessage(null),
        requestDelete,
        cancel,
        confirm,
    };
}

export type DeleteBillFlow = ReturnType<typeof useDeleteBill>;
