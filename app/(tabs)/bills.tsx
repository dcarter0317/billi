import React, { useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Switch, KeyboardAvoidingView, Platform, Alert, Pressable } from 'react-native';
import { Text, Card, useTheme, FAB, IconButton, Checkbox, Button, Portal, Avatar, Snackbar } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import DraggableFlatList, {
    RenderItemParams,
    ScaleDecorator
} from 'react-native-draggable-flatlist';
// Remove unused GHTouchableOpacity

import { useBills, Bill, PAID_LOCKED_MESSAGE } from '../../context/BillContext';
import { MONTHS, parseDate, formatDate, getBillOccurrencesInInterval, isRepeating } from '../../utils/date';
import { getBillStatus, getBillStatusColor, isSettled } from '../../utils/billStatus';
import BillStatusPill from '../../components/BillStatusPill';
import { getCurrencySymbol, formatAmount } from '../../utils/currency';
import { CATEGORY_ICONS } from '../../constants/categories';
import { useIsFocused } from "expo-router/react-navigation";
import FilterBar from '../../components/FilterBar';
import { useBillFilters } from '../../hooks/useBillFilters';
import { useLocalDay } from '../../hooks/useLocalDay';
import { sharedStyles } from '../../constants/sharedStyles';
import { useDeleteBill, targetFromBill } from '../../hooks/useDeleteBill';
import { DeleteBillDialog } from '../../components/DeleteBillDialog';

