/**
 * Progression engine v2 — the "Target" line on each planned exercise. PURE (no DB).
 *
 * Replaces the frozen `engine/overload.ts` for every Target the member sees (the frozen
 * file stays as-is: the demo-history seed and its tests still use it). Spec and evidence:
 * `Resources/Progressive-Overload-Research-v3.docx` §4 (outside the repo).
 *
 * Core (R-350, owner, 5 Nov 2026, option A): only the rep range and the member's "Weight jumps"
 * choice decide. Each working set vs the same set last time: under the top of the range -> same
 * weight, one rep more; every set at the top (R-952: or sets that fade from past it, `fadedAt`) -> the next weight by his jump % (about 2.5 / 5 / 10%,
 * always at least the gym's smallest step — `jumpRungKg`), each set aiming for the reps that lift
 * about the kg it lifted, inside the range. Around it:
 *  - drop sets and lighter back-off sets never block progress (main-weight rule);
 *  - the weight step is LEARNED from the weights the member actually logs;
 *  - logged RPE is the member's own record: it never changes a Target's numbers;
 *  - bodyweight moves progress by reps, never by kilos the member has never added;
 *  - a long break holds or lightens the weight; under the range twice running = one step lighter;
 *  - R-300: after a short day each set aims again for the goal it missed.
 *
 * First time on an exercise (rule R0): no kilos at all — "find a weight for 8–12, stop
 * with about 2 left" (owner decision, 6 Oct 2026: a start weight by equipment was a guess
 * that was often wrong, e.g. 20 kg on every machine).
 *
 * Phase 2 (exercise types, research §4.4 and §4.5):
 *  - Bodyweight reps: reps up to a cap (the catalogue's, else pull-ups and dips 15,
 *    push-ups 25, others 20), then "try a harder version" naming the linked harder
 *    exercise; four workouts stuck under the range → "try an easier version".
 *  - Weighted bodyweight: the added weight progresses like any lift ("+10 kg").
 *  - Assisted: the same double progression on the HELP, in reverse — every set at the top
 *    of the range takes one step of help away; when no help is left, "try it without help"
 *    (the linked unassisted version). Stored weights are negative (−20 = 20 kg of help).
 *  - Timed holds: every set reached its target time → add 5 s; missed → keep the time; at
 *    the cap (plank 60 s, side plank 45 s, dead hang 60 s…) → "try a harder version".
 *
 * All weights kg. History is newest first, sessions BEFORE today, warm-ups excluded.
 */
import { trimNum } from '@/lib/format';
import { displayUnits, isImperial, kgToShown, roundToShownStep, stepFor, weightUnitOf } from '@/lib/units';
import type { GymPlates } from '@/tracker/services/plateMath';
import type { Exercise, OverloadTarget, UserProfile } from '@/types/models';

import { fmtDurationWords, isBodyweightFamily, type LoadMode, type LogType } from './logTypes';
import { buildLadder, downRungKg, floorRungKg, jumpRungKg, ladderKind, machineStepKg, pairsUp, rackStep, sameRungKg, upRungsKg, type MachineStep } from './weightLadder';

/**
 * Settings → Workouts → Weight jumps (Oct 2026, owner): how much a Target adds when every main
 * set reached the top of the range. Always at least one step of the member's ladder (the gym's
 * smallest plates), so on a light lift all three give the smallest step.
 */
export type WeightJump = 'small' | 'standard' | 'large';
export const JUMP_SHARE: Readonly<Record<WeightJump, number>> = { small: 0.025, standard: 0.05, large: 0.1 };
export const DEFAULT_JUMP: WeightJump = 'standard';

/** A choice this version knows. PURE. */
export function isWeightJump(v: unknown): v is WeightJump {
  return v === 'small' || v === 'standard' || v === 'large';
}

export type ProgSetType = 'normal' | 'warmup' | 'drop' | 'failure';

export interface ProgSet {
  weightKg: number;
  reps: number;
  rpe: number | null;
  setType: ProgSetType;
  /** Time sets (Phase 2); absent on weight × reps rows. */
  durationSec?: number | null;
  /** TG-03: the counting this set was logged with (absent = the exercise's current one). */
  loadMode?: LoadMode | null;
  /**
   * F73 (R-140): done after a much longer rest than planned (engine/restTaken). Its reps never
   * raise a goal and never move the weight up. Ignored on a workout's first main set (fresh
   * anyway, so a long rest before it adds nothing).
   */
  longRest?: boolean;
}

export interface ProgSession {
  dateISO: string;
  sets: ProgSet[];
}

export type ProgRule =
  | 'R0' | 'R1' | 'R1b' | 'R2' | 'R2b' | 'R2c' | 'R3' | 'R4' | 'R5' | 'R6'
  | 'B1' | 'B1easy' | 'B2' | 'B2cap'
  | 'A2zero'
  | 'T0' | 'T1' | 'T2' | 'T3' | 'Tcap'
  | 'F';

/** A linked easier / harder exercise (catalogue). `id` is the member's library row, if any. */
export interface VersionLink {
  id: string | null;
  name: string;
}

export interface ProgressionTarget extends OverloadTarget {
  /**
   * The rep goal; null on the first time (show the range). With per-set goals, the highest of
   * them (`setGoals` is the one source of each set's number).
   */
  repGoal: number | null;
  /**
   * Oct 2026 (owner): the rep goal of each working set, in working-set order — the Target line
   * prints them when they differ ("40 kg · 11, 9, 8") and each set row hints its own
   * (`targetFill` → `fillForSet`). Same weight: each set aims one more than last time's same set,
   * capped at the top of the range, and R-454 never under last time's same set (13 stays 13 in
   * 8-12). Empty when there is no rep goal (first time, a hold, an easy week).
   */
  setGoals: number[];
  /** The weight moved from last time's main weight. null = same weight / first time. */
  change: 'up' | 'down' | null;
  /** Bodyweight move the member has never loaded: show no kilos at all. */
  bodyweightOnly: boolean;
  /** Which rule fired (tests + debugging; never shown). */
  rule: ProgRule;
  /** Last time was a pyramid (every set a different weight): the Target is for the top set only. */
  topSetOnly: boolean;
  /** Phase 2: how the exercise is logged. */
  logType: LogType;
  /** Phase 2: the time to hold on every set (time exercises), else null. */
  holdSec: number | null;
  /** Phase 2: switch to a linked version of the exercise, when the rules say so. */
  version: ({ kind: 'harder' | 'easier' } & VersionLink) | null;
  /**
   * R-698 (F227, owner 5 Dec 2026): the version tip ALSO carries numbers to beat (B2cap, Tcap, B1easy, A2zero):
   * the rows, the line, the box and the Profile use them like any Target, and the tip stays beside them. Absent
   * (old saved chat cards, older engines): a version tip means "no numbers", as before.
   */
  tipNumbers?: true;
  /**
   * R-698: a hold's goal for each working set, in set order, when they differ or sit at the move's top (Tcap):
   * each set its own last hold + 5 s. Absent = `holdSec` on every set.
   */
  holdSecs?: number[];
  /** Display hints from the exercise's counting (set by the caller): "12.5 kg each", "per side". */
  each?: boolean;
  perSide?: boolean;
  /**
   * No Target for this exercise (distance work, timed cardio — the research gives no rule):
   * today's workout still lists it, the workout card shows no Target line.
   */
  free?: boolean;
  /** Phase 4: an easy week of the followed plan (`toEasyTarget`). */
  easy?: boolean;
  /**
   * R-358 (owner, 5 Nov 2026): last time was logged in another Counting (set by the caller,
   * coachTargets): no kg or reps to beat this time (kgTarget `beatPlan`).
   */
  countingChanged?: boolean;
  /** Phase 4: this plan week's effort for members who log RPE (`withEffort`): the RPE to stop at. */
  effortRpe?: number;
  /**
   * TG-02: last time's weight as it reads on the member's ladder (a clean number in the unit on
   * screen: 165 lb logged, shown in kg -> 75). The easy week keeps this weight.
   */
  sameWeightKg?: number;
  /**
   * F74: one rung of the member's ladder above / a small step below `targetWeightKg` (weight ×
   * reps lifts only; absent elsewhere; down null = nothing lighter on his rack).
   */
  stepUpKg?: number;
  stepDownKg?: number | null;
  /**
   * R-306 (owner, 3 Nov 2026): one short line saying why the weight went DOWN ("Stuck at 45 kg, so a
   * small step back to 40 kg."), shown on the card under the Target. Only when `change` is 'down'.
   */
  dropNote?: string;
  /**
   * R-350 (5 Nov 2026): never set any more (the stall rule R4 is gone); kept so saved choices still load.
   * R-308 (owner, 3 Nov 2026): a stall (rule R4) never drops the weight by itself under "Ask me": the
   * Target keeps the weight and carries this offer; the card asks "Try 40 kg today?" (`applyStepBack`).
   */
  stepBack?: StepBackOffer;
  /**
   * R-576 (owner, 15 Nov 2026): the weeks since this lift was last done, only when a break of 6 weeks or
   * more (42+ days) set the Target (rules R1 / R1b / T1). The one case allowed to aim at last time's total
   * or less; the card says so ("Back after 7 weeks, so a lighter start.").
   */
  breakWeeks?: number;
  /**
   * R-576: reps added to each set goal (parallel to `setGoals`) so today's sets add up to MORE than last
   * time's (`beatGoals`). Absent when none were needed.
   */
  extraReps?: number[];
  /** R-576: goal places (0-based, as `setGoals`) whose set came after a long rest last time (F73): not raised. */
  heldGoals?: number[];
  /** R-576: goal places (0-based) that missed their goal in the previous workout and aim for it again (R-300). */
  againGoals?: number[];
  /** R-660 (H): last time's reps on each main set, in set order (the easy week's base at an unchanged weight). */
  lastReps?: number[];
  /**
   * R-660 (E): the weight an easy week keeps: the rack weight at or below last time's real weight in the unit on
   * screen (17.6 lb last time -> 15 lb, never 20 lb). Weight x reps lifts only.
   */
  easyWeightKg?: number;
  /** R-660 (H): an easy week's hint per working set (`toEasyTarget`): each set's base minus 3, at least 1. */
  easyReps?: number[];
  /**
   * R-660 (D): planned from a workout in another routine (the "Same routine" scope found none in this one):
   * no box (`fromOtherRoutine`). R-727: PREVIOUS shows that same other workout.
   */
  otherRoutine?: boolean;
  /** R-660 (D): a machine or cable from another routine: the reps are planned, the member picks the weight. */
  pickWeight?: boolean;
  /**
   * R-952 / R-955 (11 Dec 2026): what earned a move up to the next weight (rule 2), so the box can say it ("You hit 12
   * reps on every set, so you move up to 12.5 kg."). `past` empty = the routine's working sets reached `top`; else the
   * set numbers (1 = the first working set) that went past `top` on a fading workout (20 kg x 18, 13, 11 in 8-12).
   * `reached`: only when a set beyond the routine's own count fell short (12, 12, 12, 9 in a 3-set routine), the set
   * numbers that reached `top`, so the box never says "every set".
   * Absent on every other Target.
   */
  earned?: { top: number; past: number[]; reached?: number[] };
}

/** R-308: the lighter weight a stall offers, with each set's goal there (`stepBackGoals`). */
export interface StepBackOffer {
  weightKg: number;
  setGoals: number[];
  /** The weight he is stuck at and for how many workouts ("Stuck at 45 kg for 4 workouts"). */
  fromKg: number;
  workouts: number;
  reason: string;
  dropNote: string;
  stepUpKg?: number;
  stepDownKg?: number | null;
}

/**
 * R-308 (owner, 3 Nov 2026): Settings → More workout choices → "When I'm stuck at a weight".
 * ask = offer a step back on the card (default); auto = step back by itself; never = no offer.
 */
export type StuckChoice = 'ask' | 'auto' | 'never';
export const DEFAULT_STUCK: StuckChoice = 'ask';

/** A choice this version knows. PURE. */
export function isStuckChoice(v: unknown): v is StuckChoice {
  return v === 'ask' || v === 'auto' || v === 'never';
}

/** R-308: the Target once the member taps "Try 40 kg" (the offer's weight and goals). PURE. */
export function applyStepBack(t: ProgressionTarget): ProgressionTarget {
  const o = t.stepBack;
  if (!o) return t;
  const { stepBack: _offer, ...rest } = t;
  void _offer;
  return {
    ...rest,
    extraReps: undefined,
    heldGoals: undefined,
    againGoals: undefined,
    targetWeightKg: o.weightKg,
    setGoals: o.setGoals,
    repGoal: Math.max(...o.setGoals),
    targetRepsMax: Math.max(t.targetRepsMax, ...o.setGoals),
    change: 'down',
    action: 'deload',
    reason: o.reason,
    dropNote: o.dropNote,
    ...(o.stepUpKg != null ? { stepUpKg: o.stepUpKg } : {}),
    ...(o.stepDownKg !== undefined ? { stepDownKg: o.stepDownKg } : {}),
  };
}

/** R-308: the Target without its offer (the member tapped "Stay"). PURE. */
export function withoutStepBack(t: ProgressionTarget): ProgressionTarget {
  if (!t.stepBack) return t;
  const { stepBack: _offer, ...rest } = t;
  void _offer;
  return rest;
}

