import { Platform } from 'react-native';
import { getItemAsync, setItemAsync } from 'expo-secure-store';

/**
 * Small key value storage for non secret app data, such as user preferences.
 * Phones use the secure store. Web has no secure store (its native module is missing, so every call throws),
 * so the browser's localStorage is used there instead. Same approach as the Supabase session adapter.
 */
export async function readStored(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
        try {
            return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
        } catch (err) {
            console.warn('[Storage] Failed to read web storage:', err);
            return null;
        }
    }
    return getItemAsync(key);
}

export async function writeStored(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
        try {
            if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
        } catch (err) {
            console.warn('[Storage] Failed to write web storage:', err);
        }
        return;
    }
    await setItemAsync(key, value);
}
