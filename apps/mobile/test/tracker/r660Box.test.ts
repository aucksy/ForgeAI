/**
 * R-660 (29 Nov 2026), findings 2.1-2.5 and the step-up box (design rules A box, 2.1-2.5; owner rules R-498 /
 * R-516 / R-576 rule 3 changed, pushback in design section 6).
 *   Step up: the box shows the lower total with its own line, turns green at TODAY'S target, the finish line has
 *     no minus, never "Even with 2 extra reps", and the Today line reads "1,890 kg target · heavier weight".
 *   2.1: a working row turned into a drop set says why the target dropped.
 *   2.2 / 2.3: "Previous total", never "Previous set volume".
 *   2.4: rows 1, D, 2: talk-back and the rest-done line count working sets without drops.
 *   2.5: the record pop-up keeps the reps: "(before: 90 kg × 6)".
 *   Live top-up: never past the range top.
 *   Item kinds (G3): normal, failure, warm-up and drop rows: the watch's goal line is the phone's hint.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/tracker/services/workoutAlerts', () => ({ scheduleRestEnd: async () => undefined, cancelRestEnd: async () => undefined }));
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

import { computeProgressionTarget, targetFill, type ProgSession } from '@/tracker/engine/progression';
import * as K from '@/tracker/lib/kgTarget';
import { kgLiveLine, kgPlan, kgProgress, kgToBeatLine, lineGreen, liveBox, whyText, type KgRow, type KgSet } from '@/tracker/lib/kgTarget';
import { liveCardContent } from '@/tracker/services/liveCard';
import { wasText } from '@/tracker/services/liveRecords';
import { rowLabel } from '@/tracker/services/restDone';
import { rowSpoken } from '@/tracker/services/setEntry';
import { beatRows, fillForSet, type DraftExercise, type DraftSet } from '@/tracker/store/activeWorkoutStore';
import type { Exercise } from '@/types/models';

const bench = { id: 'bench', name: 'Bench Press', aliases: [], muscleGroup: 'chest', secondaryMuscles: [], equipment: 'barbell', isCompound: true, incrementKg: 2.5 } as unknown as Exercise;
const sess = (dateISO: string, kg: number, reps: number[]): ProgSession => ({ dateISO, sets: reps.map((r) => ({ weightKg: kg, reps: r, rpe: null, setType: 'normal' as const })) });
const total = (kg: number) => `${Math.round(kg).toLocaleString('en-US')} kg`;
const weight = (kg: number) => `${kg} kg`;
const LAST: KgSet[] = [{ weightKg: 100, reps: 8 }, { weightKg: 100, reps: 8 }, { weightKg: 100, reps: 8 }];
const stepUp = () => computeProgressionTarget({ exercise: bench, target: { targetSets: 3, repRangeMin: 5, repRangeMax: 8 }, history: [sess('2026-11-25', 100, [8, 8, 8])], todayISO: '2026-11-29' });
const open = (): KgRow => ({ weightKg: null, reps: null, done: false, isWarmup: false });
const ticked = (kg: number, reps: number): KgRow => ({ weightKg: kg, reps, done: true, isWarmup: false });
/** Box words keep a number and its unit together with a no-break space; compare with plain spaces. */
const sp = (s: string) => s.split(String.fromCharCode(160)).join(' ');

describe('R-660: the box on a step-up day (1.1 box)', () => {
  it('today\'s target 1,890 kg (105 x 6, 6, 6) under Previous 2,400 kg, with its own line', () => {
    const p = kgPlan(stepUp(), LAST)!;
    expect(p.total).toBe(1890);
    expect(p.last).toBe(2400);
    const words = (p.why ?? []).map((w) => whyText(w, weight));
    // R-955: the earned move up says what earned it and the new weight.
    expect(words).toContain('You reached 8 reps on every set, so you move up to 105 kg. Fewer reps at this weight lower the target total.');
    expect((p.why ?? []).some((w) => w.kind === 'notAbove')).toBe(false);
    expect(words.join(' ')).not.toMatch(/Even with 2 extra reps/);
  });

  it('green once every set reaches today\'s target; the finish line has no minus', () => {
    const p = kgPlan(stepUp(), LAST)!;
    const g = kgProgress(p, [ticked(105, 6), ticked(105, 6), ticked(105, 6)]);
    expect(lineGreen(p, g)).toBe(true);
    const line = sp(kgLiveLine(p, g, total, weight));
    expect(line).toMatch(/1,890 kg/);
    expect(line).not.toMatch(/-\s?\d/);
    expect(line).not.toMatch(/lighter than previous/i);
  });

  it('the Today line: "1,890 kg target · heavier weight"', () => {
    expect(sp(kgToBeatLine(kgPlan(stepUp(), LAST)!, total))).toBe('1,890 kg target · heavier weight');
  });
});

