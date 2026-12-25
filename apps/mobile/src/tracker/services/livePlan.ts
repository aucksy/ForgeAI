/**
 * v0.37.1 (notification audit C1) — the live workout card's PLAN of the sets ahead. PURE.
 *
 * "Complete set" on the live card (and "Done" on the rest card) must work while Android has
 * closed ForgeAI, phone in a pocket, often from a watch. The phone cannot run the app's JS then,
 * so the app hands the native card, with every post, what the next taps would do:
 *  - each row the card will name, in order — its words (`liveCardContent`), the numbers a tick
 *    saves (`values`, the row's grey hint as `hintSignature` carries it) and its label;
 *  - the rest after ticking it (`afterSetCompleted`: the exercise's rest, none mid-superset or
 *    with the rest off);
 *  - R-1164: an open row (nothing to save: its numbers are neither typed nor hinted) stands in the plan
 *    too, and the plan goes on behind it when the row has a reps box: the watch logs it with the
 *    member's own numbers. `from` names the set above whose numbers the row takes once they are known;
 *  - and, last, the row the plan stops at: a timed or distance row with nothing to save (the app must
 *    be opened) or "All sets done · Finish".
 * Worked out by ticking a copy of the workout row by row exactly as a tick would (`tickValues`,
 * so a row's hint follows the numbers ticked above it, `fillForSet`). The native side
 * (OfflineTick.kt) starts each rest and moves the card on from it; the app saves the ticks when it
 * next starts (`restDoneRun.ts`).
 */
import type { UnitSystem } from '@/lib/units';

import { hasReps, hasWeight } from '../engine/logTypes';
import { setWordsForm } from '../lib/previousSource';
import { carriedForSet, prevForSet, type DraftExercise, type DraftSet } from '../store/activeWorkoutStore';
import { liveCardContent, type WatchLines, type WatchOpts } from './liveCard';
import type { RowFill } from './restDone';
import { afterSetCompleted } from './restRules';
import { boxWeight } from './setEntry';
import { tickValues } from './setTick';

/** R-1172: what a row with numbers does when the set above was done with other numbers. The answers of the app's own rule. */
export interface PlanCarry {
  /** The numbers that the plan ticked for the set above, as its boxes show them (null = no box, or empty). */
  w: number | null;
  r: number | null;
  /** The reps this row asks for at the Target's weight; null = the reps of the set above. */
  goal: number | null;
  /** The Target's weight as the boxes show it: a lighter weight asks for more reps (`goalAtWeight`); null = no such sum. */
  target: number | null;
  /** At the weight of this row's own previous set: its goal there, and never fewer than `least`; null = no previous set. */
  own: { w: number | null; goal: number; least: number } | null;
  /** So many reps a row may ask for above what was just done, up to its plan (R-576): 2, or 0. */
  extra: number;
}

/** The set above whose numbers a row takes once they are logged on the watch, and the words for them (`setWordsForm`). */
export interface PlanFrom {
  setKey: string;
  w: string | null;
  bare: string | null;
  /** R-1172, rows with numbers only: when and how they change; absent = an empty row, which copies the set above. */
  carry?: PlanCarry;
}

/** The app's rule for the questions: the row's hint without extra reps, how many extra reps a row may get, and the Target's weight (kg). */
export interface CarryRule {
  fill: RowFill;
  extra: (ex: DraftExercise) => number;
  target: (ex: DraftExercise) => number | null;
}

/** One row of the plan. `exKey` null = "All sets done" (nothing left). */
export interface PlanStep {
  exKey: string | null;
  setKey: string | null;
  /**
   * The row has nothing to save by itself: no "Complete set". The watch can log it with the member's own numbers
   * when it has a reps box, and the plan goes on; a timed or distance row ends the plan.
   */
  open: boolean;
  /** What a tick saves, as the card's Done carries it (`hintSignature`); null when `open` / done. */
  values: string | null;
  /** "Bench Press, set 3" (the rest card names it); null when all sets are done. */
  label: string | null;
  /** The live card's title and text for this row. */
  title: string;
  text: string;
  image: string | null;
  /** R-166: the row's lines for the watch app (OfflineTick.kt passes them on); null = none. */
  watch: WatchLines | null;
  /** Seconds of rest after this row is ticked (0 = none). */
  rest: number;
  /**
   * R-1164, an open row: where the numbers of this empty row come from; null = he sets them himself. R-1172, a row with
   * numbers: the set above that can change them (`carry`); absent = it keeps its own.
   */
  from?: PlanFrom | null;
}

