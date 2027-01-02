/**
 * R-870 (openspec/changes/plus-buying-safe, design D3 and D4): a purchase carries the random code of the signed-in account
 * and of nobody else, the store's window never waits for it, and "already owned", "I already paid" and a waiting payment
 * say what is true. The app's own playBilling and plan store run; the store module and the server are fakes.
 */
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import { join } from 'node:path';

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  process.env.EXPO_PUBLIC_IPHONE_STOREKIT_TEST = '1';
  const s = { iphone: false, live: true, user: 'u1' as string | null | undefined, stuck: false, server: null as unknown, onAppState: null as ((st: string) => void) | null, late: null as ((e: { state?: string }) => void) | null, log: [] as string[] };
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
    addListener: (_: string, cb: (e: { state?: string }) => void) => {
      s.late = cb;
      return { remove: () => undefined };
    },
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
  currentUserId: async () => (h.s.stuck ? new Promise(() => undefined) : h.s.user),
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
  Object.assign(h.s, { iphone: false, live: true, user: 'u1', stuck: false, server: null, onAppState: null, log: [] });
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
  await import('@/plan/plusServer');
  await plan.useMemberPlan.persist.rehydrate();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: new Date(2026, 11, 30, 12, 0, 0) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
/** Google Play or the App Store never answers. */
const silence = (): void => {
  h.ownedTokens.mockImplementation(() => new Promise<string>(() => undefined));
};
const sold = (id: string): string =>
  JSON.stringify([
    h.s.iphone
      ? { kind: 'subscription', product: 'mettleup_plus_yearly', token: 'a.b.c', state: 'purchased', transactionId: '2000001' }
      : { kind: 'subscription', product: 'mettleup_plus', token: id, state: 'purchased' },
  ]);
const never = async (): Promise<boolean> => {
  throw new Error('the test-build question is not for a real store');
};
/** The fifth text of the newest purchase. */
const code = (): string | undefined => h.buy.mock.calls.at(-1)?.[4];

describe.each(['play', 'apple'] as const)('R-870: the code of the buyer (%s)', (store) => {
  beforeEach(async () => {
    h.s.iphone = store === 'apple';
    h.s.server = NOTHING;
    expect(await pb.checkOwned()).toBe('none'); // the page asked, so the code is known
    h.buy.mockImplementation(async () => 'cancelled');
  });

  it('goes to the store with each option, as the fifth text', async () => {
    for (const o of ['monthly', 'yearly', 'lifetime'] as const) {
      expect(await pb.buy(o, never)).toBe('cancelled');
      expect(h.buy.mock.calls.at(-1)).toHaveLength(5);
      expect(code()).toBe(TAG);
    }
  });

  it('NEGATIVE: another account, nobody, or a sign-in that is not known: no code goes', async () => {
    for (const u of ['u2', null, undefined]) {
      h.s.user = u;
      await pb.buy('yearly', never);
      expect(code()).toBe('');
    }
  });

  it('a sign-in that never answers: the window opens after 1 second, without the code', async () => {
    h.s.stuck = true;
    const b = pb.buy('yearly', never);
    await settle();
    await pass(999);
    expect(h.buy).not.toHaveBeenCalled();
    await pass(2);
    expect(await b).toBe('cancelled');
    expect(code()).toBe('');
  });

  it('a new check with another sign-in changes the code', async () => {
    h.s.user = 'u2';
    h.s.server = { ...NOTHING, tag: TAG.replace('3f0c', '4f0c') };
    await pb.checkOwned();
    await pb.buy('yearly', never);
    expect(code()).toBe(TAG.replace('3f0c', '4f0c'));
  });

  it('"already owned", and it is of another account: "other", never "we are checking"', async () => {
    h.buy.mockImplementation(async () => 'owned');
    h.ownedTokens.mockImplementation(async () => sold('t1'));
    h.s.server = OTHER;
    expect(await pb.buy('yearly', never)).toBe('other');
    h.s.server = YEAR;
    expect(await pb.buy('yearly', never)).toBe('owned');
  });

  it('"I already paid": found, waiting, of another account, nothing, no answer', async () => {
    const say = async (server: unknown): Promise<string> => {
      h.s.server = server;
      return pb.restore();
    };
    expect(await say(YEAR)).toBe('found');
    expect(await say(WAITS)).toBe('pending');
    expect(await say(OTHER)).toBe('other');
    expect(await say(NOTHING)).toBe('none');
    silence();
    h.s.server = NOTHING;
    const r = pb.restore();
    await settle();
    await pass(8_001);
    expect(await r).toBe('unavailable');
  });

  it('a purchase that went through keeps the store in the record', async () => {
    h.buy.mockImplementation(async () => 'bought');
    h.ownedTokens.mockImplementation(async () => sold('t1'));
    h.s.server = null;
    expect(await pb.buy('yearly', never)).toBe('bought');
    expect(plan.useMemberPlan.getState().bought?.store).toBe(store === 'apple' ? 'apple' : undefined);
    await pb.checkOwned(true);
    expect(plan.useMemberPlan.getState().bought).toMatchObject({ option: 'yearly' });
  });
});

