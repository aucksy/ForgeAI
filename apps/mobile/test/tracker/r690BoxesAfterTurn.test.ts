/**
 * R-690 (F284, the owner's gym note, 28 Nov 2026): after he came back from an app held sideways, the KG and
 * REPS boxes on Lateral Raise were thin strips (about 30 px) and "20" showed as 2 over 0.
 *
 * Cause: the set table's widths (SET, PREVIOUS, ✓, the compact switch and the typed number's size) were worked
 * out from the window's reported width, while the number boxes share the card's REAL width. A window width left
 * at a sideways value (~800 dp) on his 360 dp phone gave the boxes ~30 dp, with the number sized for ~250 dp.
 * Fix: the table is laid out for the card's own measured width; the window width only until the card is measured.
 *
 * Written before the fix: rowWindowWidth is read through the module object, so each test fails on its own
 * line (not the whole file) on the code before the fix.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import * as layout from '@/tracker/components/setRowLayout';
import { boxFontSize, BOX_TEXT_INSET, numberEm, rowLayout, type RowLayout } from '@/tracker/components/setRowLayout';

const SRC = join(__dirname, '..', '..', 'src');
const read = (p: string) => readFileSync(join(SRC, p), 'utf8');

/** The width the layout is worked out for (the fix). Before the fix there is none: the window width is used. */
const rowWindowWidth = (windowWidth: number, cardWidth: number): number => {
  const fn = (layout as unknown as { rowWindowWidth?: (w: number, c: number) => number }).rowWindowWidth;
  expect(typeof fn, 'setRowLayout.rowWindowWidth (R-690)').toBe('function');
  return fn!(windowWidth, cardWidth);
};

/**
 * What each number box really gets on screen in a card `cardW` wide (a plain card: 16 dp padding, 1 dp borders),
 * as the row lays it out: SET · PREVIOUS · boxes · (RPE) · ✓, flex boxes sharing what is left.
 */
function realBoxW(cardW: number, L: RowLayout, inputs = 2): number {
  const table = cardW - 2 * 16 - 2 + 2 * L.bleed;
  const row = table - 2 * L.padX;
  const gaps = 2 * L.prevGap + L.gap * (inputs - 1 + (L.rpeCell ? 1 : 0) + 1);
  const fixed = L.setW + L.prevW + L.checkW + (L.rpeCell ? L.rpeW : 0) + gaps;
  return (row - fixed) / inputs;
}

/** His phone: 360 dp, so the card is 320 dp (the screen's 20 dp sides). */
const HIS_WINDOW = 360;
const HIS_CARD = 320;
/** A window width left at a sideways value. */
const STALE_SIDEWAYS = 800;

