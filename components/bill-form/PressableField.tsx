import React from 'react';
import { View, TouchableOpacity } from 'react-native';
import { TextInput } from 'react-native-paper';
import { formStyles } from './formStyles';

interface Props {
    label: string;
    value: string;
    icon: string;
    onPress: () => void;
    disabled?: boolean;
}

/** Read only input that opens a picker when tapped. */
export function PressableField({ label, value, icon, onPress, disabled }: Props) {
    return (
        <TouchableOpacity onPress={onPress} activeOpacity={0.7} disabled={disabled} accessibilityRole="button" accessibilityLabel={`${label}, ${value}`}>
            <View pointerEvents="none">
                <TextInput
                    label={label}
                    value={value}
                    mode="outlined"
                    style={formStyles.input}
                    editable={false}
                    // The whole field is the button. Paper's icon is a button too, and web cannot nest one button
                    // in another, so it is turned into a plain, unfocusable image here.
                    right={<TextInput.Icon icon={icon} accessibilityRole="none" focusable={false} />}
                />
            </View>
        </TouchableOpacity>
    );
}
