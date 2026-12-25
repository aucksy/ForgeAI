/**
 * ios-store-review (Apple 5.1.1(v)), task C8: the under-18 delete of a member with Sign in with Apple. The app's own
 * under18Run.ts, under18Ask.ts, appleRevoke.ts and the account store run; Apple, the server and the storage are
 * stand-ins.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  os: 'ios',
  meta: new Map<string, string>(),
  provider: 'apple',
  token: 'token-1' as string | null,
  live: true,
  /** Runs at the start of the sign-in read. */
  onRead: (() => undefined) as () => void | Promise<never>,
  sheets: 0,
  sheet: (async () => ({ authorizationCode: 'apple-code-1' })) as () => Promise<unknown>,
  revoke: (async () => ({ ok: true, revoked: true })) as () => Promise<unknown>,
  remove: { ok: true, data: 'deleted' } as unknown,
  asked: [] as { body: string }[],
}));
const native = vi.hoisted(() => ({
  Platform: {
    get OS() {
      return h.os;
    },
  },
}));
vi.mock('react-native', () => native);
vi.mock('expo-apple-authentication', () => ({
  signInAsync: async () => {
    h.sheets += 1;
    return h.sheet();
  },
}));
vi.mock('@/db', () => ({
  getMeta: async (k: string) => h.meta.get(k) ?? null,
  setMeta: async (k: string, v: string) => void h.meta.set(k, v),
}));
vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    auth: {
      getUser: async () => {
        await h.onRead();
        return h.token ? { data: { user: { identities: [{ provider: h.provider }] } }, error: null } : { data: { user: null }, error: { message: 'no sign-in' } };
      },
      getSession: async () => ({ data: { session: h.token ? { access_token: h.token } : null }, error: null }),
    },
  }),
}));
vi.mock('@/cloud/account', () => ({
  hasLiveSignIn: async () => h.live,
  signOutAccount: async () => void h.meta.set('member_account', ''),
  signInWithGoogle: async () => ({ userId: 'u1', email: null, name: null, since: 2, way: 'google' }),
  signInWithPhoneProof: async () => null,
}));
vi.mock('@/cloud/appleSignIn', () => ({
  APPLE_CANCEL_CODE: 'ERR_REQUEST_CANCELED',
  signInWithApple: async () => ({ userId: 'u1', email: null, name: null, since: 2, way: 'apple' }),
}));
vi.mock('@/cloud/copyApi', () => ({ apiUnder18Delete: async () => h.remove }));
vi.mock('@/cloud/copyLocal', () => ({ clearCopyTables: async () => undefined, wakeWaitingCopies: async () => undefined }));
vi.mock('@/cloud/copySync', () => ({ profileUnder18: async () => true, setCopyPaused: () => undefined, copyStatus: async () => null }));
vi.mock('@/plan/planSync', () => ({ followOwnedAfterAccountChange: async () => undefined }));
vi.mock('@/shop/gymApi', () => ({ apiGymUnder18Delete: async () => ({ ok: true, data: null }) }));
vi.mock('@/shop/gymStore', () => ({ useGymShop: { getState: () => ({ link: null }), persist: { hasHydrated: () => true } } }));
vi.mock('@/shop/findGymApi', () => ({ forgetFound: () => undefined }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@/components/ui/confirmStore', () => ({
  askConfirm: async (o: { body: string }) => {
    h.asked.push(o);
    return true;
  },
}));

import { ACCOUNT_KEY } from '@/cloud/accountMeta';
import { ACCOUNT_WORDS } from '@/cloud/accountWords';
import { under18DeleteWords, under18SheetBody } from '@/cloud/ageRule';
import { askUnder18 } from '@/cloud/under18Ask';
import { UNDER18_JOB_KEY } from '@/cloud/under18Job';
import { readUnder18Job, runUnder18Job, startUnder18Delete } from '@/cloud/under18Run';
import { useAccount } from '@/store/accountStore';

const store = (way: string): void => void h.meta.set(ACCOUNT_KEY, JSON.stringify({ userId: 'u1', email: null, name: null, since: 1, way }));
const saved = (): unknown => JSON.parse(h.meta.get(UNDER18_JOB_KEY) ?? 'null');

