/**
 * R-637 G5 round 2 (30 Nov 2026): the screen-critic's findings 4, 12, 13, 16, 19 and 23 on the exercise card and
 * the rest picker, and the code review's items 1-8 on round 1. Each test here fails on the code before these fixes.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  restChoiceSelected,
  restGridColumns,
  restGridRows,
  restGridTimes,
  restSavedLine,
  supersetRestOf,
  withRoundRest,
} from '@/tracker/lib/restButton';
import { shownSourceText } from '@/tracker/lib/previousSource';
import { REST_CHOICES, afterSetCompleted, roundRestOwn } from '@/tracker/services/restRules';
import { joinSuperset, tidySupersets } from '@/tracker/services/workoutOrder';
import type { DraftExercise, DraftSet } from '@/tracker/store/activeWorkoutStore';

const read = (p: string): string => readFileSync(join(__dirname, '../..', p), 'utf8').replace(/\r\n/g, '\n');
const NB = String.fromCharCode(0xa0);
const card = read('src/tracker/components/ExerciseLogCard.tsx');
const picker = read('src/tracker/components/RestPickerSheet.tsx');
const store = read('src/tracker/store/activeWorkoutStore.ts');

/** The opening tag of the Pressable whose accessibilityLabel contains `label`. */
function pressableWith(src: string, label: string): string {
  const at = src.indexOf(label);
  expect(at).toBeGreaterThan(0);
  const start = src.lastIndexOf('<Pressable', at);
  return src.slice(start, src.indexOf('>', src.indexOf('accessibilityLabel', start)) + 1);
}
/** The vertical touch added by a hitSlop: `hitSlop={8}` or `hitSlop={{ top: a, bottom: b, ... }}`. */
function slopY(tag: string): number {
  const one = /hitSlop=\{(\d+)\}/.exec(tag);
  if (one) return 2 * Number(one[1]);
  const top = /hitSlop=\{\{[^}]*\btop: (\d+)/.exec(tag);
  const bottom = /hitSlop=\{\{[^}]*\bbottom: (\d+)/.exec(tag);
  return Number(top?.[1] ?? 0) + Number(bottom?.[1] ?? 0);
}

describe('finding 4: every tap target on the card is at least 48 dp to the finger', () => {
  // Round 3 (C5): the name, the chip and the rest button are 48 dp targets themselves; a slop past the row's box
  // never reaches them on Android.
  it('the rest button: a 48 dp target holding the 32 dp pill, no slop', () => {
    const tag = pressableWith(card, 'accessibilityLabel={restSpoken}');
    expect(card).toContain('minHeight: 32,');
    expect(tag).toContain('minHeight: 48');
    expect(slopY(tag)).toBe(0);
  });
  it('the ••• button: 36 dp drawn + its slop', () => {
    const tag = pressableWith(card, 'accessibilityLabel={`More for ${exercise.name}`}');
    expect(36 + slopY(tag)).toBeGreaterThanOrEqual(48);
  });
  it('the "Superset A" chip: a 23 dp badge in a 48 dp target, no slop', () => {
    const tag = pressableWith(card, 'accessibilityLabel="Edit superset"');
    expect(tag).toContain('minHeight: 48');
    expect(slopY(tag)).toBe(0);
  });
  it('the exercise name link: the name and the tag under it, a 48 dp target, no slop', () => {
    const tag = pressableWith(card, 'Open its history and how-to');
    expect(tag).toContain('minHeight: 48');
    expect(slopY(tag)).toBe(0);
  });
  it('the set tick box: 44 dp drawn + 2 above and below', () => {
    const row = read('src/tracker/components/SetRow.tsx');
    const tag = pressableWith(row, 'accessibilityLabel={done ? `${who} complete. Tap to undo` : `Mark ${who} complete`}');
    expect(tag).toContain('hitSlop={{ top: 2, bottom: 2, left: touchSlop(L.checkW), right: touchSlop(L.checkW) }}');
    expect(44 + slopY(tag)).toBeGreaterThanOrEqual(48);
  });
});

describe('finding 12: the rest picker times are an even grid', () => {
  it('4 columns at normal text on a 360 dp phone, fewer at the largest text, never under 2', () => {
    const content = 360 - 2 * 20 - 2;
    expect(restGridColumns(content, 1)).toBe(4);
    expect(restGridColumns(content, 2)).toBeLessThan(4);
    expect(restGridColumns(content, 2)).toBeGreaterThanOrEqual(2);
    expect(restGridColumns(200, 2)).toBe(2);
    expect(restGridColumns(1000, 1)).toBe(4);
  });
  it('every row has the same number of cells (the last row padded with blanks); the times keep their order', () => {
    const times = restGridTimes(90);
    for (const cols of [2, 3, 4]) {
      const rows = restGridRows(times, cols);
      expect(new Set(rows.map((r) => r.length))).toEqual(new Set([cols]));
      expect(rows.flat().filter((s) => s != null)).toEqual(times);
    }
  });
  it('the picker draws the grid with equal-width cells (round 3: Off a full-width row, Custom the last cell)', () => {
    expect(picker).toContain("restGridRows([...restGridTimes(defaultSec), 'custom' as const], columns)");
    expect(picker).toContain('restGridColumns(gridW, win.fontScale)');
    // The custom boxes: a tap selects the old number, so the typed one replaces it (Device QA 46309258826 typed
    // "2" in front of "2" and got 22 min). Round 4: the app selects it itself (boxSelection), never Android's
    // select-on-focus, which selected the first key again once it was written back (Device QA 46354041076).
    expect(picker).toContain('selection={boxSelection(whole, value.length)}');
    expect(picker).not.toContain('selectTextOnFocus');
    // R-690's family rule: the grid's own measured width, never the window's.
    // Round 3 (C7): the window width only stamps the measure, so a turn counts as not measured.
    expect(picker).toContain('onLayout={(e) => setMeasure({ w: e.nativeEvent.layout.width, win: win.width })}');
    expect(picker).not.toMatch(/const \{[^}]*\bwidth\b[^}]*\} = useWindowDimensions\(\)/);
    expect(picker).toMatch(/<View key=\{`blank-\$\{j\}`\} style=\{\{ width: cellW \}\} \/>/);
    expect(picker).not.toContain("flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>\n        {defaultSec");
  });
});

