import { useEffect, useRef, useState } from 'react';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useBills } from '../context/BillContext';
import { useUser } from '../context/UserContext';
import { usePreferences } from '../context/UserPreferencesContext';
import { decideMarkPaid, MARK_PAID_ACTION, MARK_PAID_MISSING_MESSAGE, markPaidMessage, type ReminderData } from '../utils/reminders';

/**
 * Handles a tap on a bill reminder, or its "Mark paid" button (spec 0012, AC-6 to AC-9).
 * A tap opens that bill's edit screen. "Mark paid" checks the bill first with `decideMarkPaid` and only
 * then pays, through the same `toggleBillStatus` the Bills screen uses. Either way the response is handled once.
 * It waits until the bills have loaded and the user is past the lock and the welcome screen, because
 * until then no navigator exists to receive it. Returns the message to show, and a way to dismiss it.
 * (A web build uses `useReminderResponse.web.ts`, which does nothing.)
 */
export function useReminderResponse() {
    const response = Notifications.useLastNotificationResponse();
    const router = useRouter();
    const { bills, hasLoaded, toggleBillStatus } = useBills();
    const { isAuthenticated } = usePreferences();
    const { user, isSignedIn } = useUser();
    const [message, setMessage] = useState<string | null>(null);
    const handled = useRef<typeof response>(null);

    // A missing `user` must not count as ready: the welcome screen shows for the placeholder name
    const ready = !!isSignedIn && isAuthenticated && hasLoaded && !!user && user.name !== 'User';

    useEffect(() => {
        if (!response || !ready || handled.current === response) return;

        const action = response.actionIdentifier;
        const data = response.notification.request.content.data as Partial<ReminderData> | undefined;
        const isTap = action === Notifications.DEFAULT_ACTION_IDENTIFIER;
        // A dismiss, or a notification that is not a bill reminder: nothing to do, and nothing to keep
        if (!(isTap || action === MARK_PAID_ACTION) || !data?.billId || !data.dueDate) {
            handled.current = response;
            void Notifications.clearLastNotificationResponseAsync();
            return;
        }

        handled.current = response;
        const { billId, dueDate } = data;
        const bill = bills.find(b => b.id === billId);

        const goToMissingBill = () => {
            router.navigate('/(tabs)/bills');
            setMessage(MARK_PAID_MISSING_MESSAGE);
        };

        const run = async () => {
            if (isTap) {
                if (!bill) return goToMissingBill();
                router.push({ pathname: '/add-bill', params: { id: bill.id, isEdit: 'true' } });
                return;
            }
            // The bill is looked up before the pay flow, because the pay flow returns quietly when it is missing
            const outcome = decideMarkPaid(bill, dueDate);
            if (!bill || outcome === 'missing') return goToMissingBill();
            if (outcome === 'already-paid') return setMessage(markPaidMessage.alreadyPaid(bill.title));
            if (outcome === 'stale') return setMessage(markPaidMessage.stale(bill.title));
            if (outcome === 'earlier-unpaid') return setMessage(markPaidMessage.earlierUnpaid(bill.title));
            try {
                await toggleBillStatus(bill.id, dueDate);
                setMessage(markPaidMessage.done(bill.title));
            } catch (error) {
                console.error('Could not mark the bill paid from its reminder:', error);
                setMessage(markPaidMessage.failed(bill.title));
            }
        };

        // Cleared after handling, success or failure, so the next launch does not repeat it
        run().finally(() => {
            void Notifications.clearLastNotificationResponseAsync();
        });
    }, [response, ready, bills, router, toggleBillStatus]);

    return { message, dismiss: () => setMessage(null) };
}
