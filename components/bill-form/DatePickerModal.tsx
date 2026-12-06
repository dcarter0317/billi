import React from 'react';
import { View, Modal, Platform } from 'react-native';
import { Text, Button, Divider, useTheme } from 'react-native-paper';
import DateTimePicker from '@react-native-community/datetimepicker';
import { formStyles } from './formStyles';
import { parseDateInput, toDateInputValue, DATE_INPUT_MIN_YEAR, DATE_INPUT_MAX_YEAR } from '../../utils/date';

// Same year window as the web input, so a far year can never be picked on a phone either
const MIN_DATE = new Date(DATE_INPUT_MIN_YEAR, 0, 1);
const MAX_DATE = new Date(DATE_INPUT_MAX_YEAR, 11, 31);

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
                            {/* Uncontrolled on purpose: a controlled input snaps back to the last saved date on every keystroke and mangles a typed year */}
                            {React.createElement('input', {
                                type: 'date',
                                defaultValue: toDateInputValue(value),
                                min: `${DATE_INPUT_MIN_YEAR}-01-01`,
                                max: `${DATE_INPUT_MAX_YEAR}-12-31`,
                                'aria-label': title,
                                onChange: (event: { target: { value: string } }) => {
                                    // Cleared, partial (year 0002 while typing) or out of range input is ignored, the previous date stays
                                    const picked = parseDateInput(event.target.value);
                                    if (picked) onChange(picked);
                                },
                                onBlur: (event: { target: { value: string } }) => {
                                    // Show the saved date again if the input was left empty or incomplete
                                    if (!parseDateInput(event.target.value)) event.target.value = toDateInputValue(value);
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
                themeVariant={theme.dark ? 'dark' : 'light'}
                minimumDate={MIN_DATE}
                maximumDate={MAX_DATE}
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
                        minimumDate={MIN_DATE}
                        maximumDate={MAX_DATE}
                        onChange={(_, selected) => selected && onChange(selected)}
                        textColor={theme.colors.onSurface}
                    />
                </View>
            </View>
        </Modal>
    );
}