/**
 * The Target for an easy week (Phase 4, research v3 §6.4): half the sets, the same weight —
 * never "Up", and never a rep number to chase; stop with 3 or more reps left. A hold keeps
 * last time's time (not the +5 s). A first time stays a first time. PURE.
 */
export function toEasyTarget(t: ProgressionTarget, reason: string, sets: (n: number) => number): ProgressionTarget {
  if (t.free || t.action === 'start') return t;
  // R-660 (E, H): after a step back or a comeback the easy week keeps the NEW weight; otherwise the rack weight
  // at or below last time's real weight (never heavier than last time, in kg or lb).
  const moved = t.change === 'down' || t.breakWeeks != null;
  const same = moved
    ? t.targetWeightKg
    : t.easyWeightKg ?? (t.change === 'up' && t.last ? t.sameWeightKg ?? t.last.weightKg : t.targetWeightKg);
  // R-660 (H): each set's own hint, 3 under its base (the normal goal at a new weight, else last time's reps on
  // that set), at least 1, and never more than the normal week's goal for that set.
  const base = moved ? t.setGoals : t.lastReps ?? [];
  const easyReps =
    t.logType !== 'time' && base.length > 0
      ? base.map((r, i) => Math.max(1, Math.min(r - EASY_REPS_LEFT, t.setGoals[i] ?? t.setGoals[t.setGoals.length - 1] ?? Infinity)))
      : undefined;
  // R-698: a hold at its top (Tcap, per-set goals 5 s past each set) keeps last time's shortest hold too.
  const hold =
    t.logType === 'time' && (t.change === 'up' || t.holdSecs != null) && t.holdSec != null ? Math.max(1, t.holdSec - HOLD_STEP_SEC) : t.holdSec;
  return {
    ...t,
    easy: true,
    easyReps,
    holdSec: hold,
    targetSets: sets(t.targetSets),
    targetWeightKg: same,
    change: null,
    repGoal: null,
    setGoals: [],
    version: null,
    // R-698: an easy week has no numbers to beat and no tip.
    tipNumbers: undefined,
    holdSecs: undefined,
    reason,
    // R-306 / R-308: the easy week keeps the weight, so no drop line and no step-back offer.
    dropNote: undefined,
    stepBack: undefined,
    // R-576: no set goals in an easy week, so nothing to mark on them.
    extraReps: undefined,
    heldGoals: undefined,
    againGoals: undefined,
  };
}

/**
 * This plan week's effort on the Target (Phase 4, research v3 §5: "3 reps left in week 1 → 1
 * left in week 4"), for members who log RPE. Never on a first time, an easy week, a hold or an
 * exercise with no Target rule. The reason gains one sentence. PURE.
 */
export function withEffort(t: ProgressionTarget, rir: number | null, reason: string): ProgressionTarget {
  if (rir == null || t.free || t.easy || t.action === 'start' || t.logType === 'time') return t;
  // R-660 (A): a step up already aims fewer reps at the heavier weight; an RPE on top would be a second brake.
  if (t.change === 'up') return t;
  return { ...t, effortRpe: 10 - rir, reason: `${t.reason} ${reason}` };
}

/**
 * R-660 (D, owner may reverse, design section 6): under "Same routine" a lift never done in this routine but
 * done in another is not "First time". A free weight keeps the other routine's plan (the same weight is the same
 * everywhere); a machine or cable keeps the reps and asks for the weight (machines differ between gyms). No box
 * (R-727, 30 Nov 2026: PREVIOUS now shows that other workout, with its date and name on the card). PURE.
 */
export function fromOtherRoutine(
  t: ProgressionTarget,
  o: { equipment: Exercise['equipment']; routine: string | null },
): ProgressionTarget {
  if (t.free || t.action === 'start') return t;
  const where = o.routine && o.routine.trim() ? o.routine.trim() : 'another workout';
  const machine = o.equipment === 'machine' || o.equipment === 'cable';
  const base: ProgressionTarget = { ...t, otherRoutine: true, extraReps: undefined, heldGoals: undefined, againGoals: undefined, stepBack: undefined };
  if (!machine) return { ...base, reason: `New in this routine. Last time in ${where}: ${t.reason}` };
  const goals = t.setGoals.length > 0 ? t.setGoals.join(', ') : t.repGoal != null ? `${t.repGoal}` : null;
  return {
    ...base,
    pickWeight: true,
    targetWeightKg: 0,
    change: null,
    action: 'hold',
    dropNote: undefined,
    stepUpKg: undefined,
    stepDownKg: undefined,
    easyWeightKg: undefined,
    reason: `New in this routine. Last time in ${where}. Machines differ, so pick the weight.${goals ? ` Aim for ${goals}.` : ''}`,
  };
}

/** Rules look at this many recent workouts; the step is learned from the whole input. */
export const RULE_WINDOW = 4;
/** Wave-2 review: a workout of only sets this short (after one that reached the range) is a 1-rep-max test day. */
const TEST_DAY_REPS = 2;
/** R-143: a lighter set this many reps (or more) past the top is a planned high-rep back-off. */
const RANGE_MOVED_REPS = 2;
/** Timed holds: seconds added when every set reached its target (research §4.5). */
export const HOLD_STEP_SEC = 5;

/** R-698 (member words): "60 and 40", "30, 28 and 26". PURE. */
export function andList(n: readonly number[]): string {
  return n.length <= 1 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}

interface Summary {
  dateISO: string;
  mainWeight: number;
  mainSets: ProgSet[];
  /** Every counted set at a different weight (pyramid / ramp): judged on its top set alone. */
  ramp: boolean;
  /**
   * 16 Oct 2026 audit (C3-4 / C3-5): counted sets at least 10% away from the main weight — a
   * heavy top set or lighter back-offs. They are part of the routine's sets but not of the main
   * sets the Target judges, so they lower how many main sets are needed.
   */
  offMain: number;
  /** R-952 review: each main set's place (1-based) among the counted sets, as the box numbers them. */
  mainPlaces: number[];
  /** R-952 review: how many sets counted (main, top set, back-offs), so "every set" means every one shown. */
  countedN: number;
}

export interface ProgressionInput {
  exercise: Exercise;
  target: { targetSets: number; repRangeMin: number; repRangeMax: number };
  /** Newest first, sessions before today. Pass more than 4 so the step can be learned. */
  history: ProgSession[];
  todayISO: string;
  experience?: UserProfile['experience'];
  /** Phase 2: how this exercise is logged (default weight × reps). */
  logType?: LogType;
  /** Rep cap before "harder version" on an unloaded bodyweight move (catalogue). */
  repCap?: number | null;
  /** Hold cap in seconds before "harder version" (catalogue). */
  holdCapSec?: number | null;
  harder?: VersionLink | null;
  easier?: VersionLink | null;
  /**
   * TG-01: every weight the member has logged on this exercise (kg, ALL history, working sets,
   * already in today's counting). Suggested weights are rungs of this ladder. Absent: the
   * weights in `history`.
   */
  ladder?: readonly number[];
  /** Settings → Workouts → Weight jumps (absent = Standard, about 5%). */
  jump?: WeightJump;
  /**
   * The gym's bar and plates (kg), ONLY when the member set up Plates and bars (`gymPlatesFor`).
   * Used for a barbell's ladder only: every suggested weight is one they can load. Absent = his
   * own steps from his history, as before (review fix, Oct 2026).
   */
  gym?: GymPlates | null;
  /**
   * F194 (owner R-352): Settings -> Plates and bars -> "Machine and cable steps". Read for machine
   * and cable lifts logged as weight x reps only; free weights keep their own rules. Absent = learn
   * from his weights (today's behaviour).
   */
  machineStep?: MachineStep;
  /**
   * R-61 (owner, 22 Oct 2026): a two-dumbbell move whose weight is typed as the total of both
   * (Counting "Weight as typed", as a Hevy history is): every suggested total must be two equal
   * dumbbells from the rack. 10 kg typed is 5 + 5, so warm-up-style halves like 7.5 (3.75 each)
   * or a step to 22.5 (11.25 each) can never be picked up. Absent = one weight as typed.
   */
  pair?: boolean;
  /**
   * R-61 review: the newest day this lift was done in ANY workout, when `history` is narrower (the
   * "Same routine" setting). Only the break clock reads it ("10 weeks since your last…"); the
   * weights still come from `history`, so the Target, PREVIOUS and the grey hints agree.
   */
  breakFromISO?: string | null;
  /** R-308: "When I'm stuck at a weight". R-350 (5 Nov 2026): no longer read (the stall rule is gone). */
  stuck?: StuckChoice;
  /**
   * R-308: the day the member tapped "Stay" on a step-back offer for this exercise. No new offer
   * until 4 workouts from that day on (that day's included) are stuck again.
   */
  stepBackDeclinedISO?: string | null;
}

/** Loaded equipment: a blank weight here is "no weight logged", never "bodyweight" (TG-07). */
const LOADED: ReadonlySet<Exercise['equipment']> = new Set(['barbell', 'dumbbell', 'machine', 'cable']);

export function computeProgressionTarget(input: ProgressionInput): ProgressionTarget {
  return computeAt(input, 0);
}

