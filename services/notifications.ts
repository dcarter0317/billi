import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { Bill } from '../context/BillContext';
import { buildReminders, MARK_PAID_ACTION, REMINDER_CATEGORY } from '../utils/reminders';

const CHANNEL_ID = 'bill-reminders';

const supported = Platform.OS !== 'web';

if (supported) {
    Notifications.setNotificationHandler({
        handleNotification: async () => ({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: false,
            shouldSetBadge: false,
        }),
    });
}

/** Asks for notification permission if needed. Returns true when reminders can be shown. */
export async function ensureNotificationPermission(): Promise<boolean> {
    if (!supported) return false;
    if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
            name: 'Bill reminders',
            importance: Notifications.AndroidImportance.DEFAULT,
        });
    }
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
}

export async function cancelBillReminders(): Promise<void> {
    if (!supported) return;
    await Notifications.cancelAllScheduledNotificationsAsync();
}

let categoryRegistered: Promise<void> | null = null;

/** Registers the "Mark paid" button on bill reminders (spec 0012). Runs once; a failure is logged and retried next time. */
export function registerReminderActions(): Promise<void> {
    if (!supported) return Promise.resolve();
    if (!categoryRegistered) {
        categoryRegistered = Notifications.setNotificationCategoryAsync(REMINDER_CATEGORY, [
            { identifier: MARK_PAID_ACTION, buttonTitle: 'Mark paid', options: { opensAppToForeground: true } },
        ]).then(() => undefined).catch(error => {
            console.error('Failed to register the reminder actions:', error);
            categoryRegistered = null;
        });
    }
    return categoryRegistered;
}

/** Replaces all scheduled reminders with a fresh set built from the current bills. */
export async function scheduleBillReminders(bills: Bill[], reminderDays: number, currencySymbol: string): Promise<void> {
    if (!supported) return;
    await registerReminderActions();
    await Notifications.cancelAllScheduledNotificationsAsync();
    for (const r of buildReminders(bills, reminderDays, currencySymbol)) {
        await Notifications.scheduleNotificationAsync({
            content: { title: r.title, body: r.body, data: { ...r.data }, categoryIdentifier: REMINDER_CATEGORY },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL_ID },
        });
    }
}
