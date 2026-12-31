/**
 * R-1142: a line that is silent never keeps a member waiting. The real server library runs here, with a sign-in that ended
 * an hour ago (each call then waits for its renewal first). Only the internet (fetch), the clock and the kept sign-in are
 * stand-ins. Made-up tokens and people.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp } from '../helpers/realDb';

vi.setConfig({ testTimeout: 60_000 });

const kept = vi.hoisted(() => new Map<string, string>());

// AsyncStorage, the legacy file system and react-native are one stub module (vitest.config.ts): all shapes here.
vi.mock('@react-native-async-storage/async-storage', () => ({
  Platform: { OS: 'test', select: (o: Record<string, unknown>) => o.default },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  getInfoAsync: async () => ({ exists: false, size: 0 }),
  deleteAsync: async () => undefined,
  readDirectoryAsync: async () => [],
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined, getAllKeys: async () => [], multiRemove: async () => undefined },
}));
vi.mock('react-native-url-polyfill/auto', () => ({}));
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { supabaseUrl: 'https://test.supabase.co', supabasePublishableKey: 'app-key', googleWebClientId: '123.apps.googleusercontent.com' } } },
}));
vi.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: () => undefined,
    hasPlayServices: async () => true,
    signIn: async () => ({ type: 'success', data: { idToken: 'google-token', user: { email: 'member@example.com', name: 'Asha' } } }),
    signOut: async () => undefined,
  },
  isErrorWithCode: () => false,
  statusCodes: {},
}));
// The key store itself has its own test (signOutEndsHere.test.ts).
vi.mock('@/cloud/sessionStore', () => {
  const storage = {
    getItem: async (k: string) => kept.get(k) ?? null,
    setItem: async (k: string, v: string) => void kept.set(k, v),
    removeItem: async (k: string) => void kept.delete(k),
    takeSession: async (k: string) => {
      const was = kept.get(k) ?? null;
      kept.delete(k);
      return was;
    },
  };
  return { sessionStorage: storage, closableStorage: () => ({ storage, close: () => undefined }) };
});

const USER = '11111111-1111-4111-8111-111111111111';
const session = (n: number, endsInS: number) => ({
  access_token: `access-${n}`,
  refresh_token: `refresh-${n}`,
  token_type: 'bearer',
  expires_in: endsInS,
  expires_at: Math.floor(Date.now() / 1000) + endsInS,
  user: { id: USER, aud: 'authenticated', email: 'member@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
});
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const CHECKED_IN = { ok: true, alreadyIn: false, gymName: 'QA Gym', memberName: 'Asha', day: '2026-12-24', checkedInAt: 1_798_000_000_000, planOk: true };

type Line = 'silent' | 'good' | 'none' | 'half answer' | 'slow' | 'sign-in fault';
let line: Line;
/** The server refuses the renewal (the sign-in was ended). */
let refuseRenewal: boolean;
let sent: { url: string; auth: string; at: number }[] = [];
const asked = (part: string) => sent.filter((s) => s.url.includes(part));
const RENEWAL = 'grant_type=refresh_token';

function answerTo(url: string, auth: string): Response {
  if (url.includes(RENEWAL)) return refuseRenewal ? json({ error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }, 400) : json(session(2, 3600));
  if (url.includes('/rpc/member_check_in')) return json(CHECKED_IN);
  if (url.includes('/rpc/member_copy_') && !auth.includes('access-')) return json({ code: '42501', message: 'SIGN_IN' }, 401);
  return json({});
}

async function fakeFetch(input: unknown, init?: RequestInit): Promise<Response> {
  const url = String(input);
  const auth = new Headers(init?.headers).get('authorization') ?? '';
  sent.push({ url, auth, at: Date.now() });
  if (line === 'none') throw new TypeError('Network request failed');
  if (line === 'half answer') return new Response(new ReadableStream({ start: () => undefined }), { status: 200, headers: { 'content-type': 'application/json' } });
  // Expo's fetch says this when a call is stopped; its name is not AbortError.
  if (line === 'silent') return new Promise<Response>((_done, fail) => init?.signal?.addEventListener('abort', () => fail(new Error('Fetch request has been canceled'))));
  if (line === 'sign-in fault' && url.includes(RENEWAL)) return json({ msg: 'Service Unavailable' }, 503);
  if (line === 'slow') await new Promise<void>((done) => setTimeout(done, 12_000));
  return answerTo(url, auth);
}

