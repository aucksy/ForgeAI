/**
 * onboarding-signup-fixes task 1.7 (design D9, F433, review A4 and C2): the Gym part shows one "Loading your gym…"
 * row until its 9 parts have their first answer, or 1,500 ms after the gate drew (R-1287, was 4,000); then all at once,
 * and never hidden again (pull to refresh). The phone test lane has no React Native render (Build note 1), so the rule
 * is tested pure and the wiring by reading the screen source; each screen is proven on a phone by its UAT flow (task
 * 5.1). R-1287: the visits of the page run here on a test clock; the cards that wait: r1287GymHeld.test.ts.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GYM_LATE_KEYS, GYM_QUIET_MS, GYM_READY_CAP_MS, GYM_READY_KEYS, GYM_READY_WORDS, GYM_TAP_CAP_MS, gymGate, gymReady, noteGymTap, onGymTap, takeGymTap, type GymGateState, type GymReadyKey } from '@/shop/gymReady';

import { fakeClock, type FakeClock } from '../helpers/fakeClock';

const SRC = path.resolve(__dirname, '../../src');
const read = (rel: string): string => readFileSync(path.join(SRC, rel), 'utf8');

const ALL = new Set<string>(GYM_READY_KEYS);
const without = (k: string): Set<string> => new Set(GYM_READY_KEYS.filter((x) => x !== k));
const T0 = 1_000_000;

describe('the pure rule (gymReady)', () => {
  it('waits for exactly the 9 parts, with a 1,500 ms cap and the design words', () => {
    expect([...GYM_READY_KEYS]).toEqual(['membership', 'busy', 'tip', 'offer', 'friend', 'hours', 'message', 'diet', 'check-in']);
    expect(GYM_READY_CAP_MS).toBe(1500);
    expect(GYM_READY_WORDS.loading).toBe('Loading your gym…');
  });

  it('all parts answered: ready at once, before the cap (switched-off cards: no wait)', () => {
    expect(gymReady(ALL, T0, T0)).toBe(true);
    expect(gymReady(ALL, T0, T0 + 10)).toBe(true);
  });

  it('negative: one part missing is not ready (owner case F433: "Check in" never shows alone first)', () => {
    for (const k of GYM_READY_KEYS) expect(gymReady(without(k), T0, T0 + 100), k).toBe(false);
    expect(gymReady(new Set(['busy', 'tip', 'offer', 'friend', 'hours', 'message', 'diet', 'check-in']), T0, T0)).toBe(false);
  });

  it('the cap is 1,500 ms after the gate drew: 1,499 not ready, 1,500 ready (slow network)', () => {
    expect(gymReady(new Set(), T0, T0 + 1499)).toBe(false);
    expect(gymReady(without('membership'), T0, T0 + 1499)).toBe(false);
    expect(gymReady(new Set(), T0, T0 + 1500)).toBe(true);
    expect(gymReady(without('membership'), T0, T0 + 1501)).toBe(true);
  });

  it('the wait starts when the gate draws, not when the Shop screen opened (Shop part first)', () => {
    const shopOpened = T0;
    const gymPartDrawn = T0 + 60_000;
    expect(gymReady(new Set(), gymPartDrawn, gymPartDrawn + 100)).toBe(false);
    expect(gymReady(new Set(), shopOpened, gymPartDrawn + 100)).toBe(true);
  });

  it('a new gate starts fresh: a new drawnAt and an empty set are not ready, though the old gate was', () => {
    expect(gymReady(ALL, T0, T0)).toBe(true);
    const next = T0 + 120_000;
    expect(gymReady(new Set(), next, next + 50)).toBe(false);
  });

  it('negative: a key that is not one of the 9 never makes it ready', () => {
    expect(gymReady(new Set(['shop', 'board', 'orders']), T0, T0 + 100)).toBe(false);
  });
});

describe('the visits of the page (gymGate)', () => {
  let clock: FakeClock;
  beforeEach(() => {
    clock = fakeClock();
    takeGymTap();
  });
  afterEach(() => clock.stop());

  function page() {
    const draws: GymGateState[] = [];
    const gate = gymGate((s) => draws.push(s));
    const say = (keys: readonly GymReadyKey[], answered = true): void => keys.forEach((k) => gate.report(k, answered));
    return { gate, draws, say, now: () => gate.state() };
  }
  const REST = GYM_READY_KEYS.filter((k) => k !== 'busy' && k !== 'tip');

  it('a quick answer: one step, no loading row', async () => {
    const p = page();
    p.gate.begin();
    await clock.advance(GYM_QUIET_MS - 1);
    p.say(GYM_READY_KEYS);
    await clock.advance(5000);
    expect(p.draws).toEqual([{ ready: true, loading: false, open: true, now: false }]);
  });

  it('the loading row comes after 0.1 seconds, and all parts at 1.5 seconds at the latest, in one step', async () => {
    const p = page();
    p.gate.begin();
    await clock.advance(GYM_QUIET_MS - 1);
    expect(p.draws).toEqual([]);
    await clock.advance(1);
    expect(p.now()).toMatchObject({ ready: false, loading: true });
    await clock.advance(GYM_READY_CAP_MS - GYM_QUIET_MS - 1);
    expect(p.now().ready).toBe(false);
    await clock.advance(1);
    expect(p.draws).toEqual([
      { ready: false, loading: true, open: false, now: false },
      { ready: true, loading: false, open: true, now: false },
    ]);
  });

  it('no internet: the copies on the phone answer, the parts that need the gym fail; the page is there at once', async () => {
    const p = page();
    p.gate.begin();
    p.say(REST);
    await clock.advance(100);
    expect(p.now().ready).toBe(false);
    p.say(['busy', 'tip']); // their reads gave up: no internet
    expect(p.now()).toMatchObject({ ready: true, open: true });
  });

  it('a part of the membership card that is still asked holds the first picture, never past the limit', async () => {
    for (const comes of [true, false]) {
      const p = page();
      p.gate.begin();
      p.gate.report(GYM_LATE_KEYS[2], false);
      p.say(GYM_READY_KEYS);
      await clock.advance(400);
      expect(p.now().ready).toBe(false);
      if (comes) p.gate.report('pay', true);
      else await clock.advance(1100);
      expect(p.now().ready).toBe(true);
      p.gate.stop();
    }
    // It left the page (the copy of the phone took the place): nothing waits for it.
    const p = page();
    p.gate.begin();
    p.gate.report('pay', false);
    p.say(GYM_READY_KEYS);
    p.gate.forget('pay');
    expect(p.now().ready).toBe(true);
  });

  it('a part that reads again before the page is shown does not hold it back', async () => {
    const p = page();
    p.gate.begin();
    p.say(['tip']);
    p.say(['tip'], false); // the hours came: the tip is asked once more
    p.say(GYM_READY_KEYS.filter((k) => k !== 'tip'));
    expect(p.now().ready).toBe(true);
  });

  it('a new visit: the page stays; its picture is drawn when all parts have answered again, or at 1.5 seconds', async () => {
    const p = page();
    p.gate.begin();
    p.say(GYM_READY_KEYS);
    await clock.advance(10_000);
    p.draws.length = 0;
    p.gate.begin();
    expect(p.now()).toEqual({ ready: true, loading: false, open: false, now: false });
    p.say(GYM_READY_KEYS, false);
    await clock.advance(700);
    p.say(REST);
    expect(p.now().open).toBe(false);
    p.say(['busy', 'tip']);
    expect(p.now().open).toBe(true);
    // The next one: the gym does not answer.
    p.gate.begin();
    p.say(['busy'], false);
    await clock.advance(GYM_READY_CAP_MS - 1);
    expect(p.now().open).toBe(false);
    await clock.advance(1);
    expect(p.now().open).toBe(true);
    // Never hidden again, never a loading row.
    for (const s of p.draws) expect(s).toMatchObject({ ready: true, loading: false });
  });

  it('a new visit does not end before its reads have started', async () => {
    const p = page();
    p.gate.begin();
    p.say(GYM_READY_KEYS);
    p.gate.begin();
    p.say(['message']); // the former answer, said once more
    expect(p.now().open).toBe(false);
    p.say(['message'], false);
    await clock.advance(500);
    expect(p.now().open).toBe(false);
    p.say(['message']);
    expect(p.now().open).toBe(true);
  });

  it('a visit in which nothing is read again (back after a minute): what waited comes in at once', async () => {
    const p = page();
    p.gate.begin();
    p.say(GYM_READY_KEYS);
    p.gate.begin();
    await clock.advance(150);
    expect(p.now().open).toBe(true);
  });

  it('a tap on a notification of the gym: late cards come in for 4 seconds, also when the focus comes after it', async () => {
    const p = page();
    p.gate.begin({ tap: true });
    p.say(GYM_READY_KEYS);
    expect(p.now()).toEqual({ ready: true, loading: false, open: false, now: true });
    await clock.advance(300);
    p.gate.begin();
    await clock.advance(3600);
    expect(p.now()).toMatchObject({ open: false, now: true });
    await clock.advance(100);
    expect(GYM_TAP_CAP_MS).toBe(4000);
    expect(p.now()).toEqual({ ready: true, loading: false, open: true, now: false });
    // The next visit is a plain one.
    p.gate.begin();
    expect(p.now().now).toBe(false);
  });

  it('the tap is told once, to a page that is there and to one that opens because of it', () => {
    noteGymTap();
    expect(takeGymTap()).toBe(true);
    expect(takeGymTap()).toBe(false);
    let seen = 0;
    const off = onGymTap(() => (seen += 1));
    noteGymTap();
    off();
    noteGymTap();
    expect(seen).toBe(1);
  });

  it('the page is closed: nothing is drawn after it', async () => {
    const p = page();
    p.gate.begin({ tap: true });
    p.gate.stop();
    await clock.advance(10_000);
    expect(p.draws).toEqual([]);
    expect(clock.waiting()).toBe(0);
  });
});

describe('the gate and the hook (source of src/shop/gymSectionReady.tsx)', () => {
  const g = read('shop/gymSectionReady.tsx');

  it('the hook does nothing outside a gate (the cards are used on other screens too)', () => {
    const hook = g.slice(g.indexOf('export function useReportReady'), g.indexOf('export function ReportReady'));
    expect(hook).toMatch(/const gate = useContext\(GymReadyContext\);/);
    expect(hook).toMatch(/if \(report == null\) return;/);
    expect(hook).toMatch(/export function useReportReady\(key: GymPartKey, ready = true\): void/);
  });

  it('the gate keeps its own state (no global store) and uses the rule above', () => {
    expect(g).toContain('gate.current = gymGate((s) => setSt(s));');
    expect(g).toContain('gate.current?.begin({ tap: takeGymTap() });');
    expect(g).toContain('}, [visit, refreshKey, look]);');
    expect(g).not.toMatch(/from 'zustand'|create</);
  });

  it('another gym on a gate that stayed drawn starts again', () => {
    expect(g).toContain('return <GymGateView key={props.gymCode} {...props} />;');
  });

  it('while not ready: the loading row (spinner + words, testID gym-section-loading) above the hidden parts', () => {
    expect(g).toMatch(/\{!ready && loading \? \(\s*<View[^>]*testID="gym-section-loading">\s*<ActivityIndicator[^]*?\{GYM_READY_WORDS\.loading\}/);
    expect(g.indexOf('testID="gym-section-loading"')).toBeLessThan(g.indexOf('{children}'));
  });

  it('the hidden parts: opacity 0, no touches, hidden from screen readers on both phones (review C2)', () => {
    const hidden = g.match(/<View [^>]*style=\{\{ opacity: 0 \}\}[^>]*>/)?.[0] ?? '';
    expect(hidden).toContain('pointerEvents="none"');
    expect(hidden).toContain('accessibilityElementsHidden');
    expect(hidden).toContain('importantForAccessibility="no-hide-descendants"');
  });

  it('the View around the parts stays on screen before and after, so a card that fades in keeps its place (run 51547634224)', () => {
    const around = [...g.matchAll(/<View([^>]*)>\s*\{children\}/g)].map((m) => m[1]);
    expect(around).toHaveLength(2);
    for (const view of around) expect(view).toContain('collapsable={false}');
  });
});

describe('every part reports, and the Gym part is wrapped (wiring)', () => {
  it.each([
    ['shop/MembershipCard.tsx', 'membership'],
    ['shop/GymBusyCard.tsx', 'busy'],
    ['shop/MachineTipCard.tsx', 'tip'],
    ['shop/OfferCard.tsx', 'offer'],
    ['shop/BringFriendCard.tsx', 'friend'],
    ['shop/GymTalkRow.tsx', 'message'],
  ])('%s calls useReportReady(%s) after its first answer', (file, key) => {
    const s = read(file);
    expect(s).toMatch(/import \{ [^}]*\buseReportReady\b[^}]* \} from '\.\/gymSectionReady';/);
    expect(s).toContain(`useReportReady('${key}', answered);`);
    expect(s).toMatch(/setAnswered\(true\)/);
  });

  it('the membership card counts a kept copy and every answer (shown, hidden, failed) as its first answer', () => {
    const m = read('shop/MembershipCard.tsx');
    const kept = m.indexOf('if (live && keptOk) {');
    expect(kept).toBeGreaterThan(-1);
    expect(m.slice(kept, kept + 220)).toContain('setAnswered(true);');
    const after = m.indexOf('if (!live || !latest.current.isNewest(mine)) return;');
    expect(m.slice(after, after + 200)).toContain('setAnswered(true);');
  });

  it('the opening hours and the Diet plan row report from ShopScreen (switched off: at once)', () => {
    const s = read('shop/ShopScreen.tsx');
    expect(s).toContain('<ReportReady part="hours" ready={hours != null || hoursRead} />');
    expect(s).toContain('<ReportReady part="diet" ready={!plansOn || (diets != null && diets.length > 0) || dietRead} />');
    const g = read('shop/gymSectionReady.tsx');
    expect(g).toMatch(/export function ReportReady\(\{ part, ready \}[^]*?useReportReady\(part, ready\);/);
  });

  it('ShopScreen wraps the whole Gym part in GymReadyGate keyed by the gym code', () => {
    const s = read('shop/ShopScreen.tsx');
    const open = s.indexOf("<GymReadyGate key={link.joinCode} gymCode={link.joinCode} refreshKey={pulls} hidden={section !== 'gym'}>");
    const close = s.indexOf('</GymReadyGate>');
    expect(open).toBeGreaterThan(-1);
    expect(close).toBeGreaterThan(open);
    // R-1287: it comes with the first look at "My gym" and stays, unseen, while Shop or Leaderboard is open.
    expect(s).toMatch(/if \(section === 'gym'\) gymSeen\.current = true;/);
    expect(s.slice(open - 200, open)).toMatch(/\{gymSeen\.current \? \(\s*<View collapsable=\{false\} style=\{\{ display: section === 'gym' \? 'flex' : 'none' \}\}>\s*$/);
    const inside = s.slice(open, close);
    for (const part of ['<MembershipCard', '<GymHoursRow', '<GymBusyCard', '<MachineTipCard', '<NotByLocation>', 'title="Check in"', '<GymTalkRow', 'title="Diet plan"', '<OfferCard', '<BringFriendCard', '<ReportReady part="hours"', '<ReportReady part="diet"']) {
      expect(inside, part).toContain(part);
    }
    // Negative: the Shop part and the leaderboard never wait on it.
    expect(inside).not.toContain('<ProductGrid');
    expect(inside).not.toContain('<LeaderboardCard');
  });
});
