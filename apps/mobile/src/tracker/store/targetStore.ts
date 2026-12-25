/**
 * The live workout's Targets, one per card (audit TG-04 / TG-06 / TG-11). Not persisted:
 * Targets are derived from the member's history and recomputed when anything they depend on
 * changes — the cards (added, removed, swapped, Counting changed), the easy week, RPE logging,
 * the unit on screen and the "Previous values" setting (which workouts the history comes from),
 * and (Oct 2026) the "Weight jumps" and "Rep range" settings and the gym's plates.
 *
 * TG-11: starting a routine fills this store TOGETHER with the cards (`preloadTargets` runs
 * beside the draft build, `seedTargets` stores the result before the workout opens), so the
 * first frame already shows the Target and its hints — a fast tick can no longer log last
 * time's numbers while the Target is still on its way.
 */
import { create } from 'zustand';

import { displayUnits, type UnitSystem } from '@/lib/units';
import type { LoadMode } from '@/tracker/engine/logTypes';
import { applyStepBack, withoutStepBack, type ProgressionTarget, type StuckChoice, type WeightJump } from '@/tracker/engine/progression';
import { todayISO } from '@/lib/date';
import type { RepRangeChoice } from '@/tracker/engine/repRanges';
import { DEFAULT_MACHINE_STEP, isMachineStep, type MachineStep } from '@/tracker/engine/weightLadder';
import { canUseNow, useMemberPlan } from '@/plan/memberPlanStore';
import { getTargetsForCards, getTargetsForLooseCards, type TargetCard } from '@/tracker/services/coachTargets';
import { gymKey, gymPlatesFor, type GymPlates } from '@/tracker/services/plateMath';
import { usePlateSetup } from '@/tracker/store/plateSetupStore';
import { useTrackerPrefs, type PreviousFrom } from '@/tracker/store/trackerPrefsStore';

/** What a card tells the Target (a slice of the draft exercise). */
export interface CardForTarget {
  key: string;
  exerciseId: string;
  /** LW-09 / TG-06: the routine exercise a swapped card replaced (its row gives the Target). */
  swappedFrom?: { exerciseId: string; card?: number } | null;
  loadMode?: LoadMode;
  /** #10: the card's own number among the cards of its exercise. */
  card?: number;
  /** #2: the card this one continues after a swap mid-exercise (it shares that routine row). */
  splitFrom?: string;
  /** R-698 (H2): the card's rows; its working ones (no warm-ups, no drops) are the sets a loose Target plans. */
  sets?: readonly { isWarmup: boolean; setType?: string }[];
  /** F350: PREVIOUS on the card, and whether it is another workout's (`prevElsewhere`): the Target follows it. */
  previousSets?: readonly unknown[];
  prevElsewhere?: true;
}

/** R-698 (H2): a card's working rows (warm-ups and drops not counted), at least 1. */
function workingRows(e: CardForTarget): number {
  const n = (e.sets ?? []).filter((x) => !x.isWarmup && x.setType !== 'drop').length;
  return Math.max(1, n);
}

export interface TargetQuery {
  planDayId: string | null;
  cards: (TargetCard & { sets?: number })[];
  /**
   * R-698 (H2 = a): the routine whose workouts this workout's PREVIOUS column reads (its routine day, else the
   * routine it counts as; null = every workout). Cards with no routine row read their Target from there.
   */
  historyRoutineId?: string | null;
  /** R-698 (H2 = a): cards with no routine row get a Target too; false while correcting a saved or past workout. */
  loose?: boolean;
  easy: boolean;
  effort: boolean;
  units: UnitSystem;
  /** Settings → Workouts → Previous values (absent = any workout). */
  previousFrom?: PreviousFrom;
  /** Settings → Workouts → Weight jumps. */
  jump: WeightJump;
  /** Settings → Workouts → Rep range. */
  repRange: RepRangeChoice;
  /**
   * The gym's bar and plates (kg) when the member set up Plates and bars; null = the default setup
   * (his own steps, as before) or no plate on (review fix).
   */
  gym: GymPlates | null;
  /** F194: Settings -> Plates and bars -> "Machine and cable steps" (absent = learn from my weights). */
  machineStep?: MachineStep;
  /** R-308: "When I'm stuck at a weight" (absent = ask). */
  stuck?: StuckChoice;
}