describe('finding 13: after a rest is picked, one line says what was saved, with Undo', () => {
  // Round 3 (F3, F4, C6): one short line that fits beside Undo; the exercise is named by the sheet it came from.
  it('names the time, and that it was saved', () => {
    expect(restSavedLine({ sec: 120, defaultSec: 90 })).toBe('Rest 2:00 saved');
    expect(restSavedLine({ sec: 0, defaultSec: 90 })).toBe('Rest timer off');
    expect(restSavedLine({ sec: null, defaultSec: 90 })).toBe('Rest 1:30 saved');
  });
  it('a superset round rest names the round rest', () => {
    expect(restSavedLine({ sec: 30, defaultSec: 90, round: true })).toBe('Round rest 0:30');
    expect(restSavedLine({ sec: null, defaultSec: 90, round: true })).toBe('Round rest 1:30');
    expect(restSavedLine({ sec: 0, defaultSec: 90, round: true })).toBe('No round rest');
  });
  it('the store keeps the line and its Undo; the workout screen shows it in an UndoBar', () => {
    expect(store).toContain('lastRest: LastRest | null;');
    expect(store).toMatch(/undoRest: \(\) => void;/);
    expect(store).toMatch(/dismissRest: \(id: number\) => void;/);
    const active = read('src/app/session/active.tsx');
    expect(active).toContain('key={lastRest.id}');
    expect(active).toContain('message={lastRest.text}');
    expect(active).toContain('onAction={undoRest}');
    expect(active).toContain('onDismiss={() => dismissRest(lastRest.id)}');
  });
  it('the card shows it only when the rest really changed, and only once it is kept', () => {
    expect(card).toContain('noteRest(');
    expect(card).toContain('restSavedLine({');
  });
  it('every reset that clears the copy line clears the rest line too', () => {
    const copyResets = store.match(/^\s+lastCopy: null,$/gm) ?? [];
    const restResets = store.match(/^\s+lastRest: null,$/gm) ?? [];
    expect(restResets.length).toBe(copyResets.length);
  });
});

describe('finding 16: the phone test captures the real custom-rest entry', () => {
  const flow = read('qa/uat-rel-r637-card-row.yaml');
  it('taps Custom, photographs the minutes and seconds boxes, types a rest and uses it', () => {
    expect(flow).toContain("tapOn: '^Custom rest$'");
    expect(flow).toContain('takeScreenshot: rel-637-06-custom-entry');
    expect(flow).toContain('Use this rest');
    expect(flow).toContain('takeScreenshot: rel-637-07-saved-line');
    expect(flow).toContain("'^Rest 2:45 saved$'");
  });
});

