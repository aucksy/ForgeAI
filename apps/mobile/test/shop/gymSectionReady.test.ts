/**
 * onboarding-signup-fixes task 1.7 (design D9, F433, review A4 and C2): the Gym part shows one "Loading your gym…"
 * row until its 9 parts have their first answer, or 4,000 ms after the gate drew; then all at once, and never hidden
 * again (pull to refresh). The phone test lane has no React Native render (Build note 1), so the rule is tested pure
 * and the wiring by reading the screen source; each screen is proven on a phone by its UAT flow (task 5.1).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { GYM_READY_CAP_MS, GYM_READY_KEYS, GYM_READY_WORDS, gymReady } from '@/shop/gymReady';

const SRC = path.resolve(__dirname, '../../src');
const read = (rel: string): string => readFileSync(path.join(SRC, rel), 'utf8');

const ALL = new Set<string>(GYM_READY_KEYS);
const without = (k: string): Set<string> => new Set(GYM_READY_KEYS.filter((x) => x !== k));
const T0 = 1_000_000;

describe('the pure rule (gymReady)', () => {
  it('waits for exactly the 9 parts, with a 4,000 ms cap and the design words', () => {
    expect([...GYM_READY_KEYS]).toEqual(['membership', 'challenge', 'busy', 'tip', 'offer', 'friend', 'hours', 'message', 'diet', 'check-in']);
    expect(GYM_READY_CAP_MS).toBe(4000);
    expect(GYM_READY_WORDS.loading).toBe('Loading your gym…');
  });

  it('all parts answered: ready at once, before the cap (switched-off cards: no 4-second wait)', () => {
    expect(gymReady(ALL, T0, T0)).toBe(true);
    expect(gymReady(ALL, T0, T0 + 10)).toBe(true);
  });

  it('negative: one part missing is not ready (owner case F433: "Check in" never shows alone first)', () => {
    for (const k of GYM_READY_KEYS) expect(gymReady(without(k), T0, T0 + 100), k).toBe(false);
    expect(gymReady(new Set(['challenge', 'busy', 'tip', 'offer', 'friend', 'hours', 'message', 'diet', 'check-in']), T0, T0)).toBe(false);
  });

  it('the cap is 4,000 ms after the gate drew: 3,999 not ready, 4,000 ready (slow network)', () => {
    expect(gymReady(new Set(), T0, T0 + 3999)).toBe(false);
    expect(gymReady(without('membership'), T0, T0 + 3999)).toBe(false);
    expect(gymReady(new Set(), T0, T0 + 4000)).toBe(true);
    expect(gymReady(without('membership'), T0, T0 + 4001)).toBe(true);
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

  it('negative: a key that is not one of the 10 never makes it ready', () => {
    expect(gymReady(new Set(['shop', 'board', 'orders']), T0, T0 + 100)).toBe(false);
  });
});

describe('the gate and the hook (source of src/shop/gymSectionReady.tsx)', () => {
  const g = read('shop/gymSectionReady.tsx');

  it('the hook does nothing outside a gate (the cards are used on other screens too)', () => {
    const hook = g.slice(g.indexOf('export function useReportReady'), g.indexOf('export function ReportReady'));
    expect(hook).toMatch(/const gate = useContext\(GymReadyContext\);/);
    expect(hook).toMatch(/if \(gate == null\) return;/);
    expect(hook).toMatch(/export function useReportReady\(key: GymReadyKey, ready = true\): void/);
  });

  it('the gate keeps its own state (no global store) and uses the pure rule and the 4,000 ms timer', () => {
    expect(g).toMatch(/export function GymReadyGate\(\{ gymCode, children \}/);
    expect(g).toMatch(/gymReady\(reported\.current, drawnAt\.current, Date\.now\(\)\)/);
    expect(g).toMatch(/GYM_READY_CAP_MS - \(Date\.now\(\) - drawnAt\.current\)/);
    expect(g).not.toMatch(/from 'zustand'|create</);
  });

  it('once ready it never hides again (pull to refresh): the only setReady(false) is for another gym', () => {
    expect(g.match(/setReady\(false\)/g)?.length).toBe(1);
    const reset = g.slice(g.indexOf('if (forCode !== gymCode) {'), g.indexOf('const done = useCallback'));
    expect(reset).toContain('setReady(false)');
    expect(g).toMatch(/if \(readyRef\.current\) return;/);
  });

  it('while not ready: the loading row (spinner + words, testID gym-section-loading) above the hidden parts', () => {
    expect(g).toMatch(/\{!ready \? \(\s*<View[^>]*testID="gym-section-loading">\s*<ActivityIndicator[^]*?\{GYM_READY_WORDS\.loading\}/);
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
    expect(s).toContain("import { useReportReady } from './gymSectionReady';");
    expect(s).toContain(`useReportReady('${key}', answered);`);
    expect(s).toMatch(/setAnswered\(true\)/);
  });

  it('the membership card counts a kept copy and every answer (shown, hidden, failed) as its first answer', () => {
    const m = read('shop/MembershipCard.tsx');
    const kept = m.indexOf('if (live && keptOk) {');
    expect(kept).toBeGreaterThan(-1);
    expect(m.slice(kept, kept + 160)).toContain('setAnswered(true);');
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
    expect(s).toContain("{section === 'gym' ? (");
    const open = s.indexOf('<GymReadyGate key={link.joinCode} gymCode={link.joinCode}>');
    const close = s.indexOf('</GymReadyGate>');
    expect(open).toBeGreaterThan(s.indexOf("{section === 'gym' ? ("));
    expect(close).toBeGreaterThan(open);
    const inside = s.slice(open, close);
    for (const part of ['<MembershipCard', '<ChallengeCard link={link} refreshKey={pulls} />', '<GymHoursRow', '<GymBusyCard', '<MachineTipCard', '<NotByLocation>', 'title="Check in"', '<GymTalkRow', 'title="Diet plan"', '<OfferCard', '<BringFriendCard', '<ReportReady part="hours"', '<ReportReady part="diet"']) {
      expect(inside, part).toContain(part);
    }
    // Negative: the Shop part and the leaderboard never wait on it.
    expect(inside).not.toContain('<ProductGrid');
    expect(inside).not.toContain('<LeaderboardCard');
  });
});
