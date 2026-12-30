/**
 * R-870 (openspec/changes/plus-buying-safe, design D8): each phone reads its own switch. Buying in Google Play can go on
 * while the iPhone waits for Apple, and the other way round. The app itself is asked here: every place that reads a switch
 * gives its answer with the other phone's switch off and on.
 */
import Module from 'node:module';

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { planOnThisPhone } from '@forgeai/theme';

const h = vi.hoisted(() => ({ iphone: false, android: false, apple: false, asked: [] as unknown[] }));
vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@forgeai/theme', async (orig) => ({
  ...((await orig()) as object),
  get MEMBER_PAYMENTS_LIVE() {
    return h.android;
  },
  get IPHONE_PAYMENTS_LIVE() {
    return h.apple;
  },
}));
vi.mock('@/lib/onIphone', () => ({ onIphone: () => h.iphone }));
vi.mock('@/components/ui/confirmStore', () => ({
  askConfirm: async (q: unknown) => {
    h.asked.push(q);
    return false;
  },
}));
vi.mock('@/db', () => ({ initDb: async () => undefined, getDb: () => { throw new Error('not used here'); }, getMeta: async () => null, setMeta: async () => undefined }));

import { explainLocked } from '@/plan/locked';
import { connectCardShown, iphonePaymentsLiveHere, planLabelShown, plusPageOpen, plusRowShown } from '@/plan/memberPlan';
import { splitOnThisPhone } from '@/plan/memberPlanStore';
import { buyingLiveHere, storeKind } from '@/plan/playBilling';
import { plusWords } from '@/onboarding/plusWords';

// The native module is loaded with require() inside a function, which vi.mock does not reach (as f462PlusStays).
const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const realLoad = loader._load;
loader._load = function (this: unknown, request: string, ...rest: unknown[]) {
  if (request === 'expo-modules-core') return { requireOptionalNativeModule: (n: string) => (n === 'ForgeBilling' ? {} : null) };
  return realLoad.call(this, request, ...rest);
};
afterAll(() => {
  loader._load = realLoad;
});
beforeEach(() => Object.assign(h, { iphone: false, android: false, apple: false, asked: [] }));

const BOTH = [false, true];

/** What this phone does with the two switches in this position, asked at every place of the app that reads one. */
async function answers(iphone: boolean, android: boolean, apple: boolean): Promise<Record<string, unknown>> {
  Object.assign(h, { iphone, android, apple, asked: [] });
  await explainLocked('calculators', () => undefined);
  return {
    split: splitOnThisPhone(),
    buys: buyingLiveHere(),
    store: storeKind(),
    page: plusPageOpen({ page: 'plus', qaBuild: false, iphone, why: 'free' }),
    row: plusRowShown('free', iphone),
    pill: planLabelShown({ all: true, why: 'gift' }, iphone),
    card: connectCardShown({ all: true, why: 'bought', option: 'yearly' }, iphone),
    words: plusWords(iphone).lead,
    locked: h.asked,
  };
}

describe('R-870: each phone reads its own switch', () => {
  it('iPhone: the same answer for both values of the Android switch', () => {
    for (const gate of BOTH)
      for (const iphone of BOTH)
        for (const prices of BOTH) {
          const want = { split: gate && iphone, buyShown: gate && iphone && prices };
          for (const android of BOTH) expect(planOnThisPhone('ios', gate, android, iphone, prices)).toEqual(want);
        }
  });

  it('Android: the same answer for both values of the iPhone switch and with or without Apple prices', () => {
    for (const gate of BOTH)
      for (const android of BOTH) {
        const want = { split: gate, buyShown: gate && android };
        for (const iphone of BOTH) for (const prices of BOTH) expect(planOnThisPhone('android', gate, android, iphone, prices)).toEqual(want);
      }
  });

  it('the app on an iPhone: Google Play goes live and nothing changes, with Apple off and with Apple on', async () => {
    for (const apple of BOTH) expect(await answers(true, true, apple)).toEqual(await answers(true, false, apple));
  });

  it('the app on Android: Apple goes live and nothing changes, with Google Play off and on', async () => {
    for (const android of BOTH) expect(await answers(false, android, true)).toEqual(await answers(false, android, false));
  });

  it('its own switch does open the store of each phone', async () => {
    expect(await answers(true, true, false)).toMatchObject({ split: false, buys: false, store: 'none', page: false, row: false, pill: false, card: false });
    expect(await answers(true, false, true)).toMatchObject({ split: true, buys: true, store: 'apple', page: true, row: true, pill: true, card: true });
    expect(iphonePaymentsLiveHere()).toBe(true);
    expect(await answers(false, false, true)).toMatchObject({ buys: false, store: 'none' });
    expect(await answers(false, true, false)).toMatchObject({ buys: true, store: 'play' });
  });
});
