import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

/**
 * "Now", refreshed when the device's local day changes (at local midnight, or when the app comes back to
 * the foreground after midnight). Pass it to anything that depends on today, such as the bill status, and
 * list it in the memo inputs, so the result is worked out again instead of staying stale.
 */
export function useLocalDay(): Date {
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout>;
        // Only replace the value when the day really changed, so a resume on the same day re-renders nothing
        const refresh = () => setNow(prev => {
            const next = new Date();
            return dayKey(prev) === dayKey(next) ? prev : next;
        });
        const schedule = () => {
            const current = new Date();
            const nextMidnight = new Date(current);
            nextMidnight.setHours(24, 0, 0, 100);
            timer = setTimeout(() => {
                refresh();
                schedule();
            }, nextMidnight.getTime() - current.getTime());
        };
        schedule();

        const subscription = AppState.addEventListener('change', (state) => {
            if (state !== 'active') return;
            refresh();
            clearTimeout(timer);
            schedule();
        });

        return () => {
            clearTimeout(timer);
            subscription.remove();
        };
    }, []);

    return now;
}
