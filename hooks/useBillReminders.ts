import { useEffect } from 'react';
import { useLocalDay } from './useLocalDay';
import { useBills } from '../context/BillContext';
import { usePreferences } from '../context/UserPreferencesContext';
import { getCurrencySymbol } from '../utils/currency';
import { cancelBillReminders, ensureNotificationPermission, scheduleBillReminders } from '../services/notifications';

/**
 * Keeps scheduled bill reminders in step with the bills and the notification settings (spec 0012).
 * It rebuilds when the local day changes, so the 60 reminder window moves forward, and it does not
 * schedule until the bills have loaded, so a failed first load cannot cancel every reminder.
 * Cancelling (Notifications off or permission denied) never waits for the load.
 */
export function useBillReminders() {
    const { bills, hasLoaded } = useBills();
    const today = useLocalDay();
    const day = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`;
    const { preferences } = usePreferences();
    const { notificationsEnabled, upcomingReminderDays, currency } = preferences;

    useEffect(() => {
        // Wait briefly so a burst of bill updates schedules once
        const timer = setTimeout(async () => {
            try {
                if (notificationsEnabled && await ensureNotificationPermission()) {
                    if (!hasLoaded) return;
                    await scheduleBillReminders(bills, upcomingReminderDays, getCurrencySymbol(currency));
                } else {
                    await cancelBillReminders();
                }
            } catch (error) {
                console.error('Failed to schedule bill reminders:', error);
            }
        }, 1000);
        return () => clearTimeout(timer);
    }, [bills, hasLoaded, day, notificationsEnabled, upcomingReminderDays, currency]);
}
