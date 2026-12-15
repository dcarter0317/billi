import { Stack } from "expo-router";
import { View, StatusBar } from 'react-native';
import { PaperProvider, Portal, Snackbar, Text } from "react-native-paper";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { BillProvider } from '../context/BillContext';
import { UserProvider, useUser } from '../context/UserContext';

import { BilliDarkTheme, BilliLightTheme } from "../constants/theme";
import { UserPreferencesProvider, usePreferences } from "../context/UserPreferencesContext";
import SecurityLock from "../components/SecurityLock";
import { ClerkProvider, SignedIn, SignedOut } from "@clerk/clerk-expo";
import { CLERK_PUBLISHABLE_KEY, tokenCache } from "../services/clerk";

import AuthScreen from "../components/AuthScreen";
import WelcomeScreen from "../components/WelcomeScreen";
import { useBillReminders } from "../hooks/useBillReminders";
import { useReminderResponse } from "../hooks/useReminderResponse";

// Keeps the tabs underneath any screen opened by a direct link or a page reload, so back has
// somewhere to go (for example from a cold loaded edit bill URL).
export const unstable_settings = {
    initialRouteName: '(tabs)',
};

function RootLayoutContent() {
    const { preferences, isAuthenticated } = usePreferences();
    const { isLoaded: userLoaded, user } = useUser();
    const theme = preferences.isDarkMode ? BilliDarkTheme : BilliLightTheme;
    useBillReminders();
    const reminderResponse = useReminderResponse();

    // userInterfaceStyle is automatic, so the status bar must follow the in-app theme, not the device
    const statusBar = <StatusBar barStyle={preferences.isDarkMode ? 'light-content' : 'dark-content'} />;

    if (!userLoaded) {
        return (
            <PaperProvider theme={theme}>
                {statusBar}
                <View style={{ flex: 1, backgroundColor: theme.colors.background, justifyContent: 'center', alignItems: 'center' }}>
                    <Text variant="titleLarge" style={{ opacity: 0.5 }}>Billi</Text>
                </View>
            </PaperProvider>
        );
    }

    return (
        <PaperProvider theme={theme}>
            {statusBar}
            <SignedIn>
                {!isAuthenticated ? (
                    <SecurityLock />
                ) : user?.name === 'User' ? (
                    <WelcomeScreen />
                ) : (
                    <Stack>
                        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                        <Stack.Screen
                            name="add-bill"
                            options={{
                                presentation: 'modal',
                                title: 'Add New Bill',
                                headerStyle: { backgroundColor: theme.colors.background },
                                headerTintColor: theme.colors.primary,
                                headerTitleStyle: { color: theme.colors.onSurface }
                            }}
                        />
                        <Stack.Screen
                            name="profile"
                            options={{
                                presentation: 'modal',
                                headerShown: false,
                            }}
                        />
                    </Stack>
                )}
            </SignedIn>
            <SignedOut>
                <AuthScreen />
            </SignedOut>
            <Portal>
                <Snackbar visible={!!reminderResponse.message} onDismiss={reminderResponse.dismiss} duration={8000}>
                    {reminderResponse.message ?? ''}
                </Snackbar>
            </Portal>
        </PaperProvider>
    );
}

export default function RootLayout() {
    return (
        <ClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY} tokenCache={tokenCache}>
            <SafeAreaProvider>
                <GestureHandlerRootView style={{ flex: 1 }}>
                    <UserProvider>
                        <UserPreferencesProvider>
                            <BillProvider>
                                <RootLayoutContent />
                            </BillProvider>
                        </UserPreferencesProvider>
                    </UserProvider>
                </GestureHandlerRootView>
            </SafeAreaProvider>
        </ClerkProvider>
    );
}
