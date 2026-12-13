import React, { useEffect, useRef } from 'react';
import { View, Modal, Platform, AccessibilityInfo, findNodeHandle } from 'react-native';
import { Text, Button, useTheme } from 'react-native-paper';
import { formStyles } from './bill-form/formStyles';
import { DefaultFocusButton } from './DefaultFocusButton';

export const DELETE_RECORD_FAILED_MESSAGE = "Couldn't delete this payment record. Check your connection and try again.";

/** What the confirmation shows about the record being deleted (spec 0011). */
export interface DeleteRecordTarget {
    recordId: string;
    billId: string | null;
    title: string;
    /** Already formatted with the currency symbol. */
    amount: string;
    /** Already formatted date. */
    date: string;
    isInstallments: boolean;
}

interface Props {
    target: DeleteRecordTarget | null;
    deleting: boolean;
    error: string | null;
    onConfirm: () => void;
    onCancel: () => void;
}

/** Confirmation for deleting one payment record. Stays open with an error when the delete fails. */
export function DeletePaymentRecordDialog({ target, deleting, error, onConfirm, onCancel }: Props) {
    const theme = useTheme();
    const cancelRef = useRef<View>(null);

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

    const errorColor = theme.colors.error;
    const label = `Delete payment record ${target.title}, ${target.amount}, ${target.date}`;

    return (
        <Modal visible transparent animationType="fade" onRequestClose={onCancel}
            // react-native-web puts these on its role="dialog" element, which otherwise has no name.
            {...({ 'aria-label': 'Delete payment record?' } as object)}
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
                        Delete payment record?
                    </Text>
                    <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, marginBottom: 8 }}>
                        {`${target.title}, ${target.amount}, settled on ${target.date}. This removes only this record from History. It cannot be undone.`}
                    </Text>
                    {target.isInstallments && (
                        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, marginBottom: 8 }}>
                            The bill&apos;s paid installments count stays the same.
                        </Text>
                    )}
                    {error && (
                        <Text variant="bodyMedium" accessibilityLiveRegion="polite" style={{ color: errorColor, marginBottom: 8 }}>
                            {error}
                        </Text>
                    )}
                    <View style={{ gap: 10, marginTop: 12 }}>
                        <Button
                            mode="contained"
                            buttonColor={errorColor}
                            textColor={theme.colors.onError}
                            disabled={deleting}
                            loading={deleting}
                            onPress={onConfirm}
                            accessibilityLabel={label}
                        >
                            Delete record
                        </Button>
                        <DefaultFocusButton
                            ref={cancelRef}
                            tone="tonal"
                            label="Cancel"
                            disabled={deleting}
                            onPress={onCancel}
                        />
                    </View>
                </View>
            </View>
        </Modal>
    );
}
