/**
 * R-704 (approval item 16, "Erase and start over: later fixes"), design note docs/designs/R-704.md.
 * Each check names its point (P1..P6) and its "Sees" (S) or "Must NOT see" (N) line from section 4.
 *
 * The test lane is node only (no React renderer): words and rules are checked on the real modules, and
 * the screens by reading their source (comments stripped). Written before the build: `open: true` runs as
 * `it.fails` until the build makes it hold, then it becomes a plain `it` that must keep holding.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import * as eraseWords from '@/onboarding/eraseWords';
import * as phoneSignIn from '@/onboarding/phoneSignIn';
import * as lookChoice from '@/theme/lookChoice';
import * as bubble from '@/lib/feedbackButton';

const ROOT = resolve(__dirname, '../../src');
const raw = (f: string) => readFileSync(resolve(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
const code = (f: string) =>
  raw(f)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[\s;{}(),])\/\/[^\n]*/g, '$1');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const any = (m: unknown) => m as any;

/** The owner's phone in QA terms (~360 x 760 dp, gesture bar). */
const pixel = { width: 360, height: 760, insetTop: 32, insetBottom: 24 };

const open = false;
const check = (name: string, fn: () => void, isOpen = open) => (isOpen ? it.fails(name, fn) : it(name, fn));

