/**
 * R-870 (openspec/changes/plus-buying-safe, design D1): the store's answer against our server's answer, box by box, for
 * Google Play (Android) and Apple (iPhone). A silent store is never "owns nothing"; no clear answer is asked again by
 * itself, whoever asked. The app's own playBilling, planSync and plan store run; the store module and the server are fakes.
 */
import Module from 'node:module';

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PlanBought } from '@/plan/memberPlan';

const h = vi.hoisted(() => {
  process.env.EXPO_PUBLIC_IPHONE_STOREKIT_TEST = '1';
  const s = { iphone: false, live: true, user: 'u1' as string | null | undefined, server: null as unknown, onAppState: null as ((st: string) => void) | null, log: [] as string[] };
  return {
    s,
    fakeRN: {
      default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
      AppState: {
        currentState: 'active',
        addEventListener: (_: string, cb: (st: string) => void) => {
          s.onAppState = cb;
          return { remove: () => undefined };
        },
      },
      Platform: { OS: 'android' },
    },
    ownedTokens: vi.fn<(...a: string[]) => Promise<string>>(async () => '[]'),
    buy: vi.fn<(...a: string[]) => Promise<string>>(async () => 'cancelled'),
    finish: vi.fn<(id: string) => Promise<string>>(async () => 'finished'),
    acknowledgeOwned: vi.fn<(all: boolean) => Promise<string>>(async (all) => {
      s.log.push(`ack ${String(all)}`);
      return '';
    }),
    storeKitTestLaunch: () => true,
    askPlusCheck: vi.fn<(t: unknown) => Promise<unknown>>(async () => {
      s.log.push('server');
      return s.server;
    }),
  };
});
vi.mock('react-native', () => h.fakeRN);
vi.mock('@react-native-async-storage/async-storage', () => h.fakeRN);
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@/lib/onIphone', () => ({ onIphone: () => h.s.iphone }));
vi.mock('@forgeai/theme', async (orig) => ({
  ...((await orig()) as object),
  get MEMBER_PAYMENTS_LIVE() {
    return h.s.live;
  },
}));
vi.mock('@/plan/plusServer', () => ({
  currentUserId: async () => h.s.user,
  askPlusCheck: h.askPlusCheck,
  askPlanDay: async () => null,
  askPlusLife: async () => null,
  lifeUserId: async () => null,
}));
vi.mock('@/db', () => ({ initDb: async () => undefined, getDb: () => { throw new Error('not used here'); }, getMeta: async () => null, setMeta: async () => undefined }));
vi.mock('@/shop/gymStore', () => ({ useGymShop: { getState: () => ({ link: null }), subscribe: () => () => undefined, persist: { hasHydrated: () => true } } }));
vi.mock('@/tracker/store/activeWorkoutStore', () => ({ useActiveWorkout: { getState: () => ({ active: false, hydrated: true }), subscribe: () => () => undefined } }));
vi.mock('@/tracker/services/restCard', () => ({ setWatchLock: () => undefined }));

// The native module is loaded with require() inside a function, which vi.mock does not reach (as f462PlusStays).
const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const realLoad = loader._load;
loader._load = function (this: unknown, request: string, ...rest: unknown[]) {
  if (request === 'expo-modules-core') return { requireOptionalNativeModule: (n: string) => (n === 'ForgeBilling' ? h : null) };
  return realLoad.call(this, request, ...rest);
};
afterAll(() => {
  loader._load = realLoad;
});

let plan: typeof import('@/plan/memberPlanStore');
let pb: typeof import('@/plan/playBilling');
let sync: typeof import('@/plan/planSync');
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
    for (let i = 0; i < 40; i += 1) await new Promise<void>((r) => setImmediate(r));
  } while (checkRuns() && performance.now() < end);
}
async function pass(ms: number): Promise<void> {
  vi.advanceTimersByTime(ms);
  await settle();
}

const TAG = '3f0c1b52-8a4e-4a53-9d1f-2b7c6a5e4d10';
const NOTHING = { ok: true, owned: null, known: false, until: null, today: '2026-12-30', tag: TAG };
const YEAR = { ok: true, owned: 'yearly', known: true, until: '2027-06-01', today: '2026-12-30', tag: TAG };
const OTHER = { ...NOTHING, other: true, help: '3f0c1b52-9f8e7d6c' };
const WAITS = { ...NOTHING, waiting: true };

