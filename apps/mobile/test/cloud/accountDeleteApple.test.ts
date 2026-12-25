/**
 * ios-store-review (Apple 5.1.1(v)), task C7: "Delete my account" for a member with Sign in with Apple. The app's own
 * account.ts, appleRevoke.ts, appleSignIn.ts and the account store run; the server, Apple's sheet and the phone's
 * storage are stand-ins. `log` keeps the order in which things happen.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  os: 'ios',
  log: [] as string[],
  meta: new Map<string, string>(),
  secure: new Map<string, string>(),
  identities: ['apple'] as string[] | null,
  token: 'token-1' as string | null,
  sheet: (async () => ({ authorizationCode: 'apple-code-1' })) as () => Promise<unknown>,
  halts: [] as boolean[],
  worker: { status: 200, body: { ok: true, account: 'deleted', revoked: true } as unknown },
  remove: { ok: true, data: 'deleted' } as unknown,
  state: { ok: true, data: { state: 'here' } } as unknown,
  /** The answers before `state`, one for each question. */
  states: [] as unknown[],
  /** What this phone had sent to the copy, and what the server still holds. */
  sent: 3,
  count: { ok: true, data: { items: 3, workouts: 2 } } as unknown,
  /** The clock: a wait of 5 s in the delete only moves it on. */
  now: 1_000_000,
  waits: 0,
  appleState: 0,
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
  deleteItemAsync: async (k: string) => {
    h.secure.delete(k);
    h.log.push('apple id gone');
  },
}));
vi.mock('react-native', () => native);
vi.mock('expo-secure-store', () => native);
vi.mock('expo-apple-authentication', () => ({
  signInAsync: async () => {
    h.log.push('sheet');
    return h.sheet();
  },
  getCredentialStateAsync: async () => h.appleState,
}));
vi.mock('@/db', () => ({
  getMeta: async (k: string) => h.meta.get(k) ?? null,
  setMeta: async (k: string, v: string) => void h.meta.set(k, v),
  getDb: () => {
    throw new Error('no other table is touched');
  },
}));
vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    auth: {
      getUser: async () =>
        h.identities
          ? { data: { user: { identities: h.identities.map((provider) => ({ provider })) } }, error: null }
          : { data: { user: null }, error: { message: 'Network request failed' } },
      getSession: async () => ({ data: { session: h.token ? { access_token: h.token } : null }, error: null }),
    },
  }),
}));
vi.mock('@/cloud/forgetSession', () => ({
  forgetSession: async (alsoHere?: () => Promise<void>) => {
    await alsoHere?.();
    h.log.push('server told of the sign-out');
  },
}));
vi.mock('@/cloud/copyApi', () => ({
  apiAccountDelete: async () => {
    h.log.push('direct delete');
    return h.remove;
  },
  apiAccountState: async (id: string, ms: number) => {
    h.log.push(`state ${id} ${ms}`);
    return h.states.shift() ?? h.state;
  },
  apiCopyCount: async () => {
    h.log.push('count');
    return h.count;
  },
}));
vi.mock('@/cloud/copyLocal', () => ({ clearCopyTables: async () => void h.log.push('copy cleared'), wakeWaitingCopies: async () => undefined, readState: async () => Array.from({ length: h.sent }, () => ({})) }));
vi.mock('@/cloud/copySync', () => ({
  copySitting: async () => h.meta.get('member_account') || null,
  haltCopyAndWait: async () => {
    h.log.push('copy stopped');
    return h.halts.shift() ?? true;
  },
  setCopyPaused: (p: boolean) => void (p ? undefined : h.log.push('copy may run')),
  stopWatchingCloudCopy: () => undefined,
  watchCloudCopy: () => void h.log.push('copy watched'),
  copyStatus: async () => null,
}));
vi.mock('@/plan/planSync', () => ({ followOwnedAfterAccountChange: async () => undefined }));
vi.mock('@/shop/findGymApi', () => ({ forgetFound: () => undefined }));
vi.mock('@/cloud/config', () => ({ isAccountBuild: () => true, isCloudConfigured: () => true }));
vi.mock('@/cloud/drive', () => ({ forgetDriveConfigure: () => undefined }));
vi.mock('@/onboarding/upgradeAsk', () => ({ UPGRADE_SEEN_KEY: 'upgrade_seen' }));
vi.mock('@supabase/supabase-js', () => ({ isAuthRetryableFetchError: () => false }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { signOut: async () => undefined },
  isErrorWithCode: () => false,
  statusCodes: {},
}));