describe('R-704 P1: a short bar after a full erase', () => {
  check('S: the owner\'s words, "Everything erased." (the card line says the same)', () => {
    expect(eraseWords.ERASE_WORDS.doneErase).toBe('Everything erased.');
    expect(eraseWords.eraseDoneLine(null)).toBe('Everything erased.');
  });
  check('S: the bar lasts a few seconds, counted from the erase, so a redrawn first screen keeps it', () => {
    const left = any(eraseWords).erasedNoteLeft;
    const at = 1_000_000;
    const note = { line: 'Everything erased.', until: at + any(eraseWords).ERASED_NOTE_MS };
    expect(any(eraseWords).ERASED_NOTE_MS).toBeGreaterThanOrEqual(4000);
    expect(any(eraseWords).ERASED_NOTE_MS).toBeLessThanOrEqual(6000);
    expect(left(note, at)).toBe(any(eraseWords).ERASED_NOTE_MS);
    expect(left(note, at + 2000)).toBe(any(eraseWords).ERASED_NOTE_MS - 2000);
  });
  check('N: never after its time, and never with no erase', () => {
    const left = any(eraseWords).erasedNoteLeft;
    expect(left({ line: 'Everything erased.', until: 5000 }, 5000)).toBe(0);
    expect(left({ line: 'Everything erased.', until: 5000 }, 9000)).toBe(0);
    expect(left(null, 0)).toBe(0);
  });
  check('S: the bar is drawn on the intro screens and on the welcome screen (whichever comes first)', () => {
    expect(code('onboarding/components/IntroSlides.tsx')).toMatch(/<ErasedNote\b/);
    expect(code('onboarding/components/WelcomeScreen.tsx')).toMatch(/<ErasedNote\b/);
  });
  check('N: the bar never takes a tap (it can never block a button under it)', () => {
    expect(code('onboarding/components/ErasedNote.tsx')).toMatch(/pointerEvents="none"/);
  });
  check('N: after Home and back the bar still goes on time (phone runs 46356187453, 46360058621: it stayed)', () => {
    const src = code('onboarding/components/ErasedNote.tsx');
    // No animation at all: with a fade-out, then with a fade-in alone, the bar stayed on screen.
    expect(src).not.toMatch(/exiting=|entering=|react-native-reanimated/);
    // It says when it shows and when it goes, so a phone run can tell what held it.
    expect(src).toMatch(/\[erased-note\] shown/);
    expect(src).toMatch(/\[erased-note\] gone/);
    // The bar reads the clock again when the app comes back, so a held timer cannot keep it up.
    expect(src).toMatch(/AppState\.addEventListener\('change'[\s\S]*?'active'[\s\S]*?setTick/);
  });
  check('S: the bar reads as a done message, not part of the picture under it (G5: a green tick and edge)', () => {
    const src = code('onboarding/components/ErasedNote.tsx');
    expect(src).toMatch(/<Icon name="check"[^>]*color=\{color\.goodText\}/);
    expect(src).toMatch(/borderColor: color\.good,/);
  });
  check('S: the Erase card hands its done line to the erase', () => {
    expect(code('components/settings/DataCard.tsx')).toMatch(/erase\(\{[^}]*doneLine: eraseDoneLine\(doneScope\)/);
    // The card line and the bar say the same; a kept sign-in on Delete says "This phone is cleared." (G2).
    expect(code('components/settings/DataCard.tsx')).toMatch(/setDone\(eraseDoneLine\(doneScope\)\)/);
    expect(code('components/settings/DataCard.tsx')).toMatch(/ACCOUNT_WORDS\.deletedKeptSignIn\) doneScope = 'phone'/);
  });
});

describe('R-704 P3: one red button on the Erase card', () => {
  check('S: "Remove demo data" is a plain link; N: two red links', () => {
    const card = code('components/settings/DataCard.tsx');
    expect(card).toMatch(/<PlainLink[^>]*Remove demo data/);
    expect(card).not.toMatch(/<DangerLink[^>]*Remove demo data/);
    expect(card.match(/<DangerLink\b/g)?.length).toBe(1);
  });
  check('N: "Removing…" behind the "Remove the demo?" question (G5): only once the member said yes', () => {
    const card = code('components/settings/DataCard.tsx');
    expect(card).not.toMatch(/working === 'remove' \? 'Removing/);
    expect(card).toMatch(/label=\{removing \? 'Removing…' : 'Remove demo data'\}/);
    expect(card).toMatch(/confirmAndRemoveDemo\(\(\) => router\.dismissTo\('\/workout'\), \(\) => setRemoving\(true\)\)/);
    expect(code('onboarding/demoRemoval.ts')).toMatch(/if \(!ok\) return false;\s*onConfirmed\?\.\(\);\s*const r = await removeDemoData\(\);/);
  });
  check('S: the plain link is ink coloured, the same size as the red one', () => {
    const src = code('components/DangerLink.tsx');
    expect(src).toMatch(/export function PlainLink/);
    expect(src).toMatch(/PlainLink[\s\S]*\bcolor\.ink\b/);
  });
});

describe('R-704 P4: welcome words', () => {
  check('S: "Continue with phone number" and "Other ways to start"', () => {
    expect(phoneSignIn.SIGN_IN.button).toBe('Continue with phone number');
    expect(phoneSignIn.SIGN_IN.otherWays).toBe('Other ways to start');
  });
  check('N: "Try another way" anywhere the member reads', () => {
    expect(phoneSignIn.signInProblemWords('NOT_AVAILABLE')).toContain('Other ways to start');
    expect(phoneSignIn.signInProblemWords('NOT_AVAILABLE')).not.toContain('Try another way');
  });
});

describe('R-704 P5: Light or dark words', () => {
  check('S: "Automatic", and the line "Automatic follows your phone."', () => {
    expect(lookChoice.LOOK_WORDS.system).toBe('Automatic');
    expect(any(lookChoice).LOOK_HINT).toBe('Automatic follows your phone.');
  });
  check('N: "Same as phone" on the Light or dark page', () => {
    expect(raw('app/settings/look.tsx')).not.toMatch(/Same as phone/);
  });
});

describe('R-704 P6: the whole chat bubble, in the bottom right corner', () => {
  check('S: the whole bubble shows, 16 dp in from the edge it docks to', () => {
    const gap = any(bubble).CORNER_GAP;
    expect(gap).toBe(16);
    const room = { ...pixel, bottomClear: 96 };
    expect(bubble.spotToXY({ side: 'right', y: 1 }, room).x).toBe(pixel.width - gap - bubble.FEEDBACK_BUTTON_SIZE);
    expect(bubble.spotToXY({ side: 'left', y: 1 }, room).x).toBe(gap);
  });
  // R-872 (6 Dec 2026): the resting spot moved into a clear strip at the bottom of every screen, which sits above a
  // pinned main button and the tab bar (test/lib/bubbleStrip.test.ts). These two checks follow the new rule.
  check('S: a screen without tabs: low in the corner, inside the strip below the page (and below a pinned main button)', () => {
    const clear = any(bubble).bottomClearFor;
    expect(clear('/settings/look')).toBe(any(bubble).STRIP_GAP);
    expect(clear('/routines/view/12')).toBe(any(bubble).STRIP_GAP);
    const lookRoom = { ...pixel, bottomClear: clear('/settings/look') as number };
    const { maxY } = bubble.freeBand(lookRoom);
    expect(maxY + bubble.FEEDBACK_BUTTON_SIZE).toBe(pixel.height - pixel.insetBottom - any(bubble).STRIP_GAP);
  });
  check('N: over the tab bar or the minimised-workout bar on a tab screen (it rests above the measured tab bar)', () => {
    const clear = any(bubble).bottomClearFor;
    for (const p of ['/profile', '/progress', '/shop', '/coach', '/', '/workout']) {
      for (const tabBarHeight of [82, 138, 178]) {
        const room = { ...pixel, bottomClear: clear(p, { tabBarHeight, insetBottom: pixel.insetBottom }) as number };
        const { maxY } = bubble.freeBand(room);
        expect(maxY + bubble.FEEDBACK_BUTTON_SIZE).toBeLessThanOrEqual(pixel.height - tabBarHeight - any(bubble).STRIP_GAP);
      }
    }
  });
  check('S: a drop keeps the screen\'s own band (the saved height is read back in the same band)', () => {
    const room = { ...pixel, bottomClear: 96 };
    const { maxY } = bubble.freeBand(room);
    const spot = bubble.spotFromDrop(300, maxY, room);
    expect(spot).toEqual({ side: 'right', y: 1 });
    expect(bubble.spotToXY(spot, room).y).toBe(maxY);
    expect(any(bubble).PEEK).toBeUndefined();
  });
  // Phone run 46349278259: the Android window size leaves out the status and bottom bars (72 dp), so a
  // button placed from it sat 72 dp above its spot. The host measures the space it really draws in.
  it('S: the button is placed in the measured space it draws in, not the window size', () => {
    const src = code('components/feedback/FeedbackButton.tsx');
    expect(src).toMatch(/style=\{StyleSheet\.absoluteFill\}\s*onLayout=/);
    expect(src).toMatch(/const height = box\?\.height \?\? win\.height;/);
    expect(src).toMatch(/const width = box\?\.width \?\? win\.width;/);
    expect(src).not.toMatch(/const \{ width, height \} = useWindowDimensions\(\)/);
  });
});
