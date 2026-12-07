import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, TouchableOpacity, Switch } from 'react-native';
import { Text, Button, useTheme, Card, Divider, Checkbox, Snackbar, TextInput } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePreferences } from '../context/UserPreferencesContext';
import { formatDate } from '../utils/date';
import { getCurrencySymbol } from '../utils/currency';
import { CATEGORIES } from '../constants/categories';
import { OCCURRENCES, OCCURRENCE_GROUPS, OCCURRENCE_INFO, WEEKDAYS, MONTH_NAMES, isWeekly, needsMonth, getOrdinalSuffix, describeRecurrence } from '../utils/billForm';
import { useBillForm } from '../hooks/useBillForm';
import { AmountField } from '../components/bill-form/AmountField';
import { CountedInput } from '../components/bill-form/CountedInput';
import { PressableField } from '../components/bill-form/PressableField';
import { PickerModal } from '../components/bill-form/PickerModal';
import { DayPickerModal } from '../components/bill-form/DayPickerModal';
import { DatePickerModal } from '../components/bill-form/DatePickerModal';
import { InstallmentFields } from '../components/bill-form/InstallmentFields';
import { RecurrenceWarningModal } from '../components/bill-form/RecurrenceWarningModal';
import { DiscardChangesModal } from '../components/bill-form/DiscardChangesModal';
import { DeleteBillDialog } from '../components/DeleteBillDialog';
import { formStyles } from '../components/bill-form/formStyles';

const OCCURRENCE_HINTS = Object.fromEntries(OCCURRENCES.map(o => [o, OCCURRENCE_INFO[o].hint]));

