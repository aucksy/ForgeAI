/**
 * R-1132 D1 (F462): Plus stays when the sign-in is not known. Before, a check that started before the phone's data was
 * open, or with an expired sign-in and no internet, read as "nobody signed in" or "owns nothing" and took away the
 * Plus of a member who paid on another phone.
 *
 * The app's own planSync, playBilling, plusServer and plan store run; only the edges are fakes: the store module, the
 * phone's database, and the server client. Each case runs as Google Play (Android) and as Apple (iPhone).
 */
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import { resolve } from 'node:path';

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PlanBought } from '@/plan/memberPlan';

const h = vi.hoisted(() => {
  process.env.EXPO_PUBLIC_IPHONE_STOREKIT_TEST = '1';
  const s = {
    iphone: false,
    live: true,
    /** The phone's database is open. */
    dbOpen: true,
    openDb: Promise.resolve() as Promise<unknown>,
    meta: new Map<string, string>(),
    items: new Map<string, string>(),
    session: { data: { session: null as { user: { id: string } } | null }, error: null as { message: string } | null },
    server: null as unknown,
    serverWait: null as Promise<void> | null,
    onAppState: null as ((st: string) => void) | null,
  };
  // vitest.config.ts sends react-native and async-storage to the same stub, so both get this one object.
  const fakeRN = {
    default: {
      getItem: async (k: string) => s.items.get(k) ?? null,
      setItem: async (k: string, v: string) => void s.items.set(k, v),
      removeItem: async (k: string) => void s.items.delete(k),
    },
    // expo-secure-store goes to the same stub: Apple's user id for the start check.
    getItemAsync: async () => 'apple-user',
    deleteItemAsync: async () => undefined,
    AppState: {
      currentState: 'active',
      addEventListener: (_: string, cb: (st: string) => void) => {
        s.onAppState = cb;
        return { remove: () => undefined };
      },
    },
    Platform: { OS: 'android' },
  };
  return {
    s,
    fakeRN,
    ownedTokens: vi.fn<(...a: string[]) => Promise<string>>(async () => '[]'),
    finish: vi.fn<(id: string) => Promise<string>>(async () => 'finished'),
    storeKitTestLaunch: () => true,
    /** What Apple says of the sign-in at the start of the app (0 = taken back). */
    appleState: 0,
    invoke: vi.fn(async () => {
      if (s.serverWait) await s.serverWait;
      return s.server === null ? { data: null, error: { message: 'offline' } } : { data: s.server, error: null };
    }),
    rpc: vi.fn(() => ({ abortSignal: async () => ({ data: null, error: { message: 'offline' } }) })),
  };
});

vi.mock('react-native', () => h.fakeRN);
vi.mock('@react-native-async-storage/async-storage', () => h.fakeRN);
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { supabaseUrl: 'https://test.supabase.co', supabasePublishableKey: 'k' } } },
}));
vi.mock('@/lib/onIphone', () => ({ onIphone: () => h.s.iphone }));
vi.mock('@forgeai/theme', async (orig) => ({
  ...((await orig()) as object),
  get MEMBER_PAYMENTS_LIVE() {
    return h.s.live;
  },
}));
vi.mock('@/db', () => ({
  initDb: async () => {
    await h.s.openDb;
    h.s.dbOpen = true;
  },
  getDb: () => {
    throw new Error('not used here');
  },
  getMeta: async (k: string) => {
    if (!h.s.dbOpen) throw new Error('DB not initialised');
    return h.s.meta.get(k) ?? null;
  },
  setMeta: async (k: string, v: string) => void h.s.meta.set(k, v),
}));
vi.mock('@/cloud/forgetSession', () => ({
  forgetSession: async (alsoHere?: () => Promise<void>) => {
    h.s.session = { data: { session: null }, error: null };
    await alsoHere?.();
  },
}));
vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    auth: {
      getSession: async () => h.s.session,
    },
    functions: { invoke: h.invoke },
    rpc: h.rpc,
  }),
}));
vi.mock('@/shop/gymStore', () => ({
  useGymShop: { getState: () => ({ link: null }), subscribe: () => () => undefined, persist: { hasHydrated: () => true } },
}));
vi.mock('@/tracker/store/activeWorkoutStore', () => ({
  useActiveWorkout: { getState: () => ({ active: false, hydrated: true }), subscribe: () => () => undefined },
}));
// The two sign-outs the app does by itself (D7b): the real cloud/account.ts, appleSignIn.ts and under18Run.ts run.
vi.mock('@react-native-google-signin/google-signin', () => ({ GoogleSignin: { signOut: async () => null }, isErrorWithCode: () => false, statusCodes: {} }));
vi.mock('@/cloud/drive', () => ({ forgetDriveConfigure: () => undefined }));
vi.mock('@/cloud/copyLocal', () => ({ clearCopyTables: async () => undefined, wakeWaitingCopies: async () => undefined }));
vi.mock('@/cloud/copyApi', () => ({ apiUnder18Delete: async () => ({ ok: true, data: 'deleted' }) }));
vi.mock('@/shop/gymApi', () => ({ apiGymUnder18Delete: async () => ({ ok: true, data: null }) }));
vi.mock('expo-apple-authentication', () => ({ getCredentialStateAsync: async () => h.appleState }));
vi.mock('@/tracker/services/restCard', () => ({ setWatchLock: () => undefined }));

