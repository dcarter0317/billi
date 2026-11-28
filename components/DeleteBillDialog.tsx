import React, { useEffect, useRef } from 'react';
import { View, Modal, Platform, AccessibilityInfo, findNodeHandle } from 'react-native';
import { Text, Button, Snackbar, useTheme } from 'react-native-paper';
import { usePreferences } from '../context/UserPreferencesContext';
import { getCurrencySymbol, formatAmount } from '../utils/currency';
import { formStyles } from './bill-form/formStyles';
import { DeleteBillFlow, DeleteTarget, RecordCount } from '../hooks/useDeleteBill';
import { DefaultFocusButton } from './DefaultFocusButton';

const UNKNOWN_COUNT_COPY = 'This will also affect any payment records for this bill.';

function recordsLine(count: RecordCount): string {
    if (count.status === 'loading') return 'Checking payment records…';
    if (count.status === 'unknown') return UNKNOWN_COUNT_COPY;
    if (count.count === 0) return 'No payment records are linked to it.';
    if (count.count === 1) return '1 payment record is linked to it.';
    return `${count.count} payment records are linked to it.`;
}

function installmentsLine(target: DeleteTarget): string | null {
    const paid = target.paidInstallments ?? 0;
    if (target.occurrence !== 'Installments' || paid <= 0) return null;
    return target.totalInstallments
        ? `${paid} of ${target.totalInstallments} installments paid`
        : `${paid} installments paid`;
}

/** Confirmation for deleting a bill, with the choice to keep or remove its payment history. */
function DeleteConfirmation({ flow }: { flow: DeleteBillFlow }) {
    const theme = useTheme();
    const { preferences } = usePreferences();
    const cancelRef = useRef<View>(null);
    const { target, recordCount, deleting } = flow;

    // Cancel is the default focus, so a screen reader or keyboard lands on the safe action
    useEffect(() => {
        if (!target) return;
        const timer = setTimeout(() => {
            const node = cancelRef.current;
            if (!node) return;
            if (Platform.OS === 'web') {
                (node as unknown as { focus?: () => void }).focus?.();
            } else {
                const handle = findNodeHandle(node);
                if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
            }
        }, 250);
        return () => clearTimeout(timer);
    }, [target]);

    if (!target) return null;

    const amount = `${getCurrencySymbol(preferences.currency)}${formatAmount(target.amount)}`;
    const installments = installmentsLine(target);
    const body = `Delete ${target.title} (${amount})? ${recordsLine(recordCount)}`;
    const error = theme.colors.error;

    return (
        <Modal visible transparent animationType="fade" onRequestClose={flow.cancel}
            // react-native-web puts these on its role="dialog" element, which otherwise has no name.
            // Native ignores them: its modal is named by the heading inside.
            {...({ 'aria-label': 'Delete bill?' } as object)}
        >
            <View
                style={[formStyles.modalOverlay, { justifyContent: 'center', paddingHorizontal: 20 }]}
                accessibilityViewIsModal
            >
                <View
                    style={[formStyles.modalContent, { backgroundColor: theme.colors.surface, padding: 24, borderRadius: 12, height: undefined }]}
                    accessibilityRole="alert"
                >
                    <Text variant="titleLarge" accessibilityRole="header" style={{ marginBottom: 12, fontWeight: 'bold' }}>
                        Delete bill?
                    </Text>
                    <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, marginBottom: installments ? 8 : 20 }}>
                        {body}
                    </Text>
                    {installments && (
                        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, marginBottom: 20 }}>
                            {installments}
                        </Text>
                    )}
                    <View style={{ gap: 10 }}>
                        <Button
                            mode="contained"
                            buttonColor={error}
                            textColor={theme.colors.onError}
                            disabled={deleting}
                            loading={deleting}
                            onPress={() => flow.confirm(false)}
                            accessibilityLabel="Delete bill and history"
                        >
                            Delete bill and history
                        </Button>
                        <Button
                            mode="outlined"
                            textColor={error}
                            style={{ borderColor: error }}
                            disabled={deleting}
                            onPress={() => flow.confirm(true)}
                            accessibilityLabel="Delete bill, keep history"
                        >
                            Delete bill, keep history
                        </Button>
                        <DefaultFocusButton
                            ref={cancelRef}
                            tone="tonal"
                            label="Cancel"
                            disabled={deleting}
                            onPress={flow.cancel}
                        />
                    </View>
                </View>
            </View>
        </Modal>
    );
}

/** The delete confirmation plus the result message. Render once per screen that deletes bills. */
export function DeleteBillDialog({ flow }: { flow: DeleteBillFlow }) {
    const theme = useTheme();
    const { message } = flow;
    return (
        <>
            <DeleteConfirmation flow={flow} />
            <Snackbar
                visible={!!message}
                onDismiss={flow.dismissMessage}
                duration={message?.type === 'success' ? 2000 : 4000}
                style={{ backgroundColor: message?.type === 'error' ? theme.colors.error : theme.colors.primary }}
            >
                <Text style={{ color: '#fff' }}>{message?.text}</Text>
            </Snackbar>
        </>
    );
}
