/**
 * 16 Oct 2026 end-to-end audit, C1 (live workout) — Audit/e2e-v2/C1-live-workout.md. Each test
 * failed on the code before its fix (def26f1).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const restStarts: number[] = [];
vi.mock('@/tracker/services/workoutAlerts', () => ({
  scheduleRestEnd: async (endsAt: number) => {
    restStarts.push(endsAt);
  },
  cancelRestEnd: async () => undefined,
}));
vi.mock('@/tracker/services/restCard', async (orig) => {
  const real = (await orig()) as typeof import('@/tracker/services/restCard');
  return { ...real, ringerMode: () => 'normal', dismissRestOver: () => undefined, postDoneNote: () => undefined };
});
vi.mock('@/tracker/services/workoutSounds', () => ({ playWorkoutSound: () => undefined }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, tap: () => undefined, warn: () => undefined }));
vi.mock('@/db', () => ({
  getDb: () => {
    throw new Error('no db in unit tests');
  },
  getMeta: async () => null,
  setMeta: async () => undefined,
}));
vi.mock('react-native', () => {
  const fixed: Record<string, unknown> = {
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    AccessibilityInfo: { announceForAccessibility: () => undefined },
    Platform: { OS: 'test' },
  };
  const stub: unknown = new Proxy(
    {},
    {
      has: () => true,
      get(_t, k) {
        if (k === 'default') return stub;
        if (k === '__esModule') return true;
        if (k === 'then' || typeof k === 'symbol') return undefined;
        if (k in fixed) return fixed[k];
        return () => {
          throw new Error(`native ${String(k)} in a unit test`);
        };
      },
    },
  );
  return stub as Record<string, unknown>;
});

import { editLeftOutText, idlePauseAt, untickedCounts, untickedQuestion, untickedSavedCounts } from '@/tracker/services/finishCheck';
import { checkIdlePause } from '@/tracker/services/idlePause';
import { afterTick } from '@/tracker/services/tickFollowUp';
import { vsLastTimeText } from '@/tracker/services/vsLastTime';
import { correctionRows, draftToRichSets, withoutUntickedSaved } from '@/tracker/services/draftSets';
import { NO_PAUSE } from '@/tracker/services/workoutPause';
import { fillForSet, prevForSet, toPrevSet, useActiveWorkout, type DraftExercise, type DraftSet, type PrevSet } from '@/tracker/store/activeWorkoutStore';
import { useRestTimer } from '@/tracker/store/restTimerStore';
import { useWorkoutUi } from '@/tracker/store/workoutUiStore';
import { targetLine } from '@/tracker/engine/progression';
import { hintTexts } from '@/tracker/components/setRowLayout';
import { tickValues } from '@/tracker/services/setTick';

const read = (p: string) => readFileSync(join(__dirname, '..', '..', p), 'utf8');
const MIN = 60_000;

const row = (key: string, p: Partial<DraftSet> = {}): DraftSet => ({ key, weightKg: null, reps: null, isWarmup: false, done: false, ...p });
const card = (key: string, sets: DraftSet[], o: Partial<DraftExercise> = {}): DraftExercise =>
  ({ key, exerciseId: `id-${key}`, name: 'Bench Press', muscleGroup: 'chest', equipment: 'barbell', previousSets: [], sets, ...o }) as DraftExercise;

function live(patch: Record<string, unknown>): void {
  useActiveWorkout.setState({
    active: true,
    hydrated: true,
    committing: false,
    startedAt: Date.now() - 30 * MIN,
    editingSessionId: null,
    pastLog: false,
    easyWeek: false,
    exercises: [],
    ...NO_PAUSE,
    ...patch,
  } as never);
}

beforeEach(() => {
  restStarts.length = 0;
  useRestTimer.setState({ endsAt: null, startedAt: null, source: null, defaultSec: 90 });
});
afterEach(() => {
  useRestTimer.getState().skip();
});

describe('C1-1: a past workout being logged starts no rest timer', () => {
  it('a tick while logging a past workout: no rest, no alarm scheduled', () => {
    live({ pastLog: true, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: Date.now() })], { restSec: 90 })] });
    afterTick('a', 'a1');
    expect({ endsAt: useRestTimer.getState().endsAt, scheduled: restStarts.length }).toEqual({ endsAt: null, scheduled: 0 });
  });

  it('a live workout still rests after the same tick', () => {
    live({ exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: Date.now() }), row('a2')], { restSec: 90 })] });
    afterTick('a', 'a1');
    expect(useRestTimer.getState().endsAt).not.toBeNull();
    expect(restStarts).toHaveLength(1);
  });
});

describe('R-1166: a set that comes late from an Apple Watch', () => {
  const twoSets = (now: number): void =>
    live({
      exercises: [
        card('a', [
          row('a1', { weightKg: 60, reps: 8, done: true, doneAt: now - 120_000 }),
          row('a2', { weightKg: 60, reps: 8, done: true, doneAt: now - 30_000 }),
          row('a3'),
        ], { restSec: 90 }),
      ],
    });

  it("'leave' with a running rest keeps its end and schedules nothing", () => {
    const now = Date.now();
    twoSets(now);
    const endsAt = now + 60_000;
    useRestTimer.setState({ endsAt, startedAt: now - 30_000, durationSec: 90, source: { exKey: 'a', setKey: 'a2' } });
    afterTick('a', 'a1', now - 120_000, 'leave');
    const s = useRestTimer.getState();
    expect({ endsAt: s.endsAt, startedAt: s.startedAt, source: s.source }).toEqual({ endsAt, startedAt: now - 30_000, source: { exKey: 'a', setKey: 'a2' } });
    expect(restStarts).toHaveLength(0);
  });

  it("'stop' ends an older rest and starts none", () => {
    const now = Date.now();
    twoSets(now);
    useRestTimer.setState({ endsAt: now + 60_000, startedAt: now - 60_000, durationSec: 120 });
    afterTick('a', 'a2', now - 30_000, 'stop');
    expect(useRestTimer.getState().endsAt).toBeNull();
    expect(restStarts).toHaveLength(0);
  });

  it('older than 10 minutes: no record and no "on last time" line; a newer one still says it', () => {
    const now = Date.now();
    const before = useWorkoutUi.getState();
    const said = vi.fn();
    useWorkoutUi.setState({ showRecord: said, showLastTime: said });
    live({
      exercises: [
        card('a', [row('a1', { weightKg: 62.5, reps: 8, done: true, doneAt: now - 11 * MIN }), row('a2')], {
          previousSets: [{ weightKg: 60, reps: 8 }] as PrevSet[],
        }),
      ],
    });
    afterTick('a', 'a1', now - 11 * MIN, 'stop');
    afterTick('a', 'a1', now - 11 * MIN, 'leave');
    expect(said).not.toHaveBeenCalled();
    afterTick('a', 'a1', now - 5 * MIN, 'leave');
    expect(said).toHaveBeenCalledTimes(1);
    useWorkoutUi.setState({ showRecord: before.showRecord, showLastTime: before.showLastTime });
  });
});

describe('C1-2: "Count it" stays counted', () => {
  it('after Count it, the once-a-minute idle check does not pause the workout again from the old tick', () => {
    const now = Date.now();
    const start = now - 3 * 60 * MIN;
    const tick = start + 10 * MIN;
    live({ startedAt: start, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: tick })], { restSec: 90 })] });
    // The app paused itself an hour after the tick; he came back, resumed, and counted it.
    useActiveWorkout.getState().autoPause(tick + 90_000);
    useActiveWorkout.getState().resumeWorkout(now - MIN);
    expect(useActiveWorkout.getState().autoSpan).not.toBeNull();
    useActiveWorkout.getState().countAutoPause();
    checkIdlePause(now);
    const s = useActiveWorkout.getState();
    expect({ pausedAt: s.pausedAt, pausedTotalMs: s.pausedTotalMs }).toEqual({ pausedAt: null, pausedTotalMs: 0 });
  });

  it('the pure rule: a counted span is a floor, as an uncounted pause is', () => {
    const T0 = 1_800_000_000_000;
    const p = { startedAt: T0, lastActionAt: T0 + 10 * MIN, restSec: 90, now: T0 + 200 * MIN, pause: NO_PAUSE };
    expect(idlePauseAt(p)).toBe(T0 + 11.5 * MIN);
    expect(idlePauseAt({ ...p, countedUntil: T0 + 150 * MIN })).toBeNull();
  });
});

describe('C1-3: PREVIOUS matches normal sets to normal sets, drops to drops', () => {
  // Last time: 60×8, drop 40×12, 60×8, drop 40×12, 60×7.
  const last: PrevSet[] = [
    toPrevSet({ weightKg: 60, reps: 8, durationSec: null, distanceM: null, loadMode: null }, 'weight_reps'),
    toPrevSet({ weightKg: 40, reps: 12, durationSec: null, distanceM: null, loadMode: null, setType: 'drop' }, 'weight_reps'),
    toPrevSet({ weightKg: 60, reps: 8, durationSec: null, distanceM: null, loadMode: null }, 'weight_reps'),
    toPrevSet({ weightKg: 40, reps: 12, durationSec: null, distanceM: null, loadMode: null, setType: 'drop' }, 'weight_reps'),
    toPrevSet({ weightKg: 60, reps: 7, durationSec: null, distanceM: null, loadMode: null }, 'weight_reps'),
  ];

  it('a routine of 3 normal rows reads last time\'s 3 working sets', () => {
    const c = card('a', [row('r1'), row('r2'), row('r3')], { previousSets: last });
    expect([prevForSet(c, 'r1'), prevForSet(c, 'r2'), prevForSet(c, 'r3')].map((p) => p && [p.weightKg, p.reps])).toEqual([
      [60, 8],
      [60, 8],
      [60, 7],
    ]);
  });

  it('row 2 ticked at 60 × 8 equals last time: no "better than last time" line', () => {
    const c = card('a', [row('r1', { weightKg: 60, reps: 8, done: true }), row('r2', { weightKg: 60, reps: 8, done: true }), row('r3')], { previousSets: last });
    expect(vsLastTimeText(c.sets[1], prevForSet(c, 'r2'), 'weight_reps', 'one', 'metric', 'km')).toBeNull();
  });

  it('drop rows read last time\'s drops in order', () => {
    const c = card('a', [row('r1'), row('d1', { setType: 'drop' }), row('r2'), row('d2', { setType: 'drop' })], { previousSets: last });
    expect(prevForSet(c, 'd1')).toMatchObject({ weightKg: 40, reps: 12 });
    expect(prevForSet(c, 'd2')).toMatchObject({ weightKg: 40, reps: 12 });
    expect(prevForSet(c, 'r2')).toMatchObject({ weightKg: 60, reps: 8 });
  });
});

describe('C1-4: editing a saved workout — a saved set the member unticks is left out', () => {
  it('Save changes writes the ticked saved sets and the rows typed while editing, and says what it leaves out', () => {
    live({
      editingSessionId: 'sess-1',
      exercises: [
        card('a', [
          row('a1', { weightKg: 60, reps: 8, done: true, saved: true }),
          row('a2', { weightKg: 60, reps: 8, done: false, saved: true }), // unticked: never happened
          row('a3', { weightKg: 50, reps: 10, done: false }), // added and typed while editing
        ]),
      ],
    });
    const ex = useActiveWorkout.getState().exercises;
    const rows = draftToRichSets(withoutUntickedSaved(ex), { stampLoadMode: true });
    expect(rows.map((r) => [r.weightKg, r.reps])).toEqual([
      [60, 8],
      [50, 10],
    ]);
    expect(editLeftOutText(untickedSavedCounts(ex))).toBe('1 set unticked: it will be left out. Tick it to keep it.');
    // The store's save and the screen's Save button use the same rule. Save calls the one shared
    // rule (correctionRows, which the R-688 running total uses too); it keeps exactly these rows.
    expect(correctionRows(ex)).toEqual(rows);
    expect(read('src/tracker/store/activeWorkoutStore.ts')).toMatch(/const flat = correctionRows\(s\.exercises\);/);
    expect(read('src/tracker/services/draftSets.ts')).toMatch(/draftToRichSets\(withoutUntickedSaved\(exercises\), \{ stampLoadMode: true \}\)/);
    expect(read('src/app/session/active.tsx')).toMatch(/hasWorkingSet\(draftToRichSets\(withoutUntickedSaved\(exercises\)\)\)/);
  });
});

describe('C1-5: a record pop-up plays once', () => {
  it('the workout screen going away (minimise, finish) takes the pop-ups with it', () => {
    const ui = useWorkoutUi.getState();
    ui.setScreenOpen(true);
    useWorkoutUi.getState().showRecord('Bench Press', 'New record');
    expect(useWorkoutUi.getState().record).not.toBeNull();
    useWorkoutUi.getState().setScreenOpen(false);
    expect(useWorkoutUi.getState().record).toBeNull();
    useWorkoutUi.getState().setScreenOpen(true);
    useWorkoutUi.getState().showLastTime('Bench Press', '+2.5 kg on previous');
    useWorkoutUi.getState().setScreenOpen(false);
    expect(useWorkoutUi.getState().lastTime).toBeNull();
  });
});

describe('C1-6: an RPE on a set with nothing to fill says what is missing', () => {
  it('the RPE sheet shows the row note ("Add the weight first") when the tick could not happen', () => {
    const cardSrc = read('src/tracker/components/ExerciseLogCard.tsx');
    expect(cardSrc).toMatch(/afterTick\(exKey, setKey\);\s*return;\s*\}[\s\S]{0,300}showRowNote\(exKey, setKey, missing\)/);
  });
});

describe("C1-7: a new drop row never hints the top set's weight", () => {
  it('no drop last time: no weight hint, and a tick saves nothing (it asks for the numbers)', () => {
    const c = card('a', [row('s1', { weightKg: 100, reps: 5, done: true }), row('d1', { setType: 'drop' })]);
    expect(fillForSet(c, 'd1')).toBeNull();
    expect(tickValues('weight_reps', c.sets[1], fillForSet(c, 'd1')).ok).toBe(false);
    // Reps typed: the weight is what is missing.
    expect(tickValues('weight_reps', { ...c.sets[1], reps: 8 }, fillForSet(c, 'd1'))).toMatchObject({ ok: false, missing: 'weight' });
  });

  it('a drop last time: its own drop is the hint', () => {
    const c = card('a', [row('s1', { weightKg: 100, reps: 5, done: true }), row('d1', { setType: 'drop' })], {
      previousSets: [{ weightKg: 95, reps: 5 }, { weightKg: 70, reps: 8, setType: 'drop' }],
    });
    expect(fillForSet(c, 'd1')).toEqual({ weightKg: 70, reps: 8 });
  });
});

describe('C1-8: the Target line shows the weight the hint shows', () => {
  it('41.25 kg on both', () => {
    const line = targetLine({ targetWeightKg: 41.25, targetRepsMin: 8, targetRepsMax: 12, action: 'hold', repGoal: 10 });
    expect(line).toBe('41.25 kg · aim for 10');
    expect(hintTexts({ weightKg: 41.25, reps: 10 }, 'weight_reps', 'km', 'metric').weight).toBe('41.25');
    expect(targetLine({ targetWeightKg: 21.25, targetRepsMin: 8, targetRepsMax: 12, action: 'hold', repGoal: 10, each: true })).toBe('21.25 kg each · aim for 10');
  });
});

// R-637 (owner, 28 Nov 2026, approved design v5) replaces the C1-9 wrapping tag row and the R-359 layout:
// one row under the name from the card's left edge: [Superset chip] source text ... [Rest button].
// The body-part chip moves into the ••• menu as an info line; the menu's "Rest timer" row is gone.
describe('R-637: the card row under the name (source on the left, rest button on the right)', () => {
  const src = read('src/tracker/components/ExerciseLogCard.tsx');
  // The row: from its <View to the end of the rest button that follows the source text.
  const rowAt = src.indexOf('accessibilityLabel={sourceLine.spoken}');
  // R-637 G5 (c): the button's spoken label is restSpoken (plain card, or the superset's round rest).
  const rowEnd = src.indexOf('</Pressable>', src.indexOf('accessibilityLabel={restSpoken}', rowAt));
  // The whole row starts at the <View before the superset chip; its inner part (source + rest) at the <View
  // before the source text.
  const row = src.slice(src.lastIndexOf('<View', src.indexOf('Superset ${supersetLabel(group)}')), rowEnd);
  const inner = src.slice(src.lastIndexOf('<View', rowAt), rowEnd);

  it('starts at the card edge, not indented past the picture', () => {
    expect(src).not.toMatch(/marginLeft: 44 \+ space\.sm/);
    expect(rowAt).toBeGreaterThan(src.indexOf("setSheet('menu')"));
  });
  // R-673 (7g, owner 29 Nov 2026): the muscle tag is back, under the name (not in this row).
  it('the muscle tag sits under the name, above the source row', () => {
    // Round 3 (C5): the tag is drawn from `bodyPart` (worked out once), inside the name link.
    const tag = src.indexOf('<Badge label={bodyPart} tone="accent" />');
    expect(tag).toBeGreaterThan(src.indexOf('{exercise.name}'));
    expect(tag).toBeLessThan(rowAt);
    expect(row).not.toContain('exercise.muscleLabel');
  });
  // R-673 (7g): one line cut "Previous: 29 Nov · Eveni…"; it takes up to two lines, then ends in "…".
  it('the source text is up to two lines that end in "…"; no short form, no wrap', () => {
    expect(rowAt).toBeGreaterThan(0);
    // R-750 G5: the "Previous: ..." line keeps 2; only a carried "Your <old move> · ..." line sets maxLines 3
    // (r750CarryStore.test.ts checks both values).
    expect(inner).toMatch(/numberOfLines=\{sourceLine\.maxLines \?\? 2\}/);
    expect(src).not.toMatch(/sourceShort|sourceWrapped/);
    expect(inner).not.toMatch(/flexWrap: 'wrap'/);
  });
  // G5 code review (28 Nov 2026): at 360 dp and the largest text, "Superset A" (about 140 dp) and the rest
  // button (about 145 dp) do not fit side by side, and neither may shrink: the button stuck out of the card.
  // Now the source + rest part moves under the chip ONLY when the chip and the rest button cannot share a line.
  it('superset at the largest text: source + rest move under the chip, nothing sticks out of the card', () => {
    expect(inner.length).toBeLessThan(row.length);
    const outer = row.slice(0, row.indexOf('>'));
    expect(outer).toMatch(/flexWrap: 'wrap'/);
    const innerOpen = inner.slice(0, inner.indexOf('>'));
    expect(innerOpen).toMatch(/flexBasis: 0/);
    expect(innerOpen).toMatch(/minWidth: Math\.min\(rowW \|\| Number\.MAX_SAFE_INTEGER, restW/);
    expect(inner).toMatch(/onLayout=\{\(e\) => \{/);
    expect(inner).toContain('setRestW');
  });
  // Night run 14 Dec 2026 (U637): with a gap between the wrapped lines the row came out 8 dp short and cut the rest
  // button's 48 dp target to 40 dp. The wrapped row has a gap between items only, none between lines.
  it('the wrapped row has no gap between lines, so the rest button keeps its full 48 dp target', () => {
    const outer = row.slice(0, row.indexOf('>'));
    expect(outer).toMatch(/columnGap: space\.sm, rowGap: 0/);
    expect(outer).not.toMatch(/[^wn]gap: space\.sm/);
  });
  // Feel pilot (29 Nov 2026, run 46229716571, 360 dp, text 1.3): the chip left so little room that the source read
  // "Previo…". The inner part now also keeps about 9 letters for the source, else it moves under the chip.
  it('beside the chip the source keeps room for "Previous: 22 Feb" (9 letters at the text size)', () => {
    const innerOpen = inner.slice(0, inner.indexOf('>'));
    expect(innerOpen).toMatch(/restW \+ \(sourceLine && !compact \? Math\.round\(type\.size\.caption \* SOURCE_MIN_EM \* captionScale\)/);
    expect(src).toMatch(/const SOURCE_MIN_EM = 9;/);
  });
  // G5 code review (29 Nov 2026): at font 2.0 the floor was rest button + 11 x 9 x 2.0 = about 334 dp on a card row of
  // about 290 dp, so the rest button was drawn past the card's edge on EVERY card with a Previous line. The letters now
  // grow only as far as the caption text itself may (the app's 1.6 cap), and the floor never passes the row's width.
  it('the floor never passes the row: text growth capped like the caption, clamped to the measured row width', () => {
    const innerOpen = inner.slice(0, inner.indexOf('>'));
    expect(innerOpen).toMatch(/minWidth: Math\.min\(rowW \|\| Number\.MAX_SAFE_INTEGER, restW \+/);
    expect(src).toMatch(/const captionScale = Math\.min\(PixelRatio\.getFontScale\(\), textScaleCap\(type\.size\.caption\)\);/);
    const outer = row.slice(0, row.indexOf('>'));
    expect(outer).toContain('onLayout={onRowLayout}');
    expect(src).toMatch(/const onRowLayout = useCallback\([\s\S]{0,200}setRowW\(/);
  });
  // R-637 round 3 (C5): a hitSlop past the row's box never reaches the button on Android, so the button itself is a
  // 48 dp tall target holding the 32 dp pill.
  it('the rest button is a 48 dp tall target holding the 32 dp pill', () => {
    expect(row).toMatch(/minHeight: 32,/);
    expect(row).not.toMatch(/minHeight: 28,/);
    expect(row).toContain("style={{ marginLeft: 'auto', flexShrink: 0, minHeight: 48, justifyContent: 'center' }}");
    expect(row).not.toContain('hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}');
  });
  it('the superset chip comes first, then the source, then the rest button', () => {
    const chip = row.indexOf('Superset ${supersetLabel(group)}');
    expect(chip).toBeGreaterThan(-1);
    expect(chip).toBeLessThan(row.indexOf('sourceLine.spoken'));
    expect(row.indexOf('sourceLine.spoken')).toBeLessThan(row.indexOf('accessibilityLabel={restSpoken}'));
  });
  it('the rest button keeps its spoken label, says "Rest 2:00" / "Rest off", never shrinks, has a 48 dp tap area', () => {
    expect(src).toContain('`Rest timer ${fmtRest(restSec)}. Change`');
    expect(src).toContain("'Rest timer off. Change'");
    expect(row).toContain('accessibilityLabel={restSpoken}');
    // "Rest" (in a superset "Round rest") then the time ("2:00") or "off": shown as "Rest 2:00" / "Rest off".
    expect(src).toMatch(/const restWord = roundRest \? 'Round rest' : 'Rest';/);
    expect(row).toMatch(/>\{restWord\}<\/Text>/);
    expect(row).toContain("{restSec > 0 ? fmtRest(restSec) : 'off'}");
    expect(row.indexOf('>{restWord}</Text>')).toBeLessThan(row.indexOf("{restSec > 0 ? fmtRest(restSec) : 'off'}"));
    expect(row).toMatch(/flexShrink: 0/);
    expect(row).toMatch(/minHeight: 48/);
    expect(row).toContain("setSheet('rest')");
  });
  it('custom rest: the text in the accent colour (R-707: the colours come from restButtonLook)', () => {
    // R-1047 (approved card layout, owner 13 Dec 2026): the rest button lost its fill and border; its words, clock
    // and pencil keep restButtonLook's ink, so a rest the member chose still shows in the accent colour.
    expect(src).toContain('const restLook = restButtonLook(restIsCustom);');
    expect(row).not.toContain('borderColor: color[restLook.border]');
    expect(row).toContain('color: color[restLook.ink]');
  });
  it('no rest button when editing a finished workout', () => {
    expect(row).toMatch(/editing \? null : \(/);
  });
});

describe('R-637: the ••• menu', () => {
  const src = read('src/tracker/components/ExerciseLogCard.tsx');
  const menu = src.slice(src.indexOf("visible={sheet === 'menu'}"), src.indexOf('<RestPickerSheet'));
  // R-637 G5 (a, feel review 30 Nov 2026): the muscle tag is back under the name (R-673 7g), so the menu's
  // "Body part" line showed it a second time. It is gone; the tag under the name is the one place.
  it('no "Body part" line: the body part shows once, as the tag under the name', () => {
    expect(menu).not.toMatch(/Body part/);
    expect(menu).not.toMatch(/exercise\.muscleLabel/);
    expect(src.match(/exercise\.muscleLabel \?\? cap\(exercise\.muscleGroup\)/g) ?? []).toHaveLength(1);
    expect(src).toContain('testID="card-muscle-tag"');
  });
  it('no "Rest timer" row and no "History" line', () => {
    expect(menu).not.toMatch(/label="Rest timer"/);
    expect(menu).not.toContain("openAfterMenu('rest')");
    expect(menu).not.toMatch(/History/);
  });
});

describe('R-637: the old words are gone from the card and its line', () => {
  it('no "First time in this", no "Previous in another workout", no "Last:" said or shown', () => {
    for (const f of ['src/tracker/components/ExerciseLogCard.tsx', 'src/tracker/lib/previousSource.ts']) {
      const code = read(f);
      expect(code, f).not.toMatch(/[`'"]First time in this/);
      expect(code, f).not.toMatch(/[`'"]Previous in another workout/);
      expect(code, f).not.toMatch(/[`'"]Last: /);
    }
  });
});

describe('C1-11: the Finish question counts warm-ups apart', () => {
  it('3 unticked warm-ups are called warm-ups, not sets', () => {
    const ex = [
      card('a', [
        row('w1', { isWarmup: true, weightKg: 20, reps: 10 }),
        row('w2', { isWarmup: true, weightKg: 30, reps: 8 }),
        row('w3', { isWarmup: true, weightKg: 40, reps: 5 }),
        row('s1', { weightKg: 60, reps: 8, done: true }),
      ]),
    ];
    expect(untickedCounts(ex)).toEqual({ sets: 0, warmups: 3 });
    expect(untickedQuestion(untickedCounts(ex))).toBe("3 warm-ups have numbers but aren't ticked.");
    expect(untickedQuestion({ sets: 2, warmups: 1 })).toBe("2 sets and 1 warm-up have numbers but aren't ticked.");
    expect(read('src/tracker/components/FinishSheet.tsx')).toMatch(/<Question text=\{untickedLine \?\? ''\} \/>/);
  });
});

describe('C1-12: an empty time box with nothing to save', () => {
  it('shows a dash, not "0:00"', () => {
    expect(hintTexts(null, 'time', 'km', 'metric').time).toBe('—');
    expect(hintTexts({ weightKg: 0, reps: 0, durationSec: 45 }, 'time', 'km', 'metric').time).toBe('0:45');
  });
});

describe('C1-13: deleting a ticked set ends the rest it started', () => {
  it('swipe-delete, remove set and remove exercise each end that set\'s rest', () => {
    for (const how of ['delete', 'remove', 'exercise'] as const) {
      live({ exercises: [card('a', [row('a1', { weightKg: 60, reps: 8 }), row('a2')], { restSec: 90 })] });
      expect(useActiveWorkout.getState().toggleDone('a', 'a1', null)).toBeNull();
      afterTick('a', 'a1');
      expect(useRestTimer.getState().endsAt).not.toBeNull();
      if (how === 'delete') useActiveWorkout.getState().deleteSetWithUndo('a', 'a1');
      else if (how === 'remove') useActiveWorkout.getState().removeSet('a', 'a1');
      else useActiveWorkout.getState().removeExercise('a');
      expect([how, useRestTimer.getState().endsAt]).toEqual([how, null]);
    }
  });
});

describe('C1-14: the typo question follows every tick path', () => {
  it('a set ticked from the RPE sheet or the rest card (both call afterTick) still asks "Keep it?"', () => {
    live({
      exercises: [
        card('a', [row('a1', { weightKg: 300, reps: 5, done: true, doneAt: Date.now() })], {
          bests: { weightKg: 75, e1rm: 85 } as DraftExercise['bests'],
        }),
      ],
    });
    useWorkoutUi.setState({ typoAsk: null });
    afterTick('a', 'a1');
    expect(useWorkoutUi.getState().typoAsk).toMatchObject({ exKey: 'a', setKey: 'a1', kind: 'weight', text: "300 kg — that's 4× your best. Keep it?" });
    // The RPE sheet's tick and the rest card's Done both go through afterTick.
    expect(read('src/tracker/components/ExerciseLogCard.tsx')).toMatch(/const setKey = rpeSet\.key;[\s\S]{0,1200}afterTick\(exKey, setKey\)/);
    expect(read('src/tracker/components/WorkoutPresenceHost.tsx')).toMatch(/afterTick,/);
  });
});
