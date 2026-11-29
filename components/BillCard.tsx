import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Card, Text, Avatar, useTheme } from 'react-native-paper';
import { Bill } from '../context/BillContext';
import { FilterPeriod } from '../types';
import { getBillStatus, getBillStatusColor } from '../utils/billStatus';
import BillStatusPill from './BillStatusPill';
import { CATEGORY_ICONS } from '../constants/categories';

interface BillCardProps {
    bill: Bill;
    filterPeriod?: FilterPeriod;
    selectedMonth?: number;
    upcomingReminderDays: number;
    currencySymbol: string;
}

export default function BillCard({
    bill,
    filterPeriod = 'this',
    selectedMonth = -1,
    upcomingReminderDays,
    currencySymbol
}: BillCardProps) {
    const theme = useTheme();
    const status = getBillStatus(bill, upcomingReminderDays);

    return (
        <Card style={styles.billCard}>
            <Card.Title
                title={
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text variant="titleMedium" style={{ fontWeight: 'bold' }}>{bill.title}</Text>
                        <BillStatusPill status={status} />
                    </View>
                }
                subtitle={
                    <View>
                        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                            Due {bill.dueDate}
                        </Text>
                        <View style={[styles.categoryBadge, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                            <Text
                                variant="labelSmall"
                                style={[
                                    styles.categoryText,
                                    { color: getBillStatusColor(status, theme) }
                                ]}
                            >
                                {bill.category}
                            </Text>
                            {bill.occurrence === 'Installments' && bill.totalInstallments && (
                                <>
                                    <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: theme.colors.onSurfaceVariant, opacity: 0.3 }} />
                                    <Text variant="labelSmall" style={{ color: theme.colors.primary, fontWeight: 'bold' }}>
                                        {bill.paidInstallments || 0} of {bill.totalInstallments} payments made
                                    </Text>
                                </>
                            )}
                        </View>
                    </View>
                }
                left={(props) => (
                    <Avatar.Icon
                        {...props}
                        icon={CATEGORY_ICONS[bill.category as keyof typeof CATEGORY_ICONS] || 'star'}
                        style={{ backgroundColor: ['Housing', 'Utilities', 'Transportation'].includes(bill.category) ? theme.colors.primary : theme.colors.surfaceVariant }}
                        color={['Housing', 'Utilities', 'Transportation'].includes(bill.category) ? theme.colors.onPrimary : theme.colors.onSurfaceVariant}
                    />
                )}
                right={(props) => (
                    <Text variant="titleMedium" style={{ marginRight: 16 }}>
                        {currencySymbol}{bill.amount}
                    </Text>
                )}
            />
        </Card>
    );
}

const styles = StyleSheet.create({
    billCard: {
        marginBottom: 12,
        paddingTop: 8,
        paddingBottom: 5,
    },
    categoryBadge: {
        marginTop: 4,
        paddingHorizontal: 8,
        paddingVertical: 2,
        backgroundColor: 'rgba(0,0,0,0.1)',
        borderRadius: 4,
        alignSelf: 'flex-start',
    },
    categoryText: {
        fontSize: 10,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        fontWeight: 'bold',
    },
});
