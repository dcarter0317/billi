/** Picks the snackbar message for a failed bill save, so only a network problem says to check the connection. */

export const CONNECTION_FAILED_ADD = "Couldn't add your bill. Check your connection and try again. Your details are still here.";
export const CONNECTION_FAILED_SAVE = "Couldn't save your changes. Check your connection and try again.";
export const SESSION_FAILED_MESSAGE = 'Your session has expired. Sign in again, then try saving. Your details are still here.';
export const REJECTED_ADD = "The server didn't accept this bill. Check the details and try again. If it keeps happening, contact support.";
export const REJECTED_SAVE = "The server didn't accept these changes. Check the details and try again. If it keeps happening, contact support.";

type ErrorLike = { message?: unknown; code?: unknown; status?: unknown };

const NETWORK_PATTERN = /network|fetch|timed? ?out|offline|connection|ECONN|ENOTFOUND/i;
const SESSION_PATTERN = /not signed in|jwt|token|unauthori[sz]ed|row-level security/i;

/** Postgres class 23 (constraint), 22 (bad data) and 42501 (RLS) mean the server refused the row. */
const isServerRejection = (code: string) => /^(22|23)/.test(code) || code === '42501';

export function describeSaveFailure(error: unknown, isEdit: boolean): string {
    const e: ErrorLike = typeof error === 'object' && error !== null ? error : {};
    const message = typeof e.message === 'string' ? e.message : '';
    const code = typeof e.code === 'string' ? e.code : '';
    const status = typeof e.status === 'number' ? e.status : 0;

    if (status === 401 || status === 403 || code === 'PGRST301' || code === '42501' || SESSION_PATTERN.test(message)) {
        return SESSION_FAILED_MESSAGE;
    }
    // fetch rejects with a TypeError when the request never reached the server
    if (error instanceof TypeError || NETWORK_PATTERN.test(message)) {
        return isEdit ? CONNECTION_FAILED_SAVE : CONNECTION_FAILED_ADD;
    }
    if (isServerRejection(code) || (status >= 400 && status < 500)) {
        return isEdit ? REJECTED_SAVE : REJECTED_ADD;
    }
    // Unknown cause (a 5xx, or something unexpected): a retry may help, but do not blame the connection
    return isEdit ? "Couldn't save your changes. Try again in a moment." : "Couldn't add your bill. Try again in a moment. Your details are still here.";
}
