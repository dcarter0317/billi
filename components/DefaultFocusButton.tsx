import React, { forwardRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

interface Props {
    label: string;
    onPress: () => void;
    disabled?: boolean;
    /** primary matches a Paper contained button, tonal matches a contained tonal button, danger is the red confirm action */
    tone?: 'primary' | 'tonal' | 'danger';
}

/**
 * The safe action in a destructive dialog (Cancel, Keep editing). Paper's Button sends its ref to
 * an outer wrapper that cannot take focus, so this sits directly on a Pressable, which can. The
 * ref lands on the focusable element, so the dialog can give it default focus on every platform.
 */
export const DefaultFocusButton = forwardRef<View, Props>(function DefaultFocusButton(
    { label, onPress, disabled = false, tone = 'tonal' },
    ref,
) {
    const theme = useTheme();
    const [focused, setFocused] = useState(false);
    const background = tone === 'primary' ? theme.colors.primary
        : tone === 'danger' ? theme.colors.error
        : theme.colors.secondaryContainer;
    const textColor = tone === 'primary' ? theme.colors.onPrimary
        : tone === 'danger' ? theme.colors.onError
        : theme.colors.onSecondaryContainer;

    return (
        <Pressable
            ref={ref}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled }}
            focusable={!disabled}
            disabled={disabled}
            onPress={onPress}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={({ pressed }) => ({
                minHeight: 40,
                borderRadius: 20,
                paddingHorizontal: 24,
                paddingVertical: 8,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: background,
                opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
                borderWidth: 2,
                borderColor: focused ? theme.colors.primary : 'transparent',
            })}
        >
            <Text variant="labelLarge" style={{ color: textColor, textAlign: 'center' }}>
                {label}
            </Text>
        </Pressable>
    );
});
