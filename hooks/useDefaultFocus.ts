import { RefObject, useEffect } from 'react';
import { Platform, AccessibilityInfo, findNodeHandle, View } from 'react-native';

const FIRST_FOCUS_DELAY_MS = 250;
const SETTLE_WINDOW_MS = 1500;

/**
 * Gives the safe action (Cancel) the default focus when a confirmation dialog opens, so a screen
 * reader or keyboard lands on it first.
 *
 * On web one focus call is not enough. When the dialog is opened from a menu, the closing menu
 * hands focus back to its button after our call, and the dialog's focus trap then moves focus to
 * the first button, the red delete action. So for a short settle window we put focus back on the
 * safe action whenever something else takes it, and stop as soon as the person presses a key or
 * taps, so we never fight real navigation.
 */
export function useDefaultFocus(ref: RefObject<View | null>, active: boolean) {
    useEffect(() => {
        if (!active) return;

        const focusNow = () => {
            const node = ref.current;
            if (!node) return;
            if (Platform.OS === 'web') {
                (node as unknown as { focus?: () => void }).focus?.();
            } else {
                const handle = findNodeHandle(node);
                if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
            }
        };

        const first = setTimeout(focusNow, FIRST_FOCUS_DELAY_MS);
        if (Platform.OS !== 'web') return () => clearTimeout(first);

        let settled = false;
        const stop = () => { settled = true; };
        const onFocusIn = (event: Event) => {
            if (settled) return;
            const node = ref.current as unknown as Node | null;
            if (node && event.target !== node) setTimeout(() => { if (!settled) focusNow(); }, 0);
        };
        document.addEventListener('focusin', onFocusIn, true);
        document.addEventListener('keydown', stop, true);
        document.addEventListener('pointerdown', stop, true);
        const end = setTimeout(stop, SETTLE_WINDOW_MS);

        return () => {
            clearTimeout(first);
            clearTimeout(end);
            document.removeEventListener('focusin', onFocusIn, true);
            document.removeEventListener('keydown', stop, true);
            document.removeEventListener('pointerdown', stop, true);
        };
    }, [active, ref]);
}
