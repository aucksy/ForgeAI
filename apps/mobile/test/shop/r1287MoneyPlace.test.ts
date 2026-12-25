/**
 * R-1287 (design 6.3): "Renew my plan" and a fee never wait for the next visit. In time they stand in the membership
 * card; late they show at once under "Check in", so "Check in" does not move. The real gate, the real hook and the real
 * fee part, on a test clock; the gym's server is a stand-in that answers after `h.wait`.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ ctx: null as unknown, wait: 0, answer: null as unknown }));
vi.mock('react', async (original) => ({
  ...(await original<object>()),
  ...(await import('../helpers/hookScreen')).hooks,
  createContext: () => ({}),
  useContext: () => h.ctx,
}));
vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove: () => undefined }) }, Linking: {}, Text: 'Text', View: 'View' }));
vi.mock('react-native-svg', () => ({ default: 'Svg', Path: 'Path', Rect: 'Rect' }));
vi.mock('qrcode-generator', () => ({ default: () => ({}) }));
vi.mock('expo-router', async () => {
  const { hooks } = await import('../helpers/hookScreen');
  return { useFocusEffect: (f: () => void) => hooks.useEffect(f, [f]) };
});
vi.mock('@/components/ui', () => ({ Card: 'Card', GhostButton: 'GhostButton', PrimaryButton: 'PrimaryButton' }));
vi.mock('@/shop/gymSectionReady', async () => ({ ...(await import('@/shop/gymHeld')), useReportReady: () => undefined }));
vi.mock('@/shop/memberPayApi', () => ({
  apiPayMine: () => new Promise((done) => setTimeout(() => done(h.answer), h.wait)),
  apiPayCheck: async () => null,
  apiPayShop: async () => null,
}));

import { useMoneyPlace } from '@/shop/gymHeld';
import { GymLate } from '@/shop/gymLate';
import { GYM_READY_KEYS, gymGate, lateStore, type GymGateState } from '@/shop/gymReady';
import { requestFromJson } from '@/shop/memberPay';
import { MembershipPayPanel } from '@/shop/PayPanel';
import { planPanelShows, planRequestButtons, type PlanRequestsAnswer } from '@/shop/planRequest';

import { fakeClock, type FakeClock } from '../helpers/fakeClock';
import { hookScreen } from '../helpers/hookScreen';

let clock: FakeClock;
beforeEach(() => {
  clock = fakeClock();
});
afterEach(() => {
  clock.stop();
  h.ctx = null;
});

/** The gate with one part of the membership card in it. */
function page<T>(draw: () => T) {
  let hidden = false;
  let again = (): void => undefined;
  const late = lateStore();
  const show = (s: GymGateState): void => {
    h.ctx = { ...s, now: s.now || hidden, away: hidden, late, look: 0 };
    again();
  };
  const gate = gymGate(show);
  show(gate.state());
  const screen = hookScreen(draw);
  again = screen.again;
  return {
    gate,
    screen,
    say: async (answered: boolean): Promise<void> => {
      for (const k of GYM_READY_KEYS) gate.report(k, answered);
      await clock.settle();
    },
    hide: async (v: boolean): Promise<void> => {
      hidden = v;
      show(gate.state());
      await clock.settle();
    },
  };
}
function money() {
  const part = { has: false };
  const p = page(() => useMoneyPlace(part.has));
  return {
    ...p,
    place: () => p.screen.now(),
    has: async (v: boolean): Promise<void> => {
      part.has = v;
      p.screen.again();
      await clock.settle();
    },
  };
}

