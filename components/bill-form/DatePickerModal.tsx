import React from 'react';
import { View, Modal, Platform } from 'react-native';
import { Text, Button, Divider, useTheme } from 'react-native-paper';
import DateTimePicker from '@react-native-community/datetimepicker';
import { formStyles } from './formStyles';
import { parseDateInput, toDateInputValue } from '../../utils/date';

interface Props {
    visible: boolean;
    title: string;
    value: Date;
    onChange: (date: Date) => void;
    onClose: () => void;
}

/** Date picker: a bottom sheet with a spinner on iOS, the system dialog on Android, the browser date input on web. */
export function DatePickerModal({ visible, title, value, onChange, onClose }: Props) {
    const theme = useTheme();
    if (!visible) return null;

    if (Platform.OS === 'web') {
        return (
            <Modal transparent animationType="fade" visible onRequestClose={onClose}>
                <View style={formStyles.modalOverlay}>
                    <View style={[formStyles.modalContent, { backgroundColor: theme.colors.surface, height: 'auto', paddingBottom: 40 }]}>
                        <View style={formStyles.modalHeader}>
                            <Text variant="titleLarge" style={{ fontWeight: 'bold' }}>{title}</Text>
                            <Button onPress={onClose}>Done</Button>
                        </View>
                        <Divider />
                        <View style={{ padding: 16 }}>
                            {React.createElement('input', {
                                type: 'date',
                                value: toDateInputValue(value),
                                'aria-label': title,
                                onChange: (event: { target: { value: string } }) => {
                                    // Cleared or out of range input is ignored, the previous date stays
                                    const picked = parseDateInput(event.target.value);
                                    if (picked) onChange(picked);
                                },
                                style: {
                                    fontSize: 18, padding: 12, borderRadius: 8, width: '100%', boxSizing: 'border-box',
                                    colorScheme: theme.dark ? 'dark' : 'light',
                                },
                            })}
                        </View>
                    </View>
                </View>
            </Modal>
        );
    }

    if (Platform.OS !== 'ios') {
        return (
            <DateTimePicker
                value={value}
                mode="date"
                display="default"
                onChange={(_, selected) => {
                    onClose();
                    if (selected) onChange(selected);
                }}
            />
        );
    }

    return (
        <Modal transparent animationType="slide" visible onRequestClose={onClose}>
            <View style={formStyles.modalOverlay}>
                <View style={[formStyles.modalContent, { backgroundColor: theme.colors.surface, height: 'auto', paddingBottom: 40 }]}>
                    <View style={formStyles.modalHeader}>
                        <Text variant="titleLarge" style={{ fontWeight: 'bold' }}>{title}</Text>
                        <Button onPress={onClose}>Done</Button>
                    </View>
                    <Divider />
                    <DateTimePicker
                        value={value}
                        mode="date"
                        display="spinner"
                        onChange={(_, selected) => selected && onChange(selected)}
                        textColor={theme.colors.onSurface}
                    />
                </View>
            </View>
        </Modal>
    );
}
