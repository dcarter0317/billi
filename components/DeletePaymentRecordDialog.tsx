import React, { useEffect, useRef } from 'react';
import { View, Modal, Platform, AccessibilityInfo, findNodeHandle, ScrollView, useWindowDimensions } from 'react-native';
import { Text, Snackbar, useTheme } from 'react-native-paper';
import { usePreferences } from '../context/UserPreferencesContext';
import { getCurrencySymbol, formatAmount } from '../utils/currency';
import { formStyles } from './bill-form/formStyles';
import { DeleteRecordFlow } from '../hooks/useDeletePaymentRecord';
import { DefaultFocusButton } from './DefaultFocusButton';

/** Confirmation for deleting one payment record. The bill is never changed by it. */
function RecordConfirmation({ flow }: { flow: DeleteRecordFlow }) {
    const theme = useTheme();
    const { preferences } = usePreferences();
    const cancelRef = useRef<View>(null);
    const { height: windowHeight } = useWindowDimensions();
    const { target, deleting, error } = flow;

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

    // Say the error out loud when it appears (it is also in an alert region on screen)
    useEffect(() => {
        if (error) AccessibilityInfo.announceForAccessibility(error);
    }, [error]);

    if (!target) return null;

    const amount = `${getCurrencySymbol(preferences.currency)}${formatAmount(target.amount)}`;
    const body = `Delete the payment record for ${target.title} (${amount}) from ${target.settledOn}?`;
    const stays = target.billStays ? `The bill stays marked ${target.billStays}.` : null;
    const errorColor = theme.colors.error;

    return (
        <Modal visible transparent animationType="fade" onRequestClose={flow.cancel}
            // react-native-web puts these on its role="dialog" element, which otherwise has no name.
            {...({ 'aria-label': 'Delete payment record?' } as object)}
        >
            <View
                style={[formStyles.modalOverlay, { justifyContent: 'center', paddingHorizontal: 20 }]}
                accessibilityViewIsModal
            >
                <View
                    // At the largest text sizes the words are taller than the screen: the text scrolls and the buttons stay in view
                    style={[formStyles.modalContent, { backgroundColor: theme.colors.surface, padding: 24, borderRadius: 12, height: undefined, maxHeight: windowHeight * 0.9 }]}
                    accessibilityRole="alert"
                >
                    <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator>
                    <Text variant="titleLarge" accessibilityRole="header" maxFontSizeMultiplier={2} style={{ marginBottom: 12, fontWeight: 'bold' }}>
                        Delete payment record?
                    </Text>
                    <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, marginBottom: stays ? 8 : 20 }}>
                        {body}
                    </Text>
                    {stays && (
                        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, marginBottom: 20 }}>
                            {stays}
                        </Text>
                    )}
                    {error && (
                        <Text
                            variant="bodyMedium"
                            accessibilityRole="alert"
                            accessibilityLiveRegion="assertive"
                            style={{ color: errorColor, fontWeight: 'bold', marginBottom: 20 }}
                        >
                            {`Error: ${error}`}
                        </Text>
                    )}
                    </ScrollView>
                    <View style={{ gap: 10 }}>
                        <DefaultFocusButton
                            tone="danger"
                            label={deleting ? 'Deleting…' : 'Delete payment record'}
                            disabled={deleting}
                            onPress={flow.confirm}
                        />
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

/** The record delete confirmation plus the result message. Render once per screen that deletes records. */
export function DeletePaymentRecordDialog({ flow }: { flow: DeleteRecordFlow }) {
    const theme = useTheme();
    const { message } = flow;
    return (
        <>
            <RecordConfirmation flow={flow} />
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
