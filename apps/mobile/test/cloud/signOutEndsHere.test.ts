/**
 * R-1132: a sign-out ends on this phone, with or without the internet, also when the app stops in the middle.
 * The real sign-in library, the app's own secure store and a real database run here; only the internet (fetch), the
 * phone's key store and Google's sheet are stand-ins. Every native package is one module in this lane, so one fake
 * carries them all.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bootRealApp, type RealDb } from '../helpers/realDb';

type Reply = () => Promise<Response>;
const h = vi.hoisted(() => ({
  /** The phone's key store; kept over a restart. */
  secure: new Map<string, string>(),
  plain: new Map<string, string>(),
  /** The app stops at this delete of the key store (1 = right after the first one is done). */
  stopAtDelete: 0,
  deletes: 0,
  /** The app stops at the erase's first step outside the database. */
  stopAtKeys: false,
  keysStep: 0,
  person: 'a',
}));
const never = (): Promise<never> => new Promise<never>(() => undefined);

const native = vi.hoisted(() => {
  const storage = {
    getItem: async (k: string) => h.plain.get(k) ?? null,
    setItem: async (k: string, v: string) => void h.plain.set(k, v),
    removeItem: async (k: string) => void h.plain.delete(k),
    getAllKeys: async () => [...h.plain.keys()],
    multiRemove: async (keys: readonly string[]) => keys.forEach((k) => h.plain.delete(k)),
  };
  return {
    __esModule: true,
    default: storage,
    ...storage,
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
    getItemAsync: async (k: string) => h.secure.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => void h.secure.set(k, v),
    deleteItemAsync: async (k: string) => {
      h.secure.delete(k);
      h.deletes += 1;
      if (h.stopAtDelete > 0 && h.deletes >= h.stopAtDelete) await new Promise(() => undefined);
    },
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android ?? o.default },
    unregisterForNotificationsAsync: async () => undefined,
    cancelAllScheduledNotificationsAsync: async () => undefined,
    dismissAllNotificationsAsync: async () => undefined,
    documentDirectory: null,
    cacheDirectory: null,
  };
});
vi.mock('react-native', () => native);
vi.mock('expo-secure-store', () => native);
vi.mock('@react-native-async-storage/async-storage', () => native);
vi.mock('expo-notifications', () => native);
vi.mock('expo-file-system/legacy', () => native);
vi.mock('react-native-url-polyfill/auto', () => ({}));
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { supabaseUrl: 'https://test.supabase.co', supabasePublishableKey: 'app-key', googleWebClientId: '123.apps.googleusercontent.com' } } },
}));
vi.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: () => undefined,
    hasPlayServices: async () => true,
    signIn: async () => ({ type: 'success', data: { idToken: `google-${h.person}`, user: { email: `${h.person}@example.com`, name: h.person } } }),
    signOut: async () => undefined,
  },
  isErrorWithCode: () => false,
  statusCodes: {},
}));
vi.mock('@/lib/keys', () => ({
  setOpenAiKey: async () => {
    h.keysStep += 1;
    if (h.stopAtKeys) await new Promise(() => undefined);
  },
  setAnthropicKey: async () => undefined,
  setGroqKey: async () => undefined,
}));
vi.mock('@/plan/planSync', () => ({ followPlanDayAfterSignIn: async () => undefined, followOwnedAfterAccountChange: async () => undefined }));

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ID = { a: '11111111-1111-4111-8111-111111111111', b: '22222222-2222-4222-8222-222222222222' } as Record<string, string>;
const session = (who: string, n = 1, seconds = 3600): Record<string, unknown> => ({
  access_token: `access-${who}-${n}`,
  refresh_token: `refresh-${who}-${n}`,
  token_type: 'bearer',
  expires_in: seconds,
  expires_at: Math.floor(Date.now() / 1000) + seconds,
  user: { id: ID[who], aud: 'authenticated', email: `${who}@example.com`, app_metadata: {}, user_metadata: {}, created_at: new Date(0).toISOString() },
});

