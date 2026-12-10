/**
 * R-942 G5 code review (10 Dec 2026): opening the app with no internet more than an hour after the last use must not
 * say "MettleUp lost your sign-in". getSession() then answers no session with a retryable network error while the
 * sign-in stays stored. Before the fix the start check read that as signed out (hasLiveSignIn = false) and showed the
 * Home card; signInStateOf now says 'unknown' and the next copy decides.
 */
import { AuthApiError, AuthRetryableFetchError, isAuthRetryableFetchError } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

import { signInStateOf } from '@/cloud/signInState';

describe('the app-start sign-in check (R-942)', () => {
  it('a session is live', () => {
    expect(signInStateOf({ session: { access_token: 'x' }, error: null }, isAuthRetryableFetchError)).toBe('live');
  });

  it('no internet to renew the sign-in: unknown, never "sign in again"', () => {
    const offline = new AuthRetryableFetchError('Failed to fetch', 0);
    expect(signInStateOf({ session: null, error: offline }, isAuthRetryableFetchError)).toBe('unknown');
  });

  it('nothing stored, or the server ended the sign-in: none ("Sign in again")', () => {
    expect(signInStateOf({ session: null, error: null }, isAuthRetryableFetchError)).toBe('none');
    const refused = new AuthApiError('Invalid Refresh Token: Refresh Token Not Found', 400, 'refresh_token_not_found');
    expect(signInStateOf({ session: null, error: refused }, isAuthRetryableFetchError)).toBe('none');
  });
});