describe('R-870: with no code yet', () => {
  it('no check was made: the purchase goes at once, the sign-in is not read', async () => {
    h.s.stuck = true;
    h.buy.mockImplementation(async () => 'cancelled');
    expect(await pb.buy('monthly', never)).toBe('cancelled');
    expect(h.buy.mock.calls.at(-1)).toEqual(['monthly', 'mettleup_plus', 'monthly', 'mettleup_plus_lifetime', '']);
  });
});

describe('R-870: the made-up store of test builds', () => {
  beforeEach(async () => {
    h.s.server = NOTHING;
    expect(await pb.checkOwned()).toBe('none'); // this account has a code, so a purchase could ask for it
    h.askPlusCheck.mockClear();
    Object.assign(h.s, { live: false, stuck: true }); // buying is off, and the sign-in never answers
    plan.setQaPlanBuild(true);
    expect(pb.storeKind()).toBe('standIn');
  });

  it('each option is bought at once: no code, no store and no server is asked', async () => {
    for (const o of ['monthly', 'yearly', 'lifetime'] as const) {
      expect(await pb.buy(o, async () => true)).toBe('bought');
      expect(plan.useMemberPlan.getState().bought?.option).toBe(o);
    }
    expect(h.buy).not.toHaveBeenCalled();
    expect(h.askPlusCheck).not.toHaveBeenCalled();
  });

  it('NEGATIVE: "no" in its box buys nothing', async () => {
    expect(await pb.buy('yearly', async () => false)).toBe('cancelled');
    expect(plan.useMemberPlan.getState().bought).toBeNull();
    expect(h.buy).not.toHaveBeenCalled();
  });
});

