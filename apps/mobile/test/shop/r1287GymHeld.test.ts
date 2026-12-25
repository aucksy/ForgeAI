/**
 * R-1287 (design 6.1): a card of the Gym tab that comes after the page is shown waits for the next visit, so "Check in"
 * stays where it is. A pull to refresh, a new visit and `newVisit()` bring it in; a tap on a gym notification lets it in
 * for 4 seconds; what is gone goes at once. The real gate and the real hook, on a test clock.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ctx = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('react', async (original) => ({
  ...(await original<object>()),
  ...(await import('../helpers/hookScreen')).hooks,
  createContext: () => ({}),
  useContext: () => ctx.value,
}));

import { GYM_READY_KEYS, gymGate, type GymGateState } from '@/shop/gymReady';
import { useGateHeld } from '@/shop/gymHeld';

import { fakeClock, type FakeClock } from '../helpers/fakeClock';
import { hookScreen } from '../helpers/hookScreen';

let clock: FakeClock;
beforeEach(() => {
  clock = fakeClock();
});
afterEach(() => {
  clock.stop();
  ctx.value = null;
});

/** One card inside the gate. */
function tab(o: { hidden?: boolean } = {}) {
  const card = { has: false, asked: false };
  let hidden = o.hidden ?? false;
  let again = (): void => undefined;
  const show = (s: GymGateState): void => {
    ctx.value = { ...s, now: s.now || hidden };
    again();
  };
  const gate = gymGate(show);
  show(gate.state());
  const screen = hookScreen(() => useGateHeld(card.has, card.asked));
  again = screen.again;
  const set = async (p: Partial<typeof card>): Promise<void> => {
    Object.assign(card, p);
    screen.again();
    await clock.settle();
  };
  const say = async (answered: boolean): Promise<void> => {
    for (const k of GYM_READY_KEYS) gate.report(k, answered);
    await clock.settle();
  };
  return {
    gate,
    set,
    say,
    seen: () => screen.now(),
    hide: async (h: boolean) => {
      hidden = h;
      show(gate.state());
      await clock.settle();
    },
    /** The page is shown without the card. */
    opened: async () => {
      gate.begin();
      await say(true);
      expect(gate.state().open).toBe(true);
    },
  };
}

describe('a card of the Gym tab', () => {
  it('in time: part of the first picture', async () => {
    const t = tab();
    t.gate.begin();
    await t.set({ has: true });
    await t.say(true);
    expect(t.seen()).toBe(true);
  });

  it('late: held; the next visit, a pull or newVisit() shows it, in the one step of that visit', async () => {
    const t = tab();
    await t.opened();
    await t.set({ has: true });
    await clock.advance(20_000);
    expect(t.seen()).toBe(false);
    t.gate.begin();
    await t.say(false);
    await clock.advance(400);
    expect(t.seen()).toBe(false);
    await t.say(true);
    expect(t.seen()).toBe(true);
  });

  it('an answer that comes in a visit shows in that same visit, also when a part never answers', async () => {
    const t = tab();
    await t.opened();
    t.gate.begin();
    await t.say(false);
    await clock.advance(900);
    await t.set({ has: true });
    expect(t.seen()).toBe(false);
    await clock.advance(600);
    expect(t.seen()).toBe(true);
  });

  it('a tap on a gym notification: a card that comes within 4 seconds shows at once, a later one waits', async () => {
    const t = tab();
    t.gate.begin({ tap: true });
    await t.say(true);
    await clock.advance(3000);
    await t.set({ has: true });
    expect(t.seen()).toBe(true);
    const u = tab();
    u.gate.begin({ tap: true });
    await u.say(true);
    await clock.advance(4100);
    await u.set({ has: true });
    expect(u.seen()).toBe(false);
  });

  it('gone: it goes at once, and does not come back in the same visit', async () => {
    const t = tab();
    t.gate.begin();
    await t.set({ has: true });
    await t.say(true);
    await t.set({ has: false });
    expect(t.seen()).toBe(false);
    await t.set({ has: true });
    expect(t.seen()).toBe(false);
  });

  it('the answer to a tap on the page ("Renew my plan") shows at once and stays', async () => {
    const t = tab();
    await t.opened();
    await t.set({ has: true, asked: true });
    expect(t.seen()).toBe(true);
    await t.set({ asked: false });
    expect(t.seen()).toBe(true);
  });

  it('while Shop or Leaderboard is open nothing is held: the card is there when she comes back', async () => {
    const t = tab();
    await t.opened();
    await t.hide(true);
    await t.set({ has: true });
    await t.hide(false);
    expect(t.seen()).toBe(true);
  });

  it('on a page without a gate nothing is held', async () => {
    ctx.value = null;
    const screen = hookScreen(() => useGateHeld(true));
    expect(screen.now()).toBe(true);
  });
});

describe('each part above and under "Check in" uses it', () => {
  const read = (f: string): string => readFileSync(path.resolve(__dirname, '../../src', f), 'utf8');
  it.each(['GymHoursRow', 'GymBusyCard', 'MachineTipCard', 'OfferCard', 'BringFriendCard', 'GymTalkRow', 'PlanRequestPanel', 'GymReportPanel', 'PayPanel'])('%s', (f) => {
    const s = read(`shop/${f}.tsx`);
    expect(s).toMatch(/const held = useGateHeld\(/);
    expect(s).toMatch(/!held\) return null;/);
  });
  it('the parts of the membership card hold the picture while they are asked', () => {
    for (const [f, key] of [['PlanRequestPanel', 'plan'], ['GymReportPanel', 'report'], ['PayPanel', 'pay']]) expect(read(`shop/${f}.tsx`)).toContain(`useReportReady('${key}', answered);`);
  });
  it('"Check in" itself waits for nothing', () => {
    const s = read('shop/ShopScreen.tsx');
    const row = s.slice(s.lastIndexOf('{/* A3 + R-228', s.indexOf('title="Check in"')), s.indexOf("onPress={() => router.push('/scan')}"));
    expect(row.length).toBeGreaterThan(100);
    expect(row).not.toMatch(/GateHeld|disabled|\? \(/);
  });
  it('a tap on a push of the gym says so before the tab opens', () => {
    expect(read('tracker/components/WorkoutPresenceHost.tsx')).toContain("if (route === '/shop') noteGymTap();");
  });
});
