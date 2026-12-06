/**
 * R-934 (6 Dec 2026, owner unlocked the shared page frame): on every page the last button and row scroll fully clear
 * of the phone's bottom bar (Android navigation bar, iPhone home indicator), with the round Help button on or off.
 * Picture today: phone run 47626599069, inv-04-switch.png ("Switch to QA BRAND GYM" under the gesture bar).
 *
 * The test lane is node only (no React renderer): the rule is checked on a small layout model fed by the real
 * module, and the wiring by reading the sources (comments stripped). Written before the build: `open: true` runs as
 * `it.fails` until the build makes it hold, then it becomes a plain `it` that must keep holding.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import * as screenBottom from '@/lib/screenBottom';
import { space } from '@/theme/tokens';
import { STRIP_GAP } from '@/lib/feedbackButton';

const ROOT = resolve(__dirname, '../../../src');
const has = (f: string) => existsSync(resolve(ROOT, f));
const code = (f: string) =>
  readFileSync(resolve(ROOT, f), 'utf8')
    .replace(/\r\n/g, '\n')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[\s;{}(),])\/\/[^\n]*/g, '$1');

const open = false;
const check = (name: string, fn: () => unknown, isOpen = open) => (isOpen ? it.fails(name, fn) : it(name, fn));

const rule = async () => screenBottom;

/**
 * A page scrolled to its end: the last row's bottom sits `endRoom` above the bottom of the scrolling area, which
 * itself ends `strip` above the bottom of the phone (R-872's strip, the phone's inset included, or 0). The bar
 * covers the bottom `bar` dp of the phone. Clear = the last row ends at or above the bar's top.
 */
function lastRowClear(p: { screenH: number; bar: number; strip: number; endRoom: number }): boolean {
  const lastRowBottom = p.screenH - p.strip - p.endRoom;
  return lastRowBottom <= p.screenH - p.bar;
}

const PHONES = [
  { name: 'Android 3-button bar', bar: 48 },
  { name: 'Android gesture bar', bar: 24 },
  { name: 'iPhone Pro Max home indicator', bar: 34 },
  { name: 'iPhone SE (no indicator)', bar: 0 },
];

describe('R-934: the last row ends above the bottom bar', () => {
  check('today\'s fixed end room alone (space.xxl) leaves the last row under a 3-button bar and the home indicator', () => {
    // The cause, kept as a fact: a fixed 28 dp cannot clear a 48 dp bar or a 34 pt indicator.
    expect(lastRowClear({ screenH: 800, bar: 48, strip: 0, endRoom: space.xxl })).toBe(false);
    expect(lastRowClear({ screenH: 956, bar: 34, strip: 0, endRoom: space.xxl })).toBe(false);
  }, false);

  for (const ph of PHONES) {
    check(`${ph.name}: Help button off or a screen without it (no strip): end room clears the bar`, async () => {
      const m = await rule();
      const held = m.bottomHeldBelow({ strip: 0, routeName: 'settings/feedback' });
      expect(held).toBe(false);
      const endRoom = m.screenEndRoom({ insetBottom: ph.bar, held });
      expect(lastRowClear({ screenH: 800, bar: ph.bar, strip: 0, endRoom })).toBe(true);
    });
    check(`${ph.name}: Help button on (R-872 strip holds the bar): no second bar's worth of room`, async () => {
      const m = await rule();
      const strip = 64 + ph.bar;
      const held = m.bottomHeldBelow({ strip, routeName: 'settings/gym-sees' });
      expect(held).toBe(true);
      const endRoom = m.screenEndRoom({ insetBottom: ph.bar, held });
      expect(endRoom).toBe(space.xxl);
      expect(lastRowClear({ screenH: 800, bar: ph.bar, strip, endRoom })).toBe(true);
    });
  }

  check('tab screens: the tab bar pads itself by the inset, so the page adds none', async () => {
    const m = await rule();
    expect(m.bottomHeldBelow({ strip: 0, routeName: '(tabs)' })).toBe(true);
    expect(m.screenEndRoom({ insetBottom: 48, held: true })).toBe(space.xxl);
  });

  check('a negative inset never shrinks the end room', async () => {
    const m = await rule();
    expect(m.screenEndRoom({ insetBottom: -5, held: false })).toBe(space.xxl);
  });
});

