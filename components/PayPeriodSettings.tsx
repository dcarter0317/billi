import React, { useRef, useState } from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import { Text, Button, Menu, List, useTheme, TextInput, HelperText, TouchableRipple } from 'react-native-paper';
import DateTimePicker from '@react-native-community/datetimepicker';
import { usePreferences } from '../context/UserPreferencesContext';
import { useLocalDay } from '../hooks/useLocalDay';
import { PAY_PERIOD_OPTIONS, formatDate, getPayPeriodInterval } from '../utils/date';

const SEMI_MONTHLY_ERROR = 'Second day must be after the first';

const parseDay = (value: string): number | null => {
    const num = parseInt(value, 10);
    return !isNaN(num) && num >= 1 && num <= 31 ? num : null;
};

export default function PayPeriodSettings() {
    const theme = useTheme();
    const {
        preferences,
        setPayPeriodStart,
        setPayPeriodOccurrence,
        setPayPeriodSemiMonthlyDays
    } = usePreferences();

    const [showDatePicker, setShowDatePicker] = useState(false);
    const [frequencyMenuVisible, setFrequencyMenuVisible] = useState(false);

    const [days, setDays] = useState<[string, string]>([
        preferences.payPeriodSemiMonthlyDays[0].toString(),
        preferences.payPeriodSemiMonthlyDays[1].toString()
    ]);

    // Update local state if preferences change externally (adjusting state during render, not in an effect)
    const [syncedDays, setSyncedDays] = useState(preferences.payPeriodSemiMonthlyDays);
    if (preferences.payPeriodSemiMonthlyDays !== syncedDays) {
        setSyncedDays(preferences.payPeriodSemiMonthlyDays);
        setDays([
            preferences.payPeriodSemiMonthlyDays[0].toString(),
            preferences.payPeriodSemiMonthlyDays[1].toString()
        ]);
    }

    const today = useLocalDay();
    const currentPeriod = getPayPeriodInterval(
        preferences.payPeriodStart,
        preferences.payPeriodOccurrence,
        0,
        preferences.payPeriodSemiMonthlyDays,
        today
    );
    const currentPeriodText = `Your current pay period: ${formatDate(currentPeriod.start)} to ${formatDate(currentPeriod.end)}`;
    const selectedOption = PAY_PERIOD_OPTIONS.find(o => o.value === preferences.payPeriodOccurrence);

    // The pair is only wrong in order (both numbers are valid but day 2 is not after day 1)
    const first = parseDay(days[0]);
    const second = parseDay(days[1]);
    const orderError = first !== null && second !== null && second <= first;

    const handleDayChange = (index: 0 | 1, value: string) => {
        // Update local state effectively allowing "free form" typing
        const newDaysState = [...days] as [string, string];
        newDaysState[index] = value;
        setDays(newDaysState);

        // Only save to preferences when both are valid numbers and day 2 is after day 1
        const d1 = parseDay(newDaysState[0]);
        const d2 = parseDay(newDaysState[1]);
        if (d1 !== null && d2 !== null && d1 < d2) {
            setPayPeriodSemiMonthlyDays([d1, d2]);
        }
    };

    // Moving from Day 1 to Day 2 (or back) is not leaving the pair, so only check once focus is outside both
    const focusInside = useRef(false);
    const handleFocus = () => { focusInside.current = true; };
    const handleBlur = () => {
        focusInside.current = false;
        setTimeout(() => {
            if (focusInside.current) return;
            // On leaving, an invalid pair goes back to the last saved pair
            setDays(current => {
                const d1 = parseDay(current[0]);
                const d2 = parseDay(current[1]);
                if (d1 !== null && d2 !== null && d1 < d2) return current;
                return [
                    preferences.payPeriodSemiMonthlyDays[0].toString(),
                    preferences.payPeriodSemiMonthlyDays[1].toString()
                ];
            });
        }, 0);
    };

    return (
        <View>
            <Text variant="titleMedium" style={[styles.sectionTitle, { color: theme.colors.onSurfaceVariant }]}>Pay Period Settings</Text>

            {preferences.payPeriodOccurrence !== 'semi-monthly' && (
                <View style={[styles.settingItem, { borderBottomColor: theme.colors.outlineVariant }]}>
                    <View style={styles.labelColumn} accessible accessibilityLabel="A pay period start. Pick any day a pay period began. We count forward from it.">
                        <Text variant="bodyLarge">A pay period start</Text>
                        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                            Pick any day a pay period began. We count forward from it.
                        </Text>
                    </View>
                    {Platform.OS === 'android' ? (
                        <Button
                            mode="outlined"
                            onPress={() => setShowDatePicker(true)}
                            textColor={theme.colors.primary}
                        >
                            {new Date(preferences.payPeriodStart).toLocaleDateString()}
                        </Button>
                    ) : (
                        <DateTimePicker
                            value={new Date(preferences.payPeriodStart)}
                            mode="date"
                            display="default"
                            onChange={(event, selectedDate) => {
                                if (selectedDate) setPayPeriodStart(selectedDate);
                            }}
                            themeVariant={preferences.isDarkMode ? 'dark' : 'light'}
                        />
                    )}
                </View>
            )}

            {Platform.OS === 'android' && showDatePicker && (
                <DateTimePicker
                    value={new Date(preferences.payPeriodStart)}
                    mode="date"
                    display="default"
                    onChange={(event, selectedDate) => {
                        setShowDatePicker(false);
                        if (selectedDate) setPayPeriodStart(selectedDate);
                    }}
                />
            )}

            <Menu
                visible={frequencyMenuVisible}
                onDismiss={() => setFrequencyMenuVisible(false)}
                anchor={
                    <List.Item
                        title="Occurrence"
                        titleStyle={{ fontSize: 16 }}
                        description={selectedOption ? `${selectedOption.label}. ${selectedOption.description}` : preferences.payPeriodOccurrence}
                        descriptionStyle={{ color: theme.colors.primary }}
                        descriptionNumberOfLines={0}
                        onPress={() => setFrequencyMenuVisible(true)}
                        accessibilityLabel={`Occurrence. ${selectedOption ? `${selectedOption.label}. ${selectedOption.description}` : ''}`}
                        right={props => <List.Icon {...props} icon="chevron-right" />}
                        style={[styles.settingItem, { paddingVertical: 8, paddingHorizontal: 0 }]}
                    />
                }
            >
                {PAY_PERIOD_OPTIONS.map(option => (
                    <TouchableRipple
                        key={option.value}
                        onPress={() => { setPayPeriodOccurrence(option.value); setFrequencyMenuVisible(false); }}
                        accessibilityRole="menuitem"
                        accessibilityState={{ selected: option.value === preferences.payPeriodOccurrence }}
                        accessibilityLabel={`${option.label}. ${option.description}`}
                    >
                        <View style={styles.menuOption}>
                            <Text variant="bodyLarge">
                                {option.label}{option.value === preferences.payPeriodOccurrence ? ' (selected)' : ''}
                            </Text>
                            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{option.description}</Text>
                        </View>
                    </TouchableRipple>
                ))}
            </Menu>

            <Text
                variant="bodyMedium"
                style={{ color: theme.colors.onSurfaceVariant, marginTop: 8 }}
                accessibilityLiveRegion="polite"
            >
                {currentPeriodText}
            </Text>

            {preferences.payPeriodOccurrence === 'semi-monthly' && (
                <View style={styles.semiMonthlyContainer}>
                    <Text variant="bodyMedium" style={{ marginBottom: 8, color: theme.colors.onSurfaceVariant }}>
                        Select the two days of the month you get paid:
                    </Text>
                    <View style={styles.daysRow}>
                        <TextInput
                            mode="outlined"
                            label="Day 1"
                            value={days[0]}
                            onChangeText={(val) => handleDayChange(0, val)}
                            onFocus={handleFocus}
                            onBlur={handleBlur}
                            error={orderError}
                            keyboardType="number-pad"
                            style={styles.dayInput}
                            maxLength={2}
                        />
                        <TextInput
                            mode="outlined"
                            label="Day 2"
                            value={days[1]}
                            onChangeText={(val) => handleDayChange(1, val)}
                            onFocus={handleFocus}
                            onBlur={handleBlur}
                            error={orderError}
                            keyboardType="number-pad"
                            style={styles.dayInput}
                            maxLength={2}
                        />
                    </View>
                    {/* The live region stays mounted, but the text only exists while the pair is wrong.
                        HelperText with visible={false} only fades the text, so a screen reader could still read it. */}
                    <HelperText type="error" visible={orderError} accessibilityLiveRegion="polite" style={styles.errorSlot}>
                        {orderError ? SEMI_MONTHLY_ERROR : ''}
                    </HelperText>
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    sectionTitle: {
        marginBottom: 16,
        fontWeight: '600',
        opacity: 0.7,
    },
    settingItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 16,
        borderBottomWidth: 0.5,
    },
    labelColumn: {
        flex: 1,
        paddingRight: 12,
    },
    menuOption: {
        paddingVertical: 8,
        paddingHorizontal: 16,
        minHeight: 48,
        justifyContent: 'center',
    },
    semiMonthlyContainer: {
        marginTop: 16,
    },
    daysRow: {
        flexDirection: 'row',
        gap: 16,
    },
    dayInput: {
        flex: 1,
        backgroundColor: 'transparent',
    },
    errorSlot: {
        minHeight: 28,
    }
});