export interface LivePlan {
  /** The workout's start time (its identity, as the card's Done carries it). */
  workout: number;
  steps: PlanStep[];
}

/** At most this many rows ahead (more than any workout's remaining sets). */
export const PLAN_MAX_ROWS = 40;

/** The plan for the workout as it is now; null when there is no live workout. */
export function livePlan(
  w: { startedAt: number | null; exercises: readonly DraftExercise[]; workoutName?: string | null },
  fillFor: RowFill,
  units: UnitSystem,
  defaultRestSec: number,
  imageFor: (exKey: string) => string | null = () => null,
  opts: WatchOpts = {},
  /** R-1172: the app's rule for a next set after other numbers than planned; null = each row keeps its planned numbers. */
  carry: CarryRule | null = null,
): LivePlan | null {
  if (w.startedAt == null || w.exercises.length === 0) return null;
  let exercises: DraftExercise[] = [...w.exercises];
  // A simulated tick is the latest tick (the card follows the last tick).
  let clock = 0;
  for (const e of exercises) for (const s of e.sets) if (s.doneAt != null && s.doneAt > clock) clock = s.doneAt;
  const steps: PlanStep[] = [];
  // R-1164: the open rows so far (their numbers come later, from the watch).
  const openKeys = new Set<string>();
  // R-1172: the numbers of each row so far, as the boxes of its step show them.
  const shown = new Map<string, { w: number | null; r: number | null }>();
  for (let i = 0; i < PLAN_MAX_ROWS; i += 1) {
    const card = liveCardContent({ startedAt: w.startedAt, exercises, workoutName: w.workoutName }, fillFor, units, opts);
    const d = card.done;
    const base = { title: card.title, text: card.text, image: card.exKey ? imageFor(card.exKey) : null, watch: card.watch ?? null };
    const boxes = { w: base.watch?.entry?.w ?? null, r: base.watch?.entry?.r ?? null };
    if (!d) {
      steps.push({ exKey: null, setKey: null, open: false, values: null, label: null, ...base, rest: 0 });
      break;
    }
    const ex = exercises.find((e) => e.key === d.exKey);
    const s = ex?.sets.find((x) => x.key === d.setKey);
    if (d.open) {
      // The watch can log this row with his own numbers. Nobody knows them here, so the ticked copy keeps its empty boxes.
      const onWatch = ex != null && s != null && hasReps(ex.logType ?? 'weight_reps');
      let after = exercises;
      let rest = 0;
      if (onWatch) {
        clock += 1;
        const ticked = { ...s, done: true, doneAt: clock };
        after = exercises.map((e) => (e.key === ex.key ? { ...e, sets: e.sets.map((x) => (x.key === s.key ? ticked : x)) } : e));
        rest = afterSetCompleted(after, ex.key, s.key, defaultRestSec).restSec ?? 0;
      }
      const above = onWatch ? fromAbove(ex, s, openKeys) : null;
      const from = above && ex ? { setKey: above, ...setWordsForm(ex.logType ?? 'weight_reps', units, ex.loadMode ?? 'one') } : null;
      steps.push({ exKey: d.exKey, setKey: d.setKey, open: true, values: null, label: card.label, ...base, watch: withRest(base.watch, rest), rest, from });
      if (s) shown.set(s.key, boxes);
      if (!onWatch) break;
      openKeys.add(s.key);
      exercises = after;
      continue;
    }
    if (!ex || !s) break;
    const out = tickValues(ex.logType ?? 'weight_reps', s, fillFor(ex, s.key));
    if (!out.ok) break;
    // R-1172: asked before this row is ticked in the copy.
    const from = carry ? carryFrom(ex, s, shown, carry, units) : null;
    clock += 1;
    const ticked = { ...s, done: true, doneAt: clock, weightKg: out.weightKg, reps: out.reps, durationSec: out.durationSec, distanceM: out.distanceM };
    exercises = exercises.map((e) => (e.key === ex.key ? { ...e, sets: e.sets.map((x) => (x.key === s.key ? ticked : x)) } : e));
    const rest = afterSetCompleted(exercises, ex.key, s.key, defaultRestSec).restSec ?? 0;
    // Watch logging: the watch also learns the rest after this row (it starts it itself if the phone
    // cannot be reached when the set is logged there).
    steps.push({ exKey: d.exKey, setKey: d.setKey, open: false, values: d.values, label: card.label, ...base, watch: withRest(base.watch, rest), rest, ...(from ? { from } : {}) });
    shown.set(s.key, boxes);
  }
  return { workout: w.startedAt, steps };
}

