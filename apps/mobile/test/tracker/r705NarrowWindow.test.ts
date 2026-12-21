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
 * Written before the fix (marked it.fails until it landed); the new label helper is now imported directly.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import * as layout from '@/tracker/components/setRowLayout';
import * as live from '@/tracker/services/liveTotal';
import { buttonLabel, headerScrolls, pickerTitleHidden, restBarStacked, tightWindow } from '@/tracker/lib/narrowWindow';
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
  it('forced sideways (252 dp, text 1.3, RPE on): PREVIOUS steps aside and the boxes are at least 40 dp', () => {
    const L = lay(252, true, 1.3, 'weight_reps');
    expect(L.prevCell, 'RowLayout.prevCell (R-705)').toBe(false);
    expect(L.rpeCell).toBe(true);
    expect(L.inputW).toBeGreaterThanOrEqual(40);
  });

  it('every log type, 240-412 dp, every text size: boxes never thin strips, row never wider than its room', () => {
    const bad: string[] = [];
    for (const lt of LOG_TYPES)
      for (const rpe of [true, false])
        for (const fs of FONTS)
          for (const w of WIDTHS) {
            const L = lay(w, rpe, fs, lt);
            const least = w >= 252 ? 40 : 32;
            const room = w - OUTSIDE_ROW + 2 * L.bleed - 2 * L.padX;
            if (L.inputW < least) bad.push(`${lt} rpe=${rpe} fs=${fs} ${w}dp: box ${L.inputW}`);
            if (rowWidth(L, lt, rpe) > room) bad.push(`${lt} rpe=${rpe} fs=${fs} ${w}dp: row ${rowWidth(L, lt, rpe)} > ${room}`);
            if (rpe && !L.rpeCell) bad.push(`${lt} fs=${fs} ${w}dp: RPE hid`);
          }
    expect(bad).toEqual([]);
  });

  it('at 320 dp and wider nothing changes: PREVIOUS keeps its column', () => {
    for (const lt of LOG_TYPES)
      for (const fs of FONTS)
        for (const w of [320, 340, 360, 393, 411]) expect(lay(w, true, fs, lt).prevCell, `${lt} ${fs} ${w}`).toBe(true);
  });

  it('the row and the column header draw PREVIOUS only when the layout keeps it', () => {
    expect(read('tracker/components/SetRow.tsx')).toMatch(/L\.prevCell/);
    expect(read('tracker/components/ExerciseLogCard.tsx')).toMatch(/rowLayout\.prevCell/);
  });
});

type LabelFn = (long: string, barWidth: number, fontScale: number, look?: 'primary' | 'ghost') => string;
async function finishLabel(): Promise<LabelFn> {
  expect(typeof buttonLabel).toBe('function');
  return buttonLabel;
}