describe('findings 19 and 23: menu sub-labels sit under their item; the picker X lines up with the title', () => {
  const sheet = read('src/tracker/components/TrackerSheet.tsx');
  it('the card menu uses the stacked row; its value sits left, under the label', () => {
    expect(card).toContain("import { MenuRow, TrackerSheet } from './TrackerSheet';");
    expect(card).not.toContain('<SheetRow');
    const row = sheet.slice(sheet.indexOf('export function MenuRow'), sheet.indexOf('export function TrackerSheet'));
    expect(row).toMatch(/flexDirection: 'row', flexWrap: 'wrap'/);
    expect(row).not.toContain("marginLeft: 'auto'");
  });
  it('(review item 6, round 3 C3) other sheets keep the shared row, except a row with a value: it wraps', () => {
    expect(sheet).toContain('props.value ? <MenuRow {...props} /> : <SharedRow {...props} />');
  });
  it('the rest picker puts its line under the title row, so the X sits beside the title alone', () => {
    expect(picker).toContain('subtitleBelow');
    const done = read('src/tracker/components/DoneSheet.tsx');
    expect(done).toContain('subtitleBelow?: boolean;');
    expect(done).toContain('{subtitle && !subtitleBelow ? (');
    expect(done).toContain('{subtitle && subtitleBelow ? (');
    expect(sheet).toContain('if (onDone || subtitleBelow) {');
  });
});

// ------------------------------------------------------------------------------------- code review items 1-8
const set = (key: string, o: Partial<DraftSet> = {}): DraftSet => ({ key, weightKg: null, reps: null, isWarmup: false, done: false, ...o });
const ex = (key: string, n: number, restSec: number | null, o: Partial<DraftExercise> = {}): DraftExercise =>
  ({
    key,
    exerciseId: `id-${key}`,
    name: key,
    muscleGroup: 'chest',
    equipment: 'barbell',
    previousSets: [],
    sets: Array.from({ length: n }, (_v, i) => set(`${key}${i + 1}`)),
    restSec,
    supersetGroup: 1,
    ...o,
  }) as DraftExercise;
const doneUpTo = (e: DraftExercise, k: number): DraftExercise => ({ ...e, sets: e.sets.map((s, i) => (i < k ? { ...s, done: true } : s)) });

describe('review 1: the round rest the card shows is the rest that runs', () => {
  it('Bench 3:00 × 4 and Row 1:00 × 3: after Bench set 4 the timer runs 1:00, as the card says', () => {
    const list = [doneUpTo(ex('bench', 4, 180), 4), doneUpTo(ex('row', 3, 60), 3)];
    expect(afterSetCompleted(list, 'bench', 'bench4', 90).restSec).toBe(60);
    expect(supersetRestOf(list, 'bench')?.restSec).toBe(60);
  });
  it('a round rest picked in this workout is used by both', () => {
    const list = withRoundRest([doneUpTo(ex('bench', 4, 180), 4), doneUpTo(ex('row', 3, 60), 3)], 'row', 120);
    expect(afterSetCompleted(list, 'bench', 'bench4', 90).restSec).toBe(120);
    expect(afterSetCompleted(list, 'row', 'row3', 90).restSec).toBe(120);
    expect(supersetRestOf(list, 'bench')?.restSec).toBe(120);
    // Picked "Default": the default, on both.
    const def = withRoundRest(list, 'bench', null);
    expect(roundRestOwn(def)).toBeNull();
    expect(afterSetCompleted(def, 'row', 'row3', 90).restSec).toBe(90);
  });
  it('mid-round there is still no rest; a warm-up keeps its own rest', () => {
    const list = [doneUpTo(ex('bench', 4, 180), 1), ex('row', 3, 60)];
    expect(afterSetCompleted(list, 'bench', 'bench1', 90).restSec).toBeNull();
    const warm = [{ ...ex('bench', 2, 180), sets: [set('w', { isWarmup: true, done: true }), set('b1')] }, ex('row', 1, 60)];
    expect(afterSetCompleted(warm, 'bench', 'w', 90).restSec).toBe(180);
  });
});

