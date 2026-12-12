import { useState, useEffect, useCallback, useRef } from 'react';
import { ScrollView, Platform } from 'react-native';
import { useRouter, useLocalSearchParams, useNavigation } from 'expo-router';
import { usePreventRemove } from "expo-router/react-navigation";
import { useBills, Bill, BillNotFoundError, PAID_LOCKED_MESSAGE, RecordedTransaction } from '../context/BillContext';
import { useDeleteBill, targetFromBill } from './useDeleteBill';
import { parseDate } from '../utils/date';
import { CATEGORIES } from '../constants/categories';
import {
    validateTitle,
    validateAmount,
    validateCategory,
    validateNotes,
    validateBillForm,
} from '../utils/validation';
import {
    Occurrence,
    BillFormValues,
    buildBillPayload,
    calculateNextDueDate,
    calculateInstallmentEndDate,
    needsMonth,
} from '../utils/billForm';
import { describeSaveFailure } from '../utils/saveError';

type ValidatedField = 'title' | 'amount' | 'category' | 'notes';

export const EDIT_PAID_LOCKED_MESSAGE = 'To turn Paid off, use the Paid switch on the Bills list, so its payment record is handled too.';
export const ADD_RECORD_FAILED_MESSAGE = "Bill added as unpaid, because its payment couldn't be saved. Mark it paid from the Bills list.";
export const NOT_FOUND_MESSAGE = 'This bill no longer exists';