describe('R-705 19g: the Finish / Save button keeps one line', () => {
  it('forced sideways (212 dp bar) at text 1.3 and 2.0: "Finish"; at 1.0 the long words still fit', async () => {
    const f = await finishLabel();
    expect(f('Finish workout', 212, 1.3)).toBe('Finish');
    expect(f('Finish workout', 212, 2)).toBe('Finish');
    expect(f('Finish workout', 212, 1)).toBe('Finish workout');
  });

  it('upright phones keep the long words at every text size', async () => {
    const f = await finishLabel();
    for (const w of [280, 320, 353, 371]) for (const fs of FONTS) expect(f('Finish workout', w, fs), `${w} ${fs}`).toBe('Finish workout');
  });

  it('Save workout and Save changes shorten to "Save"; an unmeasured bar keeps the long words', async () => {
    const f = await finishLabel();
    expect(f('Save workout', 160, 2)).toBe('Save');
    expect(f('Save changes', 160, 2)).toBe('Save');
    expect(f('Finish workout', 0, 2)).toBe('Finish workout');
  });

  it('the picker button reads "Add" before anything is picked when its words cannot fit; "Add 3" is never shortened', async () => {
    // Run 46373203902: forced sideways at text 2.0 "Pick exercises to add" took three lines and left the list 35 dp.
    const f = await finishLabel();
    expect(f('Pick exercises to add', 212, 2)).toBe('Add');
    expect(f('Pick exercises to add', 320, 1)).toBe('Pick exercises to add');
    expect(f('Pick exercises to add', 320, 1.3)).toBe('Pick exercises to add');
    expect(f('Pick exercises to add', 0, 2)).toBe('Pick exercises to add');
    expect(f('Add 3', 212, 2)).toBe('Add 3');
    const src = read('app/session/add-exercise.tsx');
    expect(src).toMatch(/label=\{buttonLabel\(addLong, barW, fontScale\)\}/);
    expect(src).toMatch(/accessibilityLabel=\{addLong\}/);
    // The search box's hint: "Search" in a tight window, where "Search exercises" wrapped and was cut.
    const list = read('tracker/components/ExercisePickerList.tsx');
    expect(list).toMatch(/placeholder=\{tightHint \? 'Search' : /);
  });

  it('the screen passes the short label with the long words as its spoken label', () => {
    const src = read('app/session/active.tsx');
    expect(src).toMatch(/buttonLabel\(/);
    expect(src).toMatch(/accessibilityLabel=\{primaryLong\}/);
  });

  it('the Add exercise button (outline look) reads "Exercise" sideways at text 1.6 and 2.0; long words otherwise', async () => {
    const f = await finishLabel();
    expect(f('Add exercise', 212, 2, 'ghost')).toBe('Exercise');
    expect(f('Add exercise', 212, 1.6, 'ghost')).toBe('Exercise');
    expect(f('Add exercise', 212, 1.3, 'ghost')).toBe('Add exercise');
    expect(f('Add exercise', 251, 1, 'ghost')).toBe('Add exercise');
    for (const w of [280, 320, 353, 371]) for (const fs of FONTS) expect(f('Add exercise', w, fs, 'ghost'), `${w} ${fs}`).toBe('Add exercise');
  });

  it('the screen gives the Add exercise button the short label and keeps "Add exercise" as its spoken label', () => {
    const src = read('app/session/active.tsx');
    expect(src).toMatch(/buttonLabel\('Add exercise', barW, fontScale, 'ghost'\)/);
    expect(src).toMatch(/accessibilityLabel="Add exercise"/);
  });
});

describe('R-705 19a + 19c: the total line and the clock caption', () => {
  it('the total line may take two lines (its blank stand-in stays one)', () => {
    const src = read('tracker/components/LiveTotal.tsx');
    expect(src).toMatch(/testID="live-total"[\s\S]{0,200}numberOfLines=\{2\}/);
    expect(src).toMatch(/testID="live-total-space"[\s\S]{0,300}numberOfLines=\{1\}/);
  });

  it('the caption steps aside once the line shows; nothing ticked = the caption stays', () => {
    const fn = (live as unknown as { liveTotalShowsFor?: (cards: readonly unknown[], correcting: boolean) => boolean }).liveTotalShowsFor;
    expect(typeof fn, 'liveTotal.liveTotalShowsFor (R-705)').toBe('function');
    expect(fn!([], false)).toBe(false);
    expect(read('tracker/components/ElapsedClock.tsx')).toMatch(/caption\s*\?/);
    expect(read('app/session/active.tsx')).toMatch(/caption=\{!totalShown\}/);
  });

  it('the header side buttons never shrink, so the chat button is never cut at the edge', () => {
    const src = read('app/session/active.tsx');
    expect(src.match(/flexShrink: 0/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    expect(read('tracker/components/ElapsedClock.tsx')).toMatch(/adjustsFontSizeToFit/);
  });
});

describe('R-705 19g: the rest bar and the column heads in a narrow window', () => {
  // Phone runs 46353334825 (text 2.0) and 46353337796 (text 1.0): forced sideways the rest countdown got 0 dp and
  // vanished (211 dp bar) or shrank past reading (251 dp bar), and the column heads kept their upright fit ("PREVIO"
  // cut, KG and REPS tiny): Android fits a shrink-to-fit text once and keeps that size after the window changes.
  it('forced sideways the rest bar stacks: the countdown gets its own line', () => {
    expect(restBarStacked(211)).toBe(true);
    expect(restBarStacked(251)).toBe(true);
  });

  it('upright phones keep the one-row bar; an unmeasured bar too', () => {
    for (const phone of [320, 340, 360, 393, 411]) expect(restBarStacked(phone - 40), `${phone}`).toBe(false);
    expect(restBarStacked(0)).toBe(false);
  });

  it('the bar measures itself and stacks only when narrow; the countdown is drawn once', () => {
    const src = read('tracker/components/RestTimerBar.tsx');
    expect(src).toMatch(/restBarStacked\(barW\)/);
    expect(src).toMatch(/\{stacked \? clock : null\}/);
    expect(src).toMatch(/\{stacked \? null : clock\}/);
  });

  it('a short window (forced sideways: 360 and 411 dp tall) lets the clock and total scroll with the list', () => {
    expect(headerScrolls(360)).toBe(true);
    expect(headerScrolls(411)).toBe(true);
    for (const h of [568, 640, 732, 800, 915]) expect(headerScrolls(h), `${h}`).toBe(false);
    expect(headerScrolls(0)).toBe(false);
  });

  it('the screen draws the header once: above the list, or as its first item in a short window', () => {
    const src = read('app/session/active.tsx');
    expect(src).toMatch(/const headerInList = headerScrolls\(winH\)/);
    expect(src).toMatch(/\{headerInList \? null : header\}/);
    expect(src).toMatch(/\{headerInList \? header : null\}/);
  });

  it('every shrink-to-fit text on the workout screen is keyed on its width, so it fits again after a turn', () => {
    const card = read('tracker/components/ExerciseLogCard.tsx');
    expect(card).toMatch(/key=\{`\$\{rowLayout\.setW\}:\$\{rowLayout\.prevW\}:\$\{rowLayout\.inputW\}`\}/);
    const row = read('tracker/components/SetRow.tsx');
    expect(row).toMatch(/key=\{L\.inputW\} numberOfLines=\{1\} adjustsFontSizeToFit/);
    expect(row).toMatch(/key=\{prevW\} numberOfLines=\{2\} adjustsFontSizeToFit/);
    expect(row).toMatch(/key=\{L\.rpeW\} numberOfLines=\{1\} adjustsFontSizeToFit/);
    expect(read('app/session/active.tsx')).toMatch(/<ElapsedClock key=\{winW\}/);
  });
});

describe('R-705 19g: the exercise picker and the Finish sheet in a short window', () => {
  it('a tight window is a short one with large text; text 1.0 and upright phones never are', () => {
    for (const h of [360, 411]) {
      expect(tightWindow(h, 2), `${h} at 2`).toBe(true);
      expect(tightWindow(h, 1.3), `${h} at 1.3`).toBe(true);
      expect(tightWindow(h, 1), `${h} at 1`).toBe(false);
    }
    for (const h of [568, 640, 732, 915]) for (const f of [1, 1.3, 2]) expect(tightWindow(h, f), `${h} at ${f}`).toBe(false);
    expect(tightWindow(0, 2)).toBe(false);
  });

  it('TF-030: the phone\'s text size 1.3 as Android hands it over (a 32-bit number, 1.2999999523) is large text', () => {
    // Phone run 47690488006 (profile owner, text 1.3, forced sideways 252 x 360 dp): the rule was false at 1.3.
    const f32 = Math.fround(1.3);
    expect(f32).toBeLessThan(1.3);
    expect(tightWindow(360, f32)).toBe(true);
    expect(tightWindow(360, Math.fround(1.15))).toBe(false);
  });

  it('TF-030: the pickers drop their title in any short window, text 1.0 included; tall windows keep it', () => {
    for (const h of [360, 411]) expect(pickerTitleHidden(h), `${h}`).toBe(true);
    for (const h of [568, 640, 732, 915]) expect(pickerTitleHidden(h), `${h}`).toBe(false);
    expect(pickerTitleHidden(0)).toBe(false);
  });

  it('the workout picker drops its title in a short window, and keeps its button clear of the system bar', () => {
    const src = read('app/session/add-exercise.tsx');
    expect(src).toMatch(/const tight = pickerTitleHidden\(winH\)/);
    expect(src).toMatch(/title=\{tight \? undefined : swapKey \? 'Swap exercise' : 'Add exercise'\}/);
    expect(src).toMatch(/subtitle=\{tight \? undefined :/);
    // R-934 / TF-030: the bar's room comes from the shared pinned-bar hook (flush on the round button's strip).
    expect(src).toMatch(/paddingTop: space\.sm, paddingBottom: barEnd \}/);
    expect(src).toMatch(/const barEnd = usePinnedBarEnd\(\)/);
    const routine = read('app/routines/add-exercise.tsx');
    expect(routine).toMatch(/title=\{pickerTitleHidden\(winH\) \? undefined : 'Add exercise'\}/);
    // The hook runs before the "No routine" early return (rules of hooks).
    expect(routine.indexOf('useWindowDimensions()')).toBeLessThan(routine.indexOf('if (!dayId)'));
  });

  it('the picker search box and filters scroll with the list in a short window, drawn once either way', () => {
    const src = read('tracker/components/ExercisePickerList.tsx');
    expect(src).toMatch(/const \{ height: winH, fontScale \} = useWindowDimensions\(\);\s*const short = headerScrolls\(winH\)/);
    expect(src).toMatch(/\{short \? null : search\}\s*\{short \? null : filters\}/);
    // Run 46377631252: pinned, the search box and filters left the list 105 dp at text 2.0 sideways.
    expect(src).toMatch(/\{short \? search : null\}\s*\{short \? filters : null\}/);
    expect(src).toMatch(/short \|\| header \|\| showRecent \?/);
  });

  it('the Finish sheet never hides "Keep going": pinned under Finish, or when tight first in the part that scrolls', () => {
    const src = read('tracker/components/FinishSheet.tsx');
    expect(src).toMatch(/const tight = tightWindow\(winH, fontScale\)/);
    expect(src).toMatch(/const keepGoing = <GhostButton label="Keep going" onPress=\{onClose\} \/>/);
    // Drawn exactly once either way: in the pinned footer, or (U705 round 3) right after the body's facts line.
    expect(src).toMatch(/\{tight \? null : keepGoing\}/);
    expect(src.match(/\{tight \? keepGoing : null\}/g) ?? []).toHaveLength(1);
    expect(src).toMatch(/closeLabel="Keep going"/);
    // Run 46368934650: a two-line title and the facts line left the scrolling part 17 dp tall. When tight the title
    // is one line and the facts line opens the body instead.
    expect(src).toMatch(/title=\{tight \? 'Finish\?' : 'Finish workout\?'\}/);
    expect(src).toMatch(/subtitle=\{tight \? undefined : facts\}/);
    expect(src).toMatch(/\{tight \? <Text[^>]*>\{facts\}<\/Text> : null\}\s*\{tight \? keepGoing : null\}\s*\{unticked > 0/);
  });
});
