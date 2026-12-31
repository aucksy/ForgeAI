/**
 * R-704 escape (30 Nov 2026, Android phone run of part G for R-716): the test meant to tap a routine folder's "..."
 * menu at the end of a row on the Workout tab, but the round Help button sat over it and Help opened instead. The
 * button rests low in the bottom-right corner, and the last row of a list could not scroll up clear of it.
 *
 * The family: the button covers tappable things at the bottom right of a screen (Undo bars: undoBarHidesBubble.test.ts;
 * the end of every list: here). Every scrolling screen where the button shows keeps empty room at the end of its
 * list, from ONE value (lib/feedbackButton.ts listEndRoom, through components/BubbleRoom.tsx), never a number typed
 * per screen. This check reads every page and fails for a scrolling one without it.
 *
 * R-1410 (29 Dec 2026, owner: "a persistent black bar right above the navigation bar"): the strip under every page (R-872)
 * is gone from the pages that scroll to the bottom; the same room now sits at the end of their list.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

import { BUTTON_STRIP, listEndRoom } from '@/lib/feedbackButton';

const SRC = join(__dirname, '..', '..', 'src');

describe('the room kept at the end of a list (one value for every screen)', () => {
  it('R-1410: a page that fills to the bottom keeps the room of the button and the gap above and below it', () => {
    expect(listEndRoom({ rests: true, fills: true })).toBe(BUTTON_STRIP);
    expect(BUTTON_STRIP).toBe(64);
  });
  it('a page with the strip still drawn under it keeps none: never two rooms for one button', () => {
    expect(listEndRoom({ rests: true, fills: false })).toBe(0);
  });
  it('no room where the button does not rest: switched off, a page where it never shows, a sheet, the welcome', () => {
    expect(listEndRoom({ rests: false, fills: true })).toBe(0);
    expect(listEndRoom({ rests: false, fills: false })).toBe(0);
  });
});

// ---- the family check: every scrolling page keeps the room ----

/** Routes where the button never shows (lib/feedbackButton.ts HIDDEN_ON). */
const HIDDEN_ROUTES = new Set(['app/session/active.tsx', 'app/session/finish.tsx', 'app/plus-for-life.tsx', 'app/settings/feedback.tsx', 'app/calendar.tsx']);
/** Pages that scroll but need no room, each with its reason. */
const NO_ROOM: Record<string, string> = {
  'app/(tabs)/coach.tsx': 'an upside-down chat list (newest at the bottom, above its own text box); the Coach tab is switched off',
  'app/qa-plan.tsx': 'the test page of a test build: a member never opens it',
  'components/ScreenErrorBoundary.tsx': 'the crash page: one card at the top; it can show outside the router, where the room cannot be read',
  'onboarding/components/BootErrorScreen.tsx': 'shown before the app starts; the button is not on screen yet',
  'onboarding/components/WelcomeScreen.tsx': 'first-run pages; the button is not on screen until they are done',
  'onboarding/components/RestoreSignIn.tsx': 'R-1054: the restore screen is drawn instead of the navigator, before the app opens; the button is not on screen',
  'onboarding/components/UpgradeSignIn.tsx': 'R-1058 S2: the one-time sign-in ask is drawn instead of the navigator (same place as the restore screen); the button is not on screen',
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
// R-1410: the `/*` inside the file type '*/*' (app/import/index.tsx) is not a comment: it hid that whole page from this check.
const code = (t: string): string => t.replace(/(?<![*'"`])\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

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

  // R-1410: a page whose own list scrolls must also say that it fills to the bottom, or the black strip stays under it.
  /** Pages that keep the strip, each with its reason. */
  const KEEPS_STRIP: Record<string, string> = {
    'app/plan/avoid.tsx': 'a fixed button at the bottom',
    'app/session/add-exercise.tsx': 'a fixed button at the bottom',
    'app/session/pick.tsx': 'a fixed button at the bottom',
    'app/terms-changed.tsx': 'the button never shows there',
    'app/library/new.tsx': 'a fixed Save button at the bottom while the form shows',
    'app/routines/view/[id].tsx': 'a fixed button at the bottom while the routine shows',
  };
  it('R-1410: every page with a list of its own fills to the bottom, or has a reason to keep the strip', () => {
    const missing: string[] = [];
    for (const page of pages) {
      if (HIDDEN_ROUTES.has(page) || page in NO_ROOM || page in KEEPS_STRIP) continue;
      const text = byRel.get(page) ?? '';
      const ownList = [...text.matchAll(SCROLLERS)].some((m) => m[1] !== 'Screen' && !/\bhorizontal\b(?!=\{false\})/.test(openingTag(text, m.index ?? 0)));
      const fixed = [...text.matchAll(SCROLLERS)].some((m) => m[1] === 'Screen' && /scroll=\{false\}/.test(openingTag(text, m.index ?? 0)));
      if (ownList && fixed && !/\busePageFill\(/.test(text)) missing.push(page);
    }
    expect(missing).toEqual([]);
  });
  it('R-1410: a page that says it fills gives its scroll to the button, and the reasons above are still true', () => {
    for (const [page, text] of byRel) {
      if (page.startsWith('components/ui/') || !/\busePageFill\(/.test(text)) continue;
      expect(text, page).toMatch(/\{\.\.\.pageFill\}|pageFill\.onScroll\(e\)/);
    }
    for (const page of Object.keys(KEEPS_STRIP)) {
      expect(byRel.has(page), page).toBe(true);
      expect(byRel.get(page), page).not.toMatch(/\busePageFill\(/);
    }
    expect(byRel.get('components/ui/Screen.tsx')).toMatch(/usePageFill\(scroll\)/);
    // A sheet lies over the button: a list inside it keeps no room.
    expect(byRel.get('components/ui/Sheet.tsx')).toMatch(/<NoPageFill>\s*<Modal/);
  });

  // Critic, 29 Dec 2026: the Gym tab had the room on its "no gym yet" page only, and the word in the file was enough for the
  // check above. Every list that fills has the room INSIDE it: from its opening tag to its closing one.
  it('R-1410: each list that fills holds the room itself, not only somewhere in its file', () => {
    const missing: string[] = [];
    let seen = 0;
    for (const [page, text] of byRel) {
      if (HIDDEN_ROUTES.has(page) || page in NO_ROOM || page.startsWith('components/ui/')) continue;
      for (const m of text.matchAll(SCROLLERS)) {
        const at = m.index ?? 0;
        const tag = openingTag(text, at);
        if (tag.endsWith('/')) {
          if (/pageFill/.test(tag) && !/bubbleRoom/.test(tag)) missing.push(`${page}: ${m[1]}`);
          if (/pageFill/.test(tag)) seen++;
          continue;
        }
        if (m[1] === 'Screen' ? /scroll=\{false\}/.test(tag) : !/pageFill/.test(tag)) continue;
        seen++;
        if (!/<BubbleRoom \/>|\bbubbleRoom\b/.test(text.slice(at, text.indexOf(`</${m[1]}>`, at)))) missing.push(`${page}: ${m[1]}`);
      }
    }
    expect(missing).toEqual([]);
    expect(seen).toBeGreaterThan(50);
  });

  it('the check itself: a Screen scrolls, scroll={false} does not, a sideways list does not', () => {
    expect(scrollsUpAndDown('<Screen title="x">')).toBe(true);
    expect(scrollsUpAndDown('<Screen scroll={false} title="x">')).toBe(false);
    expect(scrollsUpAndDown('<FlatList horizontal data={a} renderItem={() => <V />} />')).toBe(false);
    expect(scrollsUpAndDown('<ScrollView onScroll={(e) => a > b}>')).toBe(true);
  });
});
