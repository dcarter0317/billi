import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { BillStatus, BILL_STATUS_META, getBillStatusColor } from '../utils/billStatus';

interface Props {
    status: BillStatus;
}

/** One status pill: icon, text label and color together, so the state is never color alone. */
export default function BillStatusPill({ status }: Props) {
    const theme = useTheme();
    const color = getBillStatusColor(status, theme);
    const { label, icon } = BILL_STATUS_META[status];

    return (
        <View
            accessible
            accessibilityLabel={`Status: ${label}`}
            style={[styles.pill, { borderColor: color }]}
        >
            <Icon source={icon} size={12} color={color} />
            <Text variant="labelSmall" style={[styles.label, { color }]}>{label}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    pill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 12,
        borderWidth: 1,
    },
    label: {
        fontWeight: 'bold',
    },
});