describe('R-870 iPhone: a purchase that waits for a parent (Ask to Buy)', () => {
  // Apple's list never names such a purchase: the real list stays empty, so the phone itself remembers it.
  const HOUR = 60 * 60_000;
  const ask = async (): Promise<void> => {
    h.s.iphone = true;
    h.s.server = NOTHING;
    h.buy.mockImplementation(async () => 'pending');
    expect(await pb.buy('yearly', never)).toBe('pending');
    await settle();
  };

  it('each check says "waiting" for 24 hours, also after the app starts again; then the page may sell', async () => {
    await ask();
    expect(await pb.checkOwned()).toBe('pending');
    expect(pb.waitsElsewhere()).toBe(false);
    const { cleanPlan } = await import('@/plan/memberPlan');
    expect(cleanPlan(JSON.parse(JSON.stringify(plan.useMemberPlan.getState()))).askedAt).toBe(Date.now());
    await pass(24 * HOUR - 1);
    expect(await pb.checkOwned()).toBe('pending');
    await pass(1);
    expect(await pb.checkOwned()).toBe('none');
  });

  it('the parent answers: the note goes, and the check says what is true', async () => {
    await ask();
    pb.onLatePurchase(() => undefined);
    h.s.late?.({ state: 'other' }); // a refund of another purchase
    expect(await pb.checkOwned()).toBe('pending');
    h.s.late?.({ state: 'bought' });
    expect(plan.useMemberPlan.getState().askedAt).toBeNull();
    expect(await pb.checkOwned()).toBe('none');
  });

  it('Plus came some other way: "owned", and the note goes', async () => {
    await ask();
    h.s.server = YEAR;
    expect(await pb.checkOwned()).toBe('owned');
    expect(plan.useMemberPlan.getState().askedAt).toBeNull();
  });

  it('NEGATIVE: a clock that was set back does not make it wait; another account is still said; Android keeps no note', async () => {
    await ask();
    h.s.server = OTHER;
    expect(await pb.checkOwned()).toBe('other');
    h.s.server = NOTHING;
    vi.setSystemTime(new Date(2026, 11, 29, 12, 0, 0));
    expect(await pb.checkOwned()).toBe('none');
    plan.useMemberPlan.getState().setBlob({ askedAt: null });
    h.s.iphone = false;
    await pb.buy('yearly', never);
    expect(plan.useMemberPlan.getState().askedAt).toBeNull();
  });
});

describe('R-870: what a purchase answer means', () => {
  it('buyOutcome: "other" only for "already owned"; money that may have moved stays "checking"', () => {
    expect(pb.buyOutcome('owned', true, true)).toBe('owned');
    expect(pb.buyOutcome('owned', false, true)).toBe('other');
    expect(pb.buyOutcome('owned', false)).toBe('checking');
    expect(pb.buyOutcome('unclear', false, true)).toBe('checking');
    expect(pb.buyOutcome('failed', false, true)).toBe('failed');
  });
});

describe('R-870: the native parts of both phones', () => {
  const read = (f: string): string => readFileSync(join(__dirname, '../../modules/forge-billing', f), 'utf8').replace(/\r\n/g, '\n');

  it('Android gives the code to Google only when it is a code, and a check confirms nothing by itself', () => {
    const kt = read('android/src/main/java/com/forgeai/billing/ForgeBillingModule.kt');
    expect(kt).toMatch(/AsyncFunction\("buy"\) \{ option: String, sub: String, plan: String, lifetime: String, account: String, promise: Promise ->/);
    expect(kt).toMatch(/if \(isCode\(account\)\) flow\.setObfuscatedAccountId\(account\)/);
    const tokens = kt.slice(kt.indexOf('AsyncFunction("ownedTokens")'), kt.indexOf('AsyncFunction("acknowledgeOwned")'));
    expect(tokens.length).toBeGreaterThan(500);
    expect(tokens).not.toMatch(/acknowledge\(/);
    // A late message with nobody waiting is not confirmed there: the check that follows does it.
    const late = kt.slice(kt.indexOf('val listener = PurchasesUpdatedListener'), kt.indexOf('private fun billing('));
    expect(late).toMatch(/if \(p != null\) \{\n\s+list\.forEach \{ acknowledge\(it\) \}/);
    expect(late.match(/acknowledge\(/g)).toHaveLength(1);
    expect(kt).toMatch(/unconfirmed\.partition \{ all \|\| it\.purchaseTime < limit \}/);
    expect(kt).toMatch(/CONFIRM_AFTER_MS = 24 \* 60 \* 60 \* 1000L/);
  });

  it('iPhone signs the code into both purchase calls', () => {
    const swift = read('ios/ForgeBillingModule.swift');
    expect(swift).toMatch(/purchase\(productId, UUID\(uuidString: account\)\)/);
    expect(swift).toMatch(/options\.insert\(\.appAccountToken\(account\)\)/);
    expect(swift).toMatch(/product\.purchase\(confirmIn: scene, options: options\)/);
    expect(swift).toMatch(/product\.purchase\(options: options\)/);
  });
});