describe('where a part about money stands', () => {
  it('in time: in the membership card', async () => {
    const t = money();
    t.gate.begin();
    await t.has(true);
    await t.say(true);
    expect(t.place()).toBe('card');
  });

  it('3 seconds after the start, on a slow line: at once, under "Check in"', async () => {
    const t = money();
    t.gate.begin();
    await clock.advance(3000);
    expect(t.gate.state().open).toBe(true);
    expect(t.place()).toBe('none');
    await t.has(true);
    expect(t.place()).toBe('below');
  });

  it('the next visit puts it into the card, in the one step of that visit', async () => {
    const t = money();
    t.gate.begin();
    await t.say(true);
    await t.has(true);
    t.gate.begin();
    await t.say(false);
    await clock.advance(400);
    expect(t.place()).toBe('below');
    await t.say(true);
    expect(t.place()).toBe('card');
  });

  it('after a tap on a push of the gym "Check in" stays too: a fee after 3 seconds stands under it', async () => {
    const t = money();
    t.gate.begin({ tap: true });
    await t.say(true);
    await clock.advance(3000);
    await t.has(true);
    expect(t.place()).toBe('below');
    await clock.advance(2000);
    expect(t.place()).toBe('below');
  });

  it('gone: it goes at once; when it comes back in the same visit it stands under "Check in"', async () => {
    const t = money();
    t.gate.begin();
    await t.has(true);
    await t.say(true);
    await t.has(false);
    expect(t.place()).toBe('none');
    await t.has(true);
    expect(t.place()).toBe('below');
  });

  it('while Shop or Leaderboard is open it goes straight into the card', async () => {
    const t = money();
    t.gate.begin();
    await t.say(true);
    await t.hide(true);
    await t.has(true);
    expect(t.place()).toBe('card');
    await t.hide(false);
    expect(t.place()).toBe('card');
  });

  it('on a page without a gate: in the card', () => {
    h.ctx = null;
    expect(hookScreen(() => useMoneyPlace(true)).now()).toBe('card');
  });
});

describe('a fee on a slow line', () => {
  const fee = requestFromJson({ id: 'pr_1', kind: 'fee', ref: null, amountP: 150000, label: 'Monthly', status: 'open', upiId: 'gym@okbank', payee: 'QA Gym' });
  const link = { memberKey: 'k', memberId: 'm' } as never;
  const drawn = (el: unknown) => el as { type: unknown; props: Record<string, unknown> } | null;

  it('that arrives after 3 seconds is seen on this visit', async () => {
    h.wait = 3000;
    h.answer = { requests: [fee], gymUpi: null };
    const t = page(() => MembershipPayPanel({ link }));
    t.gate.begin();
    await clock.advance(2900);
    expect(t.gate.state().open).toBe(true);
    expect(drawn(t.screen.now())).toBeNull();
    await clock.advance(200);
    const late = drawn(t.screen.now());
    expect(late?.type).toBe(GymLate);
    expect(late?.props.part).toBe('pay');
    expect(JSON.stringify(late?.props.children)).toContain('150000');
  });

  it('that arrives in time stands in the membership card', async () => {
    h.wait = 200;
    h.answer = { requests: [fee], gymUpi: null };
    const t = page(() => MembershipPayPanel({ link }));
    t.gate.begin();
    await clock.advance(300);
    await t.say(true);
    expect(drawn(t.screen.now())?.type).toBe('View');
  });

  it('no fee: nothing stands anywhere', async () => {
    h.wait = 3000;
    h.answer = { requests: [], gymUpi: null };
    const t = page(() => MembershipPayPanel({ link }));
    t.gate.begin();
    await clock.advance(3200);
    expect(drawn(t.screen.now())).toBeNull();
  });
});

describe('the place under "Check in"', () => {
  it('holds each part once, the plan before the fee, and tells who draws it', () => {
    const s = lateStore();
    let told = 0;
    const stop = s.onChange(() => (told += 1));
    s.set('pay', 'fee');
    s.set('plan', 'renew');
    s.set('plan', 'renew');
    expect(s.parts()).toEqual([['plan', 'renew'], ['pay', 'fee']]);
    expect(told).toBe(2);
    s.set('plan', null);
    expect(s.parts()).toEqual([['pay', 'fee']]);
    stop();
    s.set('pay', null);
    s.set('pay', null);
    expect(told).toBe(3);
  });

  it('is empty when the gym has no plan to renew and nothing to pause', () => {
    const none: PlanRequestsAnswer = { ok: true, day: '2026-12-26', plans: [], requests: [] } as never;
    expect(planPanelShows(none, planRequestButtons(none, false))).toBe(false);
    expect(planPanelShows(none, planRequestButtons(none, true))).toBe(true);
  });

  it('stands right under "Check in", and both parts use it', () => {
    const read = (f: string): string => readFileSync(path.resolve(__dirname, '../../src/shop', f), 'utf8');
    const shop = read('ShopScreen.tsx');
    const checkIn = shop.indexOf('title="Check in"');
    const place = shop.indexOf('<GymLateMoney />');
    expect(checkIn).toBeGreaterThan(0);
    expect(place).toBeGreaterThan(checkIn);
    expect(shop.indexOf('<GymTalkRow')).toBeGreaterThan(place);
    expect(read('PlanRequestPanel.tsx')).toContain('<GymLate part="plan">');
    expect(read('PayPanel.tsx')).toContain('<GymLate part="pay">');
    expect(read('gymLate.tsx')).toContain('testID="gym-late-money"');
  });
});