/** `depth`: R-300 looks back at the previous workout's own Target, at most a few workouts deep. */
function computeAt(input: ProgressionInput, depth: number): ProgressionTarget {
  const logType = input.logType ?? 'weight_reps';
  if (logType === 'time') return holdTarget(input);

  const { exercise, target, todayISO } = input;
  const min = Math.max(1, Math.min(target.repRangeMin, target.repRangeMax));
  const max = Math.max(target.repRangeMin, target.repRangeMax);
  const name = exercise.name;
  const assisted = logType === 'assisted';

  let all = input.history.map(summarise).filter((s): s is Summary => s !== null);
  // TG-07: a bar, dumbbell, machine or cable lift saved once with a blank weight (0 kg) is
  // never a bodyweight move: such workouts are "no weight logged" and left out. Equipment
  // 'other' follows the majority of its workouts.
  if (logType === 'weight_reps') {
    const zero = all.filter((s) => s.mainWeight <= 0).length;
    const loaded = LOADED.has(exercise.equipment) || (exercise.equipment === 'other' && zero * 2 <= all.length);
    if (zero > 0 && loaded) all = all.filter((s) => s.mainWeight > 0);
  }
  const isBodyweight = exercise.equipment === 'bodyweight' || isBodyweightFamily(logType);
  // Reps-only when the latest workout carried no weight (an unloaded pull-up, or a lift
  // logged at 0 kg); a first-time bodyweight move too (but not the WEIGHTED version, whose
  // first time is about finding the added weight). Never prints "0 kg". An assisted move
  // always shows its help.
  const bodyweightOnly = assisted
    ? false
    : all.length === 0
      ? logType === 'reps' || (logType === 'weight_reps' && exercise.equipment === 'bodyweight')
      : all[0].mainWeight <= 0;

  const base = {
    exerciseId: exercise.id,
    exerciseName: name,
    muscleGroup: exercise.muscleGroup,
    targetSets: target.targetSets,
    targetRepsMin: min,
    targetRepsMax: max,
    bodyweightOnly,
    logType,
    holdSec: null,
  };

  // R0 — first time: no kilos. The member finds their own weight; next time we take it from there.
  if (all.length === 0) {
    return {
      ...base,
      last: null,
      targetWeightKg: 0,
      repGoal: null,
      setGoals: [],
      change: null,
      action: 'start',
      reason: assisted
        ? `First time on ${name}. Use enough help to do ${min}–${max} clean reps, stopping with about 2 left. Next time we take it from there.`
        : bodyweightOnly
          ? `First time on ${name}. Do clean reps, stopping with about 2 left. Next time we take it from there.`
          : `First time on ${name}. Pick a weight you could lift about 2 more times at ${min}–${max} reps. Next time we take it from there.`,
      rule: 'R0',
      topSetOnly: false,
      version: null,
    };
  }

  // Wave-2 review: the newest workout of a lift done when it was last done — kept for the break
  // clock even when a 1-rep-max test day is left out below.
  const lastDoneISO = all[0].dateISO;
  // Wave-2 review: a 1-rep-max test day (only singles and doubles, heavier than an earlier workout
  // that reached the range) is no working workout: the Target follows the working sets (100 x 5
  // then 140 x 1 never gives "140 kg, aim for 5").
  if (logType === 'weight_reps' && all.length >= 2 && min > TEST_DAY_REPS) {
    const t = all[0];
    const counted = t.mainSets;
    const test =
      counted.every((x) => x.reps <= TEST_DAY_REPS) &&
      all.slice(1, RULE_WINDOW).some((x) => x.mainWeight < t.mainWeight - 1e-6 && Math.max(...x.mainSets.map((y) => y.reps)) >= min);
    if (test) all = all.slice(1);
  }
  const sessions = all.slice(0, RULE_WINDOW);
  const L = sessions[0];
  const w = L.mainWeight;
  const repsList = L.mainSets.map((s) => s.reps).join(', ');
  const lowestReps = Math.min(...L.mainSets.map((s) => s.reps));
  const topReps = Math.max(...L.mainSets.map((s) => s.reps));
  const last = { weightKg: w, topReps, sets: L.mainSets.length, dateISO: L.dateISO };
  const step = learnStep(all, exercise, assisted);
  const learned = learnedGap(all, assisted) > 0;
  /**
   * Assisted moves only (their help keeps the step rule): "lb, miles" with no step learned
   * yet lands on the member's own pound steps. Never rounds to zero or past it.
   */
  const clean = (kg: number): number => {
    if (!isImperial() || learned || sameWeight(kg, w)) return kg;
    const r = roundToShownStep(kg, step);
    return Math.sign(r) === Math.sign(kg) && Math.abs(r) > 1e-6 ? round3(r) : kg;
  };
  // TG-01 / TG-02: every other suggested weight is a rung of the member's own ladder, in the
  // unit on screen.
  const gym = exercise.equipment === 'barbell' && logType === 'weight_reps' && input.gym ? input.gym : null;
  const ladderWeights =
    input.ladder ?? input.history.flatMap((s) => s.sets.filter((x) => x.setType !== 'warmup' && x.reps > 0).map((x) => x.weightKg));
  const kind = ladderKind(exercise.equipment, logType);
  // R-61: a pair typed as one total gets its ladder per dumbbell (halves of the weights he typed,
  // the rack's usual dumbbells), and each weight picked is doubled back. Halving and doubling are
  // exact in floating point, so nothing else moves. Review: only for a member who really types both
  // dumbbells — a recent total that is no pair (7.5, 12.5, 17.5: one dumbbell typed) leaves it off —
  // and an old total that is no pair (22.5 = 11.25 a hand) is never a rung.
  const recentPairs = all.slice(0, 6).every((s) => !(s.mainWeight > 0) || pairsUp(s.mainWeight));
  const per = input.pair && kind === 'dumbbell' && !assisted && logType === 'weight_reps' && recentPairs ? 2 : 1;
  const learnedKg = learnedGap(all, false);
  const ladder = buildLadder(
    per === 2 ? ladderWeights.filter((x) => pairsUp(x)).map((x) => x / 2) : ladderWeights,
    kind,
    {
      learnedStepKg: per === 2 ? (rackStep(learnedKg / 2) ? learnedKg / 2 : 0) : learnedKg,
      catalogStepKg: exercise.incrementKg,
      // The gym's plates make a bar's weights (a belt on a pull-up keeps the usual step).
      ...(gym ? { gym } : {}),
      // F194: a machine's or cable's stack moves in the member's chosen steps.
      ...((exercise.equipment === 'machine' || exercise.equipment === 'cable') && logType === 'weight_reps' && !assisted && per === 1
        ? { stackStepKg: machineStepKg(input.machineStep) }
        : {}),
    },
  );
  const both = (kg: number | null): number | null => (kg == null ? null : kg * per);
  /** Last time's weight as the Target shows and fills it (a clean number in this unit). */
  const sameRung = assisted || bodyweightOnly ? w : sameRungKg(w / per, ladder) * per;
  // Review: a pair whose nearest rack pair is more than 3% off last time's own total (a history in
  // the other unit) keeps that total as "the same weight": never 10% heavier under "Same weight".
  const same = per === 2 && Math.abs(sameRung - w) > w * 0.03 + 1e-9 ? w : sameRung;
  const upTo = (n: number): number => upRungsKg(w / per, n, ladder)[n - 1] * per;
  /** F74: the next rung above / a small step (about 5%) below any weight on this ladder. */
  const upTo1 = (kg: number): number => upRungsKg(kg / per, 1, ladder)[0] * per;
  const lighterOf = (kg: number): number | null => {
    const d = both(downRungKg(kg / per, ladder, 0.05));
    return d == null ? null : round3(d);
  };
  /**
   * R-660 (E): the easy week's weight, the rack weight at or below last time's real weight (weight x reps only).
   * A rung within 2 % of it is that same weight (165 lb = 74.8 kg keeps 75 kg); further up is heavier (17.6 lb
   * keeps 15 lb, never 20 lb).
   */
  const easyKg =
    logType === 'weight_reps' && !assisted && !bodyweightOnly && w > 0
      ? nearSame(same, w)
        ? same
        : round3(floorRungKg(w / per, ladder) * per)
      : null;
  /**
   * R-660 (A, B): the reps a set of `r` at `w` predicts at `next` — the mean of the Epley estimate and equal
   * kilos, rounded down; at most r - 1 (heavier is fewer), at least half of r and 1, never past the range top;
   * on a step of 25 % or less, at least the range bottom when the set reached it (still at most r - 1).
   */
  const stepGoalFrom = (r: number, from: number, next: number): number => {
    if (r <= 1) return 1;
    const e = (from * (30 + r)) / next - 30;
    const q = (from * r) / next;
    let g = Math.floor((e + q) / 2 + 1e-9);
    g = Math.min(g, r - 1);
    g = Math.max(g, Math.ceil(r / 2));
    g = Math.min(g, max);
    if (next <= from * 1.25 + 1e-9 && r >= min) g = Math.max(g, Math.min(min, r - 1));
    return Math.max(1, g);
  };
  const stepGoal = (r: number, next: number): number => stepGoalFrom(r, w, next);
  /** " at 40 kg", " at +10 kg", " with 20 kg of help" — how the weight reads in a sentence. */
  const at = (kg: number) =>
    assisted ? (kg < 0 ? ` with ${targetKgText(-kg)} of help` : ' with no help') : kg > 0 ? ` at ${targetKgText(kg)}` : '';
  /**
   * 16 Oct 2026 audit (C3-14): last time's weight in a sentence is the weight the line shows (its
   * rung: 135 lb read in kg says "60 kg", never "61.23 kg" next to "Same weight").
   */
  const atLast = at(same);
  /** "40 kg", "20 kg of help", "no help". */
  const load = (kg: number) => (assisted ? (kg < 0 ? `${targetKgText(-kg)} of help` : 'no help') : `${targetKgText(kg)}`);

  const out = (
    rule: ProgRule,
    weightKg: number,
    repGoal: number,
    reason: string,
    version: ProgressionTarget['version'] = null,
    /** Each working set's goal; absent = `repGoal` on every set. */
    perSet?: number[],
    /**
     * R-454: the top of the range as the Target reports it (`targetRepsMax`), when goals may sit
     * above it only because last time did more (the floor). Absent = the highest goal or the range.
     */
    rangeTop?: number,
  ): ProgressionTarget => {
    // Last time's weight on the ladder is "the same weight", even when it reads cleaner. R-660 (E): unless
    // that rung is more than 2 % heavier than the real weight (17.6 lb last time -> 20 lb on the rack is a step up).
    const change = sameWeight(weightKg, same)
      ? weightKg > w * 1.02 + 1e-9 && w > 0
        ? 'up'
        : null
      : weightKg > w + 1e-6
        ? 'up'
        : weightKg < w - 1e-6
          ? 'down'
          : null;
    const setGoals = perSet && perSet.length > 0 ? perSet : Array.from({ length: Math.max(1, target.targetSets) }, () => repGoal);
    // F74: one step of the member's own ladder above and below the Target weight. R-512 (14 Nov 2026):
    // the live "felt easy / very hard" suggestion that used these is gone; the data stays for goalAtWeight.
    const steps =
      logType === 'weight_reps' && !assisted && !bodyweightOnly && weightKg > 0
        ? { stepUpKg: round3(upTo1(weightKg)), stepDownKg: lighterOf(weightKg) }
        : {};
    return {
      ...base,
      ...steps,
      last,
      sameWeightKg: round3(same),
      targetWeightKg: round3(weightKg),
      targetRepsMax: rangeTop ?? Math.max(max, repGoal, ...setGoals),
      repGoal,
      setGoals,
      change,
      action: change === 'up' ? 'increase' : change === 'down' ? 'deload' : 'hold',
      reason,
      rule,
      topSetOnly: L.ramp,
      version,
      lastReps: L.mainSets.map((s) => s.reps),
      ...(easyKg != null ? { easyWeightKg: easyKg } : {}),
    };
  };

  /** R-306 (owner, 3 Nov 2026): a lighter weight says why on the card (never on help, never same weight). */
  const withDrop = (note: string, t: ProgressionTarget): ProgressionTarget =>
    t.change === 'down' && !assisted ? { ...t, dropNote: note } : t;

  // R-350 (owner, 5 Nov 2026, option A): the simple rule. Only two things decide a Target: the
  // member's rep range and his "Weight jumps" choice. Each working set is compared with the same set
  // last time (warm-ups never count):
  //  1. under the top of the range -> same weight, that set aims one rep more (never past the top);
  //  2. every working set at the top -> the next weight by his jump %, every set at that one weight,
  //     each set's goal the reps that lift about the kg it lifted last time, inside the range;
  //  3. safety: under the bottom of the range two workouts running at this weight -> one step lighter;
  //  4. R-300: after a short day each set aims again for the goal it missed.
  // Logged RPE no longer changes the numbers (no effort credit, no big-jump, fast-lane, stall or
  // range-moved rules).
  //
  // R-454 (owner, 12 Nov 2026: "Never suggesting less than before."): at the SAME weight as last
  // time, a set's goal is max(last time's reps on that set, min(top, last time's reps + 1)) — the
  // cap at the top of the range never takes a set BELOW what it did. Incline Dumbbell Press, 8-12,
  // 40 kg x 13, 12, 10, 8 aimed 12, 12, 11, 9 (1,760 kg); now 13, 12, 11, 9 (1,800 kg). Bodyweight
  // reps (B1) take the same floor set for set. Unchanged: the weight still goes up only when every
  // working set reaches the top (rule 2; R-952, 11 Dec 2026: or the sets fade from past it, `fadedAt`); weight steps (R2: a different weight), long breaks (R1 /
  // R1b), the safety step back (R3) and easy weeks keep their own goals; RPE never changes numbers;
  // a set after a long rest (F73) is still never raised (it keeps its normal-rest reps, uncapped);
  // a set planned past last time's sets copies the last one, capped as before (no same set to
  // compare). `targetRepsMax` stays the range's top, so the R-143 lift-up and the RPE nudge still
  // read the real range.
  const jumpKey: WeightJump = isWeightJump(input.jump) ? input.jump : DEFAULT_JUMP;
  const jumpShare = JUMP_SHARE[jumpKey];
  const nSets = Math.max(1, target.targetSets);
  /** F73 (R-140): S's sets done after a long rest, held at the same set's reps after a normal rest. */
  const heldRest = (S: Summary): { held: boolean[]; base: (number | null)[] } => {
    const held = S.mainSets.map((_, i) => heldAt(S.mainSets, i));
    return { held, base: held.map((h, i) => (h ? normalRestReps(sessions, S, w, i) : null)) };
  };
  /** R-576: the goal places (0-based) whose same set in S came after a long rest (F73), so it is not raised. */
  const heldGoalsOf = (S: Summary, top: number): number[] =>
    S.mainSets.flatMap((s, i) => (i < nSets && heldAt(S.mainSets, i) && s.reps < top ? [i] : []));
  /**
   * Rule 1: each set one rep more than the same set did in S, never past `top` — and R-454 never
   * under what that same set did (13 in 8-12 stays 13). A set planned past S's sets aims for S's
   * last set as it was (capped: no same set to compare); a set after a long rest (F73) gets no
   * extra rep. R-515 (owner, 14 Nov 2026): nor fewer — it keeps what it did (before, it fell back to
   * its normal-rest reps, under what the PREVIOUS column showed).
   */
  const plusOne = (S: Summary, top: number): number[] => {
    const sets = S.mainSets;
    const rest = heldRest(S);
    return Array.from({ length: nSets }, (_, i) => {
      const k = Math.min(i, sets.length - 1);
      const did = sets[k].reps;
      if (rest.held[k]) {
        if (i < sets.length) return Math.max(1, did);
        const b = rest.base[k];
        return Math.max(1, Math.min(top, b != null && b > 0 ? Math.min(did, b) : did));
      }
      if (i >= sets.length) return Math.max(1, Math.min(top, did));
      return Math.max(1, did, Math.min(top, did + 1));
    });
  };
  /**
   * R-698 (F227): at or past a body-weight move's top, each set one rep more than the same set did in S (no cap);
   * a set planned past S's sets copies the goal above it. A set after a long rest (F73) keeps what it did.
   */
  const pastTopGoals = (S: Summary): number[] => {
    const rest = heldRest(S);
    const goals: number[] = [];
    for (let i = 0; i < nSets; i++) {
      if (i >= S.mainSets.length) goals.push(goals[i - 1] ?? Math.max(1, S.mainSets[S.mainSets.length - 1].reps));
      else goals.push(Math.max(1, S.mainSets[i].reps + (rest.held[i] ? 0 : 1)));
    }
    return goals;
  };
  /**
   * R-300 (owner, 3 Nov 2026): the newest workout at this weight fell short of its own goals (the
   * Target it had, worked out again from the workouts before it; goals are not saved) -> each set
   * aims for the better of its usual +1 and the goal it missed, never past `top`. null = not short,
   * or nothing to compare.
   */
  const missedGoals = (goals: readonly number[], top: number): number[] | null => {
    if (depth >= RULE_WINDOW - 1 || L.ramp || w <= 0) return null;
    const before = input.history.filter((h) => h.dateISO < L.dateISO);
    if (before.length === 0) return null;
    const prev = computeAt({ ...input, history: before, todayISO: L.dateISO, breakFromISO: null }, depth + 1);
    if (prev.action === 'start' || prev.version || prev.setGoals.length === 0 || !nearSame(prev.targetWeightKg, w)) return null;
    const did = L.mainSets.map((s) => s.reps);
    // Only a set that missed its goal takes it again; one rep short already aims for it (+1), so the
    // note shows only when a goal really changes.
    // R-454: never under `g` (which may sit above `top` by the floor); the missed goal is capped.
    const again = goals.map((g, i) => (i < did.length && i < prev.setGoals.length && did[i] < prev.setGoals[i] ? Math.max(g, Math.min(top, prev.setGoals[i])) : g));
    return again.some((g, i) => g !== goals[i]) ? again : null;
  };
  /**
   * R-515: the same-weight line, set by set (`goalWords`): "Add 1 rep to each set: 30 kg × 9, 9, 8." when
   * every set gets one more, else e.g. "Same weight, 20 kg. Keep set 1 at 18. Add 1 rep to sets 2 and 3:
   * 14, 12." `plain`: the goals before R-300's missed goals (a set that differs aims again).
   */
  const plusOneWords = (S: Summary, goals: readonly number[], loadText: string | null, plain?: readonly number[]): string => {
    const lead = bodyweightOnly ? '' : assisted ? (same < 0 ? `Same help, ${targetKgText(-same)}. ` : '') : `Same weight, ${targetKgText(same)}. `;
    return goalWords(S.mainSets.map((x) => x.reps), goals, { lead, loadText, plain });
  };

  // R-576 (owner, 15 Nov 2026): last time's working sets, as the PREVIOUS column shows them (warm-ups and
  // drop sets out), for rule 3 below: today's sets must add up to more than these.
  const lastAll = (input.history.find((h) => h.dateISO === L.dateISO)?.sets ?? [])
    .filter((x) => (x.setType === 'normal' || x.setType === 'failure') && x.reps > 0 && Number.isFinite(x.weightKg) && Number.isFinite(x.reps))
    .map((x) => ({ weightKg: x.weightKg, reps: x.reps }));
  /** R-576 rule 3 on this lift: the goals at `weightKg`, topped up when they do not beat last time (`beatGoals`). */
  const beat = (weightKg: number, goals: number[], rangeTop: number, skip?: readonly number[]): { goals: number[]; extra?: number[] } => {
    const r = beatGoals(
      {
        targetSets: nSets,
        targetWeightKg: weightKg,
        setGoals: goals,
        repGoal: Math.max(...goals),
        last,
        targetRepsMin: min,
        targetRepsMax: rangeTop,
        sameWeightKg: same,
        logType,
        bodyweightOnly,
      },
      lastAll,
      skip,
    );
    return r ?? { goals };
  };

  // R1 / R1b — coming back after a break. Review (R-61): from the newest day anywhere, when known.
  // R-576 (owner, 15 Nov 2026: the total target always beats last time; "the only exception is a break of 6
  // weeks or more"): 21-41 days is a normal day now (his Hip Thrust after 29 days aimed every set at 8, the
  // bottom of the range, and the box read 310 kg against 360). Only 6 weeks or more keeps (R1) or lightens
  // (R1b) the weight, and the card says why (`breakWeeks`).
  const gap = daysBetween(input.breakFromISO && input.breakFromISO > lastDoneISO ? input.breakFromISO : lastDoneISO, todayISO);
  if (gap >= LONG_BREAK_DAYS) {
    const weeks = Math.floor(gap / 7);
    if (!bodyweightOnly) {
      // 16 Oct 2026 audit (C3-8): the longer the break, the bigger the cut — about 10% up to 13
      // weeks, 20% up to 26 weeks, 30% after that (a year off was the same 10% as six weeks).
      const cut = gap < 91 ? 0.1 : gap < 183 ? 0.2 : 0.3;
      const down = assisted ? clean(round3(w - step)) : both(downRungKg(w / per, ladder, cut));
      if (down !== null) {
        // R-660 (J): each set aims for its own last reps minus 2, inside the range (80 x 10, 9, 8 -> 72.5 x 8, 7, 6).
        const back = assisted
          ? undefined
          : Array.from({ length: nSets }, (_, i) => Math.max(min, Math.min(max, L.mainSets[Math.min(i, L.mainSets.length - 1)].reps - 2)));
        return withDrop(`${weeks} weeks off, so a lighter start at ${targetKgText(down)}.`, {
          ...out(
            'R1b',
            down,
            back ? Math.max(...back) : min,
            assisted
              ? `${weeks} weeks since your last ${name}. Start with a little more help, ${load(down)}, and build back.`
              : cut > 0.1
                ? `${weeks} weeks since your last ${name}. Start lighter at ${targetKgText(down)} and build back.`
                : `${weeks} weeks since your last ${name}. Start a little lighter at ${targetKgText(down)} and build back.`,
            null,
            back,
            max,
          ),
          breakWeeks: weeks,
        });
      }
    }
    return {
      ...out(
        'R1',
        same,
        min,
        `Your last ${name} was ${weeks} weeks ago. ${bodyweightOnly ? 'Aim' : assisted ? 'Same help, aim' : 'Same weight, aim'} for ${min} and see how it feels.`,
      ),
      breakWeeks: weeks,
    };
  }

  // C3-4: a top set or back-offs are part of the routine's sets, not of the main sets needed.
  const needOf = (s: Summary) => Math.max(1, target.targetSets - s.offMain - 1);
  const enoughSets = L.ramp || L.mainSets.length >= needOf(L);
  /**
   * Every working set of the newest workout reached `top`. C3-13: only the routine's own number of
   * sets is judged (an extra set at the end never blocks). F73: a set after a long rest never counts
   * as reaching it.
   */
  const allAt = (top: number): boolean =>
    enoughSets &&
    Math.min(
      ...L.mainSets
        .map((s, i) => (heldAt(L.mainSets, i) ? Math.min(s.reps, top - 1) : s.reps))
        .sort((a, b) => b - a)
        .slice(0, nSets),
    ) >= top;
  const best = (s: Summary) => Math.max(...s.mainSets.map((x) => x.reps));
  /**
   * R-952 (11 Dec 2026; numbers coach at R-791 G3: Dumbbell Curl 20 kg x 18, 13, 11 in 8-12 held 20 kg, a coach moves
   * him up): sets that FADE also earn the next weight. The routine's own number of working sets (the best of them,
   * as `allAt` counts them; a set after a long rest counts as one under `top`) add up to at least `top` a set, and
   * the lowest is at least `fadeFloor`: FADE_GAP (2) under `top`, and in a short range (G2 review: 7, 5, 3 in 3-5
   * moved up) at least the range bottom plus a third of the range. 18, 13, 11 in 8-12 -> 42 of 36, lowest 11: up.
   * 12, 12, 11 -> 35 of 36: not yet (one more rep on set 3). 20, 10, 8 -> lowest 8 under 10: not yet. 15, 12, 10
   * in 10-12 -> lowest 10 under 11: not yet.
   * Returns the set numbers that went past `top` (in workout order), or null.
   */
  const fadedAt = (top: number): number[] | null => {
    // Code review: a top set or back-offs lower the main sets the routine needs (as `needOf` does), and one set
    // counts at most MAX_EXTRA_REPS past the top, so a typo (180, 10, 10) or one freak set cannot carry the rest.
    const need = Math.max(2, nSets - L.offMain);
    if (!enoughSets || need < 2 || allAt(top)) return null;
    const counted = L.mainSets.map((s, i) => ({ i, reps: heldAt(L.mainSets, i) ? Math.min(s.reps, top - 1) : s.reps }));
    const best = [...counted].sort((a, b) => b.reps - a.reps).slice(0, need);
    if (best.length < need) return null;
    const sum = best.reduce((a, x) => a + Math.min(x.reps, top + MAX_EXTRA_REPS), 0);
    const low = Math.min(...best.map((x) => x.reps));
    if (sum < need * top || low < fadeFloor(top)) return null;
    const past = best.filter((x) => x.reps > top).map((x) => L.mainPlaces[x.i] ?? x.i + 1).sort((a, b) => a - b);
    return past.length > 0 ? past : null;
  };
  /** R-952: the lowest set a fading workout may have (`fadedAt`). */
  const fadeFloor = (top: number): number => Math.max(top - FADE_GAP, Math.ceil(min + (top - min) / 3 - 1e-9), min);
  /** R-952: rule 2's test. Every working set at `top`, or (`fadedAt`) sets that fade from past it. */
  const reachedTop = (top: number): boolean => allAt(top) || fadedAt(top) != null;
  /** R-952: the rule-2 words for what earned it: "All sets reached 12." / "Sets 1 and 2 went past 12." */
  const earnedAt = (top: number): { top: number; past: number[]; reached?: number[] } => {
    if (!allAt(top)) return { top, past: fadedAt(top) ?? [] };
    // G2 review: an extra set past the routine's count may have fallen short; then name the sets that reached it.
    // Code review: numbered as the box shows them, and "every set" only when every counted set (back-offs too) did.
    const reached = L.mainSets.flatMap((s, i) => (s.reps >= top && !heldAt(L.mainSets, i) ? [L.mainPlaces[i] ?? i + 1] : []));
    return reached.length === L.countedN ? { top, past: [] } : { top, past: [], reached };
  };
  const earnedWords = (top: number): string => {
    const e = earnedAt(top);
    if (e.past.length > 0) return `${capital(setsText(e.past))} went past ${top}.`;
    return e.reached ? `${capital(setsText(e.reached))} reached ${top}.` : `All sets reached ${top}.`;
  };

  // B1 / B2cap — bodyweight the member has never loaded: reps only, never kilos. The same +1 rep a
  // set, up to the move's rep cap; then a harder version (its "one step").
  if (bodyweightOnly) {
    // R-660 (G): the move's own cap or the range top, whichever is larger, with no extra 2 on top (a 20-30
    // range never aims 31 or 32).
    const cap = Math.max(input.repCap && input.repCap > 0 ? input.repCap : bodyweightCap(name), max);
    if (reachedTop(cap)) {
      // R-698 (F227, owner 5 Dec 2026, H1 = a): at or past the move's top, each set still aims one more rep than
      // its own set last time (60, 40 -> 61, 41; never one low goal for every set, which put 30, 28, 26 at 26),
      // and the harder version is offered beside the numbers. A set planned past last time's sets copies the one
      // above (61, 41 -> 61, 41, 41).
      const goals = pastTopGoals(L);
      // R-698 G5 (6 Dec 2026, feel review): the note repeats no number and no name (the box, the set row and the
      // card title already show them; at the largest text the old four-line note pushed the set row under the bar).
      // R-952: sets that fade from past the top went past it too (30, 22, 19 at a cap of 20).
      // G2 review: only the sets that went past it are named ("Sets 1 and 2 went past the top.").
      const faded = lowestReps > cap ? null : fadedAt(cap);
      const lead = lowestReps > cap ? 'You went past the top.' : faded ? `${capital(setsText(faded))} went past the top.` : 'You hit the top.';
      if (input.harder) {
        return {
          ...out('B2cap', 0, Math.max(...goals), `${lead} Add a rep, or try ${input.harder.name}.`, { kind: 'harder', ...input.harder }, goals, Math.max(...goals)),
          tipNumbers: true,
        };
      }
      return out('B2cap', 0, Math.max(...goals), `${lead} Add a rep, or make it harder.`, null, goals, Math.max(...goals));
    }
    const plain = plusOne(L, cap);
    // Four workouts running under the range at body weight → an easier version builds up to it.
    if (input.easier && sessions.length >= RULE_WINDOW && sessions.every((s) => s.mainWeight <= 0 && best(s) < min)) {
      // R-698: the +1 it works out reaches the rows (5, 4, 3 -> 6, 5, 4), with the easier version beside it.
      return {
        ...out(
          'B1easy',
          0,
          Math.max(...plain),
          `Under ${min} reps for ${RULE_WINDOW} workouts. ${input.easier.name} builds you up to it — then come back.`,
          { kind: 'easier', ...input.easier },
          plain,
        ),
        tipNumbers: true,
      };
    }
    // R-576 rule 3: the reps add up to more than last time's (a set after a long rest is not raised).
    const b = beat(0, plain, cap, heldGoalsOf(L, cap));
    // R-660 (G): the card's range top is the cap (a set already past it keeps its own count).
    const bTop = Math.min(cap, Math.max(max, ...b.goals));
    return marked(out('B1', 0, Math.max(...b.goals), plusOneWords(L, b.goals, null) + longRestNote(heldRest(L).held), null, b.goals, Math.max(bTop, max)), {
      extra: b.extra,
      held: heldGoalsOf(L, cap),
    });
  }

  // Rule 2 — every working set reached the top: the next weight (assisted: one step less help).
  // R-952: or sets that fade from past the top (`fadedAt`).
  if (reachedTop(max)) {
    const did = earnedWords(max);
    if (assisted) {
      const harder = input.harder ? { kind: 'harder' as const, ...input.harder } : null;
      if (Math.abs(w) < 1e-6) {
        // R-698 (A1): already at no help (exactly 0; help is stored negative, a stray positive number is not "no help"), every set at the top: one more rep each (the body-weight rule up to the
        // move's top, then past it as B2cap does), never back to the bottom of the range (12 -> 8 was a cut).
        const cap = Math.max(input.repCap && input.repCap > 0 ? input.repCap : bodyweightCap(name), max);
        const goals = reachedTop(cap) ? pastTopGoals(L) : plusOne(L, cap);
        const t = out(
          'A2zero',
          0,
          Math.max(...goals),
          `You did ${andList(L.mainSets.map((s) => s.reps))} reps with no help. Aim for one more rep on each set${harder ? `, or try ${harder.name}` : ''}.`,
          harder,
          goals,
          Math.max(...goals),
        );
        return harder ? { ...t, tipNumbers: true } : t;
      }
      const next = clean(round3(w + step));
      if (next >= -1e-6) {
        // No help left to take away: the unassisted version is next. R-698 (3m): the Target itself is no help at
        // the bottom of the range, linked harder move or not (it kept the old help while the line said "without
        // help"), so the line, the rows, the reasons and the Profile agree.
        const t = out('A2zero', 0, min, harder ? `${did} Ready for ${harder.name} without help.` : `${did} Time to try it with no help.`, harder);
        return harder ? { ...t, tipNumbers: true } : t;
      }
      // Less help is a harder set: every set starts again from the bottom of the range.
      return out('R2', next, min, `${did} Move to ${load(next)}: ${min} on every set.`);
    }
    // Oct 2026 (owner, "Weight jumps"): the heaviest rung within the chosen 2.5 / 5 / 10% —
    // never less than one step of his own ladder (pairs of dumbbells, the gym's plates).
    const next = w > 0 ? jumpRungKg(w / per, jumpShare, ladder) * per : upTo(1);
    // Added weight on a bodyweight move is small next to the body itself, so there every set starts from
    // the bottom (and keeps R-576's top-up, as before).
    if (isBodyweight || !(next > 0)) {
      const b = beat(next, Array.from({ length: nSets }, () => min), max);
      // R-955 (G2 review): added weight on a body-weight move says what earned it too.
      return marked({ ...out('R2', next, Math.max(...b.goals), `${did} Move up to ${targetKgText(next)}: ${b.goals.join(', ')}.`, null, b.goals, max), earned: earnedAt(max) }, {
        extra: b.extra,
      });
    }
    // R-660 (A, B; owner Full lane, 29 Nov 2026): a heavier weight aims FEWER reps than last time, the reps
    // that weight predicts (`stepGoal`: 100 x 8, 8, 8 -> 105 x 6, 6, 6), inside the range. No R-576 top-up on
    // a step up: the total is planned lower on purpose, and the box says so.
    const goals = Array.from({ length: nSets }, (_, i) => stepGoal(L.mainSets[Math.min(i, L.mainSets.length - 1)].reps, next));
    const lastTop = Math.max(...L.mainSets.map((s) => s.reps));
    const fewer = goals.some((g, i) => g < L.mainSets[Math.min(i, L.mainSets.length - 1)].reps) ? ' The weight is heavier, so each set aims for fewer reps.' : '';
    const above =
      lastTop > max
        ? goals.every((g) => g === goals[0])
          ? ` Your range is ${min}-${max}, so each set aims for ${goals[0]}.`
          : ` Your range is ${min}-${max}, so no set aims past ${max}.`
        : '';
    const build = goals.some((g) => g < min) ? ` Add reps at this weight until you reach ${min}.` : '';
    return {
      ...out('R2', next, Math.max(...goals), `${did} Move up to ${targetKgText(next)}: ${goals.join(', ')}.${fewer}${above}${build}`, null, goals, max),
      // R-955: the box names what earned the heavier weight (kgTarget `whyText`).
      earned: earnedAt(max),
    };
  }

  // R-660 (pre-mortem): the newest run of workouts at this weight (2 % counts as the same). Within 3 workouts
  // of a BIG step up to it (more than 20 %, a dumbbell or stack jump, or one whose plan sat under the range
  // bottom), neither step back below fires while the best set's reps are not falling: that step aims under
  // the range on purpose. A small step the member then fell far short of still steps back (30 -> 32.5 x 5).
  const run: Summary[] = [];
  for (const s of sessions) {
    if (!nearSame(s.mainWeight, w)) break;
    run.push(s);
  }
  const prior = sessions[run.length];
  const bigStep =
    prior != null &&
    prior.mainWeight > 0 &&
    prior.mainWeight < w * 0.98 &&
    (w > prior.mainWeight * 1.2 + 1e-9 || prior.mainSets.some((s) => stepGoalFrom(s.reps, prior.mainWeight, w) < min));
  const fresh = run.length < 3 && bigStep && (run.length < 2 || best(run[0]) >= best(run[1]));
  const downShare = jumpKey === 'small' ? 0.05 : 0.1;

  // R-660 (B): far below the routine's range (best set more than 2 reps under the bottom: 8s in 12-20) — the
  // range changed, not the lifter: one step back after ONE workout; each set aims for the reps the lighter
  // weight predicts (Epley), as many as last time or more, never past the top. One bad or cut-short day is
  // not a new range: an earlier workout at this weight that reached the bottom, or a workout with too few
  // sets, keeps the usual rules (9, 8, 8 then 5, 5, 4 at 100 kg in 8-12 stays at 100 kg).
  const wasInRange = run.slice(1).some((s) => best(s) >= min);
  const cutShort = L.mainSets.length < needOf(L);
  if (logType === 'weight_reps' && !isBodyweight && !assisted && w > 0 && !L.ramp && best(L) < min - 2 && !fresh && !wasInRange && !cutShort) {
    const down = both(downRungKg(w / per, ladder, downShare));
    if (down !== null && down > 0 && down < w - 1e-6) {
      const goals = Array.from({ length: nSets }, (_, i) => {
        const r = L.mainSets[Math.min(i, L.mainSets.length - 1)].reps;
        return Math.max(1, r, Math.min(max, Math.floor((w * (30 + r)) / down - 30 + 1e-9)));
      });
      const build = goals.some((g) => g < min) ? ` Add reps at this weight until you reach ${min}.` : '';
      return withDrop(
        `Your range is ${min}-${max}, so a step back to ${targetKgText(down)}.`,
        out('R3', down, Math.max(...goals), `Your range is ${min}-${max}, so a lighter weight: ${targetKgText(down)} × ${goals.join(', ')}.${build}`, null, goals, max),
      );
    }
  }

  // Rule 3 — the one safety rule: under the bottom of the range (every set) two workouts running at
  // this weight -> one step lighter (assisted: one step more help), every set at the bottom.
  // R-660 (K): the words count the real workouts in a row ("3 workouts", never "twice" for three), name the
  // weight as PREVIOUS shows it (198.4 lb), and small jumps step back about 5 % (standard and large 10 %).
  let under = 0;
  while (under < run.length && best(run[under]) < min) under++;
  if (!L.ramp && !fresh && under >= 2) {
    const count = `${under} workouts`;
    if (assisted) {
      const more = clean(round3(w - step));
      return out('R3', more, min, `You did under ${min} reps in ${count} in a row${atLast}. Use ${load(more)}: ${min} on every set.`);
    }
    const down = both(downRungKg(w / per, ladder, downShare));
    if (down !== null) {
      // R-576 rule 3: the lighter sets still add up to more than last time (extra reps, at most 2 a set).
      const b = beat(down, Array.from({ length: nSets }, () => min), max);
      const aim = b.extra ? `: ${b.goals.join(', ')}` : ` × ${min}`;
      return withDrop(
        `Reps fell under ${min} in ${count} in a row, so a step back to ${targetKgText(down)}.`,
        marked(
          out('R3', down, Math.max(...b.goals), `You did under ${min} reps in ${count} in a row at ${prevKgText(w)}. Go one step lighter: ${targetKgText(down)}${aim}.`, null, b.goals, max),
          { extra: b.extra },
        ),
      );
    }
    // Nothing lighter on his rack: keep the weight, rule 1 below.
  }

  // Rule 1 — same weight, one more rep on each set below the top.
  // Pyramids keep one goal at their heaviest weight (their own rule).
  if (L.ramp) {
    // R-454: never under what the heaviest set did last time.
    const goal = Math.max(lowestReps, Math.min(max, Math.max(min, lowestReps + 1)));
    return out('R5', same, goal, `Previous: ${repsList}${atLast}. Same weight, aim for ${goal} at your heaviest weight.`, null, undefined, max);
  }
  // C3-12: the goals come from the newest FULL workout at this weight (a single cut-short set of 4
  // set every goal to 4).
  const G = sessions.find((s) => nearSame(s.mainWeight, w) && s.mainSets.length >= needOf(s)) ?? L;
  const plus = plusOne(G, max);
  // R-300: after a short day, each set aims again for its missed goal (nothing piled on top).
  const again = missedGoals(plus, max);
  // R-660 (L, E): the rack weight in the unit on screen is more than 2 % off last time's real weight (a kg
  // history read in lb). Lighter (26.5 lb -> 25 lb): the usual goals, never topped up past the range top, and
  // the why names the rack weight. Heavier (17.6 lb -> 20 lb): a step up, so fewer reps, as rule 2 plans them.
  if (!assisted && !bodyweightOnly && w > 0 && !nearSame(same, w)) {
    const kit = exercise.equipment === 'dumbbell' ? 'dumbbell' : 'weight';
    const near = `${targetKgText(same)} is the nearest ${kit} to your previous ${prevKgText(w)}.`;
    if (same < w) {
      const goals = again ?? plus;
      return out('R5', same, Math.max(...goals), `${near} Aim for ${goals.join(', ')}.`, null, goals, max);
    }
    const goals = Array.from({ length: nSets }, (_, i) => stepGoal(G.mainSets[Math.min(i, G.mainSets.length - 1)].reps, same));
    const build = goals.some((g) => g < min) ? ` Add reps at this weight until you reach ${min}.` : '';
    return out('R5', same, Math.max(...goals), `${near} The weight is heavier, so each set aims for fewer reps: ${goals.join(', ')}.${build}`, null, goals, max);
  }
  // R-576 rule 3: when these do not add up to more than last time (fewer sets than last time, a set after a
  // long rest, a lighter set moved up), 1 rep at a time on the first sets, at most 2 a set.
  const b = beat(same, again ?? plus, max, heldGoalsOf(G, max));
  const goals = b.goals;
  // The words name a set "again" (R-300) only where the missed goal changed it, never for an extra rep.
  const plainWords = goals.map((g, i) => (again && again[i] !== plus[i] ? plus[i] : g));
  const loadText = assisted ? load(same) : targetKgText(same);
  // Phase 4 (plan easy week): 4 workouts at this weight, none better than the oldest, and not one rep
  // from the top, still read as rule R4, so a plan can offer its easy week early (`stalledLiftsInPlan`).
  // R-350: it changes nothing the member sees here (no step back, no offer).
  const top4 = (S: Summary, n: number) => S.mainSets.map((x) => x.reps).sort((a, b) => b - a).slice(0, n).reduce((a, b) => a + b, 0);
  const n4 = run.length >= RULE_WINDOW ? Math.min(...run.slice(0, RULE_WINDOW).map((S) => S.mainSets.length)) : 0;
  const stalled =
    n4 > 0 &&
    Math.min(...L.mainSets.map((x) => x.reps)) < max - 1 &&
    run.slice(0, RULE_WINDOW - 1).every((S) => top4(S, n4) <= top4(run[RULE_WINDOW - 1], n4));
  return marked(
    out(
      stalled ? 'R4' : 'R5',
      same,
      Math.max(...goals),
      plusOneWords(G, goals, loadText, plainWords) + longRestNote(heldRest(G).held),
      null,
      goals,
      // R-454: a goal above the top (the floor) never moves the range's top.
      max,
    ),
    {
      extra: b.extra,
      held: heldGoalsOf(G, max),
      again: again ? again.flatMap((g, i) => (g !== plus[i] ? [i] : [])) : undefined,
    },
  );
}