describe('R-660 2.2 / 2.3: "Previous total"', () => {
  it('the live box head names the whole previous exercise', () => {
    const t = computeProgressionTarget({ exercise: bench, target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 }, history: [sess('2026-11-25', 60, [10, 10, 9])], todayISO: '2026-11-29' });
    const last: KgSet[] = [{ weightKg: 60, reps: 10 }, { weightKg: 60, reps: 10 }, { weightKg: 60, reps: 9 }];
    const p = kgPlan(t, last)!;
    const box = liveBox(p, kgProgress(p, [open(), open(), open()]), total);
    expect(sp(box.head).startsWith('Previous ')).toBe(true);
    expect(box.head).not.toMatch(/volume/i);
    const g = kgProgress(p, p.sets.map((s) => ticked(s.weightKg, s.reps + 1)));
    expect(sp(kgLiveLine(p, g, total, weight))).toMatch(/^Previous total beaten!/);
  });
});

/** A card: rows r1..rn, with set types; previous 60 x 9 x 3. */
function card(types: (undefined | 'drop')[], done: (number | null)[] = []): DraftExercise {
  const sets: DraftSet[] = types.map((setType, i) => ({
    key: `r${i + 1}`,
    weightKg: done[i] != null ? 60 : null,
    reps: done[i] ?? null,
    isWarmup: false,
    done: done[i] != null,
    ...(setType ? { setType } : {}),
  }));
  return {
    key: 'c1',
    exerciseId: 'x',
    name: 'Bench Press',
    muscleGroup: 'chest',
    equipment: 'barbell',
    previousSets: [{ weightKg: 60, reps: 9 }, { weightKg: 60, reps: 9 }, { weightKg: 60, reps: 9 }],
    prevTyped: true,
    sets,
  } as unknown as DraftExercise;
}

describe('R-660 2.1: a working row turned into a drop set', () => {
  const fill = { weightKg: 60, reps: 9, beat: 'kg' as const, nudge: { repMax: 12 } };

  // R-673 item 6 (owner 29 Nov 2026 20:28 IST): the target still drops, but the box never says why.
  /** Every sentence the open box can show for this card mid-workout (the live reasons, then the plan's). */
  const boxWords = (c: DraftExercise): string[] => {
    const b = beatRows(c, fill);
    const live = b ? K.liveWhy({ sets: [], most: 0, short: b.short, ticked: true }) : [];
    return live.map((w) => whyText(w, weight));
  };

  it('one drop set: the target drops 1,620 -> 1,080 and no sentence explains it', () => {
    expect(beatRows(card([undefined, undefined, undefined]), fill)?.target).toBe(1620);
    const c = card([undefined, 'drop', undefined]);
    const b = beatRows(c, fill) as (ReturnType<typeof beatRows> & { dropped?: number[] }) | null;
    expect(b?.target).toBe(1080);
    expect(b?.dropped).toEqual([2]);
    expect('dropSetLine' in K).toBe(false);
    expect(boxWords(c).join(' ')).not.toMatch(/drop set/i);
  });

  it('two drop sets: the target drops 1,620 -> 540 and no sentence explains it', () => {
    const c = card([undefined, 'drop', 'drop']);
    const b = beatRows(c, fill) as (ReturnType<typeof beatRows> & { dropped?: number[] }) | null;
    expect(b?.target).toBe(540);
    expect(b?.dropped).toEqual([2, 3]);
    expect('dropSetLine' in K).toBe(false);
    expect(boxWords(c).join(' ')).not.toMatch(/drop set/i);
  });

  it("review fix: the routine's own drop set, moved up by a deleted working row, is not 'now a drop set'", () => {
    const c = {
      ...card([undefined, undefined, 'drop']),
      previousSets: [{ weightKg: 60, reps: 9 }, { weightKg: 60, reps: 9 }, { weightKg: 60, reps: 9 }, { weightKg: 40, reps: 10, setType: 'drop' as const }],
    } as unknown as DraftExercise;
    const b = beatRows(c, fill) as (ReturnType<typeof beatRows> & { dropped?: number[] }) | null;
    expect(b?.dropped).toBeUndefined();
    // ...while a working row turned into a drop set still says so.
    const d = {
      ...card([undefined, 'drop', undefined, 'drop']),
      previousSets: c.previousSets,
    } as unknown as DraftExercise;
    expect((beatRows(d, fill) as { dropped?: number[] } | null)?.dropped).toEqual([2]);
  });
});