const turn = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await new Promise<void>((done) => setImmediate(done));
  // TF-527: a part of the app that is still loading loads on the real clock; the made-up clock waits for it.
  await vi.dynamicImportSettled();
};
/** Lets the made-up clock run until `job` ends; `ms` = how long that took on this clock. */
async function ends<T>(job: Promise<T>, most = 120_000): Promise<{ answer: T | 'still waiting'; ms: number }> {
  const from = Date.now();
  const end: { done: boolean; answer?: T; error?: unknown } = { done: false };
  void job.then(
    (answer) => Object.assign(end, { done: true, answer }),
    (error: unknown) => Object.assign(end, { done: true, error }),
  );
  for (;;) {
    await turn();
    if (end.error !== undefined) throw end.error;
    if (end.done) return { answer: end.answer as T, ms: Date.now() - from };
    if (Date.now() - from >= most) return { answer: 'still waiting', ms: most };
    await vi.advanceTimersByTimeAsync(250);
  }
}
/** The clock goes on to `ms` after `from`. */
const clockTo = async (from: number, ms: number): Promise<void> => {
  while (Date.now() < from + ms) {
    await turn();
    await vi.advanceTimersByTimeAsync(Math.min(250, from + ms - Date.now()));
  }
  await turn();
};
const startClock = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });

const oldSignIn = () => kept.set('sb-test-auth-token', JSON.stringify(session(1, -3600)));
const gym = () => import('@/shop/gymApi');