export default function AddBillScreen() {
    const theme = useTheme();
    const { preferences } = usePreferences();
    const currencySymbol = getCurrencySymbol(preferences.currency);
    const { scrollViewRef, ...form } = useBillForm();

    const [showOccurrencePicker, setShowOccurrencePicker] = useState(false);
    const [showCategoryPicker, setShowCategoryPicker] = useState(false);
    const [showDayPicker, setShowDayPicker] = useState(false);
    const [showMonthPicker, setShowMonthPicker] = useState(false);
    const [showStartDatePicker, setShowStartDatePicker] = useState(false);
    const [showDuePicker, setShowDuePicker] = useState(false);

    const { occurrence, fieldErrors, fieldHints } = form;
    const weekly = isWeekly(occurrence);
    const dueDaysLabel = form.dueDays.length > 0
        ? [...form.dueDays].sort((a, b) => a - b).map(d => weekly ? WEEKDAYS[d] : d + getOrdinalSuffix(d)).join(', ')
        : 'Select days';
    const recurrenceSummary = describeRecurrence(occurrence, form.dueDays, form.date, needsMonth(occurrence) ? form.dueMonth : undefined);

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 110 : 0}
                style={{ flex: 1 }}
            >
                <ScrollView ref={scrollViewRef} contentContainerStyle={styles.content}>
                    <Text variant="headlineSmall" style={styles.title}>
                        {form.isEdit ? 'Edit Bill' : 'Bill Details'}
                    </Text>

                    <Card style={styles.formCard}>
                        <Card.Content pointerEvents={form.busy ? 'none' : 'auto'}>
                            <CountedInput disabled={form.busy}
                                label="Payee"
                                value={form.title}
                                maxLength={100}
                                onChangeText={form.changeTitle}
                                onBlur={() => form.validateField('title', form.title)}
                                placeholder="e.g. Electric Company"
                                errorText={fieldErrors.title}
                            />

                            {occurrence !== 'Installments' && (
                                <AmountField disabled={form.busy}
                                    label="Amount"
                                    value={form.amount}
                                    currencySymbol={currencySymbol}
                                    onChangeText={form.changeAmount}
                                    onBlur={() => form.validateField('amount', form.amount)}
                                    error={fieldErrors.amount}
                                    hint={fieldHints.amount}
                                />
                            )}

                            <PressableField disabled={form.busy} label="Occurrence" value={occurrence} icon="repeat" onPress={() => setShowOccurrencePicker(true)} />

                            {occurrence === 'Installments' ? (
                                <InstallmentFields disabled={form.busy}
                                    currencySymbol={currencySymbol}
                                    totalAmount={form.installmentTotalAmount}
                                    onTotalAmountChange={form.setInstallmentTotalAmount}
                                    amount={form.amount}
                                    onAmountChange={form.changeAmount}
                                    onAmountBlur={() => form.validateField('amount', form.amount)}
                                    amountError={fieldErrors.amount}
                                    amountHint={fieldHints.amount}
                                    totalInstallments={form.totalInstallments}
                                    onTotalInstallmentsChange={form.setTotalInstallments}
                                    paidInstallments={form.paidInstallments}
                                    onPaidInstallmentsChange={form.setPaidInstallments}
                                    recurrence={form.installmentRecurrence}
                                    onRecurrenceChange={form.setInstallmentRecurrence}
                                    startDate={form.installmentStartDate}
                                    onPressStartDate={() => setShowStartDatePicker(true)}
                                    endDate={form.installmentEndDate}
                                />
                            ) : occurrence === 'One Time' ? (
                                <View>
                                    <PressableField disabled={form.busy}
                                        label="Due Date"
                                        value={formatDate(form.date)}
                                        icon="calendar"
                                        onPress={() => setShowDuePicker(true)}
                                    />
                                    <Text
                                        variant="bodyMedium"
                                        style={{ color: theme.colors.onSurfaceVariant, marginBottom: 12 }}
                                        accessible
                                        accessibilityLiveRegion="polite"
                                    >
                                        {recurrenceSummary}
                                    </Text>
                                </View>
                            ) : (
                                <View>
                                    {needsMonth(occurrence) && (
                                        <PressableField disabled={form.busy}
                                            label={occurrence === 'Every Year' ? 'Due month' : 'First month'}
                                            value={MONTH_NAMES[form.dueMonth]}
                                            icon="calendar-month"
                                            onPress={() => setShowMonthPicker(true)}
                                        />
                                    )}
                                    <PressableField disabled={form.busy}
                                        label={weekly ? 'Repeats On' : 'Due Day'}
                                        value={dueDaysLabel}
                                        icon="calendar-text"
                                        onPress={() => setShowDayPicker(true)}
                                    />
                                    <Text
                                        variant="bodyMedium"
                                        style={{ color: theme.colors.onSurfaceVariant, marginBottom: 12 }}
                                        accessible
                                        accessibilityLiveRegion="polite"
                                    >
                                        {recurrenceSummary}
                                    </Text>
                                    {occurrence === 'Every Month' && (
                                        <TextInput
                                            label="Next Due Date"
                                            // Blank until days are picked, so no date is shown that nothing has worked out
                                            value={form.dueDays.length > 0 ? formatDate(form.date) : ''}
                                            mode="outlined"
                                            style={[formStyles.input, { backgroundColor: theme.colors.surfaceVariant }]}
                                            editable={false}
                                            right={<TextInput.Icon icon="calendar-lock" />}
                                        />
                                    )}
                                </View>
                            )}

                            <PressableField disabled={form.busy} label="Category" value={form.category} icon="chevron-down" onPress={() => setShowCategoryPicker(true)} />

                            {form.category === 'Custom' && (
                                <TextInput
                                    disabled={form.busy}
                                    label="Custom Category Name"
                                    value={form.customCategory}
                                    onChangeText={form.setCustomCategory}
                                    mode="outlined"
                                    style={formStyles.input}
                                    placeholder="e.g. Server Hosting"
                                />
                            )}

                            <Divider style={{ marginVertical: 16 }} />

                            <View style={styles.switchRow}>
                                <Text variant="bodyLarge">Is Paid</Text>
                                <Switch
                                    value={form.isPaid || form.isCleared}
                                    disabled={form.busy}
                                    onValueChange={form.changeIsPaid}
                                    accessibilityLabel="Is Paid"
                                    accessibilityHint={form.paidLockedReason}
                                    trackColor={{ false: '#767577', true: theme.colors.primary }}
                                    thumbColor={Platform.OS === 'ios' ? undefined : '#f4f3f4'}
                                />
                            </View>

                            <View style={styles.checkboxRow}>
                                <Checkbox.Android
                                    status={form.isCleared ? 'checked' : 'unchecked'}
                                    disabled={form.busy}
                                    onPress={() => form.changeIsCleared(!form.isCleared)}
                                    color={theme.colors.primary}
                                />
                                <TouchableOpacity disabled={form.busy} onPress={() => form.changeIsCleared(!form.isCleared)}>
                                    <Text variant="bodyLarge">Payment Cleared</Text>
                                </TouchableOpacity>
                            </View>

                            <Divider style={{ marginVertical: 16 }} />

                            <CountedInput disabled={form.busy}
                                label="Notes"
                                value={form.notes}
                                maxLength={500}
                                onChangeText={form.changeNotes}
                                onBlur={() => form.validateField('notes', form.notes)}
                                multiline
                                numberOfLines={4}
                                style={{ minHeight: 100 }}
                                placeholder="Add notes about this bill..."
                                errorText={fieldErrors.notes}
                            />
                        </Card.Content>
                    </Card>

                    <Button
                        mode="contained"
                        loading={form.saving}
                        disabled={form.busy}
                        onPress={form.save}
                        style={styles.saveButton}
                        contentStyle={styles.saveButtonContent}
                    >
                        {form.isEdit ? 'Update Bill' : 'Add Bill'}
                    </Button>

                    <Button mode="text" onPress={form.goBack} disabled={form.busy} style={styles.cancelButton}>
                        Cancel
                    </Button>

                    {form.canDelete && (
                        <Button
                            mode="outlined"
                            icon="delete"
                            textColor={theme.colors.error}
                            disabled={form.busy}
                            onPress={form.requestDelete}
                            style={[styles.deleteButton, { borderColor: theme.colors.error }]}
                            accessibilityLabel="Delete this bill"
                        >
                            Delete bill
                        </Button>
                    )}
                </ScrollView>

                <Snackbar
                    visible={form.snackbar.visible}
                    onDismiss={form.dismissSnackbar}
                    duration={form.snackbar.type === 'success' ? 2000 : 4000}
                    style={{ backgroundColor: form.snackbar.type === 'success' ? theme.colors.primary : theme.colors.error }}
                >
                    <Text style={{ color: '#fff' }}>{form.snackbar.message}</Text>
                </Snackbar>

                <PickerModal
                    visible={showOccurrencePicker}
                    title="Select Occurrence"
                    options={OCCURRENCES}
                    groups={OCCURRENCE_GROUPS}
                    hints={OCCURRENCE_HINTS}
                    selected={occurrence}
                    onSelect={form.changeOccurrence}
                    onClose={() => setShowOccurrencePicker(false)}
                />
                <PickerModal
                    visible={showCategoryPicker}
                    title="Select Category"
                    options={CATEGORIES}
                    selected={form.category}
                    onSelect={form.changeCategory}
                    onClose={() => setShowCategoryPicker(false)}
                />
                <PickerModal
                    visible={showMonthPicker}
                    title={occurrence === 'Every Year' ? 'Select Due Month' : 'Select First Month'}
                    options={MONTH_NAMES}
                    selected={MONTH_NAMES[form.dueMonth]}
                    onSelect={name => form.changeDueMonth(MONTH_NAMES.indexOf(name))}
                    onClose={() => setShowMonthPicker(false)}
                />
                <DayPickerModal
                    visible={showDayPicker}
                    occurrence={occurrence}
                    dueDays={form.dueDays}
                    onChange={form.setDueDays}
                    onClose={() => setShowDayPicker(false)}
                />
                <DatePickerModal
                    visible={showStartDatePicker}
                    title="Select Start Date"
                    value={form.installmentStartDate}
                    onChange={form.setInstallmentStartDate}
                    onClose={() => setShowStartDatePicker(false)}
                />
                <DatePickerModal
                    visible={showDuePicker}
                    title="Select Due Date"
                    value={form.date}
                    onChange={form.changeDate}
                    onClose={() => setShowDuePicker(false)}
                />
                <DeleteBillDialog flow={form.deleteFlow} />
                <DiscardChangesModal
                    visible={form.discardPromptVisible}
                    onKeepEditing={form.keepEditing}
                    onDiscard={form.discard}
                />
                <RecurrenceWarningModal
                    change={form.recurrenceWarning}
                    onCancel={form.cancelRecurrenceChange}
                    onConfirm={form.confirmRecurrenceChange}
                />
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    content: {
        padding: 20,
        paddingBottom: 150,
    },
    title: {
        fontWeight: 'bold',
        marginBottom: 20,
    },
    formCard: {
        marginBottom: 24,
    },
    saveButton: {
        borderRadius: 12,
        marginBottom: 12,
    },
    saveButtonContent: {
        paddingVertical: 8,
    },
    cancelButton: {
        marginTop: 8,
    },
    deleteButton: {
        marginTop: 16,
    },
    switchRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    checkboxRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
});
