/**
 * ios-store-review (Apple 5.1.1(v)), task C6: who counts as an Apple account, Apple's one-time code, the two calls to
 * our panel server, and the two places of appleSignIn.ts that this change touches: which Apple ID the phone keeps, and
 * what the start check does when Apple says "taken back". The server, Apple and the phone's key store are stand-ins.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  os: 'ios',
  meta: new Map<string, string>(),
  secure: new Map<string, string>(),
  user: (async () => ({ data: { user: null }, error: null })) as () => Promise<unknown>,
  /** Apple's sheet. */
  sheet: (async () => ({ authorizationCode: 'apple-code-1' })) as () => Promise<unknown>,
  sheetAsked: [] as unknown[],
  /** What Apple says of the sign-in at the start (0 = taken back). */
  appleState: 0,
  adopt: (async (a: unknown) => a) as (a: unknown) => Promise<unknown>,
  signOuts: 0,
  state: { ok: true, data: { state: 'here' } } as unknown,
  stateAsked: [] as unknown[][],
  deadLooks: 0,
  sent: [] as { url: string; auth: string | null; body: string }[],
  reply: (async () => new Response('{}')) as (signal: AbortSignal | null) => Promise<Response>,
}));
// react-native and expo-secure-store are one stub file in this lane (vitest.config.ts): one fake carries both.
const native = vi.hoisted(() => ({
  Platform: {
    get OS() {
      return h.os;
    },
  },
  getItemAsync: async (k: string) => h.secure.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void h.secure.set(k, v),
  deleteItemAsync: async (k: string) => void h.secure.delete(k),
}));
vi.mock('react-native', () => native);
vi.mock('expo-secure-store', () => native);
vi.mock('expo-crypto', () => ({
  randomUUID: () => '00000000-0000-4000-8000-000000000000',
  digestStringAsync: async () => 'hashed',
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
}));
vi.mock('expo-apple-authentication', () => ({
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
  signInAsync: async (o: unknown) => {
    h.sheetAsked.push(o);
    return h.sheet();
  },
  getCredentialStateAsync: async () => h.appleState,
}));
vi.mock('@/db', () => ({
  getMeta: async (k: string) => h.meta.get(k) ?? null,
  setMeta: async (k: string, v: string) => void h.meta.set(k, v),
}));
vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    auth: {
      getUser: () => h.user(),
      signInWithIdToken: async () => ({ data: { user: { id: 'u-apple', email: null, user_metadata: {} } }, error: null }),
    },
  }),
}));
vi.mock('@/cloud/account', () => ({
  isAccountConfigured: () => true,
  adoptSignIn: (a: unknown) => h.adopt(a),
  signOutAccount: async () => void (h.signOuts += 1),
}));
vi.mock('@/cloud/copyApi', () => ({
  apiAccountState: async (...a: unknown[]) => {
    h.stateAsked.push(a);
    return h.state;
  },
}));
vi.mock('@/cloud/deadAccountLook', () => ({
  lookForDeadAccount: async () => {
    h.deadLooks += 1;
    return true;
  },
}));
vi.mock('@/plan/planSync', () => ({ followOwnedAfterAccountChange: async () => undefined }));

import { ACCOUNT_KEY } from '@/cloud/accountMeta';
import { APPLE_READ_MS, appleCode, DELETE_MS, isAppleAccount, REVOKE_MS, workerDelete, workerRevoke } from '@/cloud/appleRevoke';
import { APPLE_USER_KEY, checkAppleSignInAtStart, forgetAppleUserKey, signInWithApple } from '@/cloud/appleSignIn';
import { UNDER18_JOB_KEY } from '@/cloud/under18Job';

const store = (way: string): void => void h.meta.set(ACCOUNT_KEY, JSON.stringify({ userId: 'u1', email: null, name: null, since: 1, way }));
const identities = (...providers: string[]): void =>
  void (h.user = async () => ({ data: { user: { id: 'u1', identities: providers.map((provider) => ({ provider })) } }, error: null }));
const noUser = (): void => void (h.user = async () => ({ data: { user: null }, error: { message: 'Network request failed' } }));
const answers = (body: unknown, status = 200): void =>
  void (h.reply = async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));
/** A server that never answers: it holds a timer until the call is given up. */
const hangs = (signal: AbortSignal | null): Promise<Response> =>
  new Promise((_, reject) => {
    const hold = setInterval(() => undefined, 1000);
    signal?.addEventListener('abort', () => {
      clearInterval(hold);
      reject(new Error('aborted'));
    });
  });