/** The gym's bar and plates for a unit, from the saved Plates and bars (null = not set up). Never throws. */
export function gymPlatesNow(units: UnitSystem): GymPlates | null {
  try {
    const st = usePlateSetup.getState();
    return gymPlatesFor(units === 'imperial' ? st.imperial : st.metric, units);
  } catch (e) {
    console.warn('[ForgeErr] targets: the plates and bars setup could not be read', e);
    return null;
  }
}

export function targetQuery(
  planDayId: string | null,
  exercises: readonly CardForTarget[],
  opts: {
    easy: boolean;
    effort: boolean;
    units?: UnitSystem;
    previousFrom?: PreviousFrom;
    jump?: WeightJump;
    repRange?: RepRangeChoice;
    gym?: GymPlates | null;
    machineStep?: MachineStep;
    /** R-698 (H2): see `TargetQuery.historyRoutineId` (absent = the routine day). */
    historyRoutineId?: string | null;
    /** R-698 (H2): see `TargetQuery.loose` (absent = false). */
    loose?: boolean;
  },
): TargetQuery {
  const units = opts.units ?? displayUnits();
  const prefs = useTrackerPrefs.getState();
  return {
    planDayId,
    cards: exercises.map((e) => ({
      key: e.key,
      exerciseId: e.exerciseId,
      ...(e.swappedFrom ? { planExerciseId: e.swappedFrom.exerciseId } : {}),
      ...(e.swappedFrom?.card != null ? { planCard: e.swappedFrom.card } : {}),
      ...(e.loadMode ? { loadMode: e.loadMode } : {}),
      ...(e.card != null ? { card: e.card } : {}),
      ...(e.splitFrom ? { splitFrom: e.splitFrom } : {}),
      ...(opts.loose ? { sets: workingRows(e) } : {}),
      ...(e.prevElsewhere !== true && (e.previousSets?.length ?? 0) > 0 ? { own: true as const } : {}),
    })),
    historyRoutineId: opts.historyRoutineId !== undefined ? opts.historyRoutineId : planDayId,
    loose: opts.loose === true,
    easy: opts.easy,
    effort: opts.effort,
    units,
    previousFrom: opts.previousFrom ?? prefs.previousFrom,
    jump: opts.jump ?? prefs.weightJump,
    repRange: opts.repRange ?? prefs.repRange,
    gym: opts.gym !== undefined ? opts.gym : gymPlatesNow(units),
    stuck: prefs.stuckChoice,
    machineStep: isMachineStep(opts.machineStep) ? opts.machineStep : isMachineStep(prefs.machineStep) ? prefs.machineStep : DEFAULT_MACHINE_STEP,
  };
}

/** Everything a Target depends on, as one string: equal strings = the same Targets. */
export function querySignature(q: TargetQuery): string {
  const cards = q.cards
    .map((c) => `${c.key}:${c.exerciseId}:${c.planExerciseId ?? ''}:${c.loadMode ?? ''}:${c.card ?? ''}:${c.planCard ?? ''}:${c.splitFrom ?? ''}:${c.sets ?? ''}${c.own ? ':own' : ''}`)
    .join(',');
  return `${q.planDayId ?? ''}|${q.historyRoutineId ?? ''}|${q.loose ? 'L' : ''}|${q.easy ? 1 : 0}|${q.effort ? 1 : 0}|${q.units}|${q.previousFrom ?? 'any'}|${q.jump}|${q.repRange}|${gymKey(q.gym)}|${q.stuck ?? 'ask'}|${q.machineStep ?? DEFAULT_MACHINE_STEP}|${cards}`;
}

