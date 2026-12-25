/**
 * ios-store-review (Apple 5.1.1(v)): deleting an account that signs in with Apple also ends MettleUp's link at Apple.
 *
 * Apple gives a one-time code only on its own sheet, so the member confirms there (iPhone). The code goes to our panel
 * server with her sign-in; the server deletes the account FIRST and then tells Apple (deploy/panel/appleRevoke.js).
 * Nothing of Apple's is stored, on the phone or on the server.
 *
 * Nothing here throws, and no log line holds the code or the sign-in token.
 */
import { onIphone } from '@/lib/onIphone';

import { getStoredAccount } from './accountMeta';
import { APPLE_CANCEL_CODE } from './appleSignIn';

const ACCOUNT_API = 'https://app.mettleup.fit/api/account';
/** How long the read of the account's sign-in ways may take. */
export const APPLE_READ_MS = 8_000;
/** Longer than all steps of the server together (36 s), so the server's own answer always comes first. */
export const DELETE_MS = 45_000;
/** Under 18: the delete itself goes on without this answer. */
export const REVOKE_MS = 15_000;

/**
 * Does this account sign in with Apple? The server's list of its sign-in ways decides; when that cannot be read in
 * time, only the way that this phone stored for it. Never the Apple ID kept on the phone: older versions kept it also
 * after a refused sign-in, so it can belong to another person.
 */
export async function isAppleAccount(limitMs: number = APPLE_READ_MS): Promise<boolean> {
  const read = async (): Promise<boolean | null> => {
    const { getSupabase } = await import('./client');
    const { data, error } = await getSupabase().auth.getUser();
    const ways = data.user?.identities;
    return error || !ways ? null : ways.some((i) => i.provider === 'apple');
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((done) => {
    timer = setTimeout(() => done(null), limitMs);
  });
  try {
    const known = await Promise.race([read(), late]);
    if (known !== null) return known;
    console.warn('[account] the sign-in ways of the account could not be read; the way kept on this phone decides');
  } catch (e) {
    console.warn('[account] the sign-in ways of the account could not be read', e);
  } finally {
    clearTimeout(timer);
  }
  return (await getStoredAccount())?.way === 'apple';
}

/** Apple's sheet (iPhone): the one-time code, 'closed' when she closed it, 'error' for everything else. */
export async function appleCode(): Promise<{ code: string } | 'closed' | 'error'> {
  if (!onIphone()) return 'error';
  try {
    const Apple = await import('expo-apple-authentication');
    const cred = await Apple.signInAsync({ requestedScopes: [] });
    if (cred.authorizationCode) return { code: cred.authorizationCode };
    console.warn('[account] Apple gave no one-time code');
    return 'error';
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    if (code === APPLE_CANCEL_CODE) return 'closed';
    console.warn('[account] Apple’s screen failed', String(code ?? ''));
    return 'error';
  }
}

interface Answer {
  status: number;
  /** The answer as an object; empty when it is no JSON object. */
  body: { ok?: unknown; error?: unknown; failure?: unknown; account?: unknown; revoked?: unknown };
}

/** One POST with her sign-in. Null = no answer in time. The limit also covers the reading of the body. */
async function send(route: string, code: string, token: string, limitMs: number): Promise<Answer | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), limitMs);
  try {
    const res = await fetch(`${ACCOUNT_API}/${route}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ code }),
      signal: ctrl.signal,
    });
    const text = await res.text();
    let body: unknown = null;
    try {
      body = JSON.parse(text);
    } catch {
      console.warn(`[account] ${route}: the answer ${res.status} is no JSON`);
    }
    return { status: res.status, body: body && typeof body === 'object' ? (body as Answer['body']) : {} };
  } catch (e) {
    // Never the error's own words: they can hold the request.
    console.warn(`[account] ${route}: no answer (${e instanceof Error ? e.name : 'unknown'})`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export type WorkerDelete =
  | { kind: 'done'; what: 'deleted' | 'kept'; revoked: boolean }
  /** The server cannot do it (no Apple key yet, or an older panel): nothing was deleted, use the direct delete. */
  | { kind: 'off' }
  | { kind: 'failed'; failure: 'signed-out' | 'offline' }
  /** The account may be deleted or not: ask the server about the account. */
  | { kind: 'unknown' };

/** Delete the account and then end the link at Apple, on our server. */
export async function workerDelete(code: string, token: string, limitMs: number = DELETE_MS): Promise<WorkerDelete> {
  const r = await send('delete-apple', code, token, limitMs);
  if (!r) return { kind: 'unknown' };
  const { status, body } = r;
  if (status === 404 || (status === 503 && body.error === 'OFF')) return { kind: 'off' };
  if (status === 200 && body.ok === true && (body.account === 'deleted' || body.account === 'kept')) {
    return { kind: 'done', what: body.account, revoked: body.revoked === true };
  }
  if (body.failure === 'sign-in') return { kind: 'failed', failure: 'signed-out' };
  if (body.failure === 'server') return { kind: 'failed', failure: 'offline' };
  return { kind: 'unknown' };
}

/** Under 18: only end the link at Apple. True = Apple confirmed it. */
export async function workerRevoke(code: string, token: string, limitMs: number = REVOKE_MS): Promise<boolean> {
  const r = await send('apple-revoke', code, token, limitMs);
  return r?.status === 200 && r.body.ok === true && r.body.revoked === true;
}