describe('R-690: the KG and REPS boxes keep their size after a turn', () => {
  it('the old way reproduces his picture: a sideways window width on his card leaves ~30 dp boxes', () => {
    // Documents the cause with the layout the code used before the fix (window width only).
    const old = rowLayout(STALE_SIDEWAYS, false, { fontScale: 1.3 });
    const box = realBoxW(HIS_CARD, old);
    expect(box).toBeLessThan(34);
    // ... and "20" was sized for a box ~8 times wider, so it could not fit on one line.
    const font = boxFontSize('20', old.inputW, 1.3, 15);
    expect(numberEm('20') * font).toBeGreaterThan(box - BOX_TEXT_INSET);
  });

  it('the layout is worked out for the card measured on screen, not a stale window width', () => {
    expect(rowWindowWidth(STALE_SIDEWAYS, HIS_CARD)).toBe(HIS_WINDOW);
    // Before the card is measured (its first frame) the window width is all there is.
    expect(rowWindowWidth(STALE_SIDEWAYS, 0)).toBe(STALE_SIDEWAYS);
    // The other way: a window width left upright while the card is really wide (the screen turned).
    expect(rowWindowWidth(HIS_WINDOW, 760)).toBe(800);
  });

  for (const fontScale of [1, 1.3, 1.6, 2]) {
    for (const showRpe of [false, true]) {
      it(`his card after a sideways turn, text ${fontScale}, Track RPE ${showRpe ? 'on' : 'off'}: boxes at least 44 dp, "20" and "102.5" on one line`, () => {
        const L = rowLayout(rowWindowWidth(STALE_SIDEWAYS, HIS_CARD), showRpe, { fontScale });
        expect(L).toEqual(rowLayout(HIS_WINDOW, showRpe, { fontScale }));
        const box = realBoxW(HIS_CARD, L);
        expect(box).toBeGreaterThanOrEqual(44);
        // The typed number is sized for the box it really gets (within 2 dp), so it fits on one line.
        expect(Math.abs(box - L.inputW)).toBeLessThanOrEqual(2);
        for (const typed of ['20', '102.5']) {
          const font = boxFontSize(typed, L.inputW, fontScale, 15);
          expect(numberEm(typed) * font).toBeLessThanOrEqual(box - BOX_TEXT_INSET + 0.5);
        }
      });
    }
  }

  it('turning back the other way: a card that is really wide gets the wide layout', () => {
    const L = rowLayout(rowWindowWidth(HIS_WINDOW, 760), false, { fontScale: 1.3 });
    expect(L).toEqual(rowLayout(800, false, { fontScale: 1.3 }));
    expect(Math.abs(realBoxW(760, L) - L.inputW)).toBeLessThanOrEqual(2);
  });
});

describe('R-690: the screen uses the measured card width', () => {
  const setRow = read('tracker/components/SetRow.tsx');
  const card = read('tracker/components/ExerciseLogCard.tsx');

  it('useRowLayout lays the rows out for the card width it is given or handed down', () => {
    const hook = setRow.slice(setRow.indexOf('export function useRowLayout('), setRow.indexOf('export function useRowLayout(') + 700);
    expect(hook).toMatch(/useContext\(CardWidthContext\)/);
    expect(hook).toMatch(/rowLayout\(rowWindowWidth\(width, /);
    expect(setRow).toMatch(/export const CardWidthContext = createContext/);
  });

  it('the card measures its own width and hands it to its header and its rows', () => {
    expect(card).toMatch(/const \[cardW, setCardW\] = useState\(0\)/);
    expect(card).toMatch(/useRowLayout\(logType, cardW\)/);
    expect(card).toMatch(/<CardWidthContext\.Provider value=\{cardW\}>/);
    const root = card.indexOf('<CardWidthContext.Provider value={cardW}>');
    const rootOpen = card.slice(card.indexOf('<View', root), card.indexOf('>', card.indexOf('<View', root)));
    expect(rootOpen).toContain('onLayout={onCardLayout}');
  });
});

/**
 * The family guard: every place under src/tracker that reads the WINDOW's width. A new one fails here until it
 * is judged: a width inside a card or a row must come from that card's own measured width (R-690).
 */
const WINDOW_WIDTH_READS: Record<string, string> = {
  'components/SetRow.tsx': 'the first frame only, until the card is measured (rowWindowWidth)',
  'components/Confetti.tsx': 'the whole screen: confetti falls across the window',
  'components/ShareSheet.tsx': 'the share picture preview is sized to the screen',
  'components/exerciseForm/DetailRows.tsx': 'create-exercise form, label beside or above its value: written down on R-690 as a later card',
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

describe('R-690 family guard: window width reads under src/tracker', () => {
  it('each read of the window width is on the judged list', () => {
    const root = join(SRC, 'tracker');
    const found = files(root)
      .filter((p) => /const \{[^}]*\bwidth\b[^}]*\} = useWindowDimensions\(\)|Dimensions\.get\(/.test(readFileSync(p, 'utf8')))
      .map((p) => p.slice(root.length + 1).replace(/\\/g, '/'))
      .sort();
    expect(found).toEqual(Object.keys(WINDOW_WIDTH_READS).sort());
  });
});
