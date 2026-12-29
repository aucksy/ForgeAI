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
 *
 * R-1410 (29 Dec 2026, owner, with a picture of Profile: "a persistent black bar right above the navigation bar which does
 * not go away"): the strip stays only under a page that does not fill to the bottom (a fixed bottom bar, a chat, an exercise
 * picker). Every page that scrolls runs down to the tab bar or the phone's edge, keeps the same room at the END of its own
 * list, and the button steps aside while the member scrolls down, so it still never holds back a tap on a row.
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
  });

  it('R-1410: no strip under a page that fills to the bottom, and none above the tab bar on Workout, Gym and Profile', () => {
    const on = { enabled: true, keyboardOpen: false, insetBottom: 24 };
    for (const routeName of STACK_ROUTES) expect(lib.screenStrip({ ...on, routeName, fills: true }), routeName).toBe(0);
    for (const tab of ['workout', 'shop', 'profile']) {
      expect(lib.tabFills(tab), tab).toBe(true);
      expect(lib.tabSpacer({ enabled: true, tab }), tab).toBe(0);
    }
    // Coach (switched off) is a chat with its text box at the bottom: it keeps the strip.
    expect(lib.tabSpacer({ enabled: true, tab: 'coach' })).toBe(lib.BUTTON_STRIP);
    expect(lib.tabSpacer({ enabled: false, tab: 'coach' })).toBe(0);
    expect(lib.tabFills(undefined)).toBe(false);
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

    it(`${phone.name}: R-1410: at the end of a page that fills, the last row ends above the resting button`, () => {
      const endRoom = lib.listEndRoom({ rests: true, fills: true });
      for (const routeName of STACK_ROUTES) {
        const at = b.spotToXY(b.DEFAULT_SPOT, { ...phone, bottomClear: b.bottomClearFor(lib.routeNamePath(routeName)) });
        // The page itself adds the phone's bottom inset (R-934: nothing under it holds the bar any more).
        expect(phone.height - phone.insetBottom - endRoom + lib.STRIP_GAP, routeName).toBeLessThanOrEqual(at.y);
      }
      for (const path of TAB_PATHS) {
        for (const tabBarHeight of TAB_BARS(phone.insetBottom)) {
          const at = b.spotToXY(b.DEFAULT_SPOT, { ...phone, bottomClear: b.bottomClearFor(path, { tabBarHeight, insetBottom: phone.insetBottom }) });
          expect(phone.height - tabBarHeight - endRoom + lib.STRIP_GAP, `${path} ${tabBarHeight}`).toBeLessThanOrEqual(at.y);
          expect(at.y + b.FEEDBACK_BUTTON_SIZE, `${path} ${tabBarHeight}`).toBeLessThanOrEqual(phone.height - tabBarHeight - lib.STRIP_GAP);
        }
      }
    });
  }
});

describe('R-1410 the button steps aside', () => {
  const page = { viewHeight: 600, contentHeight: 2000 };
  /** Scroll through these places, one after another; what the button is told at each. */
  const through = (...ys: number[]) => {
    let track = b.SCROLL_START;
    return ys.map((y) => {
      const r = b.buttonAfterScroll(track, { ...page, y });
      track = r.track;
      return r.aside;
    });
  };
  it('down by 8 dp or more: away; a smaller move: as it was', () => {
    expect(through(5, 9)).toEqual([null, true]);
    expect(through(300)).toEqual([true]);
  });
  it('up by 8 dp or more: back; a smaller move up: as it was', () => {
    expect(through(300, 296, 291)).toEqual([true, null, false]);
  });
  it('a slow scroll in small steps counts as one: measured from where the direction turned', () => {
    expect(through(3, 6, 9, 12)).toEqual([null, null, true, true]);
    expect(through(300, 297, 294, 291)).toEqual([true, null, null, false]);
  });
  it('the very top and the very end: always back (the list keeps the room there), also when a bounce goes past them', () => {
    expect(through(300, 0)).toEqual([true, false]);
    expect(through(300, -40)).toEqual([true, false]);
    expect(through(300, 1400)).toEqual([true, false]);
    expect(through(300, 1450, 1420)).toEqual([true, false, false]);
  });
  it('a page shorter than the screen never sends the button away', () => {
    expect(b.buttonAfterScroll(b.SCROLL_START, { y: 30, viewHeight: 600, contentHeight: 400 }).aside).toBe(false);
  });
  it('an odd number from the phone changes nothing', () => {
    const was = { y: 300, turn: 100, down: true };
    expect(b.buttonAfterScroll(was, { ...page, y: Number.NaN })).toEqual({ track: was, aside: null });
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

  it('R-1410: both navigators tell the page whether it fills, and the wrapper never changes shape', () => {
    const root = read('app/_layout.tsx');
    expect(root).toMatch(/usePageFillState\(buttonRestsOn\(\{ routeName, enabled \}\)\)/);
    expect(root).toMatch(/<PageFillContext\.Provider value=\{fill\}>\{children\}<\/PageFillContext\.Provider>/);
    expect(read('app/(tabs)/_layout.tsx')).toMatch(/<TabFill tab=\{route\.name\}>\{children\}<\/TabFill>/);
  });

  it('R-1410: away means no touch and not read aloud, and every new page starts with the button in place', () => {
    const host = read('components/feedback/FeedbackButton.tsx');
    expect(host).toMatch(/pointerEvents=\{aside \? 'none' : 'auto'\}/);
    expect(host).toMatch(/accessibilityElementsHidden=\{aside\}/);
    expect(host).toMatch(/importantForAccessibility=\{aside \? 'no-hide-descendants' : 'auto'\}/);
    expect(host).toMatch(/setAside\(false\), \[pathname\]\)/);
    expect(host).toMatch(/duration: reduced \? 0 : 160/);
    // Critic, 29 Dec 2026: with a screen reader on it never steps aside; and no scroll event may be dropped.
    expect(host).toMatch(/s\.aside\) && !reader/);
    expect(read('components/ui/PageFill.tsx')).toMatch(/scrollEventThrottle: 16 \}/);
    expect(read('components/ui/Screen.tsx')).toMatch(/scrollEventThrottle=\{fill\.scrollEventThrottle\}/);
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