let sent: { url: string; auth: string }[] = [];
let logout: Reply;
let renewal: Reply;
/** How long the key of a sign-in lasts (s). Under 90 s the library renews it at the next read. */
let lasts = 3600;
let db: RealDb;

const account = () => import('@/cloud/account');
const signInAs = async (who: string): Promise<void> => {
  h.person = who;
  expect((await (await account()).signInWithGoogle())?.userId).toBe(ID[who]);
};
const storedAccount = async (): Promise<string | null> => (await (await import('@/cloud/accountMeta')).getStoredAccount())?.userId ?? null;
const keysHere = (): string[] => [...h.secure.keys()].filter((k) => k.startsWith('sb-'));
const valuesHere = (): string => [...h.secure.values()].join('');
const logouts = (): string[] => sent.filter((s) => s.url.includes('/logout')).map((s) => `${s.url.split('?')[1]} ${s.auth}`);
const clientSession = async (): Promise<unknown> => (await (await import('@/cloud/client')).getSupabase().auth.getSession()).data.session;
/** The app starts again: new memory, the same key store and database. What the stopped app still waited for never ends. */
const restart = async (): Promise<void> => {
  Object.assign(h, { stopAtDelete: 0, deletes: 0, stopAtKeys: false, keysStep: 0 });
  db = await bootRealApp({ db });
};
const joinAuth = async (): Promise<string> => {
  sent = [];
  await (await import('@/shop/gymApi')).apiJoin('ABC123', 'Ravi');
  const join = sent.find((s) => s.url.includes('/rpc/member_join'));
  expect(join).toBeDefined();
  return join?.auth ?? '';
};
const NO_INTERNET: Reply = async () => {
  throw new TypeError('Network request failed');
};

