import React, { useMemo } from 'react';
import { View, Modal, SectionList, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Divider, IconButton, useTheme } from 'react-native-paper';
import { formStyles } from './formStyles';

interface Group<T extends string> {
    title: string;
    options: readonly T[];
}

interface Props<T extends string> {
    visible: boolean;
    title: string;
    options: readonly T[];
    /** Optional headers: when given, the options are shown in these groups, in this order */
    groups?: readonly Group<T>[];
    /** Optional one line hint shown under an option's name */
    hints?: Partial<Record<T, string>>;
    selected: string;
    onSelect: (option: T) => void;
    onClose: () => void;
}

/** Bottom sheet list that lets the user pick one option, optionally in groups and with a hint per row. */
export function PickerModal<T extends string>({ visible, title, options, groups, hints, selected, onSelect, onClose }: Props<T>) {
    const theme = useTheme();
    const sections = useMemo(
        () => (groups ?? [{ title: '', options }]).map(g => ({ title: g.title, data: [...g.options] })),
        [groups, options],
    );
    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <View style={formStyles.modalOverlay}>
                <View style={[formStyles.modalContent, { backgroundColor: theme.colors.surface }]}>
                    <View style={formStyles.modalHeader}>
                        <Text variant="titleLarge" style={{ fontWeight: 'bold' }}>{title}</Text>
                        <IconButton icon="close" onPress={onClose} accessibilityLabel="Close" />
                    </View>
                    <Divider />
                    <SectionList
                        sections={sections}
                        keyExtractor={(item) => item}
                        stickySectionHeadersEnabled={false}
                        renderSectionHeader={({ section }) => section.title ? (
                            <Text
                                variant="labelLarge"
                                accessibilityRole="header"
                                style={[styles.header, { color: theme.colors.primary }]}
                            >
                                {section.title}
                            </Text>
                        ) : null}
                        renderItem={({ item }) => {
                            const hint = hints?.[item];
                            const isSelected = selected === item;
                            return (
                                <TouchableOpacity
                                    style={styles.item}
                                    accessibilityRole="button"
                                    accessibilityLabel={hint ? `${item}. ${hint}` : item}
                                    accessibilityState={{ selected: isSelected }}
                                    onPress={() => {
                                        onSelect(item);
                                        onClose();
                                    }}
                                >
                                    <View style={styles.text}>
                                        <Text variant="bodyLarge">{item}</Text>
                                        {hint ? (
                                            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{hint}</Text>
                                        ) : null}
                                    </View>
                                    {isSelected && <IconButton icon="check" iconColor={theme.colors.primary} />}
                                </TouchableOpacity>
                            );
                        }}
                        ItemSeparatorComponent={Divider}
                        contentContainerStyle={{ paddingBottom: 40 }}
                    />
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    header: {
        paddingTop: 16,
        paddingBottom: 4,
        paddingHorizontal: 10,
    },
    item: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 15,
        paddingHorizontal: 10,
    },
    text: {
        flex: 1,
    },
});
