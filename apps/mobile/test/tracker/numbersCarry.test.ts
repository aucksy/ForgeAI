/**
 * R-1172 (openspec watch-numbers-carry, design.md section 8): a set is done on the watch with other numbers than planned,
 * and the phone app is closed. The next set then takes the used weight, by a short rule in the phone's native part
 * (OfflinePlan.kt `carried`) and with facts that the app writes in its plan (`from.carry` of livePlan.ts).
 *
 * The cases stand in `fixtures/numbers-carry.json`. This file makes the plan and the numbers of the open app with the
 * real rule (`fillForSet`), and NumbersCarryTest.kt makes the numbers of the closed app from the same lines. So when the
 * app's rule changes, a line here goes red and the two never drift apart unseen.
 */
import fs from 'node:fs';
import path from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/tracker/services/workoutAlerts', () => ({
  scheduleRestEnd: async () => undefined,
  cancelRestEnd: async () => undefined,
}));
vi.mock('@/tracker/services/workoutSounds', () => ({ playWorkoutSound: () => undefined }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined }));
vi.mock('@/db', () => ({
  getDb: () => {
    throw new Error('no db in unit tests');
  },
  getMeta: async () => null,
  setMeta: async () => undefined,
}));
vi.mock('react-native', () => {
  const fixed: Record<string, unknown> = {
    AppState: { currentState: 'background', addEventListener: () => ({ remove: () => undefined }) },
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

import { KG_PER_LB, setDisplayUnits, type UnitSystem } from '@/lib/units';
import { phoneState } from '@/tracker/services/appleWatch/phoneState';
import { watchEntry } from '@/tracker/services/liveCard';
import { livePlan, type LivePlan } from '@/tracker/services/livePlan';
import * as runs from '@/tracker/services/restDoneRun';
import type { DraftExercise, DraftSet, PrevSet } from '@/tracker/store/activeWorkoutStore';
import { useTargets } from '@/tracker/store/targetStore';

type Row = [weightKg: number, reps: number, setType?: 'drop'];
interface Move {
  about: string;
  logType?: DraftExercise['logType'];
  loadMode?: DraftExercise['loadMode'];
  sets?: Partial<DraftSet>[];
  previous: Row[];
  previousWarmups?: Row[];
  /** A timed move: the seconds of its previous sets. */
  previousSec?: number[];
  target: { targetWeightKg: number; repGoal: number; targetRepsMax: number; lastKg: number; topSetOnly?: true } | null;
}
interface Case {
  about: string;
  input: { exercise: string; partner?: string; units: UnitSystem };
  done: { set: string; w?: number | null; r?: number; sec?: number }[];
  plan: { set: string; w: number | null; r: number | null; values: string; text: string };
  from?: unknown;
  closed: { w: number | null; r: number | null; text: string };
  open: { w: number | null; r: number | null };
  simpler?: string;
}
const table = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/numbers-carry.json'), 'utf8')) as {
  exercises: Record<string, Move>;
  cases: Case[];
};

const prevOf = (rows: Row[] = []): PrevSet[] => rows.map(([weightKg, reps, setType]) => ({ weightKg, reps, ...(setType ? { setType } : {}) }));

/** The exercise [m] as a card with the key [key]; its sets are key1, key2, key3. */
const card = (m: Move, key: string, superset: boolean): DraftExercise => ({
  key,
  exerciseId: `id-${key}`,
  name: `Move ${key}`,
  muscleGroup: 'chest',
  equipment: 'barbell',
  incrementKg: 2.5,
  prevTyped: true,
  logType: m.logType ?? 'weight_reps',
  loadMode: m.loadMode ?? 'one',
  ...(superset ? { supersetGroup: 1 } : {}),
  sets: (m.sets ?? m.previous.map(() => ({}))).map((s, i) => ({ key: `${key}${i + 1}`, weightKg: null, reps: null, isWarmup: false, done: false, ...s })),
  previousSets: m.previousSec ? m.previousSec.map((durationSec) => ({ weightKg: 0, reps: 0, durationSec })) : prevOf(m.previous),
  ...(m.previousWarmups ? { previousWarmups: prevOf(m.previousWarmups) } : {}),
});

/** The Target of [m] as the Target store has it: only what the rows read of it. */
const targetOf = (m: Move): unknown => {
  if (!m.target) return null;
  const { lastKg, ...t } = m.target;
  return { logType: m.logType ?? 'weight_reps', action: 'same', topSetOnly: false, targetSets: 3, setGoals: [], change: null, ...t, last: { weightKg: lastKg } };
};

/** The workout of the case, with its Targets in the store; [ticked] = with the sets of `done` ticked, as the open app has them. */
function workout(c: Case, ticked: boolean): DraftExercise[] {
  const moves: [string, Move][] = [['a', table.exercises[c.input.exercise]]];
  if (c.input.partner) moves.push(['b', table.exercises[c.input.partner]]);
  setDisplayUnits(c.input.units);
  useTargets.setState({ targets: new Map(moves.flatMap(([key, m]) => (m.target ? [[key, targetOf(m)]] : []) as [string, unknown][])) as never });
  const list = moves.map(([key, m]) => card(m, key, moves.length > 1));
  if (!ticked) return list;
  const kg = (w: number | null | undefined): number => (w == null ? 0 : c.input.units === 'imperial' ? w * KG_PER_LB : w);
  return list.map((e) => ({
    ...e,
    sets: e.sets.map((s) => {
      const at = c.done.findIndex((d) => d.set === s.key);
      if (at < 0) return s;
      const d = c.done[at];
      return { ...s, done: true, doneAt: 2 + at, weightKg: kg(d.w), reps: d.r ?? 0, ...(d.sec != null ? { durationSec: d.sec } : {}) };
    }),
  }));
}

/** The plan as the app makes it for the phone, with the app's own answers for a next set. */
function planOf(c: Case): LivePlan | null {
  const carry = (runs as Record<string, unknown>).rowCarry ?? null;
  return (livePlan as (...a: unknown[]) => LivePlan | null)({ startedAt: 1, exercises: workout(c, false) }, runs.rowFill, c.input.units, 90, () => null, {}, carry);
}

afterEach(() => {
  setDisplayUnits('metric');
  useTargets.setState({ targets: new Map() });
});

const withFrom = table.cases.filter((c) => c.from !== undefined);
const ownNumbers = table.cases.filter((c) => c.from === undefined);

describe('R-1172: the next set after other numbers than planned', () => {
  it('the table has every case of the plan', () => {
    expect(table.cases.map((c) => c.about)).toEqual([
      ...Array.from({ length: 29 }, (_, i) => `C${i + 1}`),
      'back-off',
      'typed',
      'own drop set',
      'warm-up',
      'superset',
      'each',
      'assisted',
      'corrected',
      'hold',
    ]);
    expect(ownNumbers.map((c) => c.about)).toEqual(['back-off', 'typed', 'own drop set', 'warm-up', 'hold']);
  });

  it.each(table.cases.map((c) => [c.about, c] as const))('%s: the plan names the set, and its numbers when nothing changes', (_about, c) => {
    const steps = planOf(c)?.steps ?? [];
    expect(steps.slice(0, c.done.length).map((s) => s.setKey)).toEqual(c.done.map((d) => d.set));
    const step = steps[c.done.length];
    expect({ set: step.setKey, w: step.watch?.entry?.w, r: step.watch?.entry?.r, values: step.values, text: step.text }).toEqual(c.plan);
    expect(step.open).toBe(false);
  });

  it.each(withFrom.map((c) => [c.about, c] as const))('%s: the plan says which set changes it, and how', (_about, c) => {
    expect(planOf(c)?.steps[c.done.length].from).toEqual(c.from);
  });

  it.each(ownNumbers.map((c) => [c.about, c] as const))('%s: a set with its own numbers names no other set', (_about, c) => {
    expect(planOf(c)?.steps[c.done.length].from ?? null).toBeNull();
    expect(c.closed).toEqual({ w: c.plan.w, r: c.plan.r, text: c.plan.text });
  });

  it.each(table.cases.map((c) => [c.about, c] as const))('%s: the open app shows the numbers of the table', (_about, c) => {
    const ex = workout(c, true)[0];
    const s = ex.sets.find((x) => x.key === c.plan.set) as DraftSet;
    const e = watchEntry(ex, s, runs.rowFill(ex, s.key), c.input.units);
    expect({ w: e.w, r: e.r }).toEqual(c.open);
    // The closed app shows the same, or the line says why it does not.
    const same = (c.closed.w ?? 0) === (c.open.w ?? 0) && c.closed.r === c.open.r;
    expect(c.simpler === undefined).toBe(same);
  });
});

/** The link to the Apple Watch leaves a number that is null out. */
const withoutNulls = (v: unknown): unknown =>
  v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).flatMap(([k, x]) => (x === null ? [] : [[k, withoutNulls(x)]]))) : v;

