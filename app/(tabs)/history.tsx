import React, { useState, useMemo, useCallback } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { Text, Card, useTheme, Avatar, IconButton, ActivityIndicator, Menu } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from "expo-router/react-navigation";
import { useBills, Bill } from '../../context/BillContext';
import { parseDate, formatDate } from '../../utils/date';
import { supabase } from '../../services/supabase';
import { useUser } from '../../context/UserContext';
import { CATEGORY_ICONS } from '../../constants/categories';
import { getCurrencySymbol, formatAmount } from '../../utils/currency';
import FilterBar from '../../components/FilterBar';
import { useBillFilters } from '../../hooks/useBillFilters';
import { Transaction } from '../../types';
import { sharedStyles } from '../../constants/sharedStyles';
import { useDeleteBill, targetFromBill } from '../../hooks/useDeleteBill';
import { DeleteBillDialog } from '../../components/DeleteBillDialog';
import { useDeletePaymentRecord, targetFromRecord } from '../../hooks/useDeletePaymentRecord';
import { DeletePaymentRecordDialog } from '../../components/DeletePaymentRecordDialog';

export default function HistoryScreen() {
    const theme = useTheme();
    const { bills, transactionsVersion } = useBills();
    const deleteFlow = useDeleteBill();
    const recordFlow = useDeletePaymentRecord();
    const [menuRecordId, setMenuRecordId] = useState<string | null>(null);
    const { user, isSignedIn } = useUser();
    const filters = useBillFilters('all');
    const { filterPeriod, selectedMonth, searchQuery, selectedCategory, intervals, preferences } = filters;
    const currencySymbol = getCurrencySymbol(preferences.currency);

    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [loading, setLoading] = useState(false);

    const fetchTransactions = useCallback(async () => {
        if (!isSignedIn || !user) return;
        setLoading(true);
        try {
            const { data, error } = await supabase
                .from('transactions')
                .select('*')
                .order('transaction_date', { ascending: false });

            if (error) {
                console.error('Error fetching transactions detail:', error.message, error.code, error);
                throw error;
            }
            if (data) setTransactions(data as Transaction[]);
        } catch (err: any) {
            console.error('Error fetching transactions exception:', err.message, err);
        } finally {
            setLoading(false);
        }
    }, [isSignedIn, user]);

    // Refetch on focus, and whenever payment records changed (a bill was deleted, or a record removed)
    useFocusEffect(
        React.useCallback(() => {
            fetchTransactions();
        // transactionsVersion is a refetch trigger only; it is not read inside the callback
        // eslint-disable-next-line react-hooks/exhaustive-deps
        }, [fetchTransactions, transactionsVersion])
    );

    const { settledBills, paidTotal } = useMemo(() => {
        let source: (Transaction | Bill)[] = [];
        if (isSignedIn && user) {
            // Merge transactions with bills that are marked as paid/cleared but don't have a transaction record
            const billTransactionIds = new Set(transactions.map(t => t.bill_id).filter(Boolean));
            const missingPaidBills = bills.filter(b => (b.isPaid || b.isCleared) && !billTransactionIds.has(b.id));
            source = [...transactions, ...missingPaidBills];
        } else {
            source = bills.filter(b => b.isPaid || b.isCleared);
        }

        const pertinent = source.filter(item => {
            const isTransaction = 'transaction_date' in item;
            const title = item.title;
            const category = item.category;
            const dateStr = isTransaction ? (item as Transaction).transaction_date : (item as Bill).dueDate;

            if (searchQuery.length > 0 && !title.toLowerCase().includes(searchQuery.toLowerCase())) return false;
            if (selectedCategory !== 'All' && category !== selectedCategory) return false;
            if (filterPeriod === 'all') return true;

            const date = parseDate(dateStr);
            if (filterPeriod === 'monthly') {
                if (selectedMonth === -1) return true;
                return date.getMonth() === selectedMonth && date.getFullYear() === new Date().getFullYear();
            }

            const interval = intervals[filterPeriod as keyof typeof intervals];
            return date >= interval.start && date <= interval.end;
        });

        const sorted = pertinent.sort((a, b) => {
            const dateA = parseDate('transaction_date' in a ? a.transaction_date : a.dueDate).getTime();
            const dateB = parseDate('transaction_date' in b ? b.transaction_date : b.dueDate).getTime();
            return dateB - dateA;
        });

        const total = sorted.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
        return { settledBills: sorted, paidTotal: total };
    }, [filterPeriod, selectedMonth, intervals, bills, transactions, searchQuery, selectedCategory, isSignedIn, user]);

    const requestBillDelete = (item: any) => {
        const linkedBillId: string = ('transaction_date' in item) ? item.bill_id : item.id;
        const bill = bills.find(b => b.id === linkedBillId);
        deleteFlow.requestDelete(bill
            ? targetFromBill(bill)
            : { billId: linkedBillId, title: item.title, amount: item.amount });
    };

    const requestRecordDelete = (record: Transaction) => {
        recordFlow.requestDelete(targetFromRecord(record, bills.find(b => b.id === record.bill_id)));
    };

    // Rows built from a payment record with a bill get a two choice menu, so the icon no longer hides
    // that it deletes a whole bill. A record with no bill (kept after a bill delete) can only be a record
    // delete. A row built from a paid bill is the bill itself.
    const renderActions = (item: any) => {
        const isRecord = 'transaction_date' in item;
        if (isRecord && item.bill_id) {
            return (
                <Menu
                    visible={menuRecordId === item.id}
                    onDismiss={() => setMenuRecordId(null)}
                    // Paper's default menu width clips "Delete payment record" on web
                    contentStyle={{ minWidth: 240 }}
                    anchor={
                        <IconButton
                            icon="dots-vertical"
                            size={20}
                            accessibilityLabel={`Actions for ${item.title}`}
                            onPress={() => setMenuRecordId(item.id)}
                        />
                    }
                >
                    <Menu.Item
                        leadingIcon="delete-outline"
                        title="Delete payment record"
                        accessibilityLabel="Delete payment record"
                        onPress={() => { setMenuRecordId(null); requestRecordDelete(item); }}
                    />
                    <Menu.Item
                        leadingIcon="delete-forever-outline"
                        title="Delete bill"
                        accessibilityLabel="Delete bill"
                        onPress={() => { setMenuRecordId(null); requestBillDelete(item); }}
                    />
                </Menu>
            );
        }
        if (isRecord) {
            return (
                <IconButton
                    icon="delete-outline"
                    size={20}
                    iconColor={theme.colors.error}
                    accessibilityLabel="Delete payment record"
                    onPress={() => requestRecordDelete(item)}
                />
            );
        }
        return (
            <IconButton
                icon="delete-outline"
                size={20}
                iconColor={theme.colors.error}
                accessibilityLabel={`Delete ${item.title}`}
                onPress={() => requestBillDelete(item)}
            />
        );
    };

    const isFiltered = searchQuery.length > 0 || selectedCategory !== 'All';

    return (
        <SafeAreaView style={[sharedStyles.container, { backgroundColor: theme.colors.background }]}>
            <View style={sharedStyles.content}>
                <View style={styles.header}>
                    <Text variant="headlineMedium" style={{ fontWeight: 'bold' }}>Recent Activity</Text>
                </View>

                {/* Total Paid Card */}
                <Card style={[styles.balanceCard, { backgroundColor: theme.colors.primary }]}>
                    <Card.Content>
                        <Text variant="labelLarge" style={{ color: theme.colors.onPrimary, opacity: 0.9 }}>
                            {isFiltered ? 'Paid (Filtered)' : (filterPeriod === 'all' ? 'Total Paid (All Time)' : 'Paid (This Period)')}
                        </Text>
                        <Text variant="displayMedium" style={{ fontWeight: 'bold', marginVertical: 8, color: theme.colors.onPrimary }}>
                            {currencySymbol}{paidTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </Text>
                    </Card.Content>
                </Card>

                <View style={styles.filterSection}>
                    <FilterBar
                        filters={filters}
                        allLabel="All Time"
                        searchPlaceholder="Search history"
                    />
                </View>

                <ScrollView contentContainerStyle={{ paddingBottom: 100 }}>
                    {loading && transactions.length === 0 ? (
                        <View style={styles.loadingContainer}>
                            <ActivityIndicator size="large" color={theme.colors.primary} />
                            <Text variant="bodyMedium" style={{ marginTop: 16, opacity: 0.6 }}>Fetching history...</Text>
                        </View>
                    ) : settledBills.length > 0 ? settledBills.map((item: any) => (
                        <Card key={item.id} style={[styles.billCard, sharedStyles.settledCard]}>
                            <Card.Title
                                title={item.title}
                                titleStyle={{ opacity: 0.7 }}
                                subtitle={
                                    <View>
                                        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, opacity: 0.7 }}>
                                            Settled on {('transaction_date' in item) ? formatDate(new Date(item.transaction_date)) : (formatDate(parseDate((item as Bill).clearedDate || (item as Bill).dueDate)))}
                                        </Text>
                                        <View style={[sharedStyles.categoryBadge, { flexDirection: 'row', alignItems: 'center', gap: 6, opacity: 0.6 }]}>
                                            <Text variant="labelSmall" style={sharedStyles.categoryText}>
                                                {item.category}
                                            </Text>
                                            <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: theme.colors.onSurfaceVariant, opacity: 0.3 }} />
                                            <Text variant="labelSmall" style={{ color: (theme.colors as any).success || theme.colors.primary, fontWeight: 'bold' }}>
                                                {('settlement_type' in item) ? (item as Transaction).settlement_type : ((item as Bill).isCleared ? 'CLEARED' : 'PAID')}
                                            </Text>
                                        </View>
                                    </View>
                                }
                                left={(props) => (
                                    <Avatar.Icon
                                        {...props}
                                        icon={CATEGORY_ICONS[item.category as keyof typeof CATEGORY_ICONS] || 'star'}
                                        style={{ backgroundColor: theme.colors.surfaceVariant, opacity: 0.5 }}
                                        color={theme.colors.onSurfaceVariant}
                                    />
                                )}
                                right={(props) => (
                                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                        <Text variant="titleMedium" style={{ opacity: 0.7, textDecorationLine: 'line-through' }}>
                                            {currencySymbol}{formatAmount(item.amount)}
                                        </Text>
                                        {renderActions(item)}
                                    </View>
                                )}
                            />
                        </Card>
                    )) : (
                        <View style={sharedStyles.emptyContainer}>
                            <IconButton icon="history" size={48} iconColor={theme.colors.onSurfaceVariant} style={{ opacity: 0.5 }} />
                            <Text variant="bodyLarge" style={{ color: theme.colors.onSurfaceVariant, textAlign: 'center' }}>
                                No transaction history found!
                            </Text>
                        </View>
                    )}
                </ScrollView>
            </View>
            <DeleteBillDialog flow={deleteFlow} />
            <DeletePaymentRecordDialog flow={recordFlow} />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    header: {
        marginBottom: 24,
    },
    balanceCard: {
        marginBottom: 24,
        borderRadius: 24,
    },
    filterSection: {
        marginBottom: 16,
    },
    billCard: {
        marginBottom: 12,
        paddingBottom: 5,
    },
    loadingContainer: {
        padding: 48,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
