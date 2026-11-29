import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

const dayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

/**
 * A value that changes when the device's local day changes (at local midnight, or when the app comes back
 * to the foreground after midnight). Put it in the inputs of anything that depends on "today", such as
 * the bill status, so it is worked out again instead of staying stale.
 */
export function useLocalDay(): string {
    const [day, setDay] = useState(dayKey);

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout>;
        const schedule = () => {
            const now = new Date();
            const next = new Date(now);
            next.setHours(24, 0, 0, 100);
            timer = setTimeout(() => {
                setDay(dayKey());
                schedule();
            }, next.getTime() - now.getTime());
        };
        schedule();

        const subscription = AppState.addEventListener('change', (state) => {
            if (state !== 'active') return;
            setDay(dayKey());
            clearTimeout(timer);
            schedule();
        });

        return () => {
            clearTimeout(timer);
            subscription.remove();
        };
    }, []);

    return day;
}
