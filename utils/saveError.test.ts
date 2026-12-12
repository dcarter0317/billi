import { describe, it, expect } from 'vitest';
import {
    describeSaveFailure,
    CONNECTION_FAILED_ADD,
    CONNECTION_FAILED_SAVE,
    SESSION_FAILED_MESSAGE,
    REJECTED_ADD,
    REJECTED_SAVE,
} from './saveError';

describe('describeSaveFailure', () => {
    it('blames the connection for a failed fetch', () => {
        expect(describeSaveFailure(new TypeError('Failed to fetch'), false)).toBe(CONNECTION_FAILED_ADD);
        expect(describeSaveFailure(new TypeError('Network request failed'), true)).toBe(CONNECTION_FAILED_SAVE);
    });

    it('asks to sign in again for an expired session or a signed out user', () => {
        expect(describeSaveFailure(new Error('Not signed in.'), false)).toBe(SESSION_FAILED_MESSAGE);
        expect(describeSaveFailure({ code: 'PGRST301', message: 'JWT expired' }, true)).toBe(SESSION_FAILED_MESSAGE);
        expect(describeSaveFailure({ status: 401, message: 'x' }, false)).toBe(SESSION_FAILED_MESSAGE);
        expect(describeSaveFailure({ code: '42501', message: 'new row violates row-level security policy' }, false)).toBe(SESSION_FAILED_MESSAGE);
    });

    it('says the server refused the row for a constraint or bad data error', () => {
        expect(describeSaveFailure({ code: '23514', message: 'check constraint' }, false)).toBe(REJECTED_ADD);
        expect(describeSaveFailure({ code: '22003', message: 'numeric field overflow' }, true)).toBe(REJECTED_SAVE);
    });

    it('does not mention the connection for an unknown error', () => {
        for (const isEdit of [false, true]) {
            const message = describeSaveFailure(new Error('Bill was not returned after insert.'), isEdit);
            expect(message).not.toMatch(/connection/i);
        }
        expect(describeSaveFailure(undefined, false)).not.toMatch(/connection/i);
        expect(describeSaveFailure('boom', true)).not.toMatch(/connection/i);
    });
});
