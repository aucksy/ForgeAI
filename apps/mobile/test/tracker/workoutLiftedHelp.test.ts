/**
 * F680 (owner, 31 Dec 2026: "we are showing kg lifted, which should be total kg lifted. Today, a user got confused about
 * what that is"): the line under the numbers of a workout says how "Total kg lifted" is made, with only what is true
 * for that workout, by the rule of engine/volume.ts. Then the page itself, drawn for real (test/helpers/draw.ts).
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ units: 'metric' as 'metric' | 'imperial' }));
vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/components/charts', () => ({ HBarList: () => null }));
vi.mock('@/components/LookBadge', () => ({ Badge: () => null }));
vi.mock('@/lib/useUnits', () => ({ useUnits: () => h.units }));
vi.mock('@/tracker/components/ExerciseThumb', () => ({ ExerciseThumb: () => null }));
vi.mock('@/tracker/components/SetTable', () => ({ SetTable: () => null }));

import { WorkoutDetail } from '@/tracker/components/WorkoutDetail';
import { setVolumeKg } from '@/tracker/engine/volume';
import type { SessionSummaryData } from '@/tracker/services/finishSummary';
import { liftedHelp } from '@/tracker/services/workoutDetail';

import { draw, type Drawn } from '../helpers/draw';

type Kind = { logType: string; loadMode: string; bwShare: number };
type Line = { kind: Kind; sets: { w: number; r: number; warm?: boolean; mode?: string }[] };

const BAR: Kind = { logType: 'weight_reps', loadMode: 'one', bwShare: 0 };
const TWO: Kind = { logType: 'weight_reps', loadMode: 'both', bwShare: 0 };
const SIDE: Kind = { logType: 'weight_reps', loadMode: 'side', bwShare: 0 };
const TWO_SIDE: Kind = { logType: 'weight_reps', loadMode: 'both_side', bwShare: 0 };
const PULL_UP: Kind = { logType: 'reps', loadMode: 'one', bwShare: 1 };
const ASSISTED: Kind = { logType: 'assisted', loadMode: 'one', bwShare: 1 };
const RUN: Kind = { logType: 'time_distance', loadMode: 'one', bwShare: 0 };

/** A workout as the page gets it. The total is made by the app's own rule, so a case cannot invent one. */
function workout(lines: Line[], bodyKg: number | null = null): SessionSummaryData {
  const kinds: Record<string, unknown> = {};
  const setMeta: Record<string, unknown> = {};
  let total = 0;
  const exercises = lines.map((l, i) => {
    kinds[`e${i}`] = { ...l.kind, distUnit: 'km', catalogKey: null };
    const sets = l.sets.map((s, n) => {
      const id = `e${i}s${n}`;
      setMeta[id] = { setType: 'normal', loadMode: s.mode ?? null };
      total += setVolumeKg({ weightKg: s.w, reps: s.r, isWarmup: s.warm === true, loadMode: (s.mode ?? null) as never }, l.kind as never, bodyKg);
      return { id, weightKg: s.w, reps: s.r, isWarmup: s.warm === true };
    });
    return { exercise: { id: `e${i}`, name: `Exercise ${i}` }, sets, volumeKg: 0 };
  });
  const usesBody = lines.some((l) => l.kind.bwShare > 0 && l.sets.some((s) => !s.warm && s.r > 0));
  return {
    session: { id: 'w', dateISO: '2026-12-31', startedAt: 0, endedAt: 0, dayType: 'push', notes: null, source: 'manual', exercises, totalVolumeKg: total },
    durationSec: 70 * 60,
    totalVolumeKg: total,
    workingSetCount: lines.reduce((n, l) => n + l.sets.filter((s) => !s.warm).length, 0),
    exerciseCount: lines.length,
    records: [],
    muscles: [],
    setMeta,
    kinds,
    needsBodyweight: usesBody && bodyKg == null,
  } as unknown as SessionSummaryData;
}

const KG = 'Total kg lifted is weight × reps, all sets added up. Example: 60 kg × 10 reps = 600 kg.';
const LB = 'Total lb lifted is weight × reps, all sets added up. Example: 135 lb × 10 reps = 1,350 lb.';
const bar: Line = { kind: BAR, sets: [{ w: 60, r: 10 }, { w: 60, r: 8 }] };