describe('R-660: the live top-up never passes the range top', () => {
  it('set 1 short at 40 x 8 of 40 x 12s (8-12): the open rows stay at 12, and the box says it cannot reach', () => {
    const c = {
      ...card([undefined, undefined, undefined]),
      previousSets: [{ weightKg: 40, reps: 12 }, { weightKg: 40, reps: 12 }, { weightKg: 40, reps: 12 }],
      sets: [
        { key: 'r1', weightKg: 40, reps: 8, isWarmup: false, done: true },
        { key: 'r2', weightKg: null, reps: null, isWarmup: false, done: false },
        { key: 'r3', weightKg: null, reps: null, isWarmup: false, done: false },
      ],
    } as unknown as DraftExercise;
    const fill = { weightKg: 40, reps: 12, beat: 'kg' as const, nudge: { repMax: 12 } };
    expect(fillForSet(c, 'r2', fill)?.reps).toBe(12);
    expect(fillForSet(c, 'r3', fill)?.reps).toBe(12);
    expect(beatRows(c, fill)?.short).toBe(true);
  });
});

describe('R-660 2.4: rows 1, D, 2 (drops take no number)', () => {
  const sets = [
    { key: 'w1', isWarmup: true },
    { key: 'r1', isWarmup: false },
    { key: 'd1', isWarmup: false, setType: 'drop' as const },
    { key: 'r2', isWarmup: false },
  ];
  it('talk-back: "set 2" after a drop, the drop is "drop set 1"', () => {
    expect(rowSpoken(sets, 'r2')).toBe('set 2');
    expect(rowSpoken(sets, 'd1')).toBe('drop set 1');
    expect(rowSpoken(sets, 'w1')).toBe('warm-up 1');
  });
  it('the rest-done line: "Bench Press, set 2"', () => {
    const ex = { name: 'Bench Press', sets: sets.map((s) => ({ ...s, weightKg: null, reps: null, done: false })) } as unknown as DraftExercise;
    expect(rowLabel(ex, 'r2')).toBe('Bench Press, set 2');
    expect(rowLabel(ex, 'd1')).toBe('Bench Press, drop set 1');
  });
});

describe('R-660 2.5: the record pop-up keeps the reps', () => {
  it('"before: 90 kg × 6"', () => {
    const ctx = { logType: 'weight_reps' as const, loadMode: 'one' as const, distUnit: 'km' as const, units: 'metric' as const };
    expect(wasText({ weightKg: 90, reps: 6 }, { reps: 6, loadMode: 'one' }, ctx)).toBe('before: 90 kg × 6');
    expect(wasText({ weightKg: 90, reps: 10 }, { reps: 12, loadMode: 'one' }, ctx)).toBe('before: 90 kg × 10');
  });
});

describe('R-660 item kinds: the watch reads what the phone hints, on every kind of row', () => {
  // H10 step up (100 x 8, 8, 8 in 5-8 -> 105 x 6, 6, 6). The next open row is row 1, of each kind in turn.
  const kinds = [
    { name: 'normal', s: {} },
    { name: 'failure', s: { setType: 'failure' as const } },
    { name: 'warm-up', s: { isWarmup: true } },
    { name: 'drop', s: { setType: 'drop' as const } },
  ];
  const stepCard = (first: Partial<DraftSet>): DraftExercise =>
    ({
      key: 'c1',
      exerciseId: 'bench',
      name: 'Bench Press',
      muscleGroup: 'chest',
      equipment: 'barbell',
      previousSets: LAST,
      prevTyped: true,
      sets: ['r1', 'r2', 'r3', 'r4'].map((key, i) => ({ key, weightKg: null, reps: null, isWarmup: false, done: false, ...(i === 0 ? first : {}) })),
    }) as unknown as DraftExercise;

  for (const k of kinds) {
    it(`${k.name}: the watch's goal line is the phone's hint for that row`, () => {
      const fill = targetFill(stepUp());
      const c = stepCard(k.s);
      const hint = fillForSet(c, 'r1', fill);
      const watch = liveCardContent({ startedAt: 1_760_000_000_000, exercises: [c] }, (e, key) => fillForSet(e, key, fill), 'metric').watch;
      expect(watch?.goal ?? '').toBe(hint ? `${hint.weightKg} kg × ${hint.reps}` : '');
      // A working row (normal or failure) on the step-up day aims 105 x 6, never last time's 8.
      if (k.name === 'normal' || k.name === 'failure') expect([hint?.weightKg, hint?.reps]).toEqual([105, 6]);
    });
  }
});
