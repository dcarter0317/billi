import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';


const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';

// Fail-fast validation for required env vars
if (!supabaseUrl) {
    throw new Error('[Supabase] Missing EXPO_PUBLIC_SUPABASE_URL in environment variables');
}
if (!supabaseAnonKey) {
    throw new Error('[Supabase] Missing EXPO_PUBLIC_SUPABASE_ANON_KEY in environment variables');
}


// Initialization guard for Clerk token provider
type TokenProvider = (opts?: { skipCache?: boolean }) => Promise<string | null>;
let getClerkToken: TokenProvider | null = null;
let isTokenProviderInitialized = false;
let initializationResolvers: Array<() => void> = [];

export function waitForInitialization(): Promise<void> {
    if (isTokenProviderInitialized) return Promise.resolve();
    return new Promise((resolve) => initializationResolvers.push(resolve));
}

const ExpoSecureStoreAdapter = {
    getItem: (key: string) => SecureStore.getItemAsync(key),
    setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
    removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};

const WebStorageAdapter = {
    getItem: async (key: string) => {
        try {
            return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
        } catch (err) {
            console.warn('[Supabase] Failed to read web storage:', err);
            return null;
        }
    },
    setItem: async (key: string, value: string) => {
        try {
            if (typeof window !== 'undefined') {
                window.localStorage.setItem(key, value);
            }
        } catch (err) {
            console.warn('[Supabase] Failed to write web storage:', err);
        }
    },
    removeItem: async (key: string) => {
        try {
            if (typeof window !== 'undefined') {
                window.localStorage.removeItem(key);
            }
        } catch (err) {
            console.warn('[Supabase] Failed to remove web storage:', err);
        }
    },
};

/**
 * Custom fetch to inject Clerk JWT into Supabase requests.
 * This ensures the token is fresh on every request.
 */
const customFetch = async (url: string, options: any = {}) => {
    if (!isTokenProviderInitialized) {
        // Option 1: Wait for initialization (queue)
        // await waitForInitialization();
        // Option 2: Fail loudly
        throw new Error('[Supabase] Attempted request before Clerk token provider initialization.');
    }

    if (!getClerkToken) {
        throw new Error('[Supabase] No Clerk token provider set. Request aborted.');
    }
    const provider = getClerkToken;

    const send = async (skipCache: boolean) => {
        let token: string | null;
        try {
            token = await provider({ skipCache });
        } catch (tokenErr) {
            throw new Error('[Supabase] Failed to get Clerk token: ' + tokenErr);
        }
        if (!token) {
            throw new Error('[Supabase] Clerk token provider returned null/undefined. Request aborted.');
        }
        const headers = new Headers(options.headers || {});
        headers.set('apikey', supabaseAnonKey);
        headers.set('Authorization', `Bearer ${token}`);
        return fetch(url, { ...options, headers });
    };

    const response = await send(false);
    // Clerk may hand back a cached JWT that has since expired (e.g. after the
    // device slept or its clock jumped). Retry once with a freshly minted token.
    if (response.status === 401) return send(true);
    return response;
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
        storage: (Platform.OS === 'web' ? WebStorageAdapter : ExpoSecureStoreAdapter) as any,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
    },
    global: {
        fetch: customFetch as any,
    },
});

/**
 * Sets the function used to fetch the current Clerk JWT.
 */
export const setSupabaseTokenProvider = (provider: TokenProvider) => {
    getClerkToken = provider;
    isTokenProviderInitialized = true;
    initializationResolvers.forEach((resolve) => resolve());
    initializationResolvers = [];
};