describe('R-934 wiring: one mechanism', () => {
  check('the shared page frame ends its scroll with screenEndRoom and exports the held context and hook', () => {
    const s = code('components/ui/Screen.tsx');
    expect(s).toMatch(/screenEndRoom\(/);
    expect(s).toMatch(/export const ScreenBottomHeld\b/);
    expect(s).toMatch(/export function useScreenBottomInset\b/);
    expect(s).not.toMatch(/paddingBottom:\s*space\.xxl\s*[,}]/);
  });

  check('every root Stack screen gets the held value from one unchanging wrapper (no faked safe-area insets)', () => {
    const l = code('app/_layout.tsx');
    expect(l).toMatch(/<ScreenBottomHeld\.Provider value=\{bottomHeldBelow\(/);
    expect(l).not.toMatch(/SafeAreaInsetsContext/);
  });

  check('pages that end in their own list get the bar room from the one end-of-list spacer', () => {
    expect(code('components/BubbleRoom.tsx')).toMatch(/useScreenBottomInset\(\)/);
  });

  check('R-917\'s per-page BottomBarSpace is gone', () => {
    expect(has('components/BottomBarSpace.tsx')).toBe(false);
    for (const f of ['app/verify-gym.tsx', 'onboarding/components/WelcomeScreen.tsx', 'shop/CheckInScreen.tsx', 'shop/InviteScreen.tsx']) {
      expect(code(f)).not.toMatch(/BottomBarSpace/);
    }
  });

  check('pinned bottom bars on pages that own their bottom read the same hook, not the raw inset', () => {
    for (const f of ['app/library/new.tsx', 'app/session/active.tsx', 'app/terms-changed.tsx', 'app/plan/avoid.tsx', 'app/session/add-exercise.tsx', 'app/routines/view/[id].tsx']) {
      expect(code(f), f).toMatch(/useScreenBottomInset\(\)|usePinnedBarEnd\(\)/);
      expect(code(f), f).not.toMatch(/insets\.bottom/);
    }
  });

  it('TF-030: pinned bars end with the one pinned-bar rule, never a gap of their own on top of the strip', () => {
    expect(code('components/ui/Screen.tsx')).toMatch(/export function usePinnedBarEnd\b/);
    for (const f of ['app/library/new.tsx', 'app/session/active.tsx', 'app/plan/avoid.tsx', 'app/session/add-exercise.tsx', 'app/routines/view/[id].tsx']) {
      expect(code(f), f).toMatch(/usePinnedBarEnd\(\)/);
      expect(code(f), f).not.toMatch(/Math\.max\(bottomInset, space\.md\)/);
    }
  });
});

/**
 * TF-030 (phone run 47667618700, part U705): in a split window 291 x 411 dp the exercise picker's list was 111 dp tall
 * (least 120). Under its pinned "Pick exercises to add" bar sat the bar's own 12 dp gap AND R-872's strip (88 dp,
 * its own STRIP_GAP above the round button included): two gaps for one edge. The pinned bar keeps a gap only where
 * nothing below holds the phone's bottom bar.
 */
describe('TF-030: a pinned bottom bar adds no gap of its own above the strip', () => {
  it('strip holds the bar: the pinned bar ends flush; the strip keeps its own clear gap above the round button', () => {
    expect(screenBottom.pinnedBarEnd({ insetBottom: 24, held: true })).toBe(0);
    expect(STRIP_GAP).toBeGreaterThan(0);
  });

  it('the split window of run 47667618700: the picker list gets back to at least 120 dp', () => {
    const measuredList = 111; // measured with the old bar end, Math.max(0, space.md) = 12 dp above the strip
    const oldEnd = Math.max(0, space.md);
    const list = measuredList + oldEnd - screenBottom.pinnedBarEnd({ insetBottom: 24, held: true });
    expect(list).toBeGreaterThanOrEqual(120);
  });

  for (const ph of PHONES) {
    it(`${ph.name}, nothing below (button off): the pinned bar still ends above the bar, with a gap`, () => {
      const end = screenBottom.pinnedBarEnd({ insetBottom: ph.bar, held: false });
      expect(end).toBeGreaterThanOrEqual(ph.bar);
      expect(end).toBeGreaterThanOrEqual(space.md);
    });
  }

  it('owner run 47695315968 (252 x 360 dp, title gone): a page that does not scroll keeps small top gaps, list >= 120', () => {
    const tall = screenBottom.fixedPageGaps({ winH: 800, scroll: false });
    const short = screenBottom.fixedPageGaps({ winH: 360, scroll: false });
    expect(tall).toEqual({ top: space.lg, underHeader: space.xl });
    expect(screenBottom.fixedPageGaps({ winH: 360, scroll: true })).toEqual(tall);
    expect(screenBottom.fixedPageGaps({ winH: 0, scroll: false })).toEqual(tall);
    const measuredList = 102; // with the tall gaps
    expect(measuredList + (tall.top - short.top) + (tall.underHeader - short.underHeader)).toBeGreaterThanOrEqual(120);
    const s = code('components/ui/Screen.tsx');
    expect(s).toMatch(/fixedPageGaps\(\{ winH: useWindowDimensions\(\)\.height, scroll \}\)/);
    expect(s).toMatch(/marginBottom: gaps\.underHeader/);
    expect(s).toMatch(/const padTop = insets\.top \+ gaps\.top/);
  });

  it('a negative inset never shrinks the pinned bar\'s gap', () => {
    expect(screenBottom.pinnedBarEnd({ insetBottom: -5, held: false })).toBe(space.md);
  });
});