describe('F680: how the total is made', () => {
  it('a plain workout: the first two sentences, in kg and in lb', () => {
    expect(liftedHelp(workout([bar]), 'metric')).toBe(KG);
    expect(liftedHelp(workout([bar]), 'imperial')).toBe(LB);
  });

  it('a warm-up in it', () => {
    expect(liftedHelp(workout([{ kind: BAR, sets: [{ w: 20, r: 12, warm: true }, { w: 60, r: 10 }] }]), 'metric')).toBe(`${KG} Warm-up sets do not count.`);
  });

  it('two dumbbells, in kg and in lb', () => {
    const d = workout([{ kind: TWO, sets: [{ w: 20, r: 10 }] }]);
    expect(d.totalVolumeKg).toBe(400);
    expect(liftedHelp(d, 'metric')).toBe(`${KG} Both dumbbells count: two of 20 kg are 40 kg.`);
    expect(liftedHelp(d, 'imperial')).toBe(`${LB} Both dumbbells count: two of 45 lb are 90 lb.`);
  });

  it('one side at a time, and two dumbbells one leg at a time', () => {
    expect(liftedHelp(workout([{ kind: SIDE, sets: [{ w: 20, r: 10 }] }]), 'metric')).toBe(`${KG} With one side at a time, both sides count.`);
    expect(liftedHelp(workout([{ kind: TWO_SIDE, sets: [{ w: 20, r: 10 }] }]), 'metric')).toBe(`${KG} Both dumbbells count: two of 20 kg are 40 kg. With one side at a time, both sides count.`);
  });

  it('pull-ups: the body weight only when it is known', () => {
    const pulls: Line = { kind: PULL_UP, sets: [{ w: 0, r: 8 }] };
    expect(liftedHelp(workout([bar, pulls], 80), 'metric')).toBe(`${KG} Exercises like pull-ups and dips also count your body weight.`);
    expect(liftedHelp(workout([bar, pulls]), 'metric')).toBe(KG);
    // Only pull-ups and no body weight: no kg on the page, so no line about kg.
    expect(liftedHelp(workout([pulls]), 'metric')).toBeNull();
  });

  it('an assisted machine: the body weight counts, less the help', () => {
    const d = workout([{ kind: ASSISTED, sets: [{ w: -20, r: 10 }] }], 80);
    expect(d.totalVolumeKg).toBe(600);
    expect(liftedHelp(d, 'metric')).toBe(`${KG} Exercises like pull-ups and dips also count your body weight. The help of an assisted machine is taken off.`);
  });

  it('a set keeps the way it was counted when it was logged', () => {
    expect(liftedHelp(workout([{ kind: BAR, sets: [{ w: 20, r: 10, mode: 'both' }] }]), 'metric')).toContain('Both dumbbells count');
    expect(liftedHelp(workout([{ kind: TWO, sets: [{ w: 20, r: 10, mode: 'one' }] }]), 'metric')).toBe(KG);
  });

  it('only sets that count bring their sentence', () => {
    // The dumbbells were warm-up only, or had no reps, or no weight: the total has none of them.
    for (const s of [{ w: 20, r: 10, warm: true }, { w: 20, r: 0 }, { w: 0, r: 10 }]) {
      expect(liftedHelp(workout([bar, { kind: TWO, sets: [s] }]), 'metric')).not.toContain('dumbbells');
    }
  });

  it('a run, or nothing lifted: no line', () => {
    expect(liftedHelp(workout([{ kind: RUN, sets: [{ w: 0, r: 0 }] }]), 'metric')).toBeNull();
    expect(liftedHelp(workout([{ kind: BAR, sets: [{ w: 0, r: 12 }] }]), 'metric')).toBeNull();
  });
});

describe('F680: the page of a workout', () => {
  let page: Drawn | null = null;
  const open = (d: SessionSummaryData): Drawn => (page = draw(createElement(WorkoutDetail, { data: d, onOpenExercise: () => undefined })));
  beforeEach(() => void (h.units = 'metric'));
  afterEach(() => {
    page?.unmount();
    page = null;
  });

  it('says "Total kg lifted" over the number, and the line right after the numbers, once', () => {
    const w = open(workout([bar])).words();
    expect(w).toContain('Total kg lifted');
    expect(w).not.toContain('Kg lifted');
    expect(w[w.indexOf('Total kg lifted') + 1]).toBe('1,080');
    expect(w.filter((x) => x === KG)).toHaveLength(1);
    expect(w.indexOf(KG)).toBe(w.indexOf('Sets') + 2);
    expect(page?.has('workout-lifted-help')).toBe(true);
  });

  it('counts in pounds for a member on lb', () => {
    h.units = 'imperial';
    const w = open(workout([bar])).words();
    expect(w).toContain('Total lb lifted');
    expect(w).toContain(LB);
  });

  it('a missing body weight has its line under it, with the same name of the number', () => {
    const w = open(workout([bar, { kind: PULL_UP, sets: [{ w: 0, r: 8 }] }])).words();
    expect(w.indexOf('Log your body weight so pull-ups and dips count in your total kg lifted.')).toBe(w.indexOf(KG) + 1);
  });

  it('only pull-ups and no body weight: no kg, no help line, the line about the body weight', () => {
    const w = open(workout([{ kind: PULL_UP, sets: [{ w: 0, r: 8 }] }])).words();
    expect(w).toContain('Reps');
    expect(page?.has('workout-lifted-help')).toBe(false);
    expect(w).toContain('Log your body weight so pull-ups and dips count in your total kg lifted.');
  });
});