beforeEach(() => {
  h.meta.clear();
  Object.assign(h, {
    os: 'ios',
    provider: 'apple',
    token: 'token-1',
    live: true,
    onRead: () => undefined,
    sheets: 0,
    sheet: async () => ({ authorizationCode: 'apple-code-1' }),
    revoke: async () => ({ ok: true, revoked: true }),
    remove: { ok: true, data: 'deleted' },
    asked: [],
  });
  store('apple');
  useAccount.setState({ busy: false, note: null });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify(await h.revoke()), { status: 200 }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('"Delete and continue" with an Apple account', () => {
  it('the question says that Apple asks; not on Android, and not for a Google member', async () => {
    await askUnder18();
    expect(h.asked[0]?.body).toBe(`${under18SheetBody('ios')} ${ACCOUNT_WORDS.deleteAppleConfirmUnder18}`);
    store('google');
    await askUnder18();
    expect(h.asked[1]?.body).toBe(under18SheetBody('ios'));
    h.os = 'android';
    store('apple');
    await askUnder18();
    expect(h.asked[2]?.body).toBe(under18SheetBody('android'));
  });
  it('the job is saved before the sheet opens; Apple is told; done with no Apple line', async () => {
    let onSheet: unknown = null;
    h.sheet = async () => {
      onSheet = saved();
      return { authorizationCode: 'apple-code-1' };
    };
    expect(await startUnder18Delete(null)).toBe('deleted');
    expect(onSheet).toEqual({ gym: 'none', account: 'todo', last: null, appleLeft: true });
    expect(await readUnder18Job()).toEqual({ gym: 'none', account: 'done', last: null });
  });
  it('the app closes in the first seconds, while the sign-in is read: the job is there at the next start and runs', async () => {
    for (const way of ['apple', 'google']) {
      h.meta.delete(UNDER18_JOB_KEY);
      store(way);
      const atRead = new Promise<void>((there) => {
        // The read never ends: the app is closed here.
        h.onRead = () => {
          there();
          return new Promise<never>(() => undefined);
        };
      });
      void startUnder18Delete(null);
      await atRead;
      expect(saved()).toEqual({ gym: 'none', account: 'todo', last: null, ...(way === 'apple' ? { appleLeft: true } : {}) });
      expect(await runUnder18Job(null)).toBe('deleted');
      expect((await readUnder18Job())?.appleLeft).toBe(way === 'apple' ? true : undefined);
      expect(h.sheets).toBe(0);
    }
  });
  it('signed in with Google here, but the account also has Apple: the Apple line comes from the read', async () => {
    store('google');
    h.revoke = async () => ({ ok: true, revoked: false });
    expect(await startUnder18Delete(null)).toBe('deleted');
    expect([h.sheets, (await readUnder18Job())?.appleLeft]).toEqual([1, true]);
  });
  it('she closes the sheet, or Apple could not be told: the delete goes on, and the line stays over a restart', async () => {
    h.sheet = async () => {
      throw Object.assign(new Error('closed'), { code: 'ERR_REQUEST_CANCELED' });
    };
    expect(await startUnder18Delete(null)).toBe('deleted');
    expect((await readUnder18Job())?.appleLeft).toBe(true);
    h.meta.delete(UNDER18_JOB_KEY);
    store('apple');
    h.sheet = async () => ({ authorizationCode: 'apple-code-1' });
    h.revoke = async () => ({ ok: true, revoked: false });
    expect(await startUnder18Delete(null)).toBe('deleted');
    expect((await readUnder18Job())?.appleLeft).toBe(true);
  });
  it('negative: a late answer of Apple never puts back an older job', async () => {
    h.remove = { ok: false, failure: 'offline' };
    h.revoke = async () => {
      // Another run finished the delete meanwhile.
      h.meta.set(UNDER18_JOB_KEY, JSON.stringify({ gym: 'none', account: 'done', last: null, appleLeft: true }));
      return { ok: true, revoked: true };
    };
    expect(await startUnder18Delete(null)).toBe('deleted');
    expect(await readUnder18Job()).toEqual({ gym: 'none', account: 'done', last: null });
  });
  it('negative: a retry never opens Apple’s sheet, also not a second "Delete and continue" while the job runs', async () => {
    h.remove = { ok: false, failure: 'offline' };
    expect(await startUnder18Delete(null)).toBe('offline');
    expect(h.sheets).toBe(1);
    expect(await runUnder18Job(null)).toBe('offline');
    expect(await startUnder18Delete(null)).toBe('offline');
    expect(h.sheets).toBe(1);
  });
  it('signed out, or on Android: no sheet, and the line is kept for the end', async () => {
    h.token = null;
    h.live = false;
    expect(await startUnder18Delete(null)).toBe('signInNeeded');
    expect((await readUnder18Job())?.appleLeft).toBe(true);
    h.meta.delete(UNDER18_JOB_KEY);
    Object.assign(h, { os: 'android', token: 'token-1', live: true });
    expect(await startUnder18Delete(null)).toBe('deleted');
    expect((await readUnder18Job())?.appleLeft).toBe(true);
    expect(h.sheets).toBe(0);
  });
  it('negative: a Google member: no sheet, no line', async () => {
    store('google');
    h.provider = 'google';
    expect(await startUnder18Delete(null)).toBe('deleted');
    expect(await readUnder18Job()).toEqual({ gym: 'none', account: 'done', last: null });
    expect(h.sheets).toBe(0);
  });
});

describe('"Sign in" on the under-18 card', () => {
  const todo = (): void => void h.meta.set(UNDER18_JOB_KEY, JSON.stringify({ gym: 'none', account: 'todo', last: 'signInNeeded' }));
  it('with Apple: that made a new link, so the done line says how to remove it', async () => {
    todo();
    expect(await useAccount.getState().signIn({ way: 'apple' })).toEqual({ kind: 'error', words: under18DeleteWords('deleted', 'ios', true) });
    expect((await readUnder18Job())?.appleLeft).toBe(true);
  });
  it('negative: with Google: no Apple line', async () => {
    todo();
    expect(await useAccount.getState().signIn({ way: 'google' })).toEqual({ kind: 'error', words: under18DeleteWords('deleted', 'ios') });
    expect((await readUnder18Job())?.appleLeft).toBe(undefined);
  });
});
