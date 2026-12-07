import React from 'react';
import { View, Modal } from 'react-native';
import { Text, Button, useTheme } from 'react-native-paper';
import { formStyles } from './formStyles';
import { needsMonth } from '../../utils/billForm';

interface Props {
    change: { oldType: string; newType: string } | null;
    onCancel: () => void;
    onConfirm: () => void;
}

/** Confirms a recurrence change on an existing bill. */
export function RecurrenceWarningModal({ change, onCancel, onConfirm }: Props) {
    const theme = useTheme();
    if (!change) return null;
    // Only the due days changed, so naming the same recurrence twice would be confusing
    const sameType = change.oldType === change.newType;
    // Every Year and Every Quarter can change by month as well as by day, so the plain "date" wording fits (spec 0007)
    const dateWording = sameType && needsMonth(change.newType);
    const title = dateWording ? 'Change Due Date?' : sameType ? 'Change Due Days?' : 'Change Recurrence?';
    const body = dateWording
        ? 'Changing the due date will reschedule all future occurrences of this bill. This cannot be undone. Continue?'
        : sameType
            ? 'Changing the due days will reschedule all future occurrences of this bill. This cannot be undone. Continue?'
            : `Changing recurrence will reschedule all future occurrences from ${change.oldType} to ${change.newType}. This cannot be undone. Continue?`;

    return (
        <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
            <View style={[formStyles.modalOverlay, { justifyContent: 'center', paddingHorizontal: 20 }]}>
                <View style={[formStyles.modalContent, { backgroundColor: theme.colors.surface, padding: 24, borderRadius: 12 }]}>
                    <Text variant="titleLarge" style={{ marginBottom: 16, fontWeight: 'bold' }}>{title}</Text>
                    <Text variant="bodyMedium" style={{ marginBottom: 24, color: theme.colors.onSurfaceVariant }}>
                        {body}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 12, justifyContent: 'flex-end' }}>
                        <Button mode="outlined" onPress={onCancel}>Cancel</Button>
                        <Button mode="contained" onPress={onConfirm}>Continue</Button>
                    </View>
                </View>
            </View>
        </Modal>
    );
}
