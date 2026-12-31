/**
 * join-one-journey F475, F474 (task 6.4): the phone forgets a stored account ONLY when the server clearly says that it
 * is gone or was reset (0175 member_account_state). Offline, too slow, an error, a server without the function and an
 * odd answer change nothing. Workouts and a workout in progress are never touched. The server is faked at the client.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  meta: new Map<string, string>(),
  answer: (async () => ({ data: null, error: null, status: 200 })) as () => Promise<unknown>,
  asked: [] as unknown[][],
  cleared: 0,
  signedOut: 0,
  haltOk: true,
  paused: [] as boolean[],
  watching: true,
  busy: false,
  storeForgets: 0,
  dbCalls: 0,
}));
vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    auth: { getSession: async () => ({ data: { session: null }, error: null }) },
    rpc: (...a: unknown[]) => {
      h.asked.push(a);
      return { abortSignal: () => h.answer() };
    },
  }),
}));
// R-1132: the sign-out itself has its own test (signOutEndsHere.test.ts).
vi.mock('@/cloud/forgetSession', () => ({
  forgetSession: async (alsoHere?: () => Promise<void>) => {
    h.signedOut += 1;
    await alsoHere?.();
  },
}));
vi.mock('@/db', () => ({
  getMeta: async (k: string) => h.meta.get(k) ?? null,
  setMeta: async (k: string, v: string) => void h.meta.set(k, v),
  getDb: () => {
    h.dbCalls += 1;
    throw new Error('no other table is touched');
  },
}));
vi.mock('@/cloud/copyLocal', () => ({
  clearCopyTables: async () => void (h.cleared += 1),
  wakeWaitingCopies: async () => undefined,
}));
vi.mock('@/cloud/copySync', () => ({
  copySitting: async () => null,
  haltCopyAndWait: async () => h.haltOk,
  setCopyPaused: (p: boolean) => void h.paused.push(p),
  stopWatchingCloudCopy: () => void (h.watching = false),
  watchCloudCopy: () => void (h.watching = true),
}));
vi.mock('@/store/accountStore', () => ({
  useAccount: { getState: () => ({ busy: h.busy, accountForgotten: () => void (h.storeForgets += 1) }) },
}));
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

import { deleteAccount, forgetDeadAccount } from '@/cloud/account';
import { ACCOUNT_KEY, LAST_USER_KEY, MERGE_PENDING_KEY } from '@/cloud/accountMeta';
import { deadAccountLook, lookForDeadAccount } from '@/cloud/deadAccountLook';
import { ACCOUNT_STATE_MS, apiAccountState } from '@/cloud/copyApi';

const ID = '7d3f1c3e-1111-4222-8333-444455556666';
const STORED = JSON.stringify({ userId: ID, email: null, name: 'Asha', since: 1, phoneEnd: '03', way: 'phone' });
const says = (data: unknown): void => void (h.answer = async () => ({ data, error: null, status: 200 }));
const fails = (error: unknown, status: number): void => void (h.answer = async () => ({ data: null, error, status }));

function expectKept(): void {
  expect(h.meta.get(ACCOUNT_KEY)).toBe(STORED);
  expect(h.meta.get(LAST_USER_KEY)).toBe(ID);
  expect([h.cleared, h.signedOut, h.storeForgets, h.dbCalls]).toEqual([0, 0, 0, 0]);
  expect(h.watching).toBe(true);
}

beforeEach(() => {
  h.meta.clear();
  h.meta.set(ACCOUNT_KEY, STORED);
  h.meta.set(LAST_USER_KEY, ID);
  h.meta.set(MERGE_PENDING_KEY, '1');
  Object.assign(h, { asked: [], cleared: 0, signedOut: 0, haltOk: true, paused: [], watching: true, busy: false, storeForgets: 0, dbCalls: 0 });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('forgetDeadAccount: only a clear answer of the server', () => {
  for (const data of [{ state: 'gone' }, { state: 'reset', at: 1_766_000_000_000 }]) {
    it(`${data.state}: the sign-in and the copy's records go; no other table`, async () => {
      says(data);
      expect(await forgetDeadAccount()).toBe(true);
      expect(h.asked).toEqual([['member_account_state', { p_user: ID }]]);
      expect(h.meta.get(ACCOUNT_KEY)).toBe('');
      expect(h.meta.get(LAST_USER_KEY)).toBe('');
      expect(h.meta.get(MERGE_PENDING_KEY)).toBe('');
      expect([h.cleared, h.signedOut, h.storeForgets, h.dbCalls]).toEqual([1, 1, 1, 0]);
      expect(h.paused.at(-1)).toBe(false);
    });
  }
  it('negative: the account is here: nothing changes', async () => {
    says({ state: 'here' });
    expect(await forgetDeadAccount()).toBe(false);
    expectKept();
  });
  it('negative: offline (the call never left the phone)', async () => {
    fails({ message: 'TypeError: Network request failed' }, 0);
    expect(await forgetDeadAccount()).toBe(false);
    h.answer = async () => {
      throw new TypeError('Network request failed');
    };
    expect(await forgetDeadAccount()).toBe(false);
    expectKept();
  });
  it('negative: too slow: it stops after 3 seconds, also when the client itself hangs', async () => {
    expect(ACCOUNT_STATE_MS).toBe(3000);
    let late: (v: unknown) => void = () => undefined;
    h.answer = () => new Promise((r) => (late = r));
    expect(await apiAccountState(ID, 20)).toEqual({ ok: false, failure: 'offline' });
    // The late answer changes nothing.
    late({ data: { state: 'gone' }, error: null, status: 200 });
    await Promise.resolve();
    expectKept();
  });
  it('negative: a server error', async () => {
    fails({ code: '57014', message: 'canceling statement due to statement timeout' }, 500);
    expect(await forgetDeadAccount()).toBe(false);
    fails({ code: 'PGRST301', message: 'JWT expired' }, 401);
    expect(await forgetDeadAccount()).toBe(false);
    expectKept();
  });
  it('negative: a server without the function', async () => {
    fails({ code: 'PGRST202', message: 'Could not find the function public.member_account_state(p_user) in the schema cache' }, 404);
    expect(await forgetDeadAccount()).toBe(false);
    expectKept();
  });
  it('negative: an odd answer', async () => {
    for (const odd of [null, undefined, '', 'gone', [], [{ state: 'gone' }], {}, { state: 'GONE' }, { state: null }, { state: 'deleted' }, { state: 'reset' }, { state: 'reset', at: 'x' }]) {
      says(odd);
      expect(await forgetDeadAccount()).toBe(false);
    }
    expectKept();
  });
  it('negative: no stored account: the server is not asked', async () => {
    h.meta.set(ACCOUNT_KEY, '');
    says({ state: 'gone' });
    expect(await forgetDeadAccount()).toBe(false);
    expect(h.asked).toEqual([]);
    expect(h.cleared).toBe(0);
  });
  it('negative: another account signed in while the server was asked, or a sign-in runs: that account stays', async () => {
    const other = STORED.replace(ID, 'ffffffff-1111-4222-8333-444455556666');
    h.answer = async () => {
      h.meta.set(ACCOUNT_KEY, other);
      return { data: { state: 'gone' }, error: null, status: 200 };
    };
    expect(await forgetDeadAccount()).toBe(false);
    expect(h.meta.get(ACCOUNT_KEY)).toBe(other);
    h.meta.set(ACCOUNT_KEY, STORED);
    says({ state: 'gone' });
    h.busy = true;
    expect(await forgetDeadAccount()).toBe(false);
    expectKept();
  });
  it('negative: a copy that does not stop: nothing is forgotten, and the copy goes on', async () => {
    says({ state: 'gone' });
    h.haltOk = false;
    expect(await forgetDeadAccount()).toBe(false);
    expect(h.paused.at(-1)).toBe(false);
    expectKept();
  });
});

describe('lookForDeadAccount: what every place that lets a gym go asks', () => {
  it('two at the same moment are one look with one answer; the next one asks again', async () => {
    says({ state: 'gone' });
    const both = [lookForDeadAccount(), lookForDeadAccount()];
    expect(deadAccountLook()).not.toBeNull();
    expect(await Promise.all(both)).toEqual([true, true]);
    expect(h.asked).toHaveLength(1);
    expect(h.storeForgets).toBe(1);
    expect(deadAccountLook()).toBeNull();
    // Nobody is signed in now.
    expect(await lookForDeadAccount()).toBe(false);
  });
  it('negative: she only lost her gym (the account is here), or no answer: she stays signed in', async () => {
    says({ state: 'here' });
    expect(await lookForDeadAccount()).toBe(false);
    fails({ message: 'TypeError: Network request failed' }, 0);
    expect(await lookForDeadAccount()).toBe(false);
    expectKept();
  });
});

describe('"Delete my account" while a copy does not stop', () => {
  it('negative: the server is not asked to delete, nothing on the phone is forgotten, and the copy goes on', async () => {
    h.haltOk = false;
    await expect(deleteAccount()).rejects.toThrow();
    expect(h.asked).toEqual([]);
    expect(h.paused.at(-1)).toBe(false);
    expectKept();
  });
});

describe('forgetAccountHere: the phone half of "Delete my account"', () => {
  const read = (rel: string): string => readFileSync(join(__dirname, '..', '..', 'src', rel), 'utf8').replace(/\r\n/g, '\n');
  it('both use it; it never deletes a workout, a profile or a setting', () => {
    const acc = read('cloud/account.ts');
    const fn = acc.slice(acc.indexOf('export async function forgetAccountHere'), acc.indexOf('export async function forgetDeadAccount'));
    expect(fn.length).toBeGreaterThan(100);
    expect(fn).not.toMatch(/DELETE|DROP|getDb|erase|AsyncStorage/);
    expect(acc.match(/await forgetAccountHere\(\)/g)).toHaveLength(2);
    const clear = read('cloud/copyLocal.ts');
    const tables = clear.slice(clear.indexOf('export async function clearCopyTables'), clear.indexOf('// ----', clear.indexOf('export async function clearCopyTables')));
    expect(tables.match(/DELETE FROM (\w+)/g)).toEqual(['DELETE FROM cloud_copy_queue', 'DELETE FROM cloud_copy_state', 'DELETE FROM meta']);
    // R-1132: of `meta` only what the copy noted for that account (what was too long, how much detail it brought back).
    expect(tables).toContain("runAsync('DELETE FROM meta WHERE key IN (?, ?, ?)', [COPY_TOO_LONG_KEY, COPY_DETAIL_KEY, COPY_COUNTING_KEY]);");
    const meta = read('cloud/accountMeta.ts');
    expect(meta).toContain("export const COPY_TOO_LONG_KEY = 'cloud_copy_too_long';");
    expect(meta).toContain("export const COPY_DETAIL_KEY = 'cloud_copy_detail';");
  });
});