// The native module is loaded with require() inside a function, which vi.mock does not reach (as r899-apple-buy).
const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const realLoad = loader._load;
loader._load = function (this: unknown, request: string, ...rest: unknown[]) {
  if (request === 'expo-modules-core') {
    return { requireOptionalNativeModule: (n: string) => (n === 'ForgeBilling' ? h : null) };
  }
  return realLoad.call(this, request, ...rest);
};
afterAll(() => {
  loader._load = realLoad;
});

let plan: typeof import('@/plan/memberPlanStore');
let pb: typeof import('@/plan/playBilling');
let server: typeof import('@/plan/plusServer');
let sync: typeof import('@/plan/planSync');

/** Let every promise that is ready run; the clock does not move (setImmediate is not faked). */
/** The call to the store whose check has ended. Another last call = a check still runs (checks run one at a time). */
let endedCall: unknown;
const checkRuns = (): boolean => h.ownedTokens.mock.calls.at(-1) !== endedCall;
/**
 * Short rounds until no Plus check runs. A fixed number of rounds was over before our server was asked, on a slow cloud machine
 * (TF-685). A check that a test holds on purpose: the test goes on after 300 ms of the true clock.
 */
async function settle(): Promise<void> {
  const end = performance.now() + 300;
  do {
    for (let i = 0; i < 60; i += 1) await new Promise<void>((r) => setImmediate(r));
  } while (checkRuns() && performance.now() < end);
}
/** After a sign-out the check starts late: short rounds until the record is gone, at most 2 s of the true clock (TF-685). */
async function settleGone(): Promise<void> {
  const end = performance.now() + 2000;
  do await settle();
  while (plan.useMemberPlan.getState().bought && performance.now() < end);
}
async function pass(ms: number): Promise<void> {
  vi.advanceTimersByTime(ms);
  await settle();
}

const signedIn = (userId: string): void => {
  h.s.meta.set('member_account', JSON.stringify({ userId, email: null, name: null, since: 1 }));
  h.s.session = { data: { session: { user: { id: userId } } }, error: null };
};
/** The account is on the phone, but its sign-in expired and cannot be renewed: no internet. */
const expiredOffline = (userId: string): void => {
  signedIn(userId);
  h.s.session = { data: { session: null }, error: { message: 'Failed to fetch' } };
};
const signedOut = (): void => {
  h.s.meta.set('member_account', '');
  h.s.session = { data: { session: null }, error: null };
};