describe('R-1167: the same rule on the Apple Watch', () => {
  it.each(table.cases.map((c) => [c.about, c] as const))('%s: the row for the Apple Watch says the same', (_about, c) => {
    const state = phoneState({
      settings: { ringThroughDnd: false, openOnWatch: true, accent: '', askEffort: false },
      units: c.input.units,
      lock: null,
      workout: { startedAt: 1, exercises: workout(c, false) },
      text: '',
      ended: null,
      rest: { endsAt: null, startedAt: null, durationSec: 90, nextLabel: null },
      defaultRestSec: 90,
      fillFor: runs.rowFill,
      carry: runs.rowCarry,
    });
    const row = state.workout?.rows[c.done.length];
    // Not `values`: a number typed on the phone stands in it here, and the Android plan keeps the grey hint.
    expect({ set: row?.setKey, w: row?.w ?? null, r: row?.r ?? null }).toEqual({ set: c.plan.set, w: c.plan.w, r: c.plan.r });
    expect(row?.from).toStrictEqual(withoutNulls(c.from));
  });

  it('the Swift tests read the same table', () => {
    const text = (file: string): string => fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/\r\n/g, '\n');
    const copy = '../../modules/forge-rest/ios/Link/Tests/WatchLinkTests/Fixtures/numbers-carry.json';
    expect(text(copy)).toBe(text('../fixtures/numbers-carry.json'));
  });
});
