/**
 * R-704 escape (30 Nov 2026, Android phone run of part G for R-716): the test meant to tap a routine folder's "..."
 * menu at the end of a row on the Workout tab, but the round Help button sat over it and Help opened instead. The
 * button rests low in the bottom-right corner, and the last row of a list could not scroll up clear of it.
 *
 * The family: the button covers tappable things at the bottom right of a screen (Undo bars: undoBarHidesBubble.test.ts;
 * the end of every list: here). Every scrolling screen where the button shows keeps empty room at the end of its
 * list, from ONE value (lib/feedbackButton.ts listEndRoom, through components/BubbleRoom.tsx), never a number typed
 * per screen. This check reads every page and fails for a scrolling one without it.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

import { bottomClearFor, FEEDBACK_BUTTON_SIZE, LIST_END_GAP, listEndRoom, TAB_BAR_HEIGHT } from '@/lib/feedbackButton';

const SRC = join(__dirname, '..', '..', 'src');
const TABS = ['/', '/workout', '/profile', '/progress', '/shop', '/coach'];
const OTHERS = ['/settings', '/settings/units', '/history', '/routines/abc123', '/exercise/42', '/shop/orders', '/measures'];
const INSETS = [0, 12, 24, 48];

describe('the room kept at the end of a list (one value for every screen)', () => {
  it('a tab screen: the last row, scrolled to the end, sits above the round button at its resting spot', () => {
    for (const path of TABS) {
      for (const inset of INSETS) {
        const buttonTop = inset + bottomClearFor(path) + FEEDBACK_BUTTON_SIZE; // above the phone's bottom edge
        const listEnd = inset + TAB_BAR_HEIGHT; // the list ends at the top of the tab bar (at least this high)
        expect(listEnd + listEndRoom(path, inset), `${path} inset ${inset}`).toBeGreaterThanOrEqual(buttonTop + LIST_END_GAP);
      }
    }
  });
  it('any other screen: the list runs to the bottom of the phone, so the room covers the inset too', () => {
    for (const path of OTHERS) {
      for (const inset of INSETS) {
        const buttonTop = inset + bottomClearFor(path) + FEEDBACK_BUTTON_SIZE;
        expect(listEndRoom(path, inset), `${path} inset ${inset}`).toBeGreaterThanOrEqual(buttonTop + LIST_END_GAP);
      }
    }
  });
  it('the Workout tab keeps less (its button sits lower), but still enough for the folder "..." (part G)', () => {
    expect(listEndRoom('/workout', 24)).toBeLessThan(listEndRoom('/profile', 24));
    expect(listEndRoom('/workout', 24)).toBeGreaterThanOrEqual(bottomClearFor('/workout') + FEEDBACK_BUTTON_SIZE + LIST_END_GAP - TAB_BAR_HEIGHT);
  });
  it('screens where the button never shows keep no room', () => {
    for (const path of ['/session/active', '/session/finish', '/settings/feedback', '/calendar']) {
      expect(listEndRoom(path, 34), path).toBe(0);
    }
  });
  it('the address is read the same way as for the button itself (trailing slash, query)', () => {
    expect(listEndRoom('/settings/', 20)).toBe(listEndRoom('/settings', 20));
    expect(listEndRoom('/workout?folder=1', 20)).toBe(listEndRoom('/workout', 20));
    expect(listEndRoom('', 20)).toBe(listEndRoom('/', 20));
  });
  it('a negative inset is read as none', () => {
    expect(listEndRoom('/history', -5)).toBe(listEndRoom('/history', 0));
  });
});

// ---- the family check: every scrolling page keeps the room ----

/** Routes where the button never shows (lib/feedbackButton.ts HIDDEN_ON). */
const HIDDEN_ROUTES = new Set(['app/session/active.tsx', 'app/session/finish.tsx', 'app/settings/feedback.tsx', 'app/calendar.tsx']);
/** Pages that scroll but need no room, each with its reason. */
const NO_ROOM: Record<string, string> = {
  'app/(tabs)/coach.tsx': 'an upside-down chat list (newest at the bottom, above its own text box); the Coach tab is switched off',
  'components/ScreenErrorBoundary.tsx': 'the crash page: one card at the top; it can show outside the router, where the room cannot be read',
  'onboarding/components/BootErrorScreen.tsx': 'shown before the app starts; the button is not on screen yet',
  'onboarding/components/WelcomeScreen.tsx': 'first-run pages; the button is not on screen until they are done',
};
/** Shared pages other pages are built from; checked as pages. */
const SHELLS = ['components/settings/SettingsPage.tsx', 'tracker/components/ExercisePickerList.tsx'];
const SCROLLERS =
  /<(Screen|ScrollView|FlatList|SectionList|KeyboardAwareScrollView|DraggableFlatList|NestableScrollContainer|NestableDraggableFlatList|Animated\.ScrollView|Animated\.FlatList|FlashList)\b/g;

function filesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...filesUnder(p));
    else if (p.endsWith('.tsx')) out.push(p);
  }
  return out;
}
const rel = (p: string): string => relative(SRC, p).split(sep).join('/');
const code = (t: string): string => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/** The whole opening tag from `<` to its `>`, skipping `>` inside `{...}` (arrow functions, comparisons). */
function openingTag(t: string, at: number): string {
  let depth = 0;
  for (let j = at; j < t.length; j++) {
    const c = t[j];
    if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '>' && depth === 0) return t.slice(at, j);
  }
  return t.slice(at);
}

/** Does this page scroll up and down? A Screen scrolls unless scroll={false}; a sideways list does not count. */
function scrollsUpAndDown(text: string): boolean {
  for (const m of text.matchAll(SCROLLERS)) {
    const tag = openingTag(text, m.index ?? 0);
    if (m[1] === 'Screen') {
      if (!/scroll=\{false\}/.test(tag)) return true;
    } else if (!/\bhorizontal\b(?!=\{false\})/.test(tag)) return true;
  }
  return false;
}

describe('every scrolling page where the button shows keeps the room (the family)', () => {
  const all = filesUnder(SRC).map((p) => ({ rel: rel(p), text: code(readFileSync(p, 'utf8')) }));
  const byRel = new Map(all.map((f) => [f.rel, f.text]));
  // Every route, every page component (anything that draws a Screen) and the shared shells.
  const pages = new Set<string>();
  for (const f of all) {
    const name = f.rel.split('/').pop() ?? '';
    const isRoute = f.rel.startsWith('app/') && !name.startsWith('_layout') && !name.startsWith('+') && !name.startsWith('qa-');
    if (isRoute || /<Screen\b/.test(f.text)) pages.add(f.rel);
  }
  for (const s of SHELLS) pages.add(s);

  it('the check finds the pages it should (it is not passing on an empty list)', () => {
    expect(pages.size).toBeGreaterThan(60);
    for (const must of ['app/(tabs)/workout.tsx', 'app/settings/index.tsx', 'shop/OrdersScreen.tsx', 'app/routines/[id].tsx']) {
      expect(pages.has(must), must).toBe(true);
    }
  });

  it('no scrolling page is missing the room (add <BubbleRoom /> at the end of the list, or useBubbleRoom() to its padding)', () => {
    const missing: string[] = [];
    for (const page of pages) {
      if (HIDDEN_ROUTES.has(page) || page in NO_ROOM) continue;
      let text = byRel.get(page) ?? '';
      const reexport = /export \{ \w+ as default \} from '@\/([^']+)'/.exec(text);
      if (reexport) text = byRel.get(`${reexport[1]}.tsx`) ?? text;
      if (scrollsUpAndDown(text) && !/\bBubbleRoom\b|\buseBubbleRoom\(/.test(text)) missing.push(page);
    }
    expect(missing).toEqual([]);
  });

  it('every page that skips the room still exists (a stale reason is removed)', () => {
    for (const page of Object.keys(NO_ROOM)) expect(byRel.has(page), page).toBe(true);
  });

  it('the room comes from the one shared value, never a number typed on a page', () => {
    const room = byRel.get('components/BubbleRoom.tsx') ?? '';
    expect(room).toContain('listEndRoom(');
    for (const f of all) {
      if (f.rel === 'components/BubbleRoom.tsx') continue;
      expect(f.text, f.rel).not.toMatch(/listEndRoom\(/);
    }
  });

  it('the check itself: a Screen scrolls, scroll={false} does not, a sideways list does not', () => {
    expect(scrollsUpAndDown('<Screen title="x">')).toBe(true);
    expect(scrollsUpAndDown('<Screen scroll={false} title="x">')).toBe(false);
    expect(scrollsUpAndDown('<FlatList horizontal data={a} renderItem={() => <V />} />')).toBe(false);
    expect(scrollsUpAndDown('<ScrollView onScroll={(e) => a > b}>')).toBe(true);
  });
});
