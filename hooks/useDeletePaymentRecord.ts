import { useRef, useState } from 'react';
import { useBills, Bill } from '../context/BillContext';
import { Transaction } from '../types';
import { formatDate } from '../utils/date';

export const DELETE_RECORD_FAILED_MESSAGE = "Couldn't delete this payment record. Check your connection and try again.";
export const RECORD_ALREADY_REMOVED_MESSAGE = 'That payment record was already removed.';
export const RECORD_DELETED_MESSAGE = 'Payment record deleted';

/** What the confirmation needs to know about the payment record being deleted. */
export interface RecordTarget {
    recordId: string;
    title: string;
    amount: string;
    /** The settled date, already formatted the way History shows it. */
    settledOn: string;
    /** Set when the bill still exists and is marked Paid or Cleared, so the dialog can say it stays that way. */
    billStays: 'Paid' | 'Cleared' | null;
}

export interface RecordMessage {
    text: string;
    type: 'success' | 'error';
}

/** Builds the confirmation target from a record and its bill (if it still exists). */
export function targetFromRecord(record: Transaction, bill?: Bill): RecordTarget {
    let billStays: RecordTarget['billStays'] = null;
    if (bill?.isCleared) billStays = 'Cleared';
    else if (bill?.isPaid) billStays = 'Paid';
    return {
        recordId: record.id,
        title: record.title,
        amount: record.amount,
        settledOn: formatDate(new Date(record.transaction_date)),
        billStays,
    };
}

/**
 * Delete flow for one payment record: confirm, delete, and report the result. A failure keeps the
 * dialog open with the error so the user can retry or cancel. A delete that matched no row closes
 * the dialog with its own message, because it is not a success.
 */
export function useDeletePaymentRecord() {
    const { deletePaymentRecord } = useBills();

    const [target, setTarget] = useState<RecordTarget | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [message, setMessage] = useState<RecordMessage | null>(null);

    const inFlight = useRef(false);

    const requestDelete = (next: RecordTarget) => {
        if (inFlight.current) return;
        setMessage(null);
        setError(null);
        setDeleting(false);
        setTarget(next);
    };

    const cancel = () => {
        if (inFlight.current) return;
        setError(null);
        setTarget(null);
    };

    const confirm = async () => {
        if (!target || inFlight.current) return;
        inFlight.current = true;
        setDeleting(true);
        setError(null);
        try {
            const removed = await deletePaymentRecord(target.recordId);
            setTarget(null);
            setMessage(removed
                ? { text: RECORD_DELETED_MESSAGE, type: 'success' }
                : { text: RECORD_ALREADY_REMOVED_MESSAGE, type: 'success' });
        } catch {
            setError(DELETE_RECORD_FAILED_MESSAGE);
        } finally {
            inFlight.current = false;
            setDeleting(false);
        }
    };

    return {
        target,
        deleting,
        /** Shown inside the open dialog after a failed delete. */
        error,
        message,
        dismissMessage: () => setMessage(null),
        requestDelete,
        cancel,
        confirm,
    };
}

export type DeleteRecordFlow = ReturnType<typeof useDeletePaymentRecord>;