/** State, validation and saving for the add and edit bill screen. */
export function useBillForm() {
    const router = useRouter();
    const params = useLocalSearchParams();
    const navigation = useNavigation();
    const { addBill, updateBill, recordTransaction, revertRecord, demoteClearedRecord, bills, hasLoaded } = useBills();

    const id = Array.isArray(params.id) ? params.id[0] : params.id;
    const isEdit = params.isEdit === 'true' && !!id;
    const editingBill = isEdit ? bills.find(b => b.id === id) : undefined;

    // Every way out of this screen goes through here. On a cold loaded or deep linked URL there
    // may be nothing to go back to, so fall back to the bills list instead of doing nothing.
    const leaveScreen = () => {
        if (router.canGoBack()) router.back();
        else router.replace('/(tabs)/bills');
    };

    // Form fields
    const [title, setTitle] = useState('');
    const [amount, setAmount] = useState('');
    const [date, setDate] = useState(new Date());
    const [category, setCategory] = useState('');
    const [customCategory, setCustomCategory] = useState('');
    const [isPaid, setIsPaid] = useState(false);
    const [isCleared, setIsCleared] = useState(false);
    const [notes, setNotes] = useState('');
    const [occurrence, setOccurrence] = useState<Occurrence>('One Time');
    const [dueDays, setDueDays] = useState<number[]>([]);
    // True once the user changes the due days or the occurrence (never for a bill just loaded)
    const daysEdited = useRef(!id);
    const changeDueDays = (days: number[]) => {
        daysEdited.current = true;
        setDueDays(days);
    };
    // Month (0 to 11) for Every Year and Every Quarter (spec 0007). Never saved on its own: the saved
    // due date carries it, so on edit it starts as the month of that date.
    const [dueMonth, setDueMonth] = useState(new Date().getMonth());
    const changeDueMonth = (month: number) => {
        daysEdited.current = true;
        setDueMonth(month);
    };
    const savedMonth = editingBill?.dueDate ? parseDate(editingBill.dueDate).getMonth() : undefined;

    // Installment fields
    const [totalInstallments, setTotalInstallments] = useState('');
    const [paidInstallments, setPaidInstallments] = useState('0');
    const [installmentTotalAmount, setInstallmentTotalAmount] = useState('');
    const [installmentStartDate, setInstallmentStartDate] = useState(new Date());
    const [installmentEndDate, setInstallmentEndDate] = useState('');
    const [installmentRecurrence, setInstallmentRecurrence] = useState<Bill['installmentRecurrence']>('monthly');

    // Validation feedback
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [fieldHints, setFieldHints] = useState<Record<string, string>>({});
    const debounceTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

    // Save state and feedback
    const [saving, setSaving] = useState(false);
    const [snackbar, setSnackbar] = useState<{ visible: boolean; message: string; type: 'success' | 'error' }>(
        { visible: false, message: '', type: 'success' },
    );
    const [recurrenceWarning, setRecurrenceWarning] = useState<{ oldType: string; newType: string } | null>(null);
    const scrollViewRef = useRef<ScrollView | null>(null);
    const backTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const notFoundHandled = useRef(false);
    const filledFor = useRef<string | null>(null);
    const submitting = useRef(false);

    // Leaving: saved or closing on its own, so the unsaved changes guard must step aside
    const [saved, setSaved] = useState(false);
    const [allowLeave, setAllowLeave] = useState(false);
    const [closeNow, setCloseNow] = useState(false);
    // Unsaved changes: payload now vs the payload one settled render after the bill loaded
    const [baseline, setBaseline] = useState<string | null>(null);
    const [pendingLeave, setPendingLeave] = useState<{ dispatch: () => void } | null>(null);

    const deleteFlow = useDeleteBill({
        announceSuccess: false,
        onDeleted: () => {
            setAllowLeave(true);
            setCloseNow(true);
        },
    });

    // Fill the form when the bill being edited is found
    useEffect(() => {
        if (!editingBill) return;
        // Fill once per bill. A bill that vanishes and returns (failed delete rolled back)
        // must not reset what the user typed.
        if (filledFor.current === editingBill.id) return;
        filledFor.current = editingBill.id;
        setTitle(editingBill.title || '');
        setAmount(editingBill.amount || '');
        setDate(editingBill.dueDate ? parseDate(editingBill.dueDate) : new Date());
        if (editingBill.dueDate) setDueMonth(parseDate(editingBill.dueDate).getMonth());

        if (editingBill.category && !CATEGORIES.includes(editingBill.category)) {
            setCategory('Custom');
            setCustomCategory(editingBill.category);
        } else {
            setCategory(editingBill.category || 'Utilities');
            setCustomCategory('');
        }

        // A legacy bill with Cleared on and Paid off counts as Paid (Cleared implies Paid)
        setIsPaid(editingBill.isPaid || editingBill.isCleared || false);
        setIsCleared(editingBill.isCleared || false);
        setOccurrence(editingBill.occurrence || 'Every Month');
        setDueDays(editingBill.dueDays || []);
        if (editingBill.totalInstallments != null) setTotalInstallments(editingBill.totalInstallments.toString());
        if (editingBill.paidInstallments != null) setPaidInstallments(editingBill.paidInstallments.toString());
        if (editingBill.totalInstallmentAmount) setInstallmentTotalAmount(editingBill.totalInstallmentAmount);
        if (editingBill.installmentStartDate) setInstallmentStartDate(parseDate(editingBill.installmentStartDate));
        if (editingBill.installmentEndDate) setInstallmentEndDate(editingBill.installmentEndDate);
        if (editingBill.installmentRecurrence) setInstallmentRecurrence(editingBill.installmentRecurrence);
        setNotes(editingBill.notes || '');
        // Keyed on the id so a background refresh does not wipe what the user is typing
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [editingBill?.id]);

    // Clear timers on unmount
    useEffect(() => () => {
        Object.values(debounceTimers.current).forEach(clearTimeout);
        if (backTimer.current) clearTimeout(backTimer.current);
    }, []);

    // Total installments from the total amount and the installment amount
    useEffect(() => {
        if (occurrence !== 'Installments') return;
        const total = parseFloat(installmentTotalAmount);
        const installment = parseFloat(amount);
        if (total > 0 && installment > 0) setTotalInstallments(Math.ceil(total / installment).toString());
    }, [installmentTotalAmount, amount, occurrence]);

    // Effective due date from the chosen days
    useEffect(() => {
        // A One Time bill's date is picked directly, never worked out from days
        if (occurrence === 'One Time') return;
        // An Installments bill is dated by its start date (add) or keeps its current due date (edit),
        // so switching to it must not reset the date to today
        if (occurrence === 'Installments') return;
        // A loaded bill keeps its saved due date until the user changes the days or the occurrence
        if (!daysEdited.current) return;
        // With no days picked there is nothing to work out, so drop the date left over from the
        // previous occurrence instead of showing it as the next due date
        setDate(dueDays.length > 0
            ? calculateNextDueDate(dueDays, occurrence, needsMonth(occurrence) ? dueMonth : undefined)
            : new Date());
    }, [dueDays, occurrence, dueMonth]);

    // Installment end date
    useEffect(() => {
        if (occurrence === 'Installments') {
            setInstallmentEndDate(calculateInstallmentEndDate(installmentStartDate, totalInstallments, installmentRecurrence));
        }
    }, [installmentStartDate, totalInstallments, installmentRecurrence, occurrence]);

    const validateField = useCallback((field: ValidatedField, value: string) => {
        clearTimeout(debounceTimers.current[field]);
        debounceTimers.current[field] = setTimeout(() => {
            const results: Record<ValidatedField, () => ReturnType<typeof validateTitle>> = {
                title: () => validateTitle(value),
                amount: () => validateAmount(value),
                category: () => validateCategory(value),
                notes: () => validateNotes(value),
            };
            const result = results[field]();
            setFieldErrors(prev => ({ ...prev, [field]: result.error || '' }));
            setFieldHints(prev => ({ ...prev, [field]: result.hint || '' }));
        }, 300);
    }, []);

    const changeTitle = (text: string) => {
        setTitle(text.slice(0, 100));
        validateField('title', text);
    };
    const changeAmount = (text: string) => {
        setAmount(text);
        validateField('amount', text);
    };
    const changeNotes = (text: string) => {
        setNotes(text.slice(0, 500));
        validateField('notes', text);
    };
    const changeCategory = (value: string) => {
        setCategory(value);
        validateField('category', value);
    };
    const changeOccurrence = (value: Occurrence) => {
        setOccurrence(value);
        daysEdited.current = true;
        setDueDays([]); // days from the old occurrence no longer apply
    };

    const showSnackbar = (message: string, type: 'success' | 'error') => setSnackbar({ visible: true, message, type });
    const dismissSnackbar = () => setSnackbar(prev => ({ ...prev, visible: false }));

    // Cleared implies Paid: checking Cleared turns Paid on, and Paid cannot be turned off while Cleared is on
    // Why Paid cannot be turned off here, if it cannot: Cleared is on, or the bill was already paid when
    // the edit began (undoing a payment removes its record, which only the Bills list switch does)
    const paidLockedReason: string | undefined = isCleared
        ? PAID_LOCKED_MESSAGE
        : (isEdit && (editingBill?.isPaid || editingBill?.isCleared) ? EDIT_PAID_LOCKED_MESSAGE : undefined);

    const changeIsPaid = (value: boolean) => {
        if (!value && paidLockedReason) {
            showSnackbar(paidLockedReason, 'error');
            return;
        }
        setIsPaid(value);
    };
    const changeIsCleared = (value: boolean) => {
        setIsCleared(value);
        if (value) setIsPaid(true);
    };

    const finalCategory = category === 'Custom' ? customCategory : category;

    // A new installment bill is first due on its start date. Editing keeps the current due date,
    // which moves forward as installments are paid.
    const dueDate = occurrence === 'Installments' && !isEdit ? installmentStartDate : date;

    const values: BillFormValues = {
        title, amount, date: dueDate, category: finalCategory, isPaid: isPaid || isCleared, isCleared, occurrence, dueDays, notes,
        totalInstallments, paidInstallments, installmentTotalAmount, installmentStartDate,
        installmentEndDate, installmentRecurrence,
    };

    const snapshot = (() => {
        try {
            return JSON.stringify(buildBillPayload(values, true));
        } catch {
            // An out of range amount cannot be formatted; any text still tells changes apart
            return JSON.stringify(values);
        }
    })();

    // Edit: capture the baseline once the fill effects have settled (each change restarts the wait).
    // Add: the baseline is the blank form, taken on the first render, so there is nothing to wait for
    // and any typed or picked value counts as a change.
    const blankSnapshot = useRef<string | null>(null);
    if (!isEdit && blankSnapshot.current === null) blankSnapshot.current = snapshot;
    const baselineReady = isEdit && !!editingBill;
    useEffect(() => {
        if (!baselineReady || baseline !== null) return;
        const timer = setTimeout(() => setBaseline(snapshot), 50);
        return () => clearTimeout(timer);
    }, [baselineReady, baseline, snapshot]);

    // Edit only: until the baseline is captured the form is locked (a split second), so an edit made
    // in that window can never become the "unchanged" baseline and slip past the discard prompt
    const settling = baselineReady && baseline === null;
    const activeBaseline = isEdit ? baseline : blankSnapshot.current;

    // The bills are still loading, so the bill is not known yet: saving now would report it missing
    const loadingBill = isEdit && !editingBill && !hasLoaded;

    const isDirty = activeBaseline !== null && snapshot !== activeBaseline;
    const guardLeaving = isDirty && !saved && !allowLeave;

    usePreventRemove(guardLeaving, ({ data }) => {
        setPendingLeave({ dispatch: () => navigation.dispatch(data.action) });
    });

    // No swipe to dismiss on iOS while there are unsaved changes
    useEffect(() => {
        navigation.setOptions({ gestureEnabled: !guardLeaving });
    }, [navigation, guardLeaving]);

    // The route is shared by add and edit, so the header title depends on the mode
    useEffect(() => {
        navigation.setOptions({ title: isEdit ? 'Edit Bill' : 'Add New Bill' });
    }, [navigation, isEdit]);

    // Browser tab close or reload
    useEffect(() => {
        if (Platform.OS !== 'web' || !guardLeaving || typeof window === 'undefined') return;
        const warn = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [guardLeaving]);

    // Close after our own delete, once the guard has been switched off
    useEffect(() => {
        if (closeNow) leaveScreen();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [closeNow]);

    const keepEditing = () => setPendingLeave(null);
    const discard = () => {
        const leave = pendingLeave;
        setPendingLeave(null);
        leave?.dispatch();
    };

    const handleNotFound = () => {
        if (notFoundHandled.current) return;
        notFoundHandled.current = true;
        setAllowLeave(true);
        showSnackbar(NOT_FOUND_MESSAGE, 'error');
        backTimer.current = setTimeout(leaveScreen, 1500);
    };

    // The bill is gone (deleted on another device, or a stale link). Only decided after the
    // first load, and never while this screen's own delete is running.
    useEffect(() => {
        if (isEdit && hasLoaded && !editingBill && !deleteFlow.deleting) handleNotFound();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isEdit, hasLoaded, editingBill, deleteFlow.deleting]);

    const submit = async () => {
        if (submitting.current || saving || saved || settling || loadingBill) return;
        submitting.current = true;
        setSaving(true);
        try {
            const payload = buildBillPayload(values, isEdit);
            if (isEdit && id) {
                // Marking paid or cleared here must leave a History row, like the list controls do (AC-13).
                // Record first: if it cannot be written the save stops before the bill changes. If the bill
                // update then fails (or the bill was deleted elsewhere), the record just made is put back.
                const before = editingBill;
                let record: RecordedTransaction | null = null;
                if (before) {
                    const merged = { ...before, ...payload };
                    // Edits never change an existing History row, so a record already made today stays as it is.
                    // Newly paid and cleared in one save is one record, marked cleared.
                    const keep = { preserveExisting: true };
                    // A legacy Cleared bill with Paid off already counts as settled, so it is not newly paid
                    const wasSettled = before.isPaid || before.isCleared;
                    if (payload.isCleared && !before.isCleared) record = await recordTransaction(merged, 'CLEARED', keep);
                    else if (payload.isPaid && !wasSettled) record = await recordTransaction(merged, 'PAID', keep);
                    else if (before.isCleared && !payload.isCleared) {
                        // Unchecking Cleared: today's CLEARED record goes back to PAID, as the list checkbox does.
                        // A legacy Cleared bill with Paid off becomes Paid here, so it needs a PAID record.
                        record = await demoteClearedRecord(id);
                        if (!record && !before.isPaid) record = await recordTransaction(merged, 'PAID', keep);
                    }
                }
                try {
                    await updateBill(id, payload);
                } catch (updateError) {
                    await revertRecord(record);
                    throw updateError;
                }
                setSaved(true);
                showSnackbar('Bill updated', 'success');
            } else {
                const created = await addBill(payload);
                // A bill added as Paid or Cleared needs its History record too, or it could never be undone
                let recordFailed = false;
                if (payload.isPaid || payload.isCleared) {
                    try {
                        await recordTransaction(created, payload.isCleared ? 'CLEARED' : 'PAID');
                    } catch (recordError) {
                        console.error('Bill added but its payment record failed:', recordError);
                        recordFailed = true;
                        // Do not leave a paid bill with no record: add it as unpaid instead
                        try {
                            // `created` is passed because this render's bill list does not have the new bill yet
                            await updateBill(created.id, { isPaid: false, isCleared: false, clearedDate: '' }, created);
                        } catch (undoError) {
                            console.error('Could not set the new bill back to unpaid:', undoError);
                        }
                    }
                }
                setSaved(true);
                if (recordFailed) showSnackbar(ADD_RECORD_FAILED_MESSAGE, 'error');
                else showSnackbar('Bill added', 'success');
            }
            backTimer.current = setTimeout(leaveScreen, 2000);
        } catch (error) {
            if (error instanceof BillNotFoundError) {
                handleNotFound();
            } else {
                console.error('Failed to save bill:', error);
                showSnackbar(describeSaveFailure(error, isEdit), 'error');
            }
        } finally {
            submitting.current = false;
            setSaving(false);
        }
    };

    const save = async () => {
        const validation = validateBillForm({
            title,
            amount,
            dueDate,
            category: finalCategory,
            occurrence,
            dueDays,
            notes,
            totalInstallmentAmount: occurrence === 'Installments' ? installmentTotalAmount : undefined,
            installmentAmount: occurrence === 'Installments' ? amount : undefined,
            paidInstallments: occurrence === 'Installments' ? paidInstallments : undefined,
            totalInstallments: occurrence === 'Installments' ? totalInstallments : undefined,
            installmentStartDate: occurrence === 'Installments' ? installmentStartDate : undefined,
            installmentEndDate: occurrence === 'Installments' ? installmentEndDate : undefined,
        }, !isEdit, daysEdited.current, editingBill?.dueDate ? parseDate(editingBill.dueDate) : undefined);

        if (!validation.isValid) {
            setFieldErrors(validation.errors);
            scrollViewRef.current?.scrollTo({ y: 0, animated: true });
            const firstError = Object.values(validation.errors)[0];
            showSnackbar(firstError || 'Please fix the errors above', 'error');
            return;
        }

        const recurrenceChanged = editingBill && (
            editingBill.occurrence !== occurrence ||
            (occurrence !== 'One Time' &&
                JSON.stringify([...(editingBill.dueDays || [])].sort((a, b) => a - b)) !== JSON.stringify([...dueDays].sort((a, b) => a - b))) ||
            (needsMonth(occurrence) && (savedMonth === undefined ? daysEdited.current : savedMonth !== dueMonth))
        );
        if (recurrenceChanged) {
            setRecurrenceWarning({ oldType: editingBill.occurrence || '', newType: occurrence });
            return;
        }

        await submit();
    };

    const confirmRecurrenceChange = async () => {
        setRecurrenceWarning(null);
        await submit();
    };

    const cancelRecurrenceChange = () => {
        setRecurrenceWarning(null);
        setOccurrence(editingBill?.occurrence || 'One Time');
        setDueDays(editingBill?.dueDays || []);
        if (savedMonth !== undefined) setDueMonth(savedMonth);
        if (editingBill?.dueDate) setDate(parseDate(editingBill.dueDate));
        daysEdited.current = false;
    };

    return {
        isEdit,
        scrollViewRef,
        saving,
        saved,
        /** Saving, deleting or still loading the bill into the form: controls should be disabled. */
        busy: saving || saved || allowLeave || deleteFlow.deleting || settling || loadingBill,
        deleteFlow,
        canDelete: isEdit && !!editingBill,
        requestDelete: () => { if (editingBill) deleteFlow.requestDelete(targetFromBill(editingBill)); },
        discardPromptVisible: pendingLeave !== null,
        keepEditing,
        discard,
        snackbar,
        dismissSnackbar,
        recurrenceWarning,
        fieldErrors,
        fieldHints,
        validateField,
        // fields
        title, changeTitle,
        amount, changeAmount,
        notes, changeNotes,
        category, changeCategory,
        customCategory, setCustomCategory,
        occurrence, changeOccurrence,
        dueDays, setDueDays: changeDueDays,
        dueMonth, changeDueMonth,
        date, changeDate: setDate,
        isPaid, setIsPaid, changeIsPaid, paidLockedReason,
        isCleared, setIsCleared, changeIsCleared,
        totalInstallments, setTotalInstallments,
        paidInstallments, setPaidInstallments,
        installmentTotalAmount, setInstallmentTotalAmount,
        installmentStartDate, setInstallmentStartDate,
        installmentEndDate,
        installmentRecurrence, setInstallmentRecurrence,
        // actions
        save,
        confirmRecurrenceChange,
        cancelRecurrenceChange,
        goBack: leaveScreen,
    };
}
