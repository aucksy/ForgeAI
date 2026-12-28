/**
 * R-872 (family fix, 6 Dec 2026): the round Help button never rests on top of a screen's content.
 * Cause: the button floated OVER every screen, resting in a corner of a band that ended 150 dp (tab screens) or 96 dp
 * (other screens) above the phone's bottom, so content scrolled behind it and any control at the right end of a row
 * in that band sat under it (release run 47626599069: the "Share my workouts with my trainers" switch on What my gym
 * can see; Device QA 46892192339: the Gym tab card). The fix, once for every screen: a clear STRIP at the bottom of
 * each screen where the button shows, which content never enters, and the button rests inside it.
 * - Stack screens: the root navigator's screenLayout pads the screen by the strip (button + 8 dp above and below +
 *   the phone's bottom inset), in one wrapper that never changes (the
 *   screen keeps the real safe areas, so sheets opened from it still clear the phone's bottom bar).
 * - Tab screens: the tab bar draws the strip as a spacer on top of itself and reports its own height; the button
 *   rests 8 dp inside the spacer, with or without the minimised-workout bar and the demo strip.
 * - No strip where the button never shows, when the member switched it off, or while the keyboard is open.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import * as b from '@/lib/feedbackButton';

const SRC = join(__dirname, '..', '..', 'src');
const read = (p: string): string => readFileSync(join(SRC, p), 'utf8');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const lib = b as any;

const PHONES = [
  { name: 'Pixel, gesture bar', width: 360, height: 760, insetTop: 32, insetBottom: 24 },
  { name: 'Android, 3 buttons', width: 360, height: 740, insetTop: 24, insetBottom: 48 },
  { name: 'iPhone 15 (home bar)', width: 393, height: 852, insetTop: 59, insetBottom: 34 },
  { name: 'iPhone SE (no home bar)', width: 375, height: 667, insetTop: 20, insetBottom: 0 },
];
// Root Stack route names (src/app files) where the button shows.
const STACK_ROUTES = ['settings/gym-sees', 'settings/index', 'history', 'exercise/[id]', 'routines/view/[id]', 'find-gym'];
const TAB_PATHS = ['/workout', '/shop', '/profile', '/progress', '/coach'];
// The tab bar's own height (tabs row + inset), alone, with the minimised-workout bar, with the demo strip too.
const TAB_BARS = (inset: number) => [58 + Math.max(inset, 12), 58 + Math.max(inset, 12) + 56, 58 + Math.max(inset, 12) + 56 + 40];

describe('R-872 the strip rule', () => {
  it('the strip is the button and 8 dp above and below it', () => {
    expect(lib.STRIP_GAP).toBe(8);
    expect(lib.BUTTON_STRIP).toBe(b.FEEDBACK_BUTTON_SIZE + 2 * lib.STRIP_GAP);
  });

  it('a Stack route name maps to the address the button reads; the tab group has none', () => {
    expect(lib.routeNamePath('settings/gym-sees')).toBe('/settings/gym-sees');
    expect(lib.routeNamePath('settings/index')).toBe('/settings');
    expect(lib.routeNamePath('index')).toBe('/');
    expect(lib.routeNamePath('j/[code]')).toBe('/j/[code]');
    expect(lib.routeNamePath('(tabs)')).toBeNull();
    expect(lib.routeNamePath('+not-found')).toBeNull();
  });

  it('Stack screens keep the strip plus the bottom inset while the button is on', () => {
    for (const routeName of STACK_ROUTES) {
      for (const insetBottom of [0, 24, 48]) {
        expect(lib.screenStrip({ routeName, enabled: true, keyboardOpen: false, insetBottom }), routeName).toBe(lib.BUTTON_STRIP + insetBottom);
      }
    }
  });

  it('no strip: button switched off, keyboard open, the tab group, or a screen where the button never shows', () => {
    const on = { enabled: true, keyboardOpen: false, insetBottom: 24 };
    expect(lib.screenStrip({ ...on, routeName: 'history', enabled: false })).toBe(0);
    expect(lib.screenStrip({ ...on, routeName: 'history', keyboardOpen: true })).toBe(0);
    expect(lib.screenStrip({ ...on, routeName: '(tabs)' })).toBe(0);
    for (const routeName of ['session/active', 'session/finish', 'plus-for-life', 'settings/feedback', 'calendar', 'terms-changed', 'j/[code]', 'verify-gym']) {
      expect(lib.screenStrip({ ...on, routeName }), routeName).toBe(0);
    }
    expect(lib.tabSpacer({ enabled: true })).toBe(lib.BUTTON_STRIP);
    expect(lib.tabSpacer({ enabled: false })).toBe(0);
  });

  for (const phone of PHONES) {
    it(`${phone.name}: on a Stack screen the resting button sits wholly inside the strip, 8 dp below the content`, () => {
      for (const routeName of STACK_ROUTES) {
        const path = lib.routeNamePath(routeName);
        const strip = lib.screenStrip({ routeName, enabled: true, keyboardOpen: false, insetBottom: phone.insetBottom });
        const contentEnd = phone.height - strip;
        const room = { ...phone, bottomClear: b.bottomClearFor(path) };
        const at = b.spotToXY(b.DEFAULT_SPOT, room);
        expect(at.y, routeName).toBeGreaterThanOrEqual(contentEnd + lib.STRIP_GAP);
        expect(at.y + b.FEEDBACK_BUTTON_SIZE, routeName).toBeLessThanOrEqual(phone.height - phone.insetBottom);
      }
    });

    it(`${phone.name}: on a tab screen the resting button sits wholly inside the tab bar's spacer`, () => {
      for (const path of TAB_PATHS) {
        for (const tabBarHeight of TAB_BARS(phone.insetBottom)) {
          const spacerTop = phone.height - tabBarHeight - lib.tabSpacer({ enabled: true });
          const room = { ...phone, bottomClear: b.bottomClearFor(path, { tabBarHeight, insetBottom: phone.insetBottom }) };
          const at = b.spotToXY(b.DEFAULT_SPOT, room);
          expect(at.y, `${path} ${tabBarHeight}`).toBeGreaterThanOrEqual(spacerTop + lib.STRIP_GAP);
          expect(at.y + b.FEEDBACK_BUTTON_SIZE, `${path} ${tabBarHeight}`).toBeLessThanOrEqual(phone.height - tabBarHeight - lib.STRIP_GAP);
        }
      }
    });
  }

  it('the end-of-list room is no longer needed: the strip keeps every last row clear', () => {
    for (const path of ['/workout', '/profile', '/settings', '/history']) expect(b.listEndRoom(path, 24), path).toBe(0);
  });
});

describe('R-872 the strip is wired once, for every screen', () => {
  it('the root navigator keeps a strip under every Stack screen by screenStrip, in one wrapper that never changes', () => {
    const root = read('app/_layout.tsx');
    expect(root).toMatch(/screenStrip\(/);
    expect(root).toMatch(/useKeyboardFrame\(\)/);
    // Code review (6 Dec 2026): a wrapper that changed with the strip rebuilt the screen when the keyboard opened
    // (the text box lost its focus); and a faked bottom inset of 0 reached the sheets opened from a screen.
    const strip = root.slice(root.indexOf('function ButtonStrip'), root.indexOf('const screenLayout'));
    expect(strip).not.toMatch(/return children/);
    expect(root).not.toMatch(/SafeAreaInsetsContext/);
  });

  it('the tab bar draws the spacer and reports its own height to the button', () => {
    const bar = read('tracker/components/TrackerTabBar.tsx');
    expect(bar).toMatch(/tabSpacer\(/);
    expect(bar).toMatch(/setTabBarHeight\(/);
  });

  it('the button rests by the measured tab bar and waits for it on a tab screen', () => {
    const host = read('components/feedback/FeedbackButton.tsx');
    expect(host).toMatch(/tabBarHeight/);
    expect(host).toMatch(/bottomClearFor\(pathname, /);
  });

  it('no screen keeps its own clearance for the button any more (the membership card had one)', () => {
    expect(read('shop/MembershipCard.tsx')).not.toMatch(/FEEDBACK_BUTTON_SIZE|useFeedbackButton/);
  });

  it('every phone starts once in the new resting spot (a spot dragged before could sit over content)', () => {
    expect(read('lib/feedbackButtonStore.ts')).toMatch(/feedback_button_spot_v3/);
  });
});
