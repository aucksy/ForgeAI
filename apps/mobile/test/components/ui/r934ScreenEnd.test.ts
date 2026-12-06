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

import { space } from '@/theme/tokens';

const ROOT = resolve(__dirname, '../../../src');
const has = (f: string) => existsSync(resolve(ROOT, f));
const code = (f: string) =>
  readFileSync(resolve(ROOT, f), 'utf8')
    .replace(/\r\n/g, '\n')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[\s;{}(),])\/\/[^\n]*/g, '$1');

const open = true;
const check = (name: string, fn: () => unknown, isOpen = open) => (isOpen ? it.fails(name, fn) : it(name, fn));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Mod = any;
// Before the build the module does not exist, so it is loaded by a name the type check cannot see.
const RULE = '@/lib/screenBottom';
const rule = async (): Promise<Mod> => import(/* @vite-ignore */ RULE);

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
    for (const f of ['app/library/new.tsx', 'app/session/active.tsx', 'app/terms-changed.tsx', 'app/plan/avoid.tsx', 'app/session/add-exercise.tsx']) {
      expect(code(f), f).toMatch(/useScreenBottomInset\(\)/);
      expect(code(f), f).not.toMatch(/insets\.bottom/);
    }
  });
});