import { deleteAccount, signOutAccount } from '@/cloud/account';
import { ACCOUNT_KEY, LAST_USER_KEY, parseStoredAccount } from '@/cloud/accountMeta';
import { ACCOUNT_WORDS, copyFailureWords } from '@/cloud/accountWords';
import { APPLE_USER_KEY, checkAppleSignInAtStart } from '@/cloud/appleSignIn';
import { useAccount } from '@/store/accountStore';

const store = (way: 'apple' | 'google', userId = 'u1'): void => {
  h.meta.set(ACCOUNT_KEY, JSON.stringify({ userId, email: null, name: null, since: 1, way }));
  h.meta.set(LAST_USER_KEY, userId);
  useAccount.setState({ ready: true, busy: false, note: null, account: parseStoredAccount(h.meta.get(ACCOUNT_KEY) ?? null) });
};
const signedIn = (): boolean => Boolean(h.meta.get(ACCOUNT_KEY));
/** Not deleted: she stays signed in, and the copy goes on. */
const expectStays = (): void => {
  expect(signedIn()).toBe(true);
  expect(h.meta.get(LAST_USER_KEY)).toBe('u1');
  expect(h.log.slice(-2)).toEqual(['copy may run', 'copy watched']);
  expect(h.log).not.toContain('copy cleared');
};
const words = async (): Promise<string> => useAccount.getState().deleteAccount();
const W3 = ` ${ACCOUNT_WORDS.appleLeftIphone}`;