beforeEach(async () => {
  Object.assign(h.s, { iphone: false, live: true, dbOpen: true, openDb: Promise.resolve(), server: null, serverWait: null, onAppState: null });
  h.s.meta.clear();
  h.s.items.clear();
  signedOut();
  h.ownedTokens.mockReset().mockResolvedValue('[]');
  h.invoke.mockClear();
  h.rpc.mockClear();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.resetModules();
  plan = await import('@/plan/memberPlanStore');
  pb = await import('@/plan/playBilling');
  endedCall = undefined;
  pb.onOwnedAnswer(() => {
    endedCall = h.ownedTokens.mock.calls.at(-1);
  });
  server = await import('@/plan/plusServer');
  sync = await import('@/plan/planSync');
  await import('@/cloud/accountMeta');
  await import('@/cloud/session');
  await import('@/tracker/services/restCard');
  await plan.useMemberPlan.persist.rehydrate();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: new Date(2026, 11, 23, 12, 0, 0) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe.each(['play', 'apple'] as const)('F462 Plus stays when the sign-in is not known (%s)', (store) => {
  const record = (by: string | null, more: Partial<PlanBought> = {}): PlanBought => ({
    option: 'yearly',
    known: true,
    until: '2027-06-01',
    checkedOn: '2026-12-01',
    by,
    ...(store === 'apple' ? { store: 'apple' as const } : {}),
    ...more,
  });
  const keep = (b: PlanBought): void => plan.useMemberPlan.getState().setBlob({ bought: b, trialStartedOn: '2026-01-01' });
  const kept = () => plan.useMemberPlan.getState().bought;
  const paidHere = JSON.stringify([
    store === 'apple'
      ? { kind: 'subscription', product: 'mettleup_plus_yearly', token: 'header.payload.signature', state: 'purchased', transactionId: '2000001' }
      : { kind: 'subscription', product: 'mettleup_plus', token: 'token-1', state: 'purchased' },
  ]);

  beforeEach(() => {
    h.s.iphone = store === 'apple';
    expect(pb.storeKind()).toBe(store);
  });

  it('app start before the data is ready: the check waits for the data, and Plus stays', async () => {
    signedIn('u1');
    keep(record('u1'));
    h.s.server = { ok: true, owned: 'yearly', known: true, until: '2027-06-01', today: '2026-12-23' };
    let open: () => void = () => undefined;
    h.s.dbOpen = false;
    h.s.openDb = new Promise<void>((r) => (open = r));
    const check = pb.checkOwned();
    await settle();
    expect(kept()?.by).toBe('u1');
    expect(h.invoke).not.toHaveBeenCalled();
    open();
    expect(await check).toBe('owned');
    expect(kept()).toMatchObject({ by: 'u1', until: '2027-06-01', checkedOn: '2026-12-23' });
  });

  it('the data never opens: "could not tell" after the time limit, and Plus stays', async () => {
    signedIn('u1');
    keep(record('u1'));
    h.s.dbOpen = false;
    h.s.openDb = new Promise<void>(() => undefined);
    const check = pb.checkOwned();
    await settle();
    await pass(8_001);
    expect(await check).toBe('unknown');
    expect(kept()).toEqual(record('u1'));
  });

  it('expired sign-in, offline: Plus stays, and the last good check day is not moved', async () => {
    expiredOffline('u1');
    keep(record('u1'));
    expect(await pb.checkOwned()).toBe('unknown');
    expect(kept()).toEqual(record('u1'));
    expect(plan.memberAccessNow()).toMatchObject({ all: true, why: 'bought' });
  });

  it('expired sign-in, offline: Plus is never open for ever (its end; 35 days; 180 days for a lifetime plan)', async () => {
    expiredOffline('u1');
    const openOn = (y: number, m: number, d: number): boolean => {
      vi.setSystemTime(new Date(y, m - 1, d, 12, 0, 0));
      return plan.memberAccessNow().why === 'bought';
    };
    keep(record('u1', { until: '2026-12-31' }));
    expect(await pb.checkOwned()).toBe('unknown');
    // Google Play: 3 more days; Apple's end holds its own extra days.
    expect([openOn(2026, 12, 31), openOn(2027, 1, 3), openOn(2027, 1, 4)]).toEqual([true, store === 'play', false]);

    vi.setSystemTime(new Date(2026, 11, 23, 12, 0, 0));
    keep(record('u1', { until: null, checkedOn: '2026-12-01' }));
    expect(await pb.checkOwned()).toBe('unknown');
    expect([openOn(2027, 1, 5), openOn(2027, 1, 6)]).toEqual([true, false]); // 1 Dec + 35 days = 5 Jan

    vi.setSystemTime(new Date(2026, 11, 23, 12, 0, 0));
    keep(record('u1', { option: 'lifetime', until: null, checkedOn: '2026-12-01' }));
    expect(await pb.checkOwned()).toBe('unknown');
    expect([openOn(2027, 5, 30), openOn(2027, 5, 31)]).toEqual([true, false]); // 1 Dec + 180 days = 30 May
  });

  it('the server says "owns nothing" while the sign-in is not known: Plus stays', async () => {
    expiredOffline('u1');
    keep(record('u1'));
    h.ownedTokens.mockResolvedValue(paidHere);
    h.s.server = { ok: true, owned: null, today: '2026-12-23' };
    expect(await pb.checkOwned()).toBe('unknown');
    expect(h.invoke).toHaveBeenCalledTimes(1);
    expect(kept()).toEqual(record('u1'));
  });

  it('NEGATIVE: a refund of a purchase made on this phone (a record with no account) still clears', async () => {
    expiredOffline('u1');
    keep(record(null));
    // R-870: the record goes; the answer is "could not check", because the server gave none.
    expect(await pb.checkOwned()).toBe('unknown');
    expect(kept()).toBeNull();
    // The same when the server is the one that says so.
    keep(record(null));
    h.ownedTokens.mockResolvedValue(paidHere);
    h.s.server = { ok: true, owned: null, today: '2026-12-23' };
    expect(await pb.checkOwned()).toBe('none');
    expect(kept()).toBeNull();
  });

  it('really signed out: the Plus record of an account goes away at once', async () => {
    signedOut();
    keep(record('u1'));
    expect(await pb.checkOwned()).toBe('none');
    expect(kept()).toBeNull();
  });

  it("another account signs in: the first person's Plus goes at once", async () => {
    signedIn('u2');
    keep(record('u1'));
    h.s.server = { ok: true, owned: null, today: '2026-12-23' };
    expect(await pb.checkOwned()).toBe('none');
    expect(kept()).toBeNull();
  });

  it('a phone whose data cannot be read asks the server nothing, and does not say "nobody"', async () => {
    h.s.dbOpen = false;
    h.s.openDb = Promise.reject(new Error('disk I/O error'));
    h.s.openDb.catch(() => undefined);
    expect(await server.currentUserId()).toBeUndefined();
    expect(await server.askPlusCheck([])).toBeNull();
    expect(await server.askPlanDay(null)).toBeNull();
    expect(h.invoke).not.toHaveBeenCalled();
    expect(h.rpc).not.toHaveBeenCalled();
  });

  describe('when the app asks again', () => {
    const checks = (): number => h.ownedTokens.mock.calls.length;
    const back = async (): Promise<void> => {
      h.s.onAppState?.('active');
      await settle();
    };
    beforeEach(async () => {
      expiredOffline('u1');
      keep(record('u1'));
      sync.startPlanSync();
      await settle();
      expect(checks()).toBe(1);
    });

    it('a return after 30 seconds does not ask; a return after a minute does', async () => {
      await pass(30_000);
      await back();
      expect(checks()).toBe(1);
      await pass(30_500);
      expect(checks()).toBe(1); // the app's own timer is at 61 seconds
      await back();
      expect(checks()).toBe(2);
    });

    it('an app that stays open asks after 61 seconds, and stops after 5 times in a row', async () => {
      for (let i = 1; i <= 5; i += 1) {
        await pass(61_000);
        expect(checks()).toBe(1 + i);
      }
      await pass(61_000);
      await pass(10 * 61_000);
      expect(checks()).toBe(6);
      expect(kept()).toEqual(record('u1'));
      // R-870: with no answer after the last repeat, its return asks again only after the usual hour.
      await back();
      expect(checks()).toBe(6);
      await pass(50 * 60_000);
      await back();
      expect(checks()).toBe(7);
    });

    it('a real answer ends the repeats: the next check is an hour later', async () => {
      await pass(61_000);
      expect(checks()).toBe(2);
      signedIn('u1');
      h.s.server = { ok: true, owned: 'yearly', known: true, until: '2027-06-01', today: '2026-12-23' };
      await pass(61_000);
      expect(checks()).toBe(3);
      expect(kept()?.checkedOn).toBe('2026-12-23');
      await pass(30 * 60_000);
      await back();
      expect(checks()).toBe(3);
      await pass(31 * 60_000);
      await back();
      expect(checks()).toBe(4);
    });
  });

  describe('an account change, inside the hour too', () => {
    beforeEach(async () => {
      signedIn('u1');
      keep(record('u1'));
      h.s.server = { ok: true, owned: 'yearly', known: true, until: '2027-06-01', today: '2026-12-23' };
      sync.startPlanSync();
      await settle();
      expect(kept()?.by).toBe('u1');
      expect(h.ownedTokens).toHaveBeenCalledTimes(1);
    });

    it('sign-out: the record goes at once', async () => {
      signedOut();
      await sync.followOwnedAfterAccountChange();
      expect(kept()).toBeNull();
    });

    it('another person signs in: the record goes at once', async () => {
      signedIn('u2');
      h.s.server = { ok: true, owned: null, today: '2026-12-23' };
      await sync.followOwnedAfterAccountChange();
      expect(kept()).toBeNull();
    });

    it('sign-out while a check still waits for the server: the record goes when that check ends, not a minute later', async () => {
      let answer: () => void = () => undefined;
      h.s.serverWait = new Promise<void>((r) => (answer = r));
      const running = pb.checkOwned();
      await settle();
      expect(h.invoke).toHaveBeenCalledTimes(2);
      signedOut();
      const after = sync.followOwnedAfterAccountChange();
      await settle();
      answer();
      expect(await running).toBe('unknown');
      await after;
      expect(kept()).toBeNull();
    });

    it('Apple takes the sign-in back at the start of the app: the app signs out, and the record goes at once', async () => {
      h.s.meta.set('member_account', JSON.stringify({ userId: 'u1', email: null, name: null, since: 1, way: 'apple' }));
      const { checkAppleSignInAtStart } = await import('@/cloud/appleSignIn');
      h.fakeRN.Platform.OS = 'ios';
      try {
        h.appleState = 1; // still allowed: nothing changes
        expect(await checkAppleSignInAtStart()).toBe(false);
        await settle();
        expect(kept()?.by).toBe('u1');
        h.appleState = 0;
        expect(await checkAppleSignInAtStart()).toBe(true);
      } finally {
        h.fakeRN.Platform.OS = 'android';
      }
      expect(h.s.meta.get('member_account')).toBe('');
      await settleGone();
      expect(kept()).toBeNull();
    });

    it('the under-18 delete signs out: the record goes at once', async () => {
      const { startUnder18Delete } = await import('@/cloud/under18Run');
      expect(await startUnder18Delete(null)).toBe('deleted');
      expect(h.s.meta.get('member_account')).toBe('');
      await settleGone();
      expect(kept()).toBeNull();
    });

    it('the same person signs in again: Plus stays', async () => {
      await sync.followOwnedAfterAccountChange();
      expect(kept()?.by).toBe('u1');
    });
  });
});

describe('F462 the rest', () => {
  it('keepsUnknown: only a record of an account, and only when the sign-in is not known', () => {
    expect(pb.keepsUnknown({ by: 'u1' }, undefined)).toBe(true);
    expect(pb.keepsUnknown({ by: 'u1' }, null)).toBe(false);
    expect(pb.keepsUnknown({ by: 'u1' }, 'u1')).toBe(false);
    expect(pb.keepsUnknown({ by: 'u1' }, 'u2')).toBe(false);
    expect(pb.keepsUnknown({ by: null }, undefined)).toBe(false);
    expect(pb.keepsUnknown(null, undefined)).toBe(false);
  });

  it('NEGATIVE: with payments off on Android an account change asks nothing and changes nothing', async () => {
    h.s.live = false;
    signedOut();
    plan.useMemberPlan.getState().setBlob({ bought: { option: 'yearly', known: true, until: null, checkedOn: '2026-12-01', by: 'u1' } });
    await sync.followOwnedAfterAccountChange();
    expect(h.ownedTokens).not.toHaveBeenCalled();
    expect(plan.useMemberPlan.getState().bought?.by).toBe('u1');
  });

  it('every sign-in, the sign-out, the account delete and a dead account that the phone forgets call it', () => {
    const read = (f: string): string => readFileSync(resolve(__dirname, '../../src', f), 'utf8').replace(/\r\n/g, '\n');
    const adopt = read('cloud/account.ts');
    const body = adopt.slice(adopt.indexOf('export async function adoptSignIn'));
    expect(body.slice(0, body.indexOf('\n}\n'))).toContain('followOwnedAfterAccountChange()');
    const acc = read('store/accountStore.ts');
    expect(acc).toMatch(/function plusAfterSignOut\(\): void \{\n {2}void import\('@\/plan\/planSync'\)\n {4}\.then\(\(m\) => m\.followOwnedAfterAccountChange\(\)\)/);
    expect(acc).toMatch(/await signOutAccount\(\);\n\s+plusAfterSignOut\(\);/);
    expect(acc).toMatch(/const what = await deleteAccount\(\);\n\s+stopWatchingCloudCopy\(\);\n\s+plusAfterSignOut\(\);/);
    const gone = acc.slice(acc.indexOf('  accountForgotten: () => {'));
    expect(gone.slice(0, gone.indexOf('\n  },\n'))).toContain('plusAfterSignOut();');
  });
});