beforeEach(async () => {
  h.secure.clear();
  h.plain.clear();
  Object.assign(h, { stopAtDelete: 0, deletes: 0, stopAtKeys: false, keysStep: 0, person: 'a' });
  sent = [];
  lasts = 3600;
  logout = async () => new Response(null, { status: 204 });
  renewal = async () => json(session('a', 2));
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined); // the library prints a failed call itself
  vi.stubGlobal('fetch', async (input: unknown, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    sent.push({ url, auth: new Headers(init?.headers).get('authorization') ?? '' });
    if (url.includes('/logout')) return logout();
    if (url.includes('grant_type=refresh_token')) return renewal();
    if (url.includes('grant_type=id_token')) return json(session(h.person, 1, lasts));
    return json({});
  });
  db = await bootRealApp();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// No clock here: a busy computer is slow. A sign-out that waits for ever fails the test by its time limit.
const LINES: [string, () => void][] = [
  ['the server answers', () => undefined],
  ['no internet', () => void (logout = NO_INTERNET)],
  ['a line that never answers', () => void (logout = never)],
  ['a server error', () => void (logout = async () => json({ msg: 'down' }, 500))],
];

describe('signing out', () => {
  it('(check of this test) a sign-in is kept in the key store and goes out with a join', async () => {
    await signInAs('a');
    expect(valuesHere()).toContain('refresh-a-1');
    expect(await joinAuth()).toBe('Bearer access-a-1');
  });

  for (const [line, set] of LINES) {
    it(`${line}: no sign-in stays, the server is asked once, the next join goes out without it`, async () => {
      await signInAs('a');
      set();
      await (await account()).signOutAccount();
      expect(keysHere()).toEqual([]);
      expect(await storedAccount()).toBeNull();
      expect(logouts()).toEqual(['scope=local Bearer access-a-1']);
      expect(await clientSession()).toBeNull();
      expect(await joinAuth()).not.toContain('access-a');
      await restart();
      expect(await clientSession()).toBeNull();
      expect(await joinAuth()).not.toContain('access-a');
    });
  }

  it('no internet, then another account signs in: only its sign-in is here, also after a restart', async () => {
    await signInAs('a');
    logout = NO_INTERNET;
    await (await account()).signOutAccount();
    await signInAs('b');
    expect(valuesHere()).toContain('refresh-b-1');
    expect(valuesHere()).not.toContain('refresh-a');
    await restart();
    expect(await joinAuth()).toBe('Bearer access-b-1');
  });

  it('a late answer to the sign-out leaves a sign-in that started right after it', async () => {
    await signInAs('a');
    let answer: () => void = () => undefined;
    logout = () => new Promise((done) => (answer = () => done(new Response(null, { status: 204 }))));
    const out = (await account()).signOutAccount();
    await vi.waitFor(() => expect(logouts()).toHaveLength(1));
    const { getSupabase } = await import('@/cloud/client');
    h.person = 'b';
    expect((await getSupabase().auth.signInWithIdToken({ provider: 'google', token: 'google-b' })).error).toBeNull();
    answer();
    await out;
    await new Promise((r) => setTimeout(r, 30));
    expect(valuesHere()).toContain('refresh-b-1');
    expect(((await clientSession()) as { access_token?: string } | null)?.access_token).toBe('access-b-1');
  });

  it('a renewal still on its way writes nothing after the sign-out', async () => {
    lasts = 60;
    let answer: () => void = () => undefined;
    renewal = () => new Promise((done) => (answer = () => done(json(session('a', 2)))));
    await signInAs('a');
    const reading = clientSession();
    await vi.waitFor(() => expect(sent.some((s) => s.url.includes('grant_type=refresh_token'))).toBe(true));
    const out = (await account()).signOutAccount();
    answer();
    await out;
    await reading;
    await new Promise((r) => setTimeout(r, 30));
    expect(keysHere()).toEqual([]);
    expect(await clientSession()).toBeNull();
  });

  it('the gym account and a refused account go the same way', async () => {
    logout = NO_INTERNET;
    await signInAs('a');
    await (await import('@/cloud/session')).signOutCloud();
    expect(keysHere()).toEqual([]);
    // The library signed in, then the app refuses: the way of "Sign in as another account".
    await (await import('@/cloud/accountMeta')).setStoredAccount(null);
    await (await import('@/onboarding/db/dataActions')).completeOnboarding({
      name: 'Asha', phoneE164: '+919876500000', goal: 'muscle', experience: 'beginner', age: 30, heightCm: 170, gymName: '', bodyWeightKg: 60,
      targets: { calorieTarget: 2000, proteinTargetG: 100, carbsTargetG: 250, fatTargetG: 60 },
    });
    const { createSession } = await import('@/db/repos/workoutRepo');
    await createSession({ dateISO: new Date().toISOString().slice(0, 10), dayType: 'push', source: 'manual', startedAt: 1, endedAt: 2 });
    h.person = 'b';
    let refused = false;
    await (await account()).signInWithGoogle().catch(() => (refused = true));
    expect(refused).toBe(true);
    expect(keysHere()).toEqual([]);
  });
});

describe('erase', () => {
  it('the wait for the server is short', async () => {
    expect((await import('@/cloud/forgetSession')).TELL_SERVER_MS).toBeLessThanOrEqual(3000);
  });
  for (const [line, set] of LINES) {
    it(`${line}: no sign-in stays`, async () => {
      await signInAs('a');
      set();
      await (await import('@/onboarding/db/dataActions')).eraseAllData();
      expect(keysHere()).toEqual([]);
      expect(logouts()).toHaveLength(1);
      expect(await joinAuth()).not.toContain('access-a');
    });
  }
});

describe('the app stops in the middle and starts again', () => {
  it('a sign-out stopped after its first step: no sign-in is there', async () => {
    await signInAs('a');
    logout = never;
    Object.assign(h, { deletes: 0, stopAtDelete: 1 });
    void (await account()).signOutAccount();
    await vi.waitFor(() => expect(h.deletes + logouts().length).toBeGreaterThan(0));
    await restart();
    expect(await clientSession()).toBeNull();
    expect(await joinAuth()).not.toContain('access-a');
  });

  it('a sign-out stopped while the server does not answer: the next start does not know the account any more', async () => {
    await signInAs('a');
    logout = never;
    void (await account()).signOutAccount();
    await vi.waitFor(() => expect(logouts()).toHaveLength(1));
    await restart();
    expect(await storedAccount()).toBeNull();
    expect(await clientSession()).toBeNull();
  });

  it('another account signed in and the app stopped before it was let in: the next start clears that sign-in', async () => {
    await signInAs('a');
    h.person = 'b';
    const { getSupabase } = await import('@/cloud/client');
    expect((await getSupabase().auth.signInWithIdToken({ provider: 'google', token: 'google-b' })).error).toBeNull();
    expect(await storedAccount()).toBe(ID.a);
    await restart();
    expect(await joinAuth()).not.toContain('access-b');
    expect(keysHere()).toEqual([]);
    expect(await storedAccount()).toBe(ID.a);
  });

  it('negative: a stored sign-in that cannot be read is left to the library', async () => {
    await signInAs('a');
    const { sessionStorage } = await import('@/cloud/sessionStore');
    const { sessionKey } = await import('@/cloud/address');
    await sessionStorage.setItem(sessionKey('https://test.supabase.co'), 'not json');
    await restart();
    await (await import('@/cloud/sessionStore')).sessionStorage.getItem('any');
    expect(valuesHere()).toContain('not json');
  });

  it('an erase stopped after the database: the next start clears the sign-in before anything goes out', async () => {
    await signInAs('a');
    h.stopAtKeys = true;
    void (await import('@/onboarding/db/dataActions')).eraseAllData();
    await vi.waitFor(() => expect(h.keysStep).toBe(1));
    expect(await storedAccount()).toBeNull();
    await restart();
    expect(await joinAuth()).not.toContain('access-a');
    expect(keysHere()).toEqual([]);
  });

  it('the client is used before the database is open: it waits, then the sign-in of nobody is gone', async () => {
    await signInAs('a');
    await (await import('@/cloud/accountMeta')).setStoredAccount(null);
    await restart();
    vi.resetModules(); // the database of this start is not open yet
    expect(await joinAuth()).not.toContain('access-a');
    expect(keysHere()).toEqual([]);
  });

  it('negative: a member who is signed in stays signed in over a restart', async () => {
    await signInAs('a');
    await restart();
    expect(await joinAuth()).toBe('Bearer access-a-1');
  });

  it('negative: a linked gym account without a member account stays signed in too', async () => {
    await signInAs('a');
    await (await import('@/cloud/accountMeta')).setStoredAccount(null);
    await (await import('@/db')).setMeta('cloud_identity', JSON.stringify({ memberId: ID.a, gymId: 'g', gymName: 'G', displayName: 'A', consentVersion: '1' }));
    await restart();
    expect(await joinAuth()).toBe('Bearer access-a-1');
  });

  it('negative: the database does not answer at the start: the sign-in is left alone', async () => {
    await signInAs('a');
    await (await import('@/cloud/accountMeta')).setStoredAccount(null);
    await restart();
    const real = db.getFirstAsync.bind(db);
    vi.spyOn(db, 'getFirstAsync').mockImplementation((async (sql: string, ...p: unknown[]) => {
      if (sql.includes('FROM meta')) throw new Error('busy');
      return real(sql, ...(p as []));
    }) as never);
    await clientSession();
    expect(valuesHere()).toContain('refresh-a-1');
  });
});

describe('the key store: a removal comes after a write that began before it', () => {
  it('a slow write never brings the value back', async () => {
    const { makeSessionStore } = await import('@/cloud/sessionStore');
    const kept = new Map<string, string>();
    const slow = () => new Promise((r) => setTimeout(r, 5));
    const make = () =>
      makeSessionStore({
        secure: {
          get: async (k) => kept.get(k) ?? null,
          set: async (k, v) => (await slow(), void kept.set(k, v)),
          del: async (k) => void kept.delete(k),
        },
        legacy: { get: async () => null, del: async () => undefined },
      });
    const store = make();
    const writing = store.setItem('sb-x-auth-token', 'v1');
    await store.removeItem('sb-x-auth-token');
    await writing;
    expect([...kept.keys()]).toEqual([]);
    // And a write that comes after the removal stays.
    const removing = store.removeItem('sb-x-auth-token');
    await store.setItem('sb-x-auth-token', 'v2');
    await removing;
    expect(await make().getItem('sb-x-auth-token')).toBe('v2');
  });
});