beforeEach(() => {
  h.meta.clear();
  h.secure.clear();
  h.secure.set(APPLE_USER_KEY, 'apple-user-1');
  Object.assign(h, {
    os: 'ios',
    log: [],
    identities: ['apple'],
    token: 'token-1',
    sheet: async () => ({ authorizationCode: 'apple-code-1' }),
    halts: [],
    worker: { status: 200, body: { ok: true, account: 'deleted', revoked: true } },
    remove: { ok: true, data: 'deleted' },
    state: { ok: true, data: { state: 'here' } },
    states: [],
    sent: 3,
    count: { ok: true, data: { items: 3, workouts: 2 } },
    now: 1_000_000,
    waits: 0,
    appleState: 0,
  });
  store('apple');
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(Date, 'now').mockImplementation(() => h.now);
  const real = globalThis.setTimeout;
  vi.stubGlobal('setTimeout', (go: () => void, ms?: number) => {
    if (ms !== 5000) return real(go, ms);
    h.waits += 1;
    h.now += 5000;
    return real(go, 0);
  });
  vi.stubGlobal('fetch', async () => {
    h.log.push('worker');
    return new Response(JSON.stringify(h.worker.body), { status: h.worker.status });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('iPhone, an Apple account', () => {
  it('the copy stops, Apple asks, the copy stops once more, the server deletes and tells Apple: no Apple line', async () => {
    expect(await words()).toBe(ACCOUNT_WORDS.deleted);
    expect(h.log.slice(0, 5)).toEqual(['copy stopped', 'sheet', 'copy stopped', 'worker', 'copy cleared']);
    expect(h.log).not.toContain('direct delete');
    expect(signedIn()).toBe(false);
    expect(h.meta.get(LAST_USER_KEY)).toBe('');
    expect(useAccount.getState().lastDeleteAppleLeft).toBe(false);
  });
  it('Apple could not be told: done, with the iPhone line', async () => {
    h.worker.body = { ok: true, account: 'deleted', revoked: false };
    expect(await words()).toBe(ACCOUNT_WORDS.deleted + W3);
    expect(useAccount.getState().lastDeleteAppleLeft).toBe(true);
  });
  it('a gym sign-in is kept: the kept words, with the Apple line only when Apple could not be told', async () => {
    h.worker.body = { ok: true, account: 'kept', revoked: true };
    expect(await words()).toBe(ACCOUNT_WORDS.deletedKeptSignIn);
    store('apple');
    h.worker.body = { ok: true, account: 'kept', revoked: false };
    expect(await words()).toBe(ACCOUNT_WORDS.deletedKeptSignIn + W3);
  });
  it('she closes the sheet: nothing is deleted, the copy goes on', async () => {
    h.sheet = async () => {
      throw Object.assign(new Error('closed'), { code: 'ERR_REQUEST_CANCELED' });
    };
    expect(await words()).toBe(ACCOUNT_WORDS.appleClosed);
    expect(h.log).toEqual(['copy stopped', 'sheet', 'copy may run', 'copy watched']);
    expectStays();
  });
  it('the sheet fails: the direct delete, with the iPhone line', async () => {
    h.sheet = async () => ({ authorizationCode: null });
    expect(await words()).toBe(ACCOUNT_WORDS.deleted + W3);
    expect(h.log.slice(0, 4)).toEqual(['copy stopped', 'sheet', 'copy stopped', 'direct delete']);
  });
  it('the Apple key is not set, or the panel does not have the route: the direct delete, with the iPhone line', async () => {
    for (const worker of [{ status: 503, body: { ok: false, error: 'OFF' } }, { status: 404, body: 'Not found' }]) {
      store('apple');
      h.log = [];
      h.worker = worker;
      expect(await words()).toBe(ACCOUNT_WORDS.deleted + W3);
      expect(h.log).toContain('direct delete');
    }
  });
  it('negative: another sign-in is on the phone after the sheet, or a copy does not stop: nothing is sent', async () => {
    h.sheet = async () => {
      h.meta.set(ACCOUNT_KEY, JSON.stringify({ userId: 'u1', email: null, name: null, since: 2, way: 'apple' }));
      return { authorizationCode: 'apple-code-1' };
    };
    expect(await words()).toBe(copyFailureWords('offline'));
    expect(h.log).not.toContain('worker');
    expectStays();
    h.log = [];
    h.halts = [true, false];
    h.sheet = async () => ({ authorizationCode: 'apple-code-1' });
    expect(await words()).toBe(copyFailureWords('offline'));
    expect(h.log).not.toContain('worker');
    expect(h.log).not.toContain('direct delete');
    expectStays();
  });
  it('negative: the server failed before the delete: she stays signed in, the state is not asked, no second delete', async () => {
    h.worker = { status: 502, body: { ok: false, failure: 'server' } };
    expect(await words()).toBe(copyFailureWords('offline'));
    expect(h.log.join()).not.toMatch(/state|direct delete/);
    expectStays();
  });
  // Second review, find 1: the first delete went through, its answer was lost, and the next try is refused.
  for (const data of [{ state: 'gone' }, { state: 'reset', at: 1 }]) {
    it(`no answer, or the sign-in is refused, and the account is ${data.state}: done, with the iPhone line`, async () => {
      h.state = { ok: true, data };
      for (const worker of [{ status: 504, body: { error: 'NOT_KNOWN' } }, { status: 401, body: { ok: false, failure: 'sign-in' } }]) {
        store('apple');
        h.log = [];
        h.worker = worker;
        expect(await words()).toBe(ACCOUNT_WORDS.deleted + W3);
        expect(h.log).toContain('state u1 8000');
        // The owner mark is gone too: her next sign-in is let in, and her workouts are still here.
        expect(h.meta.get(LAST_USER_KEY)).toBe('');
      }
    });
    it(`her sign-in is lost and the account is ${data.state}: no sheet, done, with the iPhone line`, async () => {
      h.token = null;
      h.identities = null;
      h.remove = { ok: false, failure: 'signed-out' };
      h.state = { ok: true, data };
      expect(await words()).toBe(ACCOUNT_WORDS.deleted + W3);
      expect(h.log).not.toContain('sheet');
      expect(h.meta.get(LAST_USER_KEY)).toBe('');
    });
  }
  it('negative: no answer, or the sign-in is refused, and the account is here or that is not known: not deleted', async () => {
    for (const state of [{ ok: true, data: { state: 'here' } }, { ok: false, failure: 'offline' }]) {
      h.state = state;
      h.worker = { status: 504, body: { error: 'NOT_KNOWN' } };
      expect(await words()).toBe(copyFailureWords('offline'));
      expectStays();
      h.worker = { status: 401, body: { ok: false, failure: 'sign-in' } };
      expect(await words()).toBe(copyFailureWords('signed-out'));
      expectStays();
    }
  });
  // Our server finishes a delete also when the phone lost its internet: "here" at first can be "gone" a little later.
  const lost = (): void => void (h.worker = { status: 504, body: { error: 'NOT_KNOWN' } });
  const here = { ok: true, data: { state: 'here' } };
  const asks = (): number => h.log.filter((l) => l.startsWith('state')).length;
  it('no answer, "here" first and "gone" later: done; the page works all the time, and the copy stays stopped', async () => {
    lost();
    h.states = [here, { ok: false, failure: 'offline' }, here];
    h.state = { ok: true, data: { state: 'gone' } };
    const going = words();
    expect(useAccount.getState().busy).toBe(true);
    expect(await going).toBe(ACCOUNT_WORDS.deleted + W3);
    expect([asks(), h.waits]).toEqual([4, 3]);
    expect(h.log).not.toContain('copy watched');
    expect(signedIn()).toBe(false);
    expect(useAccount.getState().busy).toBe(false);
  });
  it('negative: no answer, and still "here" 40 seconds after the sending: not deleted, no question more', async () => {
    lost();
    expect(await words()).toBe(copyFailureWords('offline'));
    expect([asks(), h.waits]).toEqual([9, 8]);
    expectStays();
  });
  it('negative: the answer itself took 45 seconds: asked one time, no wait', async () => {
    vi.stubGlobal('fetch', async () => {
      h.now += 45_000;
      throw new Error('no answer');
    });
    expect(await words()).toBe(copyFailureWords('offline'));
    expect([asks(), h.waits]).toEqual([1, 0]);
    expectStays();
  });
  it('no answer, "here", and the server holds nothing of what this phone had sent: the sign-in is kept, done', async () => {
    lost();
    h.count = { ok: true, data: { items: 0, workouts: 0 } };
    expect(await words()).toBe(ACCOUNT_WORDS.deletedKeptSignIn + W3);
    expect([h.waits, signedIn(), h.meta.get(LAST_USER_KEY)]).toEqual([0, false, '']);
  });
  it('the account goes between the two questions: deleted, not "kept"', async () => {
    lost();
    h.states = [here];
    h.state = { ok: true, data: { state: 'gone' } };
    h.count = { ok: true, data: { items: 0, workouts: 0 } };
    expect(await words()).toBe(ACCOUNT_WORDS.deleted + W3);
  });
  it('negative: nothing online proves nothing on a phone that sent nothing, and no answer to the count neither', async () => {
    for (const [sent, count] of [[0, { ok: true, data: { items: 0, workouts: 0 } }], [3, { ok: false, failure: 'offline' }]] as const) {
      lost();
      h.log = [];
      Object.assign(h, { sent, count });
      expect(await words()).toBe(copyFailureWords('offline'));
      expectStays();
    }
  });
  it('negative: no sign-in, and the account is here: the server refuses, "Sign in again", no sheet', async () => {
    h.token = null;
    h.remove = { ok: false, failure: 'signed-out' };
    expect(await words()).toBe(copyFailureWords('signed-out'));
    expect(h.log).not.toContain('sheet');
    expectStays();
  });
  it('the start check after a lost answer: the account is gone, so its owner mark goes too', async () => {
    h.state = { ok: true, data: { state: 'gone' } };
    expect(await checkAppleSignInAtStart()).toBe(true);
    expect([signedIn(), h.meta.get(LAST_USER_KEY), h.secure.size]).toEqual([false, '', 0]);
  });
});

describe('everyone else', () => {
  it('Android with an Apple identity: no sheet, the direct delete, the line for the web', async () => {
    h.os = 'android';
    store('google');
    expect(await words()).toBe(`${ACCOUNT_WORDS.deleted} ${ACCOUNT_WORDS.appleLeftAndroid}`);
    expect(h.log.slice(0, 2)).toEqual(['copy stopped', 'direct delete']);
  });
  it('negative: a Google member on iPhone: no sheet and no Apple line, also with an old Apple ID and a failed read', async () => {
    for (const identities of [['google'], null]) {
      store('google');
      h.log = [];
      h.secure.set(APPLE_USER_KEY, 'someone-else');
      h.identities = identities;
      expect(await words()).toBe(ACCOUNT_WORDS.deleted);
      expect(h.log).not.toContain('sheet');
      expect(h.log).not.toContain('worker');
    }
  });
  it('negative: a Google member with no internet: not deleted, the server is not asked twice', async () => {
    store('google');
    h.identities = null;
    h.remove = { ok: false, failure: 'offline' };
    expect(await words()).toBe(copyFailureWords('offline'));
    expect(h.log.join()).not.toContain('state');
    expectStays();
  });
  it('a Google member whose earlier delete went through: the refused delete ends as done, with no Apple line', async () => {
    store('google');
    h.identities = null;
    h.remove = { ok: false, failure: 'signed-out' };
    h.state = { ok: true, data: { state: 'gone' } };
    expect(await deleteAccount()).toEqual({ what: 'deleted', appleLeft: false });
    expect(h.meta.get(LAST_USER_KEY)).toBe('');
  });
});

describe('Apple’s user id leaves the phone', () => {
  it('at the delete and at every sign-out, before the server is told', async () => {
    await words();
    expect(h.secure.size).toBe(0);
    store('apple');
    h.secure.set(APPLE_USER_KEY, 'apple-user-1');
    h.log = [];
    await signOutAccount();
    expect(h.log).toEqual(['apple id gone', 'server told of the sign-out']);
    expect(h.secure.size).toBe(0);
  });
});

describe('the two delete questions and the erase (source)', () => {
  const read = (rel: string): string => readFileSync(join(__dirname, '..', '..', 'src', rel), 'utf8').replace(/\r\n/g, '\n');
  it('AccountCard and DataCard: Apple’s line in the question only on iPhone and for the Apple way', () => {
    expect(read('components/settings/AccountCard.tsx')).toContain("const appleAccount = onIphone() && account?.way === 'apple';");
    const card = read('components/settings/DataCard.tsx');
    expect(card).toContain("const appleAccount = scope === 'phone-and-account' && onIphone() && useAccount.getState().account?.way === 'apple';");
    expect(card).toContain('ACCOUNT_WORDS.deleteAppleConfirmErase');
  });
  it('AccountCard: while the delete works, its button says so and cannot be tapped', () => {
    const card = read('components/settings/AccountCard.tsx');
    expect(card).toContain("label={removing ? 'Working…' : ACCOUNT_WORDS.deleteAccount} icon=\"trash\" disabled={removing}");
    expect(card).toMatch(/setRemoving\(true\);\n\s+try \{\n\s+await useAccount\.getState\(\)\.deleteAccount\(\);\n\s+\} finally \{\n\s+setRemoving\(false\);/);
  });
  it('DataCard: a closed sheet shows its own line and no "Try again"', () => {
    expect(read('components/settings/DataCard.tsx')).toMatch(/if \(said === ACCOUNT_WORDS\.appleClosed\) \{\n\s+setProblem\(said\);\n\s+return;\n\s+\}\n\s+setProblem\(ERASE_WORDS\.accountNotDeleted\);/);
  });
  it('DataCard: a kept sign-in is seen also with an Apple line after it', () => {
    expect(read('components/settings/DataCard.tsx')).toContain('if (said.startsWith(ACCOUNT_WORDS.deletedKeptSignIn))');
  });
  it('DataCard: the Apple line stays over "Try again", and she closes it before the welcome opens', () => {
    const card = read('components/settings/DataCard.tsx');
    expect(card).toContain('if (!lastTry) appleLine.current = null;');
    expect(card).toContain('appleLine.current = useAccount.getState().lastDeleteAppleLeft ? appleLeftLine(onIphone()) : null;');
    const before = card.slice(card.indexOf('const beforeWelcome'), card.indexOf("router.dismissTo('/workout');\n      };"));
    expect(before).toContain('if (appleLine.current) await tell(eraseDoneLine(doneScope), appleLine.current);');
    expect(before).toContain('else if (kept.length === 0) await new Promise((r) => setTimeout(r, DONE_LINE_MS));');
  });
});