describe('review 2: a round rest stays in this workout and leaves each exercise its own rest', () => {
  it('withRoundRest sets the round rest on the superset only; no exercise rest changes', () => {
    const list = [ex('a', 1, 45, { supersetGroup: null }), ex('b', 1, 180), ex('c', 1, 60)];
    const out = withRoundRest(list, 'b', 30);
    expect(out.map((e) => e.restSec)).toEqual([45, 180, 60]);
    expect(out.map((e) => e.roundRestSec)).toEqual([undefined, 30, 30]);
  });
  it('the card sets it with setRoundRest, never writing each exercise\'s saved rest', () => {
    expect(card).not.toContain('Promise.all(keys.map((k) => setRestSec(k, sec)))');
    expect(card).toContain('setRoundRest(exercise.key, sec)');
    const action = store.slice(store.indexOf('    setRoundRest: ('), store.indexOf('    setRestSec: async'));
    expect(action.length).toBeGreaterThan(0);
    expect(action).not.toContain('setExerciseRestSec');
  });
  it('the superset picker no longer says "Remembered for next time"', () => {
    expect(card).toContain('`For Superset ${supersetLabel(group)} in this workout. Each exercise keeps its own rest.`');
  });
  it('a card that leaves or joins a superset drops the old round rest', () => {
    const list = withRoundRest([ex('b', 1, 180), ex('c', 1, 60), ex('d', 1, null, { supersetGroup: null })], 'b', 30);
    expect(joinSuperset(list, 'b', null).find((e) => e.key === 'b')?.roundRestSec).toBeUndefined();
    const alone = tidySupersets(list.filter((e) => e.key !== 'b'));
    expect(alone.find((e) => e.key === 'c')?.roundRestSec).toBeUndefined();
    expect(store).toContain('supersetGroup: g, roundRestSec: undefined');
  });
});

describe('review 3: no phone test taps a rest choice the picker no longer shows', () => {
  it('step C5 taps the default\'s cell, "Rest 1:30, default" (round 3)', () => {
    const sh = read('qa/run-conditions.sh');
    expect(sh).not.toContain('REST="Rest 1:30"');
    expect(sh).toContain('REST="Rest 1:30, default"');
  });
  it('no flow taps "Rest 1:30" (shown only for a saved 1:30 when the default is another time)', () => {
    const dir = join(__dirname, '../../qa');
    const bad = readdirSync(dir)
      .filter((f) => f.endsWith('.yaml'))
      .filter((f) => /tapOn:\s*['"]\^?Rest 1:30\$?['"]/.test(readFileSync(join(dir, f), 'utf8')));
    expect(bad).toEqual([]);
  });
});

describe('review 4 (round 3): one cell per time; the line above says whether it is the default', () => {
  it('a saved 1:30 with a 1:30 default ticks the one 1:30 cell; "Now" tells the two apart', () => {
    expect(restChoiceSelected(90, 90, 90)).toBe(true);
    expect(restChoiceSelected(90, null, 90)).toBe(true);
    expect(restChoiceSelected(90, 120, 90)).toBe(false);
    expect(picker).toContain('restNowLine(value, defaultSec)');
  });
  it('a saved time in the list is never "Custom"', () => {
    expect(restChoiceSelected('custom', 90, 90)).toBe(false);
    expect(restChoiceSelected('custom', 600, 90)).toBe(false);
  });
});

describe('review 5: the routine editor offers the member\'s real default', () => {
  it('passes the rest default from the rest timer store, not a fixed 1:30', () => {
    const routine = read('src/app/routines/[id].tsx');
    expect(routine).not.toContain('defaultSec={DEFAULT_REST_SEC}');
    expect(routine).toContain('defaultSec={restDefault}');
    expect(routine).toContain('useRestTimer((s) => s.defaultSec)');
  });
  it('with a 2:00 default a real 1:30 choice is still there', () => {
    expect(restGridTimes(120)).toContain(90);
    expect(restGridTimes(120)).toContain(120);
  });
});

describe('review 7: a long name never leaves a short last word alone', () => {
  it('"Supercalifragilistic B": the B stays with the word before it', () => {
    const parts = shownSourceText('Previous: 22 Feb · Upper Supercalifragilistic B').split(' ');
    expect(parts[parts.length - 1]).toBe(`Supercalifragilistic${NB}B`);
  });
  it('two long words still break between them (holding them would break a word in the middle)', () => {
    const parts = shownSourceText('Previous: 22 Feb · Hypertrophy Specialization').split(' ');
    expect(parts.slice(2)).toEqual(['Hypertrophy', 'Specialization']);
  });
});

describe('review 8: the other workout\'s name is read beside the other reads, not after them', () => {
  // R-727 (30 Nov 2026): the "elsewhere" read is gone (that workout is now PREVIOUS itself). Its name is
  // read with the warm-ups, in one Promise.all, in both the live card read and the editor.
  it('the source names are read beside the warm-ups, never after them', () => {
    expect(store).not.toContain('readElsewhereNamed');
    expect(store).not.toContain('const otherNames = await readSourceNames(elsewhereSessions(');
    expect(store.match(/Promise\.all\(\[readWarmups\(sources\), readSourceNames\(sources\.map\(\(x\) => x\.sessionId\)\)\]\)/g) ?? []).toHaveLength(2);
  });
});

it('the round-1 choice values are unchanged', () => {
  expect(REST_CHOICES).toEqual([0, 30, 45, 60, 90, 120, 150, 180, 210, 240, 300, 360, 480, 600]);
});