let said: string[] = [];
beforeEach(() => {
  h.meta.clear();
  h.secure.clear();
  Object.assign(h, {
    os: 'ios',
    sheet: async () => ({ authorizationCode: 'apple-code-1' }),
    sheetAsked: [],
    appleState: 0,
    adopt: async (a: unknown) => a,
    signOuts: 0,
    state: { ok: true, data: { state: 'here' } },
    stateAsked: [],
    deadLooks: 0,
    sent: [],
  });
  identities('google');
  answers({});
  said = [];
  const keep = (...a: unknown[]): void => void said.push(a.map(String).join(' '));
  vi.spyOn(console, 'warn').mockImplementation(keep);
  vi.spyOn(console, 'log').mockImplementation(keep);
  vi.stubGlobal('fetch', async (url: unknown, init?: RequestInit) => {
    h.sent.push({ url: String(url), auth: new Headers(init?.headers).get('authorization'), body: String(init?.body) });
    return h.reply(init?.signal ?? null);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('isAppleAccount', () => {
  it('the account has an Apple identity, also when she signed in with Google', async () => {
    store('google');
    identities('google', 'apple');
    expect(await isAppleAccount()).toBe(true);
  });
  it('negative: no Apple identity', async () => {
    store('google');
    expect(await isAppleAccount()).toBe(false);
  });
  it('the read fails: the stored way decides', async () => {
    noUser();
    store('apple');
    expect(await isAppleAccount()).toBe(true);
    h.user = async () => {
      throw new Error('no internet');
    };
    expect(await isAppleAccount()).toBe(true);
  });
  it('negative: the read fails and an old Apple ID of another person is on the phone: a Google member is no Apple member', async () => {
    noUser();
    store('google');
    h.secure.set(APPLE_USER_KEY, 'someone-else');
    expect(await isAppleAccount()).toBe(false);
  });
  it('a read that never ends: the stored way after 8 seconds', async () => {
    expect(APPLE_READ_MS).toBe(8000);
    let hold: ReturnType<typeof setInterval> | undefined;
    h.user = () => new Promise(() => void (hold = setInterval(() => undefined, 1000)));
    store('apple');
    expect(await isAppleAccount(20)).toBe(true);
    clearInterval(hold);
  });
});

describe('appleCode', () => {
  it('gives the one-time code; the sheet asks for no name and no email', async () => {
    expect(await appleCode()).toEqual({ code: 'apple-code-1' });
    expect(h.sheetAsked).toEqual([{ requestedScopes: [] }]);
  });
  it('she closes the sheet: closed', async () => {
    h.sheet = async () => {
      throw Object.assign(new Error('closed'), { code: 'ERR_REQUEST_CANCELED' });
    };
    expect(await appleCode()).toBe('closed');
  });
  it('another error, or no code: error', async () => {
    h.sheet = async () => {
      throw Object.assign(new Error('failed'), { code: 'ERR_REQUEST_FAILED' });
    };
    expect(await appleCode()).toBe('error');
    h.sheet = async () => ({ authorizationCode: null });
    expect(await appleCode()).toBe('error');
  });
  it('negative: Android never opens it', async () => {
    h.os = 'android';
    expect(await appleCode()).toBe('error');
    expect(h.sheetAsked).toEqual([]);
  });
});

describe('workerDelete', () => {
  it('sends the code with her sign-in, once', async () => {
    answers({ ok: true, account: 'deleted', revoked: true });
    expect(await workerDelete('apple-code-1', 'token-1')).toEqual({ kind: 'done', what: 'deleted', revoked: true });
    expect(h.sent).toEqual([{ url: 'https://app.mettleup.fit/api/account/delete-apple', auth: 'Bearer token-1', body: '{"code":"apple-code-1"}' }]);
    expect(DELETE_MS).toBe(45_000);
  });
  for (const [name, body, status, want] of [
    ['kept, not revoked', { ok: true, account: 'kept', revoked: false }, 200, { kind: 'done', what: 'kept', revoked: false }],
    ['the Apple key is not set', { ok: false, error: 'OFF' }, 503, { kind: 'off' }],
    ['a panel without this route', 'Not found', 404, { kind: 'off' }],
    ['the sign-in is refused', { ok: false, failure: 'sign-in' }, 401, { kind: 'failed', failure: 'signed-out' }],
    ['the server failed before the delete', { ok: false, failure: 'server' }, 502, { kind: 'failed', failure: 'offline' }],
    ['the server does not know', { error: 'NOT_KNOWN' }, 504, { kind: 'unknown' }],
    ['a body that is no JSON', '<html>', 200, { kind: 'unknown' }],
    ['a busy host in front of us', '<html>', 503, { kind: 'unknown' }],
    ['an empty answer', {}, 200, { kind: 'unknown' }],
    ['ok without saying what happened', { ok: true }, 200, { kind: 'unknown' }],
    ['an ok body with an error status', { ok: true, account: 'deleted', revoked: true }, 500, { kind: 'unknown' }],
  ] as [string, unknown, number, unknown][]) {
    it(name, async () => {
      answers(body, status);
      expect(await workerDelete('apple-code-1', 'token-1')).toEqual(want);
    });
  }
  it('no internet, and no answer in time: not known', async () => {
    h.reply = async () => {
      throw new TypeError('Network request failed');
    };
    expect(await workerDelete('apple-code-1', 'token-1')).toEqual({ kind: 'unknown' });
    h.reply = hangs;
    expect(await workerDelete('apple-code-1', 'token-1', 20)).toEqual({ kind: 'unknown' });
  });
  it('negative: no log line holds the code or the sign-in', async () => {
    h.reply = async () => {
      throw new TypeError('failed for apple-code-1 token-1');
    };
    await workerDelete('apple-code-1', 'token-1');
    await workerRevoke('apple-code-1', 'token-1');
    expect(said.length).toBeGreaterThan(0);
    expect(said.join('\n')).not.toMatch(/apple-code-1|token-1/);
  });
});

describe('workerRevoke', () => {
  it('true only when the server says that the link is gone', async () => {
    answers({ ok: true, revoked: true });
    expect(await workerRevoke('apple-code-1', 'token-1')).toBe(true);
    expect(h.sent[0]?.url).toBe('https://app.mettleup.fit/api/account/apple-revoke');
    expect(REVOKE_MS).toBe(15_000);
  });
  it('negative: every other answer is false', async () => {
    for (const [body, status] of [[{ ok: true, revoked: false }, 200], [{ ok: false, error: 'OFF' }, 503], ['<html>', 200], [{ revoked: true }, 502]] as [unknown, number][]) {
      answers(body, status);
      expect(await workerRevoke('apple-code-1', 'token-1')).toBe(false);
    }
    h.reply = hangs;
    expect(await workerRevoke('apple-code-1', 'token-1', 20)).toBe(false);
  });
});

describe('the Apple ID that the phone keeps', () => {
  const cred = { identityToken: 'id-token', user: 'apple-user-1', fullName: null, email: null };
  it('is kept after the account was let in', async () => {
    h.sheet = async () => cred;
    expect((await signInWithApple())?.way).toBe('apple');
    expect(h.secure.get(APPLE_USER_KEY)).toBe('apple-user-1');
  });
  it('negative: a refused Apple ID leaves nothing on the phone', async () => {
    h.sheet = async () => cred;
    h.adopt = async () => {
      throw new Error('another person’s workouts');
    };
    await expect(signInWithApple()).rejects.toThrow();
    expect(h.secure.size).toBe(0);
  });
  it('forgetAppleUserKey removes it on iPhone; on Android it touches nothing', async () => {
    h.secure.set(APPLE_USER_KEY, 'apple-user-1');
    h.os = 'android';
    await forgetAppleUserKey();
    expect(h.secure.size).toBe(1);
    h.os = 'ios';
    await forgetAppleUserKey();
    expect(h.secure.size).toBe(0);
  });
});

describe('the start check, when Apple says that the sign-in was taken back', () => {
  beforeEach(() => {
    store('apple');
    h.secure.set(APPLE_USER_KEY, 'apple-user-1');
  });
  it('the account is still here: signed out, as before', async () => {
    expect(await checkAppleSignInAtStart()).toBe(true);
    expect(h.stateAsked).toEqual([['u1', 8000]]);
    expect([h.signOuts, h.deadLooks]).toEqual([1, 0]);
  });
  for (const data of [{ state: 'gone' }, { state: 'reset', at: 1 }]) {
    it(`the account is ${data.state}: the phone forgets it with its owner mark, not only the sign-in`, async () => {
      h.state = { ok: true, data };
      expect(await checkAppleSignInAtStart()).toBe(true);
      expect([h.signOuts, h.deadLooks]).toEqual([0, 1]);
    });
  }
  it('negative: no clear answer: nothing changes, the next start asks again', async () => {
    h.state = { ok: false, failure: 'offline' };
    expect(await checkAppleSignInAtStart()).toBe(false);
    expect([h.signOuts, h.deadLooks]).toEqual([0, 0]);
    expect(h.secure.size).toBe(1);
  });
  it('negative: an under-18 delete still needs this sign-in: nobody is signed out', async () => {
    h.meta.set(UNDER18_JOB_KEY, JSON.stringify({ gym: 'none', account: 'todo', last: 'offline' }));
    expect(await checkAppleSignInAtStart()).toBe(false);
    expect(h.signOuts).toBe(0);
    h.meta.set(UNDER18_JOB_KEY, JSON.stringify({ gym: 'none', account: 'done', last: null }));
    expect(await checkAppleSignInAtStart()).toBe(true);
  });
  it('negative: Apple still allows it: the server is not asked', async () => {
    h.appleState = 1;
    expect(await checkAppleSignInAtStart()).toBe(false);
    expect([h.signOuts, h.stateAsked.length]).toEqual([0, 0]);
  });
});
