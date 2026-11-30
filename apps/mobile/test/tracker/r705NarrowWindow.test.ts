/**
 * R-705 (approval item 19, 30 Nov 2026, owner's trust yes): the live workout screen in a narrow window and at
 * large text.
 *
 * 19g: with the phone forced sideways (Android's big-screen mode overrides the app's upright request) the app
 * gets a 252 x 360 dp window. Phone run 46336152023 measured the KG and REPS boxes at 10 dp ("100" drawn as
 * stacked digits), "Finish workout" on two lines and the chat button cut at the right edge.
 * 19a: at the largest text the running total ended in "...". 19c: the "WORKOUT DURATION" caption stays once
 * the total line shows, which costs height between sets.
 *
 * Written before the fix (expected to fail until it lands): new exports are read through the module object or
 * a glob, so each test fails on its own line on the code before the fix.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import * as layout from '@/tracker/components/setRowLayout';
import * as live from '@/tracker/services/liveTotal';
import { LOG_TYPES, hasDistance, hasReps, hasTime, hasWeight, type LogType } from '@/tracker/engine/logTypes';

const SRC = join(__dirname, '..', '..', 'src');
const read = (p: string) => readFileSync(join(SRC, p), 'utf8');

/** The screen's 20 dp sides, the card's 16 dp padding and its borders: what sits outside the row. */
const OUTSIDE_ROW = 76;

type L = ReturnType<typeof layout.rowLayout> & { prevCell?: boolean };
const lay = (w: number, rpe: boolean, fontScale: number, logType: LogType): L =>
  layout.rowLayout(w, rpe, { fontScale, logType }) as L;

const inputsOf = (lt: LogType) => Math.max(1, [hasWeight(lt), hasReps(lt), hasTime(lt), hasDistance(lt)].filter(Boolean).length);

/** The row's drawn width from its parts (SET, PREVIOUS or a gap, boxes, timer, RPE, ✓). */
function rowWidth(L: L, lt: LogType, rpe: boolean): number {
  const n = inputsOf(lt);
  const timer = lt === 'time';
  const lead = L.prevCell === false ? L.gap : 2 * L.prevGap + L.prevW;
  return (
    L.setW + lead + n * L.inputW + L.gap * (n - 1) + (timer ? L.gap + L.checkW : 0) + (rpe ? L.gap + L.rpeW : 0) + L.gap + L.checkW
  );
}

const FONTS = [1, 1.3, 1.6, 2];
const WIDTHS: number[] = [];
for (let w = 240; w <= 412; w += 4) WIDTHS.push(w);

describe('R-705 19g: the set row in a narrow window', () => {
  it.fails('forced sideways (252 dp, text 1.3, RPE on): PREVIOUS steps aside and the boxes are at least 40 dp', () => {
    const L = lay(252, true, 1.3, 'weight_reps');
    expect(L.prevCell, 'RowLayout.prevCell (R-705)').toBe(false);
    expect(L.rpeCell).toBe(true);
    expect(L.inputW).toBeGreaterThanOrEqual(40);
  });

  it.fails('every log type, 240-412 dp, every text size: boxes never thin strips, row never wider than its room', () => {
    const bad: string[] = [];
    for (const lt of LOG_TYPES)
      for (const rpe of [true, false])
        for (const fs of FONTS)
          for (const w of WIDTHS) {
            const L = lay(w, rpe, fs, lt);
            const least = w >= 252 ? 40 : 36;
            const room = w - OUTSIDE_ROW + 2 * L.bleed - 2 * L.padX;
            if (L.inputW < least) bad.push(`${lt} rpe=${rpe} fs=${fs} ${w}dp: box ${L.inputW}`);
            if (rowWidth(L, lt, rpe) > room) bad.push(`${lt} rpe=${rpe} fs=${fs} ${w}dp: row ${rowWidth(L, lt, rpe)} > ${room}`);
            if (rpe && !L.rpeCell) bad.push(`${lt} fs=${fs} ${w}dp: RPE hid`);
          }
    expect(bad).toEqual([]);
  });

  it.fails('at 320 dp and wider nothing changes: PREVIOUS keeps its column', () => {
    for (const lt of LOG_TYPES)
      for (const fs of FONTS)
        for (const w of [320, 340, 360, 393, 411]) expect(lay(w, true, fs, lt).prevCell, `${lt} ${fs} ${w}`).toBe(true);
  });

  it.fails('the row and the column header draw PREVIOUS only when the layout keeps it', () => {
    expect(read('tracker/components/SetRow.tsx')).toMatch(/L\.prevCell/);
    expect(read('tracker/components/ExerciseLogCard.tsx')).toMatch(/rowLayout\.prevCell/);
  });
});