/**
 * R-633 (FN-L5-phone-tracker-data-01): the signature with the plan's answer in it, so the suggested weights are
 * read again when MettleUp Plus opens or closes in the middle of a workout.
 */
export function targetSignature(q: TargetQuery, plus: boolean): string {
  return `${querySignature(q)}|${plus ? 'plus' : 'free'}`;
}

interface TargetState {
  /** The query the current `targets` answer; null = none loaded yet. */
  sig: string | null;
  /** R-633: whether those targets were read with suggested weights open (Plus, and the switch on: `suggestionsOn`); null = none loaded yet. */
  plus: boolean | null;
  /** card key → Target. */
  targets: Map<string, ProgressionTarget>;
}

export const useTargets = create<TargetState>()(() => ({ sig: null, plus: null, targets: new Map() }));

/** R-1154 (S2): suggested weight and reps show: the member's plan has them, and the switch in Settings is on. */
export function suggestionsOn(): boolean {
  return canUseNow('weightSuggestions') && useTrackerPrefs.getState().suggestNext !== false;
}

/** Whether the kept targets already answer `q` with this plan answer. */
function answered(q: TargetQuery, plus: boolean): boolean {
  const st = useTargets.getState();
  return st.sig === querySignature(q) && st.plus === plus;
}

let inflight: string | null = null;
/** R-1287: the reading that `inflight` names, so whoever asks the same again can wait for it. */
let running: Promise<void> | null = null;
/** The live workout's last query, read again when the plan opens or closes (R-633). */
let lastQuery: TargetQuery | null = null;

/** R-1287: the store holds the answer to `q`, as the plan and the settings are now. */
export function targetsReady(q: TargetQuery): boolean {
  return answered(q, suggestionsOn());
}

/**
 * R-1287: `q` had no answer for too long: the running read is dropped and an empty answer stands, as after a failed
 * read. A later answer changes nothing, so no number changes under the member's finger; the next change of a card asks again.
 */
export function giveUpTargets(q: TargetQuery): void {
  inflight = null;
  running = null;
  lastQuery = q;
  useTargets.setState({ sig: querySignature(q), plus: suggestionsOn(), targets: new Map() });
}

/**
 * Compute the Targets for `q` unless they are already there; a reading of the same `q` that is on its way is
 * waited for. Never throws.
 */
export function loadTargets(q: TargetQuery): Promise<void> {
  const plus = suggestionsOn();
  const sig = targetSignature(q, plus);
  lastQuery = q;
  if (answered(q, plus)) {
    // R-1154: the kept answer is right again (the switch on and off at once): a reading still on its way is an old one.
    inflight = null;
    return Promise.resolve();
  }
  if (inflight === sig && running) return running;
  inflight = sig;
  running = readTargets(q, plus, sig);
  return running;
}

async function readTargets(q: TargetQuery, plus: boolean, sig: string): Promise<void> {
  let map: Map<string, ProgressionTarget>;
  const prefs = {
    previousFrom: q.previousFrom ?? ('any' as const),
    jump: q.jump,
    repRange: q.repRange,
    gym: q.gym,
    ...(q.stuck ? { stuck: q.stuck } : {}),
    ...(q.machineStep ? { machineStep: q.machineStep } : {}),
  };
  try {
    // F56 (R-461): suggested weight and reps are part of MettleUp Plus; on the free part a workout has none
    // (each set still shows last time's numbers).
    map = q.planDayId && plus ? await getTargetsForCards(q.planDayId, q.cards, { easy: q.easy, effort: q.effort, ...prefs }) : new Map();
  } catch (e) {
    console.warn('[ForgeErr] targets: the routine Targets could not be worked out', e);
    map = new Map();
  }
  // R-698 (H2 = a): cards with no routine row (an empty workout, a move added on the spot) get theirs, in their
  // own try so a failure here never empties the routine cards' Targets.
  if (q.loose && plus) {
    const loose = q.cards.filter((c) => !map.has(c.key)).map((c) => ({ ...c, sets: c.sets ?? 1 }));
    if (loose.length > 0) {
      try {
        const more = await getTargetsForLooseCards(q.historyRoutineId ?? null, loose, { easy: q.easy, ...prefs });
        if (more.size > 0) map = new Map([...map, ...more]);
      } catch (e) {
        console.warn('[ForgeErr] targets: the Targets for cards with no routine row could not be worked out', e);
      }
    }
  }
  // A newer query started meanwhile: its answer wins.
  if (inflight !== sig) return;
  inflight = null;
  useTargets.setState({ sig: querySignature(q), plus, targets: map });
}