beforeEach(() => {
  vi.resetModules();
  kept.clear();
  sent = [];
  line = 'silent';
  refuseRenewal = false;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined); // the library prints a failed call itself
  vi.stubGlobal('fetch', fakeFetch);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('no internet and a sign-in that ended', () => {
  it('the renewal is tried for a long time first; the check-in then still says "offline", not "stopped"', async () => {
    oldSignIn();
    line = 'none';
    const { apiCheckIn } = await gym();
    startClock();
    const end = await ends(apiCheckIn('key', 'RAMS01', null));
    expect(end.answer).toMatchObject({ ok: false, error: { kind: 'offline' }, unreached: true });
    // So a long wait is no proof of a phone with internet (gymActions.ts whyCheckInFailed).
    expect(end.ms).toBeGreaterThan(5000);
    expect(end.ms).toBeLessThanOrEqual(30_250);
    expect(asked('member_check_in').length).toBeLessThanOrEqual(1);
  });
});

describe('a silent line and a sign-in that ended', () => {
  it('the check-in ends with "the gym did not answer" in 30 seconds, and never leaves the phone later', async () => {
    oldSignIn();
    const { apiCheckIn } = await gym();
    startClock();
    const from = Date.now();
    const end = await ends(apiCheckIn('key', 'RAMS01', null));
    expect(end.answer).toEqual({ ok: false, error: { kind: 'timeout' } });
    expect(end.ms).toBeLessThanOrEqual(30_250);
    line = 'good';
    await clockTo(from, 150_000);
    expect(asked('member_check_in')).toEqual([]);
  });

  it('the line is back: one tap checks in at once; the renewal comes after its minute, one time', async () => {
    oldSignIn();
    const { apiCheckIn } = await gym();
    startClock();
    const from = Date.now();
    await ends(apiCheckIn('key', 'RAMS01', null));
    await clockTo(from, 31_000);
    line = 'good';
    sent = [];
    const again = await ends(apiCheckIn('key', 'RAMS01', null));
    expect(again.answer).toMatchObject({ ok: true, data: { ok: true, gymName: 'QA Gym' } });
    expect(again.ms).toBeLessThanOrEqual(250);
    expect(asked('member_check_in')).toHaveLength(1);
    expect(asked(RENEWAL)).toHaveLength(0);
    await clockTo(from, 92_000);
    expect((await ends(apiCheckIn('key', 'RAMS01', null))).answer).toMatchObject({ ok: true });
    expect(asked(RENEWAL)).toHaveLength(1);
    expect(asked('member_check_in')[1].auth).toBe('Bearer access-2');
  });

  it('in the minute after it, a join and "which gyms added me" are not sent; then the join goes once, with the sign-in', async () => {
    oldSignIn();
    const { apiCheckIn, apiJoin, apiPhoneAccountGyms } = await gym();
    startClock();
    const from = Date.now();
    await ends(apiCheckIn('key', 'RAMS01', null));
    await clockTo(from, 31_000);
    line = 'good';
    sent = [];
    expect((await ends(apiJoin('RAMS01', 'Asha', 'join-1'))).answer).toEqual({ ok: false, error: { kind: 'timeout' } });
    expect((await ends(apiPhoneAccountGyms('Asha', 8000))).answer).toEqual({ ok: false, problem: 'OFFLINE' });
    expect(asked('/rpc/')).toEqual([]);
    await clockTo(from, 92_000);
    await ends(apiJoin('RAMS01', 'Asha', 'join-1'));
    expect(asked('member_join').map((s) => s.auth)).toEqual(['Bearer access-2']);
  });

  it('in that minute the link by her account is not sent, so an owed link is tried again (R-1140); then it goes with the sign-in', async () => {
    oldSignIn();
    const { apiCheckIn, apiPhoneAccountClaim } = await gym();
    const { tryLink } = await import('@/shop/gymLinkOwed');
    startClock();
    const from = Date.now();
    await ends(apiCheckIn('key', 'RAMS01', null));
    await clockTo(from, 31_000);
    line = 'good';
    sent = [];
    expect((await ends(tryLink('key', () => apiPhoneAccountClaim('key'), false))).answer).toBe('again');
    expect(asked('phone_account_claim')).toEqual([]);
    await clockTo(from, 92_000);
    await ends(apiPhoneAccountClaim('key'));
    expect(asked('phone_account_claim').map((s) => s.auth)).toEqual(['Bearer access-2']);
  });

  it('the membership read ends in 15 seconds', async () => {
    oldSignIn();
    const { apiMembership } = await gym();
    startClock();
    const end = await ends(apiMembership('key'));
    expect(end.answer).toEqual({ ok: false, error: { kind: 'timeout' } });
    expect(end.ms).toBeLessThanOrEqual(15_250);
  });
});

describe('nobody is signed in', () => {
  it('a silent line: the check-in ends with the same words, not with "offline"', async () => {
    const { apiCheckIn } = await gym();
    startClock();
    const end = await ends(apiCheckIn('key', 'RAMS01', null));
    expect(end.answer).toEqual({ ok: false, error: { kind: 'timeout' } });
    expect(end.ms).toBeLessThanOrEqual(30_250);
  });

  it('the answer stops half-way: the same', async () => {
    line = 'half answer';
    const { apiCheckIn } = await gym();
    startClock();
    expect((await ends(apiCheckIn('key', 'RAMS01', null))).answer).toEqual({ ok: false, error: { kind: 'timeout' } });
  });

  it('no internet at all: "offline", at once', async () => {
    line = 'none';
    const { apiCheckIn } = await gym();
    startClock();
    const end = await ends(apiCheckIn('key', 'RAMS01', null));
    expect(end.answer).toMatchObject({ ok: false, error: { kind: 'offline' } });
    expect(end.ms).toBeLessThanOrEqual(250);
  });

  it('a slow line that still moves: the answer after 12 seconds counts', async () => {
    line = 'slow';
    const { apiCheckIn } = await gym();
    startClock();
    const end = await ends(apiCheckIn('key', 'RAMS01', null));
    expect(end.answer).toMatchObject({ ok: true });
    expect(end.ms).toBeGreaterThanOrEqual(12_000);
  });

  it('a join goes out as before', async () => {
    line = 'good';
    const { apiJoin } = await gym();
    startClock();
    await ends(apiJoin('RAMS01', 'Asha', 'join-1'));
    expect(asked('member_join')).toHaveLength(1);
    expect(asked('member_join')[0].auth).not.toContain('access-');
  });
});

describe('calls that bring no limit of their own', () => {
  it('one try of the renewal gets 15 seconds', async () => {
    oldSignIn();
    const { getSupabase } = await import('@/cloud/client');
    startClock();
    const end = await ends(getSupabase().auth.getSession());
    expect(end.answer).toMatchObject({ data: { session: null } });
    const tries = asked(RENEWAL).map((s) => s.at);
    expect(tries).toHaveLength(2);
    expect(tries[1] - tries[0]).toBeGreaterThanOrEqual(15_000);
    expect(tries[1] - tries[0]).toBeLessThanOrEqual(16_000);
  });

  it('any other gets 30 seconds, also with the new client after a sign-out', async () => {
    const { dropSupabase, getSupabase } = await import('@/cloud/client');
    startClock();
    for (let i = 0; i < 2; i++) {
      const end = await ends(getSupabase().functions.invoke('phone-account', { body: { proof: 'p' } }));
      expect(end.answer).toMatchObject({ data: null });
      expect(end.ms).toBeGreaterThanOrEqual(30_000);
      expect(end.ms).toBeLessThanOrEqual(30_250);
      dropSupabase();
    }
  });
});

describe('sign-in on a silent line', () => {
  for (const [name, opts, address] of [
    ['Google', { way: 'google' as const }, 'grant_type=id_token'],
    ['the phone number', { phone: { proof: 'p'.repeat(32), firstName: 'Asha', mobile10: '9876500101' } }, '/functions/v1/phone-account'],
  ] as const) {
    it(`${name}: it ends with words, and a second try starts`, async () => {
      await bootRealApp();
      await import('@/cloud/account');
      await import('@/cloud/phoneAccount');
      const { useAccount } = await import('@/store/accountStore');
      startClock();
      for (const tries of [1, 2]) {
        const end = await ends(useAccount.getState().signIn(opts));
        expect(end.answer).toMatchObject({ kind: 'error' });
        expect(useAccount.getState().busy).toBe(false);
        expect(asked(address)).toHaveLength(tries);
      }
    });
  }
});

describe('the cloud copy after a renewal that got no answer', () => {
  const MEMBER: OnboardingInput = {
    name: 'Asha', phoneE164: '+919876500101', goal: 'muscle', experience: 'beginner', age: 30, heightCm: 170, gymName: '', bodyWeightKg: 60,
    targets: { calorieTarget: 2000, proteinTargetG: 100, carbsTargetG: 250, fatTargetG: 60 },
  };

  it('"no internet", never "sign in again"; nothing is sent', async () => {
    await bootRealApp();
    await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
    const { NEEDS_SIGN_IN_KEY, setStoredAccount } = await import('@/cloud/accountMeta');
    await setStoredAccount({ userId: USER, email: 'member@example.com', name: 'Asha', since: 1 });
    const { drainCopy, scanCopy } = await import('@/cloud/copySync');
    await scanCopy();
    const { apiCopyGet, apiCopyPut } = await import('@/cloud/copyApi');
    const { getMeta } = await import('@/db');
    oldSignIn();
    startClock();
    const from = Date.now();
    const first = await ends(apiCopyPut([], USER));
    expect(first.answer).toEqual({ ok: false, failure: 'offline' });
    expect(first.ms).toBeLessThanOrEqual(30_250);
    await clockTo(from, 31_000);
    line = 'good';
    sent = [];
    expect((await ends(apiCopyPut([], USER))).answer).toEqual({ ok: false, failure: 'offline' });
    expect((await ends(apiCopyGet('', '', 10))).answer).toEqual({ ok: false, failure: 'offline' });
    // The app's own copy run, with its waiting lines.
    expect((await ends(drainCopy())).answer).toMatchObject({ sent: 0, failure: 'offline' });
    expect(asked('member_copy_')).toEqual([]);
    expect(await getMeta(NEEDS_SIGN_IN_KEY)).not.toBe('1');
  });

  // R-1302: the library tries the renewal again for longer than a read of the copy waits.
  it('our server answers each renewal with an error: a fault of our server, also when the read stops first; a silent line after it is "no internet" again', async () => {
    oldSignIn();
    line = 'sign-in fault';
    const { apiCopyGet } = await import('@/cloud/copyApi');
    startClock();
    const from = Date.now();
    const first = await ends(apiCopyGet('', '', 10));
    expect(first.answer).toEqual({ ok: false, failure: 'server' });
    expect(first.ms).toBeLessThanOrEqual(20_250);
    expect(asked(RENEWAL).length).toBeGreaterThan(1);
    expect(asked('member_copy_')).toEqual([]);
    // The library keeps the answer of its newest try for a minute, so the line changes before that try.
    line = 'silent';
    await clockTo(from, 120_000);
    expect((await ends(apiCopyGet('', '', 10))).answer).toEqual({ ok: false, failure: 'offline' });
  });

  it('negative: the server refuses the renewal: "signed out", as before', async () => {
    oldSignIn();
    line = 'good';
    refuseRenewal = true;
    const { apiCopyGet, apiCopyPut } = await import('@/cloud/copyApi');
    startClock();
    expect((await ends(apiCopyPut([], USER))).answer).toMatchObject({ ok: false, failure: 'signed-out' });
    expect((await ends(apiCopyGet('', '', 10))).answer).toMatchObject({ ok: false, failure: 'signed-out' });
  });
});