/** R-576: the marks a rule leaves on its set goals, kept only when there are some. PURE. */
function marked(t: ProgressionTarget, m: { extra?: number[]; held?: number[]; again?: number[] }): ProgressionTarget {
  return {
    ...t,
    ...(m.extra && m.extra.some((x) => x > 0) ? { extraReps: m.extra } : {}),
    ...(m.held && m.held.length > 0 ? { heldGoals: m.held } : {}),
    ...(m.again && m.again.length > 0 ? { againGoals: m.again } : {}),
  };
}

/** R-576: only a break of this many days or more may aim at last time's total or less (R1 / R1b / T1). */
export const LONG_BREAK_DAYS = 42;
/** At most this many reps above a set's own goal, to beat last time (R-576 rule 3) or to catch up (R-304). */
export const MAX_EXTRA_REPS = 2;
/** R-952: on a fading workout, the lowest working set may sit at most this many reps under the range top. */
export const FADE_GAP = 2;

/** "set 2", "sets 2 and 3", "sets 1, 2 and 4". */
function setsText(n: readonly number[]): string {
  if (n.length === 1) return `set ${n[0]}`;
  return `sets ${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}
const capital = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);

/**
 * R-515 (owner, 14 Nov 2026, Dumbbell Curl 20 kg x 18, 13, 11: the line said "Add 1 rep to each set under
 * 15: 20 kg × 15, 14, 12" — "is suggesting in plain English that add one more rep to each set, but
 * suggesting something else"): the same-weight line names exactly what each set aims for against the same
 * set of the previous workout (`did`), in set order:
 *   every set one more           "Add 1 rep to each set: 20 kg × 19, 14, 12."  (the short line)
 *   otherwise, grouped           "Same weight, 20 kg. Keep set 1 at 18. Add 1 rep to sets 2 and 3: 14, 12."
 *   R-300, a missed goal again   "Sets 2 and 3 fell short in the previous workout, so aim again for 10, 9."
 *   a set the previous lacked    "Set 4 is new: 8."
 * `plain`: the goals before R-300 (a set whose goal differs aims again). Every number in the words is a
 * goal of that set, and "Add" / "Keep" are true of it (test r515GoalWords). PURE.
 */
export function goalWords(
  did: readonly number[],
  goals: readonly number[],
  o: { lead?: string; loadText?: string | null; plain?: readonly number[] } = {},
): string {
  type Kind = 'keep' | 'again' | 'new' | 'lower' | `add${number}`;
  const kindOf = (g: number, i: number): Kind => {
    if (i >= did.length) return 'new';
    if (o.plain && o.plain[i] != null && o.plain[i] !== g && g > did[i]) return 'again';
    if (g === did[i]) return 'keep';
    if (g < did[i]) return 'lower';
    return `add${g - did[i]}`;
  };
  const kinds = goals.map(kindOf);
  if (goals.length > 0 && kinds.every((k) => k === 'add1')) {
    return `Add 1 rep to each set: ${o.loadText ? `${o.loadText} × ` : ''}${goals.join(', ')}.`;
  }
  const groups: { kind: Kind; sets: number[]; goals: number[] }[] = [];
  kinds.forEach((k, i) => {
    const g = groups.find((x) => x.kind === k);
    if (g) {
      g.sets.push(i + 1);
      g.goals.push(goals[i]);
    } else groups.push({ kind: k, sets: [i + 1], goals: [goals[i]] });
  });
  const sentences = groups.map(({ kind, sets, goals: v }) => {
    const which = setsText(sets);
    const vals = v.join(', ');
    if (kind === 'keep') return `Keep ${which} at ${vals}.`;
    if (kind === 'again') return `${capital(which)} fell short in the previous workout, so aim again for ${vals}.`;
    if (kind === 'new') return `${capital(which)} ${sets.length === 1 ? 'is' : 'are'} new: ${vals}.`;
    if (kind === 'lower') return `${capital(which)}: ${vals}.`;
    const n = Number(kind.slice(3));
    return `Add ${n} ${n === 1 ? 'rep' : 'reps'} to ${which}: ${vals}.`;
  });
  return `${o.lead ?? ''}${sentences.join(' ')}`;
}

/** F73: main set `i` was done after a long rest (never the first main set: fresh anyway). PURE. */
export function heldAt(sets: readonly ProgSet[], i: number): boolean {
  return i > 0 && sets[i]?.longRest === true;
}

/**
 * F73: set `i`'s reps in the newest OTHER workout at weight `w` (within the rule window) where that
 * set was done after a normal rest — what the member does at the planned rest. null = none.
 */
function normalRestReps(sessions: readonly Summary[], G: Summary, w: number, i: number): number | null {
  for (const s of sessions) {
    if (s === G || !nearSame(s.mainWeight, w)) continue;
    const x = s.mainSets[i];
    if (x && !heldAt(s.mainSets, i) && x.reps > 0) return x.reps;
  }
  return null;
}

/** F73: " Set 2 came after a long rest, so its goal is not raised." (empty when no set did). PURE. */
export function longRestNote(held: readonly boolean[]): string {
  const nums = held.flatMap((h, i) => (h ? [i + 1] : []));
  if (nums.length === 0) return '';
  if (nums.length === 1) return ` Set ${nums[0]} came after a long rest, so its goal is not raised.`;
  const list = `${nums.slice(0, -1).join(', ')} and ${nums[nums.length - 1]}`;
  return ` Sets ${list} came after a long rest, so their goals are not raised.`;
}

/** The entry for an exercise with no Target rule (distance work, timed cardio). */
export function freeTarget(input: Pick<ProgressionInput, 'exercise' | 'target'> & { logType: LogType }): ProgressionTarget {
  const { exercise, target } = input;
  return {
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    muscleGroup: exercise.muscleGroup,
    targetSets: target.targetSets,
    targetRepsMin: Math.max(1, Math.min(target.repRangeMin, target.repRangeMax)),
    targetRepsMax: Math.max(target.repRangeMin, target.repRangeMax),
    targetWeightKg: 0,
    last: null,
    repGoal: null,
    setGoals: [],
    change: null,
    action: 'hold',
    reason: '',
    rule: 'F',
    bodyweightOnly: false,
    topSetOnly: false,
    logType: input.logType,
    holdSec: null,
    version: null,
    free: true,
  };
}

// ---------------------------------------------------------------- timed holds (§4.5)

/**
 * Timed holds: replay the window oldest → newest. A workout "hits" when it has the planned
 * sets (at least targetSets − 1, like the rep rules) and its SHORTEST hold reached the target;
 * a hit sets the next target 5 s past the better of the target and that shortest hold, a miss
 * keeps it. The first workout in the window has no target, so with enough sets it "hits"
 * (next target = its shortest hold + 5 s). The catalogue's cap stops the climb and brings
 * "try a harder version"; a custom exercise has no cap. A Target is never below last time's
 * shortest hold.
 */
function holdTarget(input: ProgressionInput): ProgressionTarget {
  const { exercise, target, todayISO } = input;
  const min = Math.max(1, Math.min(target.repRangeMin, target.repRangeMax));
  const max = Math.max(target.repRangeMin, target.repRangeMax);
  const name = exercise.name;
  const cap = input.holdCapSec && input.holdCapSec > 0 ? input.holdCapSec : Infinity;
  const need = Math.max(1, target.targetSets - 1);

  const holds = input.history
    .map((s) => ({
      dateISO: s.dateISO,
      times: s.sets
        .filter((x) => (x.setType === 'normal' || x.setType === 'failure') && (x.durationSec ?? 0) > 0)
        .map((x) => Math.round(x.durationSec as number)),
    }))
    .filter((h) => h.times.length > 0);

  const base = {
    exerciseId: exercise.id,
    exerciseName: name,
    muscleGroup: exercise.muscleGroup,
    targetSets: target.targetSets,
    targetRepsMin: min,
    targetRepsMax: max,
    bodyweightOnly: false,
    logType: 'time' as const,
    targetWeightKg: 0,
    repGoal: null,
    setGoals: [],
    topSetOnly: false,
  };

  if (holds.length === 0) {
    return {
      ...base,
      last: null,
      holdSec: null,
      change: null,
      action: 'start',
      reason: `First time on ${name}. Hold with good form and stop before it breaks. Next time we take it from there.`,
      rule: 'T0',
      version: null,
    };
  }

  const L = holds[0];
  const lowest = Math.min(...L.times);
  const list = `${L.times.join(', ')} s`;
  const last = { weightKg: 0, topReps: 0, sets: L.times.length, dateISO: L.dateISO };
  const mk = (
    rule: ProgRule,
    holdSec: number,
    change: 'up' | null,
    reason: string,
    version: ProgressionTarget['version'] = null,
  ): ProgressionTarget => ({
    ...base,
    last,
    holdSec,
    change,
    action: change === 'up' ? 'increase' : 'hold',
    reason,
    rule,
    version,
  });

  const gap = daysBetween(input.breakFromISO && input.breakFromISO > L.dateISO ? input.breakFromISO : L.dateISO, todayISO);
  // R-576 (owner, 15 Nov 2026): as R1, only a break of 6 weeks or more holds the time back (21-41 days is a
  // normal day), and the card says why (`breakWeeks`).
  if (gap >= LONG_BREAK_DAYS) {
    const weeks = Math.floor(gap / 7);
    return { ...mk('T1', lowest, null, `Your last ${name} was ${weeks} weeks ago. Hold ${fmtDurationWords(lowest)} and see how it feels.`), breakWeeks: weeks };
  }

  let goal: number | null = null;
  let before: number | null = null;
  let lastHit = false;
  for (const h of [...holds].reverse()) {
    const low = Math.min(...h.times);
    before = goal;
    if (h.times.length >= need && goal == null && median(h.times) > low) {
      // 16 Oct 2026 audit (C3-19): the first workout's holds were uneven (60, 60, 30 s) — its
      // usual hold, not its shortest + 5 s ("Time for 35 s" where he held 60).
      goal = Math.min(cap, median(h.times));
      lastHit = true;
    } else if (h.times.length >= need && (goal == null || low >= goal)) {
      // Capped inside the replay, so holding the cap keeps counting as a hit.
      goal = Math.min(cap, Math.max(goal ?? 0, low) + HOLD_STEP_SEC);
      lastHit = true;
    } else {
      if (goal == null) goal = low; // too few sets the first time: same time, every set
      lastHit = false;
    }
  }
  const next = Math.max(goal ?? lowest, lowest);

  if (L.times.length >= need && lowest >= cap) {
    // R-698 (F227, owner 5 Dec 2026, H1 = a): at the top each set still aims 5 s past its OWN hold last time (60, 75,
    // 70 s -> 65, 80, 75 s; one card-wide 60 s sat under sets 2 and 3), with the harder version beside it. A set
    // planned past last time's sets copies the goal above.
    const n = Math.max(1, target.targetSets);
    const secs: number[] = [];
    for (let i = 0; i < n; i++) secs.push(i < L.times.length ? L.times[i] + HOLD_STEP_SEC : secs[i - 1] ?? L.times[L.times.length - 1] + HOLD_STEP_SEC);
    const goal = Math.min(...secs);
    // R-698 G5 (6 Dec 2026): no hold times and no name in the note (the box and the rows show them).
    const heldLead = lowest > cap ? 'You went past the top.' : 'You hit the top.';
    if (input.harder) {
      return {
        ...mk('Tcap', goal, 'up', `${heldLead} Add 5 seconds, or try ${input.harder.name}.`, {
          kind: 'harder',
          ...input.harder,
        }),
        holdSecs: secs,
        tipNumbers: true,
      };
    }
    return { ...mk('Tcap', goal, 'up', `${heldLead} Add 5 seconds, or make it harder.`), holdSecs: secs };
  }
  if (lastHit) {
    const up = before != null && next > before + 1e-9;
    return mk('T2', next, up ? 'up' : null, `You held ${list}. Time for ${fmtDurationWords(next)} on every set.`);
  }
  return mk('T3', next, null, `Previous: ${list}. Hold ${fmtDurationWords(next)} on every set before adding time.`);
}

// ---------------------------------------------------------------- display (shared by every screen)

type LineInput = Pick<OverloadTarget, 'targetWeightKg' | 'targetRepsMin' | 'targetRepsMax' | 'action'> & {
  repGoal?: number | null;
  /** Oct 2026: each working set's goal; printed when they differ ("40 kg · 11, 9, 8"). */
  setGoals?: readonly number[] | null;
  bodyweightOnly?: boolean;
  /** Phase 2 (absent on older saved cards = weight × reps). */
  logType?: LogType;
  holdSec?: number | null;
  version?: { kind: 'harder' | 'easier' } | null;
  /** R-698: the version tip carries numbers (absent on old saved cards: the line names no number). */
  tipNumbers?: boolean;
  /** R-698: each set's hold goal ("Hold 65, 80, 75 s" when they differ). */
  holdSecs?: readonly number[] | null;
  /** Dumbbells: the weight is ONE dumbbell's ("12.5 kg each"). */
  each?: boolean;
  /** One side at a time: the rep goal is per side. */
  perSide?: boolean;
  /** No Target rule: the line says what to log. */
  free?: boolean;
  /** Phase 4: an easy week ("Easy week · 40 kg · 2 sets"). */
  easy?: boolean;
  targetSets?: number;
  /** Phase 4: "· RPE 8" for members who log RPE (`withEffort`). */
  effortRpe?: number;
  /** R-660 (D): a machine from another routine: the reps are planned, the weight is the member's to pick. */
  pickWeight?: boolean;
};

/**
 * The one-line Target: "42.5 kg · aim for 9", "Bodyweight · aim for 11", "Hold 50 s",
 * "Assist 15 kg · aim for 8", and on a first time "First time · find a weight for 8–12"
 * (never a guessed number).
 */
/**
 * 16 Oct 2026 audit (C1-8): a Target's weight as the set row's grey hint and the saved set show
 * it — 2 decimals in kg ("41.25 kg", never "41.3"), 1 in lb. PURE but for the member's units.
 */
export function targetKgText(kg: number): string {
  const u = displayUnits();
  return `${trimNum(kgToShown(kg, u), u === 'imperial' ? 1 : 2)} ${weightUnitOf(u)}`;
}

export function targetLine(t: LineInput, fmtKg: (kg: number) => string = targetKgText): string {
  const range = t.targetRepsMin === t.targetRepsMax ? `${t.targetRepsMin}` : `${t.targetRepsMin}–${t.targetRepsMax}`;
  const lt = t.logType ?? 'weight_reps';
  if (t.free) return lt === 'time_distance' ? 'Time and distance' : lt === 'distance' ? 'Distance' : 'Time';
  const easySets = t.easy && t.targetSets ? ` · ${t.targetSets} ${t.targetSets === 1 ? 'set' : 'sets'}` : '';
  // R-698: a version tip with numbers names the numbers first, then the tip once.
  const tipNumbers = t.tipNumbers === true && t.version != null;
  if (lt === 'time') {
    if (t.action === 'start') return 'First time · find a time you can hold';
    const secs = !t.easy ? perSetLine(t.holdSecs) : null;
    const hold = secs ? `Hold ${secs} s` : `Hold ${fmtDurationWords(t.holdSec ?? 0)}`;
    if (t.easy) return `Easy week · ${hold}${easySets}`;
    if (t.version?.kind === 'harder') return tipNumbers ? `${hold} · or try a harder version` : `${hold} · try a harder version`;
    return hold;
  }
  if (t.action === 'start') {
    if (lt === 'assisted') return `First time · find the help you need for ${range} reps`;
    return t.bodyweightOnly ? `First time · bodyweight, ${range} reps` : `First time · find a weight for ${range} reps`;
  }
  if (lt === 'assisted' && t.version?.kind === 'harder' && !tipNumbers) return 'Try it without help';
  // R-660 review fix: a machine from another routine has no weight to print (its 0 kg is not one).
  if (t.pickWeight && lt === 'weight_reps') {
    const aims = perSetLine(t.setGoals);
    return aims ? `Pick a weight · ${aims}` : t.repGoal != null ? `Pick a weight · aim for ${t.repGoal}` : `Pick a weight × ${range}`;
  }
  const load = t.bodyweightOnly
    ? 'Bodyweight'
    : lt === 'assisted'
      ? t.targetWeightKg < 0
        ? `Assist ${fmtKg(Math.abs(t.targetWeightKg))}`
        : 'No help'
      : lt === 'weighted' || lt === 'reps'
        ? `+${fmtKg(t.targetWeightKg)}`
        : `${fmtKg(t.targetWeightKg)}${t.each ? ' each' : ''}`;
  if (t.easy) return `Easy week · ${load}${easySets}`;
  if (!tipNumbers && t.version?.kind === 'harder') return `${load} · try a harder version`;
  if (!tipNumbers && t.version?.kind === 'easier') return `${load} · try an easier version`;
  const side = t.perSide ? ' per side' : '';
  // Phase 4: this plan week's effort, for members who log RPE.
  const effort = t.effortRpe != null ? ` · RPE ${t.effortRpe}` : '';
  // R-698: "Bodyweight · 61, 41 · or try a harder version". On an assisted move no help IS the harder move, so
  // the line names no tip ("No help · aim for 8"; the Switch button stays in the opened box).
  const tip = tipNumbers && lt !== 'assisted' ? ` · or try ${t.version?.kind === 'easier' ? 'an easier' : 'a harder'} version` : '';
  const goals = perSetLine(t.setGoals);
  if (t.repGoal != null && goals) return `${load} · ${goals}${side}${effort}${tip}`;
  if (t.repGoal != null) return `${load} · aim for ${t.repGoal}${side}${effort}${tip}`;
  return `${load} × ${range}${effort}${tip}`;
}

/** "11, 9, 8" when the per-set goals differ; null when there is one goal for every set. */
function perSetLine(goals: readonly number[] | null | undefined): string | null {
  if (!goals || goals.length < 2 || goals.every((g) => g === goals[0])) return null;
  return goals.join(', ');
}

/** What a Target fills into a set row: the TYPED values (help as a positive number). */
export interface TargetFill {
  weightKg: number;
  /** The rep goal (every set's, unless `setReps` says otherwise). */
  reps: number;
  durationSec?: number;
  /**
   * Oct 2026: each working set's rep goal, in working-set order (`ProgressionTarget.setGoals`) —
   * only when they differ. `fillForSet` gives a row the goal of its working-set number.
   */
  setReps?: number[];
  /**
   * 16 Oct 2026 audit (C3-4 / C3-5): last time's MAIN weight (kg). A row whose last-time set was
   * 10% or more away from it (a heavy top set, a lighter back-off) hints that set, not the Target.
   */
  fromKg?: number;
  /** R-143: where a lighter last-time set that reached the top of the range moves (`liftUpOf`). */
  liftUp?: LiftUp;
  /**
   * R-660 (D): a machine from another routine plans the reps only. Its `weightKg` 0 is not a weight:
   * the row's weight comes from what was typed or its own PREVIOUS, else a tick asks for it.
   */
  pickWeight?: true;
  /**
   * F74: the effort planned (this plan week's RPE, else none = the app's default), the top of the rep
   * range, and one weight step up / down from the Target weight. Absent when not known. R-512 (14 Nov
   * 2026): the "felt easy / very hard" suggestion that read it is gone; goalAtWeight still reads repMax.
   */
  nudge?: { effortRpe?: number; repMax?: number; stepUpKg?: number; stepDownKg?: number | null };
  /**
   * R-576: this move has a box (kilos or reps to beat, `beatMode`): after a tick, the open rows add up to 2 reps
   * each so they still reach today's target (R-304), and the rows show those reps (`fillForSet`).
   */
  beat?: 'kg' | 'reps';
  /**
   * R-673 (7a): back after a long break (R1 / R1b, `breakWeeks`). A row that was HEAVIER than the main weight
   * last time (a heavy last set) is no longer hinted as it was: it starts at the comeback weight and goal too.
   */
  comeback?: true;
  /** R-698 (S2): each working set's hold goal (`ProgressionTarget.holdSecs`), in working-set order. */
  setSecs?: number[];
  /**
   * R-698 (H3 = a, owner 5 Dec 2026): a pyramid (every set a different weight last time). Only the row of last
   * time's heaviest set (`fromKg`) hints the Target (`weightKg` x `reps`); every lighter row hints its own set
   * from last time.
   */
  topSet?: true;
}

/** An easy week stops with this many reps left (easyWeek.ts: "stop with 3 or more reps left"). */
export const EASY_REPS_LEFT = 3;

/**
 * What the set rows hint (and a tick fills): the Target weight and its rep goal (or the hold
 * time). null — keep last time's hints — on a first time (there is no Target weight to fill),
 * after a pyramid (the Target is for the top set, not every row), and when a different
 * version is suggested (the member decides).
 */
export function targetFill(
  t: Pick<ProgressionTarget, 'targetWeightKg' | 'repGoal' | 'action' | 'topSetOnly'> &
    Partial<
      Pick<
        ProgressionTarget,
        | 'logType' | 'holdSec' | 'version' | 'free' | 'easy' | 'last' | 'setGoals' | 'change' | 'targetRepsMin' | 'targetRepsMax' | 'sameWeightKg'
        | 'effortRpe' | 'stepUpKg' | 'stepDownKg' | 'targetSets' | 'bodyweightOnly' | 'countingChanged'
        | 'easyReps' | 'breakWeeks' | 'otherRoutine' | 'pickWeight' | 'tipNumbers' | 'holdSecs'
      >
    >,
): TargetFill | null {
  // R-698 (F227): a version tip that carries numbers fills the rows like any Target (the tip stays beside it).
  if (t.action === 'start' || (t.version && !t.tipNumbers) || t.free) return null;
  // R-660 (D): a machine from another routine plans the reps only; the member picks the weight.
  // Review fix (G5): the fill says so (`pickWeight`), so a blank weight never ticks as 0 kg.
  if (t.pickWeight) return t.repGoal != null ? { weightKg: 0, reps: t.repGoal, pickWeight: true, ...(perSetLine(t.setGoals) != null ? { setReps: [...(t.setGoals as readonly number[])] } : {}) } : null;
  if (t.logType === 'time') {
    if (t.holdSec == null || !(t.holdSec > 0)) return null;
    const secs = !t.easy && t.holdSecs && t.holdSecs.length > 0 ? [...t.holdSecs] : null;
    return secs ? { weightKg: 0, reps: 0, durationSec: t.holdSec, setSecs: secs } : { weightKg: 0, reps: 0, durationSec: t.holdSec };
  }
  if (t.topSetOnly) {
    // R-698 (H3 = a): the heaviest set's row gets the goal the line names; lighter rows keep their own last time.
    if (t.easy || t.repGoal == null || (t.logType ?? 'weight_reps') !== 'weight_reps' || !t.last || !(t.last.weightKg > 0) || !(t.targetWeightKg > 0)) return null;
    return { weightKg: t.targetWeightKg, reps: t.repGoal, fromKg: t.last.weightKg, topSet: true };
  }
  const weightKg = t.logType === 'assisted' ? Math.abs(t.targetWeightKg) : t.targetWeightKg;
  // LW-22 / TG-09: an easy week's rows hint the easy Target — its weight, and last time's
  // reps less 3 ("stop with 3 or more reps left"), never last normal week's near-failure set.
  if (t.easy && t.repGoal == null) {
    // R-660 (H): each set its own easy hint (`toEasyTarget`), never set 1's copied to every row.
    if (t.easyReps && t.easyReps.length > 0) return { weightKg, reps: t.easyReps[0], setReps: [...t.easyReps] };
    const top = t.last?.topReps ?? 0;
    return top > 0 ? { weightKg, reps: Math.max(1, top - EASY_REPS_LEFT) } : null;
  }
  if (t.repGoal == null) return null;
  const perSet = !t.easy && perSetLine(t.setGoals) != null ? [...(t.setGoals as readonly number[])] : null;
  const out: TargetFill = perSet ? { weightKg, reps: t.repGoal, setReps: perSet } : { weightKg, reps: t.repGoal };
  // R-576: the rows of a move with a box top themselves up to reach today's target (illForSet).
  const beat = beatMode({ ...t, targetSets: t.targetSets ?? 0 });
  if (beat) out.beat = beat;
  if (!t.easy && (t.logType ?? 'weight_reps') === 'weight_reps' && t.last && t.last.weightKg > 0) {
    out.fromKg = t.last.weightKg;
    const up = liftUpOf({ ...t, last: t.last });
    if (up) out.liftUp = up;
    if (t.breakWeeks != null) out.comeback = true;
  }
  return out;
}

/**
 * F74: `targetFill` plus what the live "felt easy / very hard" suggestion needs (`nudge`) — the
 * fill every set row of the live workout uses. Never in an easy week (no rep number to chase
 * there). PURE.
 */
export function rowTargetFill(t: Parameters<typeof targetFill>[0]): TargetFill | null {
  const out = targetFill(t);
  if (!out || t.easy || out.durationSec != null) return out;
  const nudge: NonNullable<TargetFill['nudge']> = {};
  if (t.effortRpe != null) nudge.effortRpe = t.effortRpe;
  if (t.targetRepsMax != null && t.targetRepsMax > 0) nudge.repMax = t.targetRepsMax;
  if (t.stepUpKg != null && t.stepUpKg > t.targetWeightKg) nudge.stepUpKg = t.stepUpKg;
  if (t.stepDownKg !== undefined) nudge.stepDownKg = t.stepDownKg;
  return Object.keys(nudge).length > 0 ? { ...out, nudge } : out;
}

/** A word only when the weight changes. null = say nothing (the first-time line already says "First time"). */
export function targetBadge(t: { change?: 'up' | 'down' | null }): 'Up' | 'Lighter' | null {
  if (t.change === 'up') return 'Up';
  if (t.change === 'down') return 'Lighter';
  return null;
}

// ---------------------------------------------------------------- helpers (exported for tests)

/**
 * Counted sets (normal + failure, reps > 0, a real weight); main weight = the weight with
 * the most sets, ties → heaviest. Weights compare at 3 decimals (lb-converted kg like
 * 61.2244898 would otherwise never match their own rounded key).
 */
export function summarise(s: ProgSession): Summary | null {
  const counted = s.sets.filter(
    (x) => (x.setType === 'normal' || x.setType === 'failure') && x.reps > 0 && Number.isFinite(x.weightKg) && Number.isFinite(x.reps),
  );
  if (counted.length === 0) return null;
  const tally = new Map<number, number>();
  for (const x of counted) {
    const k = round3(x.weightKg);
    tally.set(k, (tally.get(k) ?? 0) + 1);
  }
  let mainWeight = -Infinity;
  let best = 0;
  for (const [kg, n] of tally) {
    if (n > best || (n === best && kg > mainWeight)) {
      best = n;
      mainWeight = kg;
    }
  }
  const mainSets = counted.filter((x) => sameWeight(round3(x.weightKg), mainWeight));
  if (mainSets.length === 0) return null;
  const mainPlaces = counted.flatMap((x, i) => (sameWeight(round3(x.weightKg), mainWeight) ? [i + 1] : []));
  const offMain = mainWeight > 0 ? counted.filter((x) => Math.abs(x.weightKg - mainWeight) >= mainWeight * OFF_MAIN_SHARE - 1e-9).length : 0;
  return { dateISO: s.dateISO, mainWeight, mainSets, ramp: best === 1 && counted.length > 1, offMain, mainPlaces, countedN: counted.length };
}

/** C3-4: a set this far from the main weight is a top set or a back-off, not a main set. */
export const OFF_MAIN_SHARE = 0.1;

/**
 * R-143 (owner, 27-28 Oct 2026): where a LIGHTER set last time moves to next time. A set 10% or
 * more under last time's main weight is kept as it was (C3-4, a back-off) — unless it reached the
 * top of the rep range: then it moves up to the main weight, its reps back to the bottom of the
 * range, as the move-up rule (R2) does for the main sets. Only a lighter set that did not reach the
 * top (a true back-off) stays as last time; a heavy top set is never moved.
 */
export interface LiftUp {
  /** Reps at or above this on a lighter set = it reached the top of the range. */
  topReps: number;
  /** The weight it moves to: last time's main weight (never above today's Target weight). */
  weightKg: number;
  /** Its rep goal there: the bottom of the range. */
  reps: number;
}

/** The move-up for this Target's lighter sets, or null when none applies. PURE. */
export function liftUpOf(
  t: Pick<ProgressionTarget, 'targetWeightKg' | 'last'> &
    Partial<Pick<ProgressionTarget, 'targetRepsMin' | 'targetRepsMax' | 'sameWeightKg' | 'logType'>>,
): LiftUp | null {
  if ((t.logType ?? 'weight_reps') !== 'weight_reps') return null;
  if (!t.last || !(t.last.weightKg > 0) || !(t.targetWeightKg > 0)) return null;
  if (t.targetRepsMin == null || t.targetRepsMax == null || !(t.targetRepsMax > 0)) return null;
  const weightKg = Math.min(t.targetWeightKg, t.sameWeightKg ?? t.last.weightKg);
  return { topReps: t.targetRepsMax, weightKg, reps: Math.max(1, Math.min(t.targetRepsMin, t.targetRepsMax)) };
}

/** R-143: this last-time set was lighter than the main weight `mainKg` AND reached the top: it moves up. PURE. */
export function liftsUp(set: { weightKg: number; reps: number }, mainKg: number, up: LiftUp | null): up is LiftUp {
  if (!up || !(mainKg > 0) || !(set.weightKg > 0)) return false;
  const lighter = mainKg - set.weightKg >= mainKg * OFF_MAIN_SHARE - 1e-9;
  // Far ABOVE the range (C3-9's "range moved" spread: 80 x 10 after 100 x 5 in 4-6) is a planned
  // high-rep back-off with its own aim: it stays as last time (16 Oct audit C3-4).
  return lighter && set.weightKg < up.weightKg - 1e-9 && set.reps >= up.topReps && set.reps <= up.topReps + RANGE_MOVED_REPS;
}

// ---------------------------------------------------------------- R-576: today's sets against last time's

/** What a Target needs to lay out today's working sets (`planPlaces`). */
export type PlaceTarget = Pick<ProgressionTarget, 'targetSets' | 'targetWeightKg' | 'setGoals' | 'repGoal'> &
  Partial<Pick<ProgressionTarget, 'last' | 'targetRepsMin' | 'targetRepsMax' | 'sameWeightKg' | 'logType' | 'bodyweightOnly' | 'breakWeeks'>>;

/**
 * One working set of today, as its row hints it before anything is typed (`fillForSet`): a set goal at
 * the Target weight ('goal', `goal` = its place in `setGoals`), last time's heavy top set or lighter
 * back-off as it was (C3-4, 'asLast'), or a lighter set that reached the top moved up (R-143, 'liftUp').
 */
export interface PlanPlace {
  weightKg: number;
  reps: number;
  kind: 'goal' | 'asLast' | 'liftUp';
  goal?: number;
}

/**
 * R-576: the box counts reps (a move with no kilos: "Reps only", or a bodyweight move logged at 0 kg),
 * kilos, or nothing at all (a first time, an easy week, a pyramid, "try the other version", a hold, help on
 * an assisted machine, added weight on a bodyweight move, or last time logged in another Counting). PURE.
 */
export function beatMode(
  t: Pick<ProgressionTarget, 'action' | 'targetWeightKg' | 'targetSets' | 'repGoal' | 'topSetOnly'> &
    Partial<Pick<ProgressionTarget, 'logType' | 'bodyweightOnly' | 'free' | 'easy' | 'version' | 'countingChanged' | 'breakWeeks' | 'otherRoutine' | 'tipNumbers'>>,
): 'kg' | 'reps' | null {
  // R-698: a version tip with numbers keeps its box ("102 reps to beat"); a bare tip has none.
  if (t.action === 'start' || t.free || t.easy || t.topSetOnly || (t.version && !t.tipNumbers) || t.countingChanged) return null;
  // R-660 (J, D): no box on a comeback after 6+ weeks (the plan is lighter on purpose), nor for a lift planned
  // from another routine (its first time in this routine; R-727 B3: no box yet, written down).
  if (t.breakWeeks != null || t.otherRoutine) return null;
  if (t.repGoal == null || !(t.targetSets > 0)) return null;
  const lt = t.logType ?? 'weight_reps';
  if (lt === 'reps' || (lt === 'weight_reps' && t.bodyweightOnly)) return 'reps';
  return lt === 'weight_reps' && t.targetWeightKg > 0 ? 'kg' : null;
}

/** The weight most of these sets used (ties: the heavier), as `summarise` picks the main weight. PURE. */
function mainWeightOf(sets: readonly { weightKg: number }[]): number | null {
  const tally = new Map<number, number>();
  for (const s of sets) tally.set(round3(s.weightKg), (tally.get(round3(s.weightKg)) ?? 0) + 1);
  let best: number | null = null;
  let n = 0;
  for (const [kg, c] of tally) {
    if (c > n || (c === n && best != null && kg > best)) {
      best = kg;
      n = c;
    }
  }
  return best;
}

/**
 * Today's working sets in last time's order (`last`: last time's working sets, warm-ups and drops out), as
 * the set rows hint them: a place that was a heavy top set or a lighter back-off stays one (C3-4), a lighter
 * set that reached the top moves up to the main weight with the bottom of the range (R-143), and the other
 * places take the Target weight and the next set goal. `reps`: a move with no kilos (every place a goal,
 * counted in reps). PURE.
 */
export function planPlaces(t: PlaceTarget, last: readonly { weightKg: number; reps: number }[], reps = false): PlanPlace[] {
  const goalAt = (g: number): number => t.setGoals[g] ?? t.repGoal ?? 0;
  if (reps) return Array.from({ length: t.targetSets }, (_, i) => ({ weightKg: 1, reps: goalAt(i), kind: 'goal' as const, goal: i }));
  const main = mainWeightOf(last);
  // R-673 (7a): after a long break a heavier last set starts at the comeback weight and goal too (rows: `TargetFill.comeback`).
  const off =
    main != null && main > 0
      ? last.filter((s) => Math.abs(s.weightKg - main) >= main * OFF_MAIN_SHARE - 1e-9 && !(t.breakWeeks != null && s.weightKg > main))
      : [];
  const up = main != null && t.last ? liftUpOf({ ...t, last: t.last }) : null;
  const out: PlanPlace[] = [];
  let goal = 0;
  for (let i = 0; i < t.targetSets; i++) {
    const was = last[i];
    if (was && off.includes(was) && main != null && liftsUp(was, main, up)) out.push({ weightKg: up.weightKg, reps: up.reps, kind: 'liftUp' });
    else if (was && off.includes(was)) out.push({ weightKg: was.weightKg, reps: was.reps, kind: 'asLast' });
    else {
      out.push({ weightKg: t.targetWeightKg, reps: goalAt(goal), kind: 'goal', goal });
      goal += 1;
    }
  }
  return out;
}

/** One set as the box counts it: kilos lifted, or (a move with no kilos) reps. PURE. */
export const setValue = (s: { weightKg: number; reps: number }, reps: boolean): number => (reps ? s.reps : s.weightKg * s.reps);

/**
 * R-576 rule 3 (owner, 15 Nov 2026: "the total target always beats last time's total"): when today's sets
 * (`planPlaces`) do not add up to more than last time's working sets, add 1 rep at a time to the set goals,
 * first sets first, at most MAX_EXTRA_REPS a set, until they do (by at least one whole kilo or rep, so the two
 * numbers never read the same). Returns the goals and the reps added to each, or null when nothing was
 * needed (or the move gets no box, `beatMode`). A set that still cannot beat it is left at +2: the card
 * then says why. A break of 6+ weeks never comes here (rules R1 / R1b). PURE.
 */
export function beatGoals(
  t: PlaceTarget,
  lastSets: readonly { weightKg: number; reps: number }[],
  /** Goal places (0-based) never topped up: a set after a long rest (F73) is not raised. */
  skip?: readonly number[],
): { goals: number[]; extra: number[] } | null {
  const mode = beatMode({ action: 'hold', topSetOnly: false, ...t });
  if (!mode) return null;
  const reps = mode === 'reps';
  const last = lastSets.filter((s) => s.reps > 0 && (reps || s.weightKg > 0));
  if (last.length === 0 || t.setGoals.length === 0) return null;
  const need = last.reduce((a, s) => a + setValue(s, reps), 0) + 1;
  const places = planPlaces(t, last, reps);
  const goals = [...t.setGoals];
  let total = places.reduce((a, p) => a + setValue(p, reps), 0);
  if (total >= need - 1e-9) return null;
  const extra = goals.map(() => 0);
  for (let e = 1; e <= MAX_EXTRA_REPS && total < need - 1e-9; e++) {
    for (const p of places) {
      if (total >= need - 1e-9) break;
      if (p.kind !== 'goal' || p.goal == null || p.goal >= goals.length || extra[p.goal] >= e || skip?.includes(p.goal)) continue;
      extra[p.goal] += 1;
      goals[p.goal] += 1;
      total += reps ? 1 : p.weightKg;
    }
  }
  return extra.some((x) => x > 0) ? { goals, extra } : null;
}

/**
 * The most common weight INCREASE between one workout and the next (in date order) — the
 * jump the member actually makes at their gym. Drops (deloads, comebacks) are ignored, and
 * a jump seen only once is ignored as a typo. Ties → the smaller jump. Falls back to the
 * catalogue increment (2.5 kg when unset; its nearest pound step under "lb, miles"). `signed` (assisted moves): help is stored as a
 * negative weight, so taking help away is an increase too and non-positive weights count.
 */
export function learnStep(sessions: Summary[], exercise: Pick<Exercise, 'incrementKg'>, signed = false): number {
  // Under "lb, miles" the catalogue's kg step becomes the nearest pound step (2.5 kg → 5 lb).
  const fallback = stepFor(exercise.incrementKg > 0 ? exercise.incrementKg : 2.5);
  const gap = learnedGap(sessions, signed);
  return gap > 0 ? gap : fallback;
}

/** C3-2: a rise between two workouts counts toward the learned jump only up to the larger of these. */
const MAX_LEARNED_SHARE = 0.15;
const MAX_LEARNED_FLAT_KG = 5;

/** The learned jump of `learnStep`, or 0 when none was seen twice. */
function learnedGap(sessions: Summary[], signed: boolean): number {
  const byDate = [...sessions].filter((s) => signed || s.mainWeight > 0).sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  const gaps = new Map<number, number>();
  for (let i = 1; i < byDate.length; i++) {
    const g = round3(byDate[i].mainWeight - byDate[i - 1].mainWeight);
    // 16 Oct 2026 audit (C3-2): a rise of more than 15% (and over 5 kg) is a light day followed by
    // a heavy one, or a comeback — never his jump. Counted, alternating 80 / 100 kg days taught a
    // 20 kg "step" and Standard asked for 125 kg after 105.
    const low = Math.min(Math.abs(byDate[i].mainWeight), Math.abs(byDate[i - 1].mainWeight));
    if (g > 0 && g <= Math.max(MAX_LEARNED_FLAT_KG, low * MAX_LEARNED_SHARE) + 1e-9) gaps.set(g, (gaps.get(g) ?? 0) + 1);
  }
  let bestGap = 0;
  let bestN = 1; // must be seen at least twice
  for (const [g, n] of gaps) {
    if (n > bestN || (n === bestN && bestGap > 0 && g < bestGap)) {
      bestN = n;
      bestGap = g;
    }
  }
  return bestGap;
}

/** Rep cap before "ready for a harder version" on an unloaded bodyweight move. */
export function bodyweightCap(name: string): number {
  const n = name.toLowerCase();
  if (/pull|chin|dip|row/.test(n)) return 15;
  if (/push/.test(n)) return 25;
  return 20;
}

function median(xs: readonly number[]): number {
  const v = [...xs].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 === 1 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
}

function daysBetween(fromISO: string, toISO: string): number {
  const ms = Date.parse(`${toISO}T00:00:00Z`) - Date.parse(`${fromISO}T00:00:00Z`);
  return Number.isFinite(ms) ? Math.round(ms / 86_400_000) : 0;
}

function sameWeight(a: number, b: number): boolean {
  return Math.abs(a - b) < 1e-6;
}

/**
 * R-660 (L): two weights within 2 % are the same weight for the rules (a ticked 220 lb hint is 99.79 kg after
 * 100 kg). Smaller than the smallest step (2.5 %), so a real step is never "the same". PURE.
 */
function nearSame(a: number, b: number): boolean {
  return Math.abs(a - b) <= 0.02 * Math.max(Math.abs(a), Math.abs(b)) + 1e-9;
}

/** R-660 (K): a past weight as the PREVIOUS column shows it (90 kg in lb: "198.4 lb"). PURE. */
function prevKgText(kg: number): string {
  return `${trimNum(kgToShown(kg), 1)} ${weightUnitOf(displayUnits())}`;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}