/** The set above whose numbers a row takes: for a working set the nearest working set, for a drop set only a drop set right above it. PURE. */
function aboveOf(ex: DraftExercise, s: DraftSet): DraftSet | null {
  if (s.isWarmup || s.weightKg != null || s.reps != null) return null;
  for (let k = ex.sets.findIndex((x) => x.key === s.key) - 1; k >= 0; k -= 1) {
    const a = ex.sets[k];
    if (a.isWarmup) continue;
    if (s.setType === 'drop') return a.setType === 'drop' ? a : null;
    if (a.setType !== 'drop') return a;
  }
  return null;
}

/** The set above whose numbers this empty row takes, while nobody knows them yet (the "typed above" rule of `fillForSet`). PURE. */
export function fromAbove(ex: DraftExercise, s: DraftSet, openKeys: ReadonlySet<string>): string | null {
  const a = aboveOf(ex, s);
  return a && openKeys.has(a.key) ? a.key : null;
}

/** More reps than any goal, so the answer is the row's own goal and never what "was just done". */
const MANY = 999;
/** Heavier than any Target (kg), so the answer is the goal at the Target's weight. */
const HEAVY = 99_999;

/**
 * R-1172: where a row with numbers takes other ones from, when the set above it is done with other numbers than the plan
 * ticked: the app's own rule answers a few "what if" questions here, so the phone's native part needs only the short sum
 * in OfflinePlan.kt `carried` (test/fixtures/numbers-carry.json runs through both). Null = the row keeps its numbers.
 * R-1167: the Apple Watch gets the same answers (appleWatch/rowsAhead.ts) and does the same sum (LogRules.swift). PURE.
 */
export function carryFrom(
  ex: DraftExercise,
  s: DraftSet,
  shown: ReadonlyMap<string, { w: number | null; r: number | null }>,
  rule: CarryRule,
  units: UnitSystem,
): PlanFrom | null {
  const lt = ex.logType ?? 'weight_reps';
  const a = hasReps(lt) ? aboveOf(ex, s) : null;
  const was = a ? shown.get(a.key) : undefined;
  if (!a || !was) return null; // ticked before this plan: the row shows its numbers already
  const box = hasWeight(lt);
  const at = (weightKg: number, reps: number): ReturnType<RowFill> =>
    rule.fill({ ...ex, sets: ex.sets.map((x) => (x.key === a.key ? { ...x, weightKg, reps } : x)) }, s.key);
  const far = box ? HEAVY : 0;
  const other = at(far, MANY);
  if (!other || Math.abs(other.weightKg - far) > 1e-6) return null; // a weight of its own
  const goal = other.reps >= MANY ? null : Math.round(other.reps);
  const target = goal != null && lt === 'weight_reps' ? rule.target(ex) : null;
  const prev = prevForSet(ex, s.key) ?? carriedForSet(ex, s.key);
  const prevKg = box ? (prev?.weightKg ?? 0) : 0;
  const high = prev && prev.reps > 0 ? at(prevKg, MANY) : null;
  const low = high ? at(prevKg, 1) : null;
  return {
    setKey: a.key,
    ...setWordsForm(lt, units, ex.loadMode ?? 'one'),
    carry: {
      ...was,
      goal,
      target: target != null ? boxWeight(target, units) : null,
      own: high && low ? { w: box ? boxWeight(prevKg, units) : null, goal: Math.round(high.reps), least: Math.round(low.reps) } : null,
      extra: rule.extra(ex),
    },
  };
}

/** The watch lines with the rest after the row filled in. PURE. */
function withRest(watch: WatchLines | null, rest: number): WatchLines | null {
  if (!watch?.entry) return watch;
  return { ...watch, entry: { ...watch.entry, rest } };
}

/**
 * Watch logging (3 Nov 2026): the live card's watch lines with the rest after its row, taken from
 * the plan's first row when it is that same row (else unchanged: no rest known). PURE.
 */
export function watchWithPlanRest(watch: WatchLines | null, setKey: string | null, plan: LivePlan | null): WatchLines | null {
  const first = plan?.steps[0];
  if (!watch?.entry || !first || first.setKey == null || first.setKey !== setKey) return watch;
  return withRest(watch, first.rest);
}
