/** Web has no local reminders (spec 0012, AC-4), so there is no tap or "Mark paid" response to handle. */
export function useReminderResponse() {
    return { message: null as string | null, dismiss: () => {} };
}