export default function BillsScreen() {
    const theme = useTheme();
    const router = useRouter();
    const isFocused = useIsFocused();
    const { bills, setBills, toggleBillStatus, toggleClearStatus, resetAllStatuses } = useBills();
    const filters = useBillFilters('all');
    const { filterPeriod, selectedMonth, searchQuery, selectedCategory, statusFilter, intervals, preferences, setSelectedMonth } = filters;
    const currencySymbol = getCurrencySymbol(preferences.currency);

    const deleteFlow = useDeleteBill();
    const [statusError, setStatusError] = useState<string | null>(null);
    // One status change at a time: a second tap (Paid then Cleared) must not overlap the first one's rollback
    // A ref decides (state is one render late, so a fast double tap could start two); the state only drives the UI
    const statusBusyRef = useRef(false);
    const [statusBusy, setStatusBusy] = useState(false);
    const today = useLocalDay();

    const runStatusToggle = async (action: () => Promise<void>) => {
        if (statusBusyRef.current) return;
        statusBusyRef.current = true;
        setStatusBusy(true);
        try {
            await action();
        } catch (err) {
            const detail = err instanceof Error ? err.message : (err as { message?: string })?.message ?? String(err);
            setStatusError(`Couldn't update this bill's status: ${detail}`);
        } finally {
            statusBusyRef.current = false;
            setStatusBusy(false);
        }
    };

    const handleReset = () => {
        // Reset rewrites every bill, so it must not run while a pay, clear or undo is still in flight
        if (statusBusyRef.current) return;
        const title = "Reset All Statuses";
        const message = "This will mark all bills as 'PAY' and uncheck all 'Payment Cleared' boxes. Are you sure?";
        const doReset = () => {
            resetAllStatuses();
            setSelectedMonth(-1);
        };
        // Alert.alert does nothing on web, so the browser's own confirm stands in for it there
        if (Platform.OS === 'web') {
            if (window.confirm(`${title}\n\n${message}`)) doReset();
            return;
        }
        Alert.alert(title, message, [
            { text: "Cancel", style: "cancel" },
            { text: "Reset", style: "destructive", onPress: doReset }
        ]);
    };

    const filteredBills = useMemo(() => {
        const matchesCategory = (bill: Bill) =>
            selectedCategory === 'All' || bill.category === selectedCategory;

        // Status is judged on each row as shown, so a projected occurrence uses its own date
        const matchesStatus = (bill: Bill) => {
            if (statusFilter === 'all') return true;
            const status = getBillStatus(bill, preferences.upcomingReminderDays, today);
            if (statusFilter === 'paid') return isSettled(status);
            return status === statusFilter;
        };

        const result: Bill[] = [];
        const currentYear = new Date().getFullYear();

        bills.forEach(bill => {
            if (!matchesCategory(bill)) return;
            if (!bill.title.toLowerCase().includes(searchQuery.toLowerCase())) return;

            if (filterPeriod === 'all') {
                result.push(bill);
                return;
            }

            let start: Date, end: Date;
            if (filterPeriod === 'monthly') {
                if (selectedMonth === -1) {
                    result.push(bill);
                    return;
                }
                start = new Date(currentYear, selectedMonth, 1);
                end = new Date(currentYear, selectedMonth + 1, 0);
            } else {
                const interval = intervals[filterPeriod as keyof typeof intervals];
                if (!interval) return;
                start = interval.start;
                end = interval.end;
            }

            const occurrences = getBillOccurrencesInInterval(bill, start, end);
            occurrences.forEach(occDate => {
                const formattedOcc = formatDate(occDate);
                const normalizedOriginal = formatDate(parseDate(bill.dueDate));
                const isOriginal = formattedOcc === normalizedOriginal;
                
                result.push({
                    ...bill,
                    dueDate: formattedOcc,
                    // If it's a projected occurrence, reset paid/cleared status
                    ...(isOriginal ? {} : { isPaid: false, isCleared: false, clearedDate: undefined })
                });
            });
        });

        return result
            .filter(matchesStatus)
            .sort((a, b) => parseDate(a.dueDate).getTime() - parseDate(b.dueDate).getTime());
    }, [bills, searchQuery, filterPeriod, selectedMonth, intervals, selectedCategory, statusFilter, preferences.upcomingReminderDays, today]);

    const paidTotal = useMemo(() => {
        return filteredBills
            .filter(b => b.isPaid || b.isCleared)
            .reduce((sum, b) => sum + parseFloat(b.amount || '0'), 0)
            .toFixed(2);
    }, [filteredBills]);

    const colorFor = (bill: Bill) => getBillStatusColor(getBillStatus(bill, preferences.upcomingReminderDays), theme);

    const renderItem = ({ item, drag, isActive }: RenderItemParams<Bill>) => (
        <ScaleDecorator>
            <Card
                style={[
                    styles.card,
                    isActive && { backgroundColor: theme.colors.surfaceVariant, elevation: 8 },
                    (item.isPaid || item.isCleared) && sharedStyles.settledCard
                ]}
            >
                <Pressable
                    onLongPress={drag}
                    disabled={isActive || searchQuery.length > 0 || filterPeriod !== 'all' || statusFilter !== 'all' || selectedCategory !== 'All'}
                    delayLongPress={200}
                >
                    <Card.Content style={styles.cardContent}>
                        <Avatar.Icon
                            size={40}
                            icon={CATEGORY_ICONS[item.category as keyof typeof CATEGORY_ICONS] || 'star'}
                            style={{ backgroundColor: theme.colors.surfaceVariant, marginRight: 12 }}
                            color={theme.colors.onSurfaceVariant}
                        />
                        <View style={styles.cardLeft}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                                <Text variant="titleMedium" style={{ fontWeight: 'bold' }}>{item.title}</Text>
                                <BillStatusPill status={getBillStatus(item, preferences.upcomingReminderDays)} />
                            </View>
                            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                                Due {item.dueDate}
                            </Text>
                            <View style={[sharedStyles.categoryBadge, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                                <Text variant="labelSmall" style={sharedStyles.categoryText}>{item.category}</Text>
                                {item.occurrence === 'Installments' && item.totalInstallments && (
                                    <>
                                        <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: theme.colors.onSurfaceVariant, opacity: 0.3 }} />
                                        <Text variant="labelSmall" style={{ color: theme.colors.primary, fontWeight: 'bold' }}>
                                            {item.paidInstallments || 0} of {item.totalInstallments} payments made
                                        </Text>
                                    </>
                                )}
                            </View>
                            {isRepeating(item) && item.occurrence !== 'Installments' && (
                                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                                    <IconButton icon="repeat" size={14} style={{ margin: 0 }} iconColor={theme.colors.primary} />
                                    <Text variant="labelSmall" style={{ color: theme.colors.primary, fontWeight: 'bold' }}>Recurring</Text>
                                </View>
                            )}
                            {item.notes ? (
                                <Text variant="bodySmall" numberOfLines={1} style={{ marginTop: 4, fontStyle: 'italic', opacity: 0.7 }}>
                                    Note: {item.notes}
                                </Text>
                            ) : null}

                        </View>
                        <View style={styles.cardRight}>
                            <View style={styles.amountRow}>
                                <Text variant="titleMedium" style={{ marginRight: 8 }}>{currencySymbol}{formatAmount(item.amount)}</Text>
                                <IconButton
                                    icon="pencil"
                                    size={20}
                                    iconColor={theme.colors.onSurfaceVariant}
                                    onPress={() => router.push({
                                        pathname: '/add-bill',
                                        params: {
                                            id: item.id,
                                            isEdit: 'true'
                                        }
                                    })}
                                    style={[
                                        styles.editButton,
                                        { borderColor: theme.colors.outlineVariant }
                                    ]}
                                />
                                <IconButton
                                    icon="delete"
                                    size={20}
                                    iconColor={theme.colors.error}
                                    onPress={() => deleteFlow.requestDelete(targetFromBill(item))}
                                    accessibilityLabel={`Delete ${item.title}`}
                                    style={[
                                        styles.deleteButton,
                                        { borderColor: theme.colors.error }
                                    ]}
                                />
                            </View>
                            <View style={styles.statusContainer}>
                                <View style={styles.payRow}>
                                    <Text
                                        variant="labelSmall"
                                        style={[
                                            styles.statusLabel,
                                            { color: colorFor(item) }
                                        ]}
                                    >
                                        {item.isPaid || item.isCleared ? 'PAID' : 'PAY'}
                                    </Text>
                                    <Switch
                                        value={item.isPaid || item.isCleared}
                                        disabled={statusBusy}
                                        onValueChange={() => {
                                            // Cleared implies Paid: the switch stays on and explains why
                                            if (item.isCleared) setStatusError(PAID_LOCKED_MESSAGE);
                                            else runStatusToggle(() => toggleBillStatus(item.id, item.dueDate));
                                        }}
                                        accessibilityLabel={`Paid, ${item.title}`}
                                        accessibilityHint={item.isCleared ? PAID_LOCKED_MESSAGE : undefined}
                                        trackColor={{
                                            false: colorFor(item),
                                            true: (theme.colors as any).success || theme.colors.primary
                                        }}
                                        thumbColor="#fff"
                                        ios_backgroundColor={colorFor(item)}
                                    />
                                </View>
                                <View style={styles.clearedRow}>
                                    <Checkbox.Android
                                        status={item.isCleared ? 'checked' : 'unchecked'}
                                        disabled={statusBusy}
                                        onPress={() => runStatusToggle(() => toggleClearStatus(item.id, item.dueDate))}
                                        color={(theme.colors as any).success || theme.colors.primary}
                                    />
                                    <Text variant="labelSmall" style={styles.clearedText}>
                                        {item.isCleared && item.clearedDate ? `Cleared on ${formatDate(parseDate(item.clearedDate))}` : 'Payment Cleared'}
                                    </Text>
                                </View>
                            </View>
                        </View>
                    </Card.Content>
                </Pressable>
            </Card>
        </ScaleDecorator>
    );

    return (
        <SafeAreaView style={[sharedStyles.container, { backgroundColor: theme.colors.background }]}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={{ flex: 1 }}
            >
                <View style={styles.header}>
                    <View style={styles.headerTop}>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <Text variant="headlineMedium" style={{ fontWeight: 'bold' }}>My Bills</Text>
                            <Button
                                mode="text"
                                compact
                                onPress={handleReset}
                                icon="refresh"
                                labelStyle={{ fontSize: 13, fontWeight: 'bold' }}
                                style={{ marginLeft: 4 }}
                            >
                                RESET
                            </Button>
                        </View>
                        <Card style={[styles.totalCard, { backgroundColor: theme.colors.surfaceVariant }]}>
                            <Card.Content style={styles.totalContent}>
                                <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant, textTransform: 'uppercase' }}>Paid Total</Text>
                                <Text variant="titleLarge" style={{ fontWeight: 'bold', color: theme.colors.primary }}>{currencySymbol}{paidTotal}</Text>
                            </Card.Content>
                        </Card>
                    </View>

                    <FilterBar
                        filters={filters}
                        allLabel="All Bills"
                        searchPlaceholder="Search bills"
                        showStatusFilter={true}
                    />
                </View>

                <DraggableFlatList
                    data={filteredBills}
                    containerStyle={{ flex: 1 }}
                    onDragEnd={({ data }) => {
                        if (searchQuery.length === 0 && filterPeriod === 'all' && statusFilter === 'all' && selectedCategory === 'All') {
                            setBills(data);
                        }
                    }}
                    keyExtractor={(item) => `${item.id}-${item.dueDate}`}
                    renderItem={renderItem}
                    ListHeaderComponent={
                        <View>
                            {searchQuery.length === 0 && filterPeriod === 'all' && statusFilter === 'all' && selectedCategory === 'All' && (
                                <Text variant="labelSmall" style={styles.helperText}>
                                    Long press to reorder
                                </Text>
                            )}

                            {filterPeriod !== 'all' && filterPeriod !== 'monthly' && (
                                <Text variant="labelSmall" style={styles.helperText}>
                                    Filtering: {formatDate(intervals[filterPeriod as keyof typeof intervals].start)} - {formatDate(intervals[filterPeriod as keyof typeof intervals].end)}
                                </Text>
                            )}

                            {filterPeriod === 'monthly' && selectedMonth >= 0 && (
                                <Text variant="labelSmall" style={styles.helperText}>
                                    Showing bills for {MONTHS[selectedMonth]} {new Date().getFullYear()}
                                </Text>
                            )}
                            {filteredBills.length === 0 && (
                                <View style={sharedStyles.emptyContainer}>
                                    <IconButton icon="file-search-outline" size={48} iconColor={theme.colors.onSurfaceVariant} style={{ opacity: 0.5 }} />
                                    <Text variant="bodyLarge" style={{ color: theme.colors.onSurfaceVariant, marginBottom: 16 }}>
                                        No bills found for this period.
                                    </Text>
                                    <Button
                                        mode="contained"
                                        onPress={() => router.push('/add-bill')}
                                        icon="plus"
                                    >
                                        Add New Bill
                                    </Button>
                                </View>
                            )}
                        </View>
                    }
                    contentContainerStyle={styles.list}
                    keyboardShouldPersistTaps="handled"
                />

                <DeleteBillDialog flow={deleteFlow} />

                <Snackbar visible={!!statusError} onDismiss={() => setStatusError(null)} duration={8000}>
                    {statusError}
                </Snackbar>

                <Portal>
                    <FAB
                        icon="plus"
                        style={[styles.fab, { backgroundColor: theme.colors.primary }]}
                        onPress={() => router.push('/add-bill')}
                        label="Add Bill"
                        color={theme.dark ? theme.colors.onPrimary : '#F5F7FA'}
                        visible={isFocused}
                    />
                </Portal>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    header: {
        padding: 16,
    },
    headerTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    totalCard: {
        borderRadius: 8,
        minWidth: 120,
    },
    totalContent: {
        paddingVertical: 8,
        paddingHorizontal: 12,
        alignItems: 'flex-end',
    },
    helperText: {
        marginHorizontal: 16,
        marginBottom: 12,
        opacity: 0.6,
        fontStyle: 'italic',
    },
    list: {
        paddingHorizontal: 16,
        paddingBottom: 120,
    },
    card: {
        marginBottom: 12,
        paddingBottom: 5,
    },
    cardContent: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    cardLeft: {
        flex: 1,
    },
    cardRight: {
        alignItems: 'flex-end',
    },
    amountRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 2,
    },
    deleteButton: {
        margin: 0,
        marginLeft: 8,
        marginBottom: 8,
        borderWidth: 1,
        borderRadius: 20,
    },
    editButton: {
        margin: 0,
        marginLeft: 8,
        marginBottom: 8,
        borderWidth: 1,
        borderRadius: 20,
    },
    statusContainer: {
        alignItems: 'flex-end',
    },
    payRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    statusLabel: {
        marginRight: 4,
        fontWeight: 'bold',
        letterSpacing: 0.5,
    },
    clearedRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: -4,
    },
    clearedText: {
        marginLeft: -4,
        opacity: 0.8,
    },
    fab: {
        position: 'absolute',
        margin: 16,
        right: 16,
        bottom: Platform.OS === 'ios' ? 90 : 80,
        elevation: 8,
    },
});