/**
 * TG-11: the Targets of a routine being started, computed BESIDE the draft build. Cards have no
 * keys yet, so they are keyed by their row index; `seedTargets` maps them onto the new cards.
 * Never throws (no Targets is better than no workout).
 */
export async function preloadTargets(
  planDayId: string | null,
  exerciseIds: readonly string[],
  opts: { easy: boolean; effort: boolean; previousFrom?: PreviousFrom; jump?: WeightJump; repRange?: RepRangeChoice; gym?: GymPlates | null },
): Promise<Map<string, ProgressionTarget>> {
  if (!planDayId || !suggestionsOn()) return new Map();
  try {
    return await getTargetsForCards(
      planDayId,
      exerciseIds.map((exerciseId, i) => ({ key: String(i), exerciseId })),
      opts,
    );
  } catch (e) {
    console.warn('[ForgeErr] targets: the Targets of a routine being started could not be worked out', e);
    return new Map();
  }
}

/** Store preloaded Targets for the new cards (row i → card i) before the workout opens. */
export function seedTargets(q: TargetQuery, byIndex: Map<string, ProgressionTarget>): void {
  const targets = new Map<string, ProgressionTarget>();
  q.cards.forEach((c, i) => {
    const t = byIndex.get(String(i));
    if (t && t.exerciseId === c.exerciseId) targets.set(c.key, t);
  });
  inflight = null;
  lastQuery = q;
  useTargets.setState({ sig: querySignature(q), plus: suggestionsOn(), targets });
}

// R-633: the plan opened (a purchase came through) or closed (the free month ended) with a workout open: the
// suggested weights follow at once, not at the next card change.
function followSuggestions(): void {
  const q = lastQuery;
  if (!q) return;
  try {
    void loadTargets(q); // reads nothing when the kept answer is still right
  } catch (e) {
    console.warn('[ForgeErr] targets: the plan change could not be followed', e);
  }
}
useMemberPlan.subscribe(followSuggestions);
// R-1154 (S2): the same when the member turns "Suggest my next weight and reps" off or on.
useTrackerPrefs.subscribe((p, prev) => {
  if (p.suggestNext !== prev.suggestNext) followSuggestions();
});

/**
 * R-308 (owner, 3 Nov 2026): the member's answer to a step-back offer on a card. "Try" makes today's
 * Target the lighter one (the open rows hint its weight and goals; remembered for today, so a reload
 * keeps it); "Stay" hides the offer until 4 more stuck workouts. Never throws.
 */
export function answerStepBack(cardKey: string, exerciseId: string, kind: 'tried' | 'declined'): void {
  try {
    useTrackerPrefs.getState().setStepBack(exerciseId, kind, todayISO());
    const t = useTargets.getState().targets.get(cardKey);
    if (!t?.stepBack) return;
    const targets = new Map(useTargets.getState().targets);
    targets.set(cardKey, kind === 'tried' ? applyStepBack(t) : withoutStepBack(t));
    useTargets.setState({ targets });
  } catch (e) {
    console.warn('[ForgeErr] targets: the step-back answer could not be kept', e);
  }
}