beforeEach(async () => {
  Object.assign(h.s, { iphone: false, live: true, user: 'u1', server: null, onAppState: null, log: [] });
  h.ownedTokens.mockReset();
  h.ownedTokens.mockImplementation(async () => '[]');
  h.buy.mockReset();
  h.acknowledgeOwned.mockClear();
  h.askPlusCheck.mockClear();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.resetModules();
  plan = await import('@/plan/memberPlanStore');
  pb = await import('@/plan/playBilling');
  endedCall = undefined;
  pb.onOwnedAnswer(() => {
    endedCall = h.ownedTokens.mock.calls.at(-1);
  });
  sync = await import('@/plan/planSync');
  await import('@/plan/plusServer');
  await plan.useMemberPlan.persist.rehydrate();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: new Date(2026, 11, 30, 12, 0, 0) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const keep = (b: PlanBought | null): void => plan.useMemberPlan.getState().setBlob({ bought: b, trialStartedOn: '2026-01-01' });
const kept = (): PlanBought | null => plan.useMemberPlan.getState().bought;
/** Google Play or the App Store never answers. */
const silence = (): void => {
  h.ownedTokens.mockImplementation(() => new Promise<string>(() => undefined));
};
/** One check, with the clock moved past the store's 8 seconds. */
async function check(): Promise<string> {
  const c = pb.checkOwned();
  await settle();
  await pass(8_001);
  return c;
}

describe.each(['play', 'apple'] as const)('R-870: the store against the server (%s)', (store) => {
  const rec = (by: string | null, more: Partial<PlanBought> = {}): PlanBought => ({ option: 'yearly', known: true, until: '2027-06-01', checkedOn: '2026-12-29', by, ...more });
  const row = (state: 'purchased' | 'pending'): string =>
    JSON.stringify([
      store === 'apple'
        ? { kind: 'subscription', product: 'mettleup_plus_yearly', token: 'a.b.c', state, transactionId: '2000001' }
        : { kind: 'subscription', product: 'mettleup_plus', token: 't1', state },
    ]);
  const say = (json: string): void => void h.ownedTokens.mockImplementation(async () => json);
  beforeEach(() => {
    h.s.iphone = store === 'apple';
    expect(pb.storeKind()).toBe(store);
  });

  it('the server says "owns": its plan counts, also with a silent store; the record names the store that sold it', async () => {
    silence();
    h.s.server = { ...YEAR, store: store === 'apple' ? 'google' : 'apple' };
    expect(await check()).toBe('owned');
    expect(kept()).toMatchObject({ option: 'yearly', until: '2027-06-01', by: 'u1' });
    expect(kept()?.store).toBe(store === 'apple' ? undefined : 'apple'); // bought on the other phone
    h.s.server = YEAR; // an older server names no store: this phone's own counts
    expect(await check()).toBe('owned');
    expect(kept()?.store).toBe(store === 'apple' ? 'apple' : undefined);
  });

  it('both answer "nothing": the record goes, and the page may sell', async () => {
    keep(rec(null));
    h.s.server = NOTHING;
    expect(await check()).toBe('none');
    expect(kept()).toBeNull();
  });

  it('a silent store and "owns nothing": a record of this phone stays, and it is "could not check"', async () => {
    silence();
    h.s.server = NOTHING;
    keep(rec(null));
    expect(await check()).toBe('unknown');
    expect(kept()).toEqual(rec(null));
  });

  it('the same after 7 days: it goes on day 8', async () => {
    silence();
    h.s.server = NOTHING;
    keep(rec(null, { checkedOn: '2026-12-23' }));
    expect(await check()).toBe('unknown');
    expect(kept()).not.toBeNull();
    keep(rec(null, { checkedOn: '2026-12-22' }));
    expect(await check()).toBe('unknown');
    expect(kept()).toBeNull();
  });

  it("a silent store and \"owns nothing\": a record that the server checked for this account goes; no record stays none", async () => {
    silence();
    h.s.server = NOTHING;
    keep(rec('u1'));
    expect(await check()).toBe('unknown');
    expect(kept()).toBeNull();
    expect(await check()).toBe('unknown');
  });

  it("another account's purchase: said, the record goes, and the help code is there until the next check", async () => {
    say(row('purchased'));
    keep(rec(null));
    h.s.server = OTHER;
    expect(await check()).toBe('other');
    expect(kept()).toBeNull();
    expect(pb.helpCode()).toBe('3f0c1b52-9f8e7d6c');
    h.s.server = { ...OTHER, help: '<b>no</b>' };
    expect(await check()).toBe('other');
    expect(pb.helpCode()).toBeNull();
  });

  it('the store says "owns" and the server gives no answer: Plus is open (UNCLEAR, BUSY, away)', async () => {
    say(row('purchased'));
    for (const a of [null, { error: 'UNCLEAR' }, { error: 'BUSY' }]) {
      keep(null);
      h.s.server = a;
      expect(await check()).toBe('owned');
      expect(kept()?.by).toBeNull();
      expect(kept()?.store).toBe(store === 'apple' ? 'apple' : undefined);
    }
  });

  it('nothing in the store and no answer of the server: a record of this account stays "owned"', async () => {
    keep(rec('u1'));
    expect(await check()).toBe('owned');
    expect(kept()).toEqual(rec('u1'));
  });

  it('the same with a record that is over: nobody knows if the plan goes on, so it is "could not check"', async () => {
    keep(rec('u1', { until: '2026-12-20' }));
    expect(await check()).toBe('unknown');
    expect(kept()).toEqual(rec('u1', { until: '2026-12-20' }));
  });

  it('nothing in the store, no answer, no record: "could not check" while somebody is signed in or it is not known', async () => {
    expect(await check()).toBe('unknown');
    h.s.user = undefined;
    expect(await check()).toBe('unknown');
  });

  it('nobody signed in: the store alone answers, and the page may sell', async () => {
    h.s.user = null;
    keep(rec(null));
    expect(await check()).toBe('none');
    expect(kept()).toBeNull();
    expect(h.askPlusCheck).not.toHaveBeenCalled();
  });

  it('nobody answers: the record stays', async () => {
    silence();
    keep(rec(null));
    expect(await check()).toBe('unknown');
    expect(kept()).toEqual(rec(null));
  });

  it('a waiting payment: in this store, or on another phone', async () => {
    say(row('pending'));
    for (const a of [NOTHING, WAITS, null]) {
      h.s.server = a;
      expect(await check()).toBe('pending');
      expect(pb.waitsElsewhere()).toBe(false);
    }
    say('[]');
    h.s.server = WAITS;
    expect(await check()).toBe('pending');
    expect(pb.waitsElsewhere()).toBe(true);
    silence();
    expect(await check()).toBe('pending');
    expect(pb.waitsElsewhere()).toBe(true);
  });

  it('F462 stays in front: with the sign-in not known, the record of an account never goes', async () => {
    h.s.user = undefined;
    say(row('purchased'));
    for (const a of [NOTHING, OTHER, WAITS]) {
      keep(rec('u1'));
      h.s.server = a;
      expect(await check()).toBe('unknown');
      expect(kept()).toEqual(rec('u1'));
    }
  });
});

describe('R-870 Android: the purchases are confirmed after the server answered', () => {
  const paid = JSON.stringify([{ kind: 'subscription', product: 'mettleup_plus', token: 't1', state: 'purchased' }]);
  beforeEach(() => void h.ownedTokens.mockImplementation(async () => paid));

  it('all of them after a good answer; only the old ones when the server gave none', async () => {
    h.s.server = YEAR;
    await check();
    h.s.server = OTHER;
    await check();
    h.s.server = { error: 'UNCLEAR' };
    await check();
    h.s.server = null;
    await check();
    expect(h.s.log).toEqual(['server', 'ack true', 'server', 'ack true', 'server', 'ack false', 'server', 'ack false']);
  });

  it('one purchase was good and another was not kept: only the old ones; nobody signed in: all, whatever the server says', async () => {
    h.s.server = { ...YEAR, trouble: true };
    expect(await check()).toBe('owned');
    h.s.user = null;
    await check();
    expect(h.s.log).toEqual(['server', 'ack false', 'server', 'ack true']);
  });

  it('NEGATIVE: Google Play failing to confirm changes no answer; a silent store has nothing to confirm', async () => {
    h.acknowledgeOwned.mockImplementationOnce(async () => {
      throw new Error('no Google Play');
    });
    h.s.server = YEAR;
    expect(await check()).toBe('owned');
    h.acknowledgeOwned.mockClear();
    silence();
    await check();
    expect(h.acknowledgeOwned).not.toHaveBeenCalled();
  });

  it('iPhone has no such call', async () => {
    h.s.iphone = true;
    h.s.server = NOTHING;
    await check();
    expect(h.acknowledgeOwned).not.toHaveBeenCalled();
  });
});

describe('R-870: no answer is asked again by itself', () => {
  const asks = (): number => h.askPlusCheck.mock.calls.length;
  beforeEach(async () => {
    h.s.server = NOTHING;
    keep(null);
    sync.startPlanSync();
    await settle();
    expect(asks()).toBe(1);
    h.s.server = null; // from now on our server is away
  });

  it('after a check of the Plan page, "I already paid" or a purchase: about a minute later, at most 5 times, then once an hour', async () => {
    expect(await pb.checkOwned()).toBe('unknown');
    expect(asks()).toBe(2);
    for (let i = 1; i <= 5; i += 1) {
      await pass(61_000);
      expect(asks()).toBe(2 + i);
    }
    await pass(10 * 61_000);
    h.s.onAppState?.('active');
    await settle();
    expect(asks()).toBe(7);
    await pass(60 * 60_000);
    h.s.onAppState?.('active');
    await settle();
    expect(asks()).toBe(8);
  });

  it('a purchase after the last repeat: the repeats start anew', async () => {
    await pb.checkOwned();
    for (let i = 0; i < 6; i += 1) await pass(61_000);
    expect(asks()).toBe(7); // the page's own one and 5 repeats
    h.buy.mockImplementation(async () => 'unclear');
    await pb.buy('yearly', async () => false);
    const now = asks();
    for (let i = 1; i <= 5; i += 1) {
      await pass(61_000);
      expect(asks()).toBe(now + i);
    }
    await pass(5 * 61_000);
    expect(asks()).toBe(now + 5);
  });

  it('a phone whose store never answers, and the server knows no purchase: at most 5 repeats, then once an hour', async () => {
    silence();
    h.s.server = NOTHING;
    const first = pb.checkOwned();
    await settle();
    await pass(8_001);
    expect(await first).toBe('unknown');
    for (let i = 0; i < 12; i += 1) {
      await pass(61_000);
      await pass(8_001);
    }
    expect(asks()).toBe(7);
  });

  it('"I already paid" says "not available", and the repeat follows', async () => {
    expect(await pb.restore()).toBe('unavailable');
    await pass(61_000);
    expect(asks()).toBe(3);
  });

  it('after a purchase with no clear end', async () => {
    h.buy.mockImplementation(async () => 'unclear');
    expect(await pb.buy('yearly', async () => false)).toBe('checking');
    const now = asks();
    await pass(61_000);
    expect(asks()).toBe(now + 1);
  });

  it('a real answer ends the repeats, and every listener hears it; a listener that stopped does not', async () => {
    const heard: string[] = [];
    const stop = pb.onOwnedAnswer((c) => heard.push(c));
    await pb.checkOwned();
    h.s.server = YEAR;
    await pass(61_000);
    expect(heard).toEqual(['unknown', 'owned']);
    const now = asks();
    await pass(10 * 61_000);
    expect(asks()).toBe(now);
    stop();
    await pb.checkOwned();
    expect(heard).toHaveLength(2);
  });

  it('NEGATIVE: a listener that breaks never breaks the check', async () => {
    pb.onOwnedAnswer(() => {
      throw new Error('broken');
    });
    h.s.server = YEAR;
    expect(await pb.checkOwned()).toBe('owned');
  });
});

describe("R-870: reading the server's answer", () => {
  it('a purchase whose text is too long to send: the store gave "no answer", never "owns nothing"', () => {
    const row = (n: number): string => JSON.stringify([{ kind: 'subscription', product: 'p', token: 'x'.repeat(n), state: 'purchased' }]);
    expect(pb.playOwned(row(4096))?.tokens).toHaveLength(1);
    expect(pb.playOwned(row(4097))).toBeNull();
    expect(pb.playOwned(row(16_000), 'apple')?.tokens).toHaveLength(1);
    expect(pb.playOwned(row(16_001), 'apple')).toBeNull();
  });

  it('serverOwned: other, waiting, the store; an owned plan counts more', () => {
    expect(pb.serverOwned(OTHER)).toBe('other');
    expect(pb.serverOwned(WAITS)).toBe('waits');
    expect(pb.serverOwned({ ...NOTHING, other: 'yes', waiting: 1 })).toBe('none');
    expect(pb.serverOwned({ ...YEAR, other: true, store: 'google' })).toMatchObject({ option: 'yearly', store: 'google' });
    expect(pb.serverOwned({ ...YEAR, store: 'other' })).not.toHaveProperty('store');
    expect(pb.serverOwned({ error: 'BUSY' })).toBeNull();
  });

  it('buyerTagOf and helpCodeOf take only their own form', () => {
    expect(pb.buyerTagOf(YEAR)).toBe(TAG);
    for (const a of [null, {}, { tag: TAG }, { ok: true, tag: 'me@example.test' }, { ok: true, tag: TAG.toUpperCase() }]) expect(pb.buyerTagOf(a)).toBeNull();
    expect(pb.helpCodeOf('3f0c1b52-9f8e7d6c')).toBe('3f0c1b52-9f8e7d6c');
    for (const v of [null, '', '3f0c1b52', '3f0c1b52-9f8e7d6c ', ['3f0c1b52-9f8e7d6c']]) expect(pb.helpCodeOf(v)).toBeNull();
  });
});
