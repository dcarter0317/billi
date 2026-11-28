import React, { useEffect, useRef } from 'react';
import { View, Modal, Platform, AccessibilityInfo, findNodeHandle } from 'react-native';
import { Text, Button, useTheme } from 'react-native-paper';
import { formStyles } from './formStyles';
import { DefaultFocusButton } from '../DefaultFocusButton';

interface Props {
    visible: boolean;
    onKeepEditing: () => void;
    onDiscard: () => void;
}

/** Asks whether to leave the edit screen with unsaved changes. Keep editing is the default focus. */
export function DiscardChangesModal({ visible, onKeepEditing, onDiscard }: Props) {
    const theme = useTheme();
    const keepRef = useRef<View>(null);

    useEffect(() => {
        if (!visible) return;
        const timer = setTimeout(() => {
            const node = keepRef.current;
            if (!node) return;
            if (Platform.OS === 'web') {
                (node as unknown as { focus?: () => void }).focus?.();
            } else {
                const handle = findNodeHandle(node);
                if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
            }
        }, 250);
        return () => clearTimeout(timer);
    }, [visible]);

    if (!visible) return null;

    return (
        <Modal visible transparent animationType="fade" onRequestClose={onKeepEditing}
            // react-native-web puts these on its role="dialog" element, which otherwise has no name.
            // Native ignores them: its modal is named by the heading inside.
            {...({ 'aria-label': 'Discard changes?' } as object)}
        >
            <View
                style={[formStyles.modalOverlay, { justifyContent: 'center', paddingHorizontal: 20 }]}
                accessibilityViewIsModal
            >
                <View
                    style={[formStyles.modalContent, { backgroundColor: theme.colors.surface, padding: 24, borderRadius: 12, height: undefined }]}
                    accessibilityRole="alert"
                >
                    <Text variant="titleLarge" accessibilityRole="header" style={{ marginBottom: 12, fontWeight: 'bold' }}>
                        Discard changes?
                    </Text>
                    <Text variant="bodyMedium" style={{ marginBottom: 20, color: theme.colors.onSurfaceVariant }}>
                        You have changes that are not saved. If you leave now, they will be lost.
                    </Text>
                    <View style={{ gap: 10 }}>
                        <DefaultFocusButton ref={keepRef} tone="primary" label="Keep editing" onPress={onKeepEditing} />
                        <Button
                            mode="outlined"
                            textColor={theme.colors.error}
                            style={{ borderColor: theme.colors.error }}
                            onPress={onDiscard}
                            accessibilityLabel="Discard changes"
                        >
                            Discard
                        </Button>
                    </View>
                </View>
            </View>
        </Modal>
    );
}