type LabelFn = (long: string, barWidth: number, fontScale: number) => string;
async function finishLabel(): Promise<LabelFn> {
  const mods = import.meta.glob('../../src/tracker/lib/narrowWindow.ts');
  const load = Object.values(mods)[0];
  expect(load, 'src/tracker/lib/narrowWindow.ts (R-705)').toBeDefined();
  const m = (await load!()) as { buttonLabel?: LabelFn };
  expect(typeof m.buttonLabel).toBe('function');
  return m.buttonLabel!;
}

describe('R-705 19g: the Finish / Save button keeps one line', () => {
  it.fails('forced sideways (212 dp bar) at text 1.3 and 2.0: "Finish"; at 1.0 the long words still fit', async () => {
    const f = await finishLabel();
    expect(f('Finish workout', 212, 1.3)).toBe('Finish');
    expect(f('Finish workout', 212, 2)).toBe('Finish');
    expect(f('Finish workout', 212, 1)).toBe('Finish workout');
  });

  it.fails('upright phones keep the long words at every text size', async () => {
    const f = await finishLabel();
    for (const w of [280, 320, 353, 371]) for (const fs of FONTS) expect(f('Finish workout', w, fs), `${w} ${fs}`).toBe('Finish workout');
  });

  it.fails('Save workout and Save changes shorten to "Save"; an unmeasured bar keeps the long words', async () => {
    const f = await finishLabel();
    expect(f('Save workout', 160, 2)).toBe('Save');
    expect(f('Save changes', 160, 2)).toBe('Save');
    expect(f('Finish workout', 0, 2)).toBe('Finish workout');
  });

  it.fails('the screen passes the short label with the long words as its spoken label', () => {
    const src = read('app/session/active.tsx');
    expect(src).toMatch(/buttonLabel\(/);
    expect(src).toMatch(/accessibilityLabel=\{primaryLong\}/);
  });
});

describe('R-705 19a + 19c: the total line and the clock caption', () => {
  it.fails('the total line may take two lines (its blank stand-in stays one)', () => {
    const src = read('tracker/components/LiveTotal.tsx');
    expect(src).toMatch(/testID="live-total"[\s\S]{0,200}numberOfLines=\{2\}/);
    expect(src).toMatch(/testID="live-total-space"[\s\S]{0,120}numberOfLines=\{1\}/);
  });

  it.fails('the caption steps aside once the line shows; nothing ticked = the caption stays', () => {
    const fn = (live as unknown as { liveTotalShowsFor?: (cards: readonly unknown[], correcting: boolean) => boolean }).liveTotalShowsFor;
    expect(typeof fn, 'liveTotal.liveTotalShowsFor (R-705)').toBe('function');
    expect(fn!([], false)).toBe(false);
    expect(read('tracker/components/ElapsedClock.tsx')).toMatch(/caption\s*\?/);
    expect(read('app/session/active.tsx')).toMatch(/caption=\{!totalShown\}/);
  });

  it.fails('the header side buttons never shrink, so the chat button is never cut at the edge', () => {
    const src = read('app/session/active.tsx');
    expect(src.match(/flexShrink: 0/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    expect(read('tracker/components/ElapsedClock.tsx')).toMatch(/adjustsFontSizeToFit/);
  });
});
