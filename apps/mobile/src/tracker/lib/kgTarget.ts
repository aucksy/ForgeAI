/**
 * The exercise card's target box: previous, today's target, what is done, and why a target is unusual. PURE.
 *
 * R-576 (owner, 15 Nov 2026; rewrite of OWNER-INBOX #9 and its fixes): three rules, nothing else.
 *   1. Previous = every working set of the previous workout, weight x reps, added up (warm-ups and drop sets
 *      out). A move with no kilos (push-ups, "Reps only") counts reps.
 *   2. Today's target = exactly what the set rows suggest, added up. The rows are the one source: the Target's
 *      set goals (engine/progression.ts) laid out as the rows hint them (`planPlaces`; in the live card the
 *      rows' own hints, activeWorkoutStore `beatRows`). The box and the rows never disagree.
 *   3. The target beats Previous. The engine adds 1 rep at a time to the set goals, first sets first, at
 *      most 2 a set (`beatGoals`), so the rows show those reps too. Only a break of 6 weeks or more may aim
 *      at the same or less. During the workout, a set that came up short makes the open rows add up to 2
 *      reps each to still reach the target (R-304, in the rows too).
 * Whenever a target is not the plain "one more rep" (a long break, a heavier or lighter weight, a set that is
 * not raised, extra reps, a target that is still not above Previous), the box says why in one line
 * (`whyLines`), the card's "i" stands out, and the rows concerned carry a small mark (owner, 15 Nov 2026:
 * "if there's an unusual calculation, there is a reason behind it, and we take them to the reason").
 *
 * Kept from before: R-60 (reps for moves with no kilos), R-454 (a set never aims under last time's same set at
 * the same weight: in the engine), R-498 (the green finished line, his "Previous set volume beaten!"), R-516
 * (the box's first line and bar), R-358 (another Counting: no box), C3-4 / R-143 (top sets, back-offs and
 * lighter sets that moved up, `planPlaces`), R-300 (never "add a set"), T76 (kg/lb noise). Dropped: R-351 /
 * R-366's "the number to pass is last time's when the plan is under it" (the plan is never under it now),
 * R-138's set-for-set compare (one Previous for every line), and the catch-up loop here (the rows carry it).
 */
import { beatMode, MAX_EXTRA_REPS, planPlaces, setValue, type ProgressionTarget } from '../engine/progression';
import { SHOWN_NOISE_KG } from '../engine/records';

export { MAX_EXTRA_REPS };

/** A weight off the 0.25 kg grid: typed in lb (132.3 lb = 60.0103 kg), or in kg from an lb weight. PURE. */
export function offKgGrid(kg: number): boolean {
  return Number.isFinite(kg) && Math.abs(kg * 4 - Math.round(kg * 4)) > 1e-6;
}

/**
 * T76 (owner's full test round, 5 Nov 2026): how far a total can be off only because weights were
 * typed as the other unit showed them (last time 60 kg x 10 x 3 = 1,800 kg; in lb today 132.3 lb as
 * shown = 1,800.3 kg read "Today's 3,968 lb beaten (3,969 lb done)", and 22.0 lb dumbbells for 10 kg
 * ones read "1 lb short"). Only sets off the kg grid add to it, so a kg member's lines never move. PURE.
 */
export function shownTotalNoise(sets: readonly KgSet[]): number {
  let n = 0;
  for (const s of sets) if (offKgGrid(s.weightKg) && Number.isFinite(s.reps) && s.reps > 0) n += SHOWN_NOISE_KG * s.reps;
  return n;
}

export interface KgSet {
  weightKg: number;
  reps: number;
}

export interface KgPlanSet extends KgSet {
  /** A heavy top set or a lighter back-off last time: planned as it was then (C3-4). */
  asLast: boolean;
  /** R-143: a lighter set that reached the top of the range, moved up to the main weight. */
  liftUp?: true;
}

/** Why a target is not the plain "one more rep" (R-576). `sets`: the set numbers it is about (1 = the first working set). */
export type Why =
  | { kind: 'break'; weeks: number; lighter: boolean }
  | { kind: 'stepBack'; text: string }
  | { kind: 'heavier'; lower?: true; earned?: { top: number; past: number[]; reached?: number[]; weightKg: number } }
  | { kind: 'liftUp'; sets: number[]; weightKg: number }
  | { kind: 'held'; sets: number[] }
  | { kind: 'again'; sets: number[]; goals: number[] }
  | { kind: 'extra'; sets: number[]; most: number }
  | { kind: 'notAbove'; todaySets: number; lastSets: number }
  | { kind: 'said'; text: string }
  | { kind: 'counting' }
  | { kind: 'catchUp'; sets: number[]; most: number }
  | { kind: 'cannotReach' };

export interface KgPlan {
  /** R-60: counted in reps (a move with no kilos; every set's weightKg is 1). Absent = kilos. */
  reps?: true;
  sets: KgPlanSet[];
  /** Today's target: the sets added up (rule 2). */
  total: number;
  /** Previous: every working set of the previous workout added up (rule 1); null with no previous workout. */
  last: number | null;
  /** (total − last) / last, or null. */
  pct: number | null;
  /** Today's sets minus the previous workout's (+1 = one more set); absent when the same number. */
  setDiff?: number;
  /** Why this target is unusual (empty or absent on a normal day). */
  why?: Why[];
  /**
   * R-660 (A, B): a planned-lower day. The target is under Previous on purpose: a heavier weight ('up': fewer
   * reps a set) or a step back ('down'). The line turns green at TODAY'S target, the finish line has no minus,
   * and the finished line says "Target reached!". Absent on every other day.
   */
  lower?: 'up' | 'down';
  /** R-1154 (W1): the weight changes in this workout, and to what: the head names it. Absent on every other day. */
  weightDay?: { dir: 'up' | 'down'; kg: number };
  /** R-1154 (S4): suggestions are off, so `total` IS the previous total: the words say "Previous" and "to match". */
  previousOnly?: true;
  /** R-1154 (T17): the previous workout had more sets, so `total` and `last` are its first N ("Previous 800 kg for 2 sets"). */
  lastFor?: number;
}

type TargetIn = Pick<ProgressionTarget, 'action' | 'targetWeightKg' | 'targetSets' | 'repGoal' | 'setGoals' | 'topSetOnly' | 'logType' | 'bodyweightOnly'> &
  Partial<
    Pick<
      ProgressionTarget,
      | 'easy' | 'free' | 'version' | 'last' | 'targetRepsMin' | 'targetRepsMax' | 'sameWeightKg' | 'countingChanged' | 'change'
      | 'breakWeeks' | 'dropNote' | 'extraReps' | 'heldGoals' | 'againGoals' | 'rule' | 'reason' | 'tipNumbers' | 'earned'
    >
  >;

/** The plan and its target; null when this exercise gets no box (`beatMode`). `lastSets`: the previous workout's working sets. PURE. */
export function kgPlan(t: TargetIn, lastSets: readonly KgSet[]): KgPlan | null {
  return beatMode(t) === 'kg' ? planOf(t, lastSets, false) : null;
}

/** R-60: the same in reps, for a move with no kilos (a "Reps only" exercise, or a bodyweight lift logged at 0 kg). PURE. */
export function repPlan(t: TargetIn, lastSets: readonly KgSet[]): KgPlan | null {
  return beatMode(t) === 'reps' ? planOf(t, lastSets, true) : null;
}

/** The kilos to beat, else (R-60) the reps to beat; null when the exercise gets neither (R-358: another Counting). PURE. */
export function beatPlan(t: TargetIn, lastSets: readonly KgSet[]): KgPlan | null {
  return kgPlan(t, lastSets) ?? repPlan(t, lastSets);
}

/**
 * R-673 (7c, owner yes 29 Nov 2026 ~20:56 IST): the opened box says the plan ONCE, on its "Suggested:" line,
 * and the heavier-weight line once. The engine's reason (italic under it) loses only the words the box
 * already says: the set goals list (": 15, 13, 11, 15" / " x 12, 10"), a sentence left as nothing but
 * "Move up to 22.5 kg.", and its "Heavier weight, ..." sentence when a heavier-weight line is already in
 * the box (`boxLines`). Every other sentence stays word for word (owner 20:44 IST: no reason line is
 * removed). The coach chat keeps the whole reason. PLAN_SAID_ONCE = false brings back the old italic. PURE.
 */
export const PLAN_SAID_ONCE = true;
export function reasonPlanOnce(reason: string, goals: readonly number[] | null | undefined, boxLines: readonly string[] = []): string {
  if (!PLAN_SAID_ONCE) return reason;
  const heavierInBox = boxLines.some((l) => l.startsWith('The weight is heavier'));
  let text = reason;
  if (goals && goals.length >= 2) {
    const list = goals.join(', ').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(`(?::| ×) ${list}(?=\\.)`, 'g'), '');
  }
  if (text === reason && !heavierInBox) return reason;
  return text
    .replace(/\.\s+(?=[A-Z])/g, '.\n')
    .split('\n')
    .filter((s) => !/^Move up to [^:]+\.$/.test(s.trim()) && !(heavierInBox && s.trim().startsWith('The weight is heavier')))
    .join(' ')
    .trim();
}

/**
 * R-1154 (S5): whether the previous numbers stand alone (the box with only Previous, the words of the page before a
 * workout): the switch "Suggest my next weight and reps" is off. For members with Plus: without it the switch cannot be
 * turned. The owner's question 1 changes this one line. PURE.
 */
export function previousBoxFor(hasPlus: boolean, suggestNext: boolean): boolean {
  return hasPlus && !suggestNext;
}

/**
 * R-1154 (S5): the same for one card of a live workout. A machine or a cable whose previous sets come from another
 * routine has no box: its rows ask for the weight, so a total of that other machine is nothing to match. PURE.
 */
export function previousBoxOnCard(hasPlus: boolean, suggestNext: boolean, card: { prevElsewhere?: boolean; equipment?: string | null }): boolean {
  const otherMachine = card.prevElsewhere === true && (card.equipment === 'machine' || card.equipment === 'cable');
  return !otherMachine && previousBoxFor(hasPlus, suggestNext);
}

/** R-1154 (S12, T26): the line of the page before a workout. `exercises`: "6 exercises". PURE. */
export function startPageLine(exercises: string, previousOnly: boolean): string {
  return previousOnly ? `${exercises}. Your previous numbers show when you start.` : `${exercises}, pre-filled with your previous numbers.`;
}

/** R-1154 (S4): the first `workingSets` working sets of the previous workout, drops left out. PURE. */
export function previousOnCard<T extends KgSet & { setType?: string | null }>(previousSets: readonly T[], workingSets: number): T[] {
  return previousSets.filter((s) => s.setType !== 'drop').slice(0, Math.max(0, workingSets));
}

/**
 * R-1154 (S4): the box while suggestions are off: the previous total of the sets on the card, to match. In reps for a
 * move with no kilos. null for a hold, distance, an assisted move, added weight on a body-weight move and a first time. PURE.
 */
export function previousPlan(previousSets: readonly (KgSet & { setType?: string | null })[], workingSets: number, logType: string): KgPlan | null {
  if (logType !== 'weight_reps' && logType !== 'reps') return null;
  const all = previousSets.filter((s) => s.setType !== 'drop');
  const reps = logType === 'reps' || !all.some((s) => s.weightKg > 0);
  const sets = previousOnCard(all, workingSets).map((s) => ({ weightKg: reps ? 1 : s.weightKg, reps: s.reps, asLast: true }));
  const total = sets.reduce((a, s) => a + setValue(s, reps), 0);
  if (!(total > 0)) return null;
  return {
    ...(reps ? { reps: true as const } : {}),
    sets,
    total,
    last: total,
    pct: 0,
    previousOnly: true,
    ...(all.length > sets.length ? { lastFor: sets.length } : {}),
  };
}

/**
 * R-673 (7f): the plan once the member ticked the first set at the old weight on a step-up day (`beatRows`
 * `notStepped`): no planned-lower day and no heavier-weight reason, the box follows the weight really used.
 * Unchanged when `stayed` is false. PURE.
 */
export function stayedPlan(p: KgPlan, stayed: boolean): KgPlan {
  if (!stayed) return p;
  const rest: KgPlan = { ...p };
  delete rest.lower;
  delete rest.weightDay;
  delete rest.why;
  const kept = (p.why ?? []).filter((w) => w.kind !== 'heavier');
  return kept.length > 0 ? { ...rest, why: kept } : rest;
}

function planOf(t: TargetIn, lastSets: readonly KgSet[], reps: boolean): KgPlan {
  const last = lastSets.filter((s) => Number.isFinite(s.reps) && s.reps > 0 && (reps || (Number.isFinite(s.weightKg) && s.weightKg > 0)));
  const places = planPlaces(t, last, reps);
  const sets: KgPlanSet[] = places.map((p) => ({ weightKg: p.weightKg, reps: p.reps, asLast: p.kind === 'asLast', ...(p.kind === 'liftUp' ? { liftUp: true as const } : {}) }));
  const total = sets.reduce((a, s) => a + setValue(s, reps), 0);
  const lastTotal = last.length > 0 ? last.reduce((a, s) => a + setValue(s, reps), 0) : null;
  const setDiff = last.length > 0 && sets.length !== last.length ? sets.length - last.length : 0;
  // R-660: a weight change that plans under Previous on purpose (never a long break: that has no box).
  const lower = lastTotal != null && total < lastTotal - 1e-9 && t.breakWeeks == null && (t.change === 'up' || t.change === 'down') ? t.change : null;
  const plan: KgPlan = {
    ...(reps ? { reps: true as const } : {}),
    sets,
    total,
    last: lastTotal,
    pct: lastTotal != null && lastTotal > 0 ? (total - lastTotal) / lastTotal : null,
    ...(setDiff ? { setDiff } : {}),
    ...(lower ? { lower } : {}),
    // R-1154 (W1): also when the total still beats Previous: one head for one kind of day.
    ...(!reps && t.breakWeeks == null && (t.change === 'up' || t.change === 'down') ? { weightDay: { dir: t.change, kg: t.targetWeightKg } } : {}),
  };
  const why = planWhy(t, places, last, plan);
  return why.length > 0 ? { ...plan, why } : plan;
}

/** "set 2", "sets 2 and 3", "sets 1, 2 and 4". */
function setsText(n: readonly number[]): string {
  if (n.length === 1) return `set ${n[0]}`;
  return `sets ${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}
const capital = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);

/**
 * R-576: why the planned target is not the plain "one more rep", in the order the card names them. Not
 * flagged (normal): one more rep a set, a weight step whose every set keeps its reps, a set already at or
 * above the top that keeps its reps (R-454), a heavy top set or back-off planned as it was (C3-4: the rows
 * show its own PREVIOUS numbers), a different number of sets that still beats Previous. PURE.
 */
function planWhy(t: TargetIn, places: ReturnType<typeof planPlaces>, last: readonly KgSet[], p: KgPlan): Why[] {
  const why: Why[] = [];
  const at = (goals: readonly number[] | undefined): number[] =>
    (goals ?? []).flatMap((g) => {
      const i = places.findIndex((x) => x.kind === 'goal' && x.goal === g);
      return i >= 0 ? [i + 1] : [];
    });
  if (t.breakWeeks != null) why.push({ kind: 'break', weeks: t.breakWeeks, lighter: t.change === 'down' });
  else if (t.dropNote) why.push({ kind: 'stepBack', text: t.dropNote });
  // R-698: every version tip with numbers keeps its own reason in the box (B2cap, B1easy).
  if ((t.rule === 'B2cap' || (t.version != null && t.tipNumbers)) && t.reason) why.push({ kind: 'said', text: t.reason });
  // R-955: a move up the member earned (rule 2) names what earned it and the new weight.
  const earned =
    t.earned && t.change === 'up' && t.logType !== 'assisted'
      ? { earned: { ...t.earned, past: [...t.earned.past], ...(t.earned.reached ? { reached: [...t.earned.reached] } : {}), weightKg: t.targetWeightKg } }
      : {};
  if (p.lower === 'up') why.push({ kind: 'heavier', lower: true, ...earned });
  else if (t.change === 'up' && places.some((x, i) => x.kind === 'goal' && last[i] != null && x.reps < last[i].reps)) why.push({ kind: 'heavier', ...earned });
  const lifted = places.flatMap((x, i) => (x.kind === 'liftUp' ? [i + 1] : []));
  if (lifted.length > 0) why.push({ kind: 'liftUp', sets: lifted, weightKg: places[lifted[0] - 1].weightKg });
  const held = at(t.heldGoals);
  if (held.length > 0) why.push({ kind: 'held', sets: held });
  const again = at(t.againGoals);
  if (again.length > 0) why.push({ kind: 'again', sets: again, goals: again.map((n) => places[n - 1].reps) });
  const above = p.last == null || p.total >= p.last + 1 - 1e-9;
  // R-660: never "Even with 2 extra reps" on a planned-lower day (the line above says why it is lower).
  if (!above && t.breakWeeks == null && !p.lower) {
    why.push({ kind: 'notAbove', todaySets: p.sets.length, lastSets: last.length });
  } else if (above && t.extraReps) {
    const extra = t.extraReps.flatMap((e, g) => (e > 0 ? [g] : []));
    const sets = at(extra);
    if (sets.length > 0) why.push({ kind: 'extra', sets, most: Math.max(...t.extraReps) });
  }
  return why;
}

/**
 * R-576: why a Target with NO box is unusual (an easy week, "try the other version", the most reps or the
 * longest hold suggested, a hold after a long break, more help on an assisted move, last time logged in
 * another Counting). A first time, a pyramid and a normal hold are not flagged: their line says what to do. PURE.
 */
export function targetWhy(t: TargetIn & Partial<Pick<ProgressionTarget, 'holdSec'>>): Why[] {
  if (t.free || t.action === 'start') return [];
  if (t.countingChanged) return [{ kind: 'counting' }];
  if (t.easy || t.version) return t.reason ? [{ kind: 'said', text: t.reason }] : [];
  if (t.breakWeeks != null) return [{ kind: 'break', weeks: t.breakWeeks, lighter: t.change === 'down' }];
  if ((t.rule === 'Tcap' || t.rule === 'A2zero' || t.rule === 'B2cap') && t.reason) return [{ kind: 'said', text: t.reason }];
  if (t.change === 'down') return t.dropNote ? [{ kind: 'stepBack', text: t.dropNote }] : t.reason ? [{ kind: 'said', text: t.reason }] : [];
  return [];
}

/**
 * R-576, during the workout: the open rows topped up to still reach the target (`sets`: their numbers;
 * `most`: the most reps added to one), and whether even that cannot reach it (only once a set is ticked). PURE.
 */
export function liveWhy(o: { sets: readonly number[]; most: number; short: boolean; ticked: boolean }): Why[] {
  if (o.short && o.ticked) return [{ kind: 'cannotReach' }];
  return o.sets.length > 0 ? [{ kind: 'catchUp', sets: [...o.sets], most: o.most }] : [];
}

/** R-1154 (T4, T5): why the target of a heavier weight can be under Previous. */
const FEWER_REPS = 'It is normal to do fewer reps at a heavier weight.';

/**
 * The reason in plain words, one short sentence (member-words rules: never "volume", "PR", "session"; R-499:
 * never "today" or "last time"). PURE.
 */
export function whyText(w: Why, weight: WeightFmt): string {
  switch (w.kind) {
    case 'break':
      return `Back after ${w.weeks} weeks, so ${w.lighter ? 'a lighter' : 'an easier'} start.`;
    case 'stepBack':
    case 'said':
      return w.text;
    case 'heavier':
      // R-955 (11 Dec 2026): an earned move up leads with what earned it. R-1154 (T4, T5): the head names the new
      // weight, so the tip does not; then it says why there are fewer reps.
      if (w.earned) return `You reached ${w.earned.top} reps on ${w.earned.reached ? setsText(w.earned.reached) : 'every set'}, so the weight goes up. ${FEWER_REPS}`;
      return `The weight is heavier. ${FEWER_REPS}`;
    case 'liftUp':
      return w.sets.length === 1
        ? `${capital(setsText(w.sets))} reached the top of its range, so it moves up to ${weight(w.weightKg)}.`
        : `${capital(setsText(w.sets))} reached the top of their range, so they move up to ${weight(w.weightKg)}.`;
    case 'held':
      return w.sets.length === 1
        ? `${capital(setsText(w.sets))} came after a long rest in the previous workout, so it is not raised.`
        : `${capital(setsText(w.sets))} came after long rests in the previous workout, so they are not raised.`;
    case 'again':
      return w.sets.length === 1
        ? `${capital(setsText(w.sets))} fell short in the previous workout, so it aims again for ${w.goals[0]}.`
        : `${capital(setsText(w.sets))} fell short in the previous workout, so they aim again for ${w.goals.join(', ')}.`;
    case 'extra':
      return `${capital(setsText(w.sets))} ${w.sets.length === 1 ? 'gets' : 'get'} ${w.most > 1 ? 'up to 2 extra reps' : 'an extra rep'} so the total beats previous.`;
    case 'notAbove':
      return w.todaySets < w.lastSets
        ? `${w.todaySets} ${w.todaySets === 1 ? 'set' : 'sets'} planned, ${w.lastSets} in the previous workout, so the target is not above previous.`
        : 'Even with 2 extra reps a set, the target is not above previous.';
    case 'counting':
      return 'You changed how this weight is counted, so there is no previous total to beat.';
    case 'catchUp':
      return `${capital(setsText(w.sets))} ${w.sets.length === 1 ? 'aims' : 'aim'} for ${w.most > 1 ? 'up to 2 extra reps' : 'an extra rep'} to reach the target.`;
    case 'cannotReach':
      return "The sets left can't reach the target. That's fine, the next workout aims again.";
  }
}
// R-673 item 6 (owner 29 Nov 2026 20:28 IST): a working row turned into a drop set still leaves the target
// (beatRows), but no sentence says so: members see the answer, not the math.

/** The set numbers the reasons are about: their rows carry the small mark. PURE. */
export function whySets(why: readonly Why[]): number[] {
  const out = new Set<number>();
  for (const w of why) if ('sets' in w) for (const n of w.sets) out.add(n);
  return [...out].sort((a, b) => a - b);
}

/**
 * R-576: how the card's "i" looks. 'plain' on a normal day (as before); 'standout' (accent colour and a
 * short pulse) while there is a reason the member has not opened yet; 'seen' (accent colour, still) once
 * opened. A new reason (`key` changes, e.g. a set came up short) stands out again. PURE.
 */
export function whyIcon(why: readonly Why[], seenKey: string | null): 'plain' | 'standout' | 'seen' {
  if (why.length === 0) return 'plain';
  return whyKey(why) === seenKey ? 'seen' : 'standout';
}

/** What makes a set of reasons "the same" for `whyIcon`. PURE. */
export function whyKey(why: readonly Why[]): string {
  return JSON.stringify(why);
}

/** R-707: what the target box says (`boxWhy`). */
export interface BoxWhy {
  /** Reasons about the whole exercise: always in the box, never behind an "i". */
  notes: string[];
  /** Reasons about some sets only: behind the box's "i". */
  more: string[];
  /** The open working sets those reasons are about. Data only: since R-1052 (14 Dec 2026) no row draws a mark. */
  marks: number[];
  /** Whether the box has an "i" at all (something behind it: a reason about some sets, or a tip the member closed). */
  showI: boolean;
  state: 'plain' | 'standout' | 'seen';
  /** What makes the reasons behind the "i" "the same" (`seenKey` next time, through `seenAfterOpen`). */
  key: string;
}

/** The reasons in a `whyKey`, each as its own key (an unreadable key holds none). PURE. */
function keysIn(seenKey: string | null): Set<string> {
  if (!seenKey) return new Set();
  try {
    const list: unknown = JSON.parse(seenKey);
    return new Set(Array.isArray(list) ? list.map((w) => JSON.stringify(w)) : []);
  } catch {
    return new Set();
  }
}

/**
 * R-707 review: what the card remembers once the member opens the "i": every reason opened so far, so a tick
 * that drops one reason (or an untick that brings an opened one back) never makes the "i" stand out again.
 * PURE.
 */
export function seenAfterOpen(seenKey: string | null, key: string): string {
  const out = new Map<string, unknown>();
  for (const k of [seenKey, key]) {
    if (!k) continue;
    try {
      const list: unknown = JSON.parse(k);
      if (Array.isArray(list)) for (const w of list) out.set(JSON.stringify(w), w);
    } catch {
      // an unreadable key adds nothing
    }
  }
  return JSON.stringify([...out.values()]);
}

/**
 * R-707 (owner, 27 Nov 2026, O-08 / O-12): which reasons are a note and which mark sets.
 *  - A reason about the whole exercise (no sets), about every working set, or reasons that together cover every
 *    working set: one note each, in the box, no "i" and no set marks.
 *  - A reason about some sets only: its words behind the box's "i" (`marks`: its sets still open; no row mark
 *    since R-1052).
 *  - A reason whose sets are all done is history: dropped (a note too, once every set it names is ticked).
 *  - Every working set done: the box shows only the result (no reasons, no marks, no "i").
 * `workingSets`: how many working sets the card has; `doneSets`: their numbers that are ticked. R-1154 (X6):
 * `closedTips`: the member closed a tip of this box, so it waits behind the "i", which is then still and in the accent
 * colour; `all`: every reason of this moment, also the closed ones, so that closing one never changes what the others
 * are (a note, or a reason about some sets). PURE.
 */
export function boxWhy(
  why: readonly Why[],
  o: { workingSets: number; doneSets: readonly number[]; finished: boolean; closedTips: boolean; seenKey: string | null; all?: readonly Why[] },
  text: (w: Why) => string,
): BoxWhy {
  if (o.finished) return { notes: [], more: [], marks: [], showI: false, state: 'plain', key: '' };
  const all = Array.from({ length: Math.max(0, o.workingSets) }, (_, i) => i + 1);
  const covered = new Set(whySets(o.all ?? why));
  const togetherAll = covered.size > 0 && all.every((n) => covered.has(n));
  const done = new Set(o.doneSets);
  const whole: Why[] = [];
  const some: Why[] = [];
  for (const w of why) {
    if ('sets' in w && w.sets.length > 0 && w.sets.every((n) => done.has(n))) continue;
    if (!('sets' in w) || togetherAll || all.every((n) => w.sets.includes(n))) whole.push(w);
    else if (w.sets.some((n) => !done.has(n))) some.push(w);
  }
  const marks = whySets(some).filter((n) => !done.has(n));
  const key = some.length > 0 ? whyKey(some) : '';
  const showI = some.length > 0 || o.closedTips;
  // "seen" while every reason behind the "i" was opened before (in any earlier open), not only this exact list.
  const opened = keysIn(o.seenKey);
  return {
    notes: whole.map(text),
    more: some.map(text),
    marks,
    showI,
    state: some.length === 0 ? (o.closedTips ? 'seen' : 'plain') : key === o.seenKey || some.every((w) => opened.has(JSON.stringify(w))) ? 'seen' : 'standout',
    key,
  };
}

/**
 * R-732 (F286, owner's gym note 28 Nov 2026): "The box above the sets no longer gives next-weight or next-rep
 * advice: the set rows already show those numbers. It shows only when there is something new to say (for example
 * "try a harder version"), each line once."
 * With no live total box, the box's top line is only news the rows cannot show: a first time with no starting
 * weight keeps its words ('First time · find a weight for 8–12 reps'); an easy week, another version and help
 * taken away are said short. A plain plan (weight, reps, a hold, added weight, a routine's starting weight) is no
 * news: null, as long as the rows hint it. The plan line stays when the rows cannot show it (`rowsHint` false: a
 * pyramid planned for its top set only, a machine where the member picks the weight) and when the weight changes
 * (the "Up" / "Lighter" badge sits beside it). `line` is the Target line as the card writes it; `planStart`: it
 * came from the routine's starting weight (planStartLine). PURE.
 */
export function boxNews(
  t: {
    action: string;
    free?: boolean;
    easy?: boolean;
    countingChanged?: boolean;
    logType?: string | null;
    version?: { kind: 'harder' | 'easier' } | null;
    change?: 'up' | 'down' | null;
  },
  line: string,
  planStart: boolean,
  rowsHint: boolean,
): string | null {
  if (t.free || t.countingChanged) return null;
  if (t.action === 'start') return planStart ? null : line;
  if (t.easy) return 'This is an easy week.';
  if (t.version?.kind === 'harder') return t.logType === 'assisted' ? 'Try it without help' : 'Try a harder version';
  if (t.version?.kind === 'easier') return 'Try an easier version';
  if (!rowsHint || t.change != null) return line;
  return null;
}

/**
 * R-732 (F286, each line once): the box's top line and the notes under it. With no live total box the reason
 * notes come from the same cause as the news (targetWhy: an easy week's or a version's own reason), and they say
 * it in full ("You did 65, 40. That's plenty: try Pistol Squat next, or add a little weight."), so a note leads
 * and the short news shows only when no note says why. `note`: the top line is a note (drawn as one). `head`
 * null = nothing to say, so no box. PURE.
 */
export function boxHead(news: string | null, notes: readonly string[]): { head: string | null; notes: string[]; note: boolean } {
  if (notes.length > 0) return { head: notes[0], notes: notes.slice(1), note: true };
  return { head: news, notes: [], note: false };
}

/**
 * R-707 (F253, owner O-10: the "i" must show whether it is open): how every "i" that opens text looks.
 * Open: a solid accent disc with a light "i", in every state. Closed: plain is the bare grey "i"; a reason not
 * opened yet (standout) or opened before (seen) is the accent "i" on a soft accent disc. PURE.
 */
export function infoLook(
  state: 'plain' | 'standout' | 'seen',
  open: boolean,
): { disc: 'solid' | 'soft' | 'none'; glyph: 'onAccent' | 'accent' | 'inkMuted'; border: 'accent' | 'none' } {
  if (open) return { disc: 'solid', glyph: 'onAccent', border: 'accent' };
  if (state === 'plain') return { disc: 'none', glyph: 'inkMuted', border: 'none' };
  return { disc: 'soft', glyph: 'accent', border: 'accent' };
}

/** A row of the open workout, as the card holds it. */
export interface KgRow {
  weightKg: number | null;
  reps: number | null;
  done: boolean;
  isWarmup: boolean;
  /** A drop row counts when done, but is never planned (it takes no plan place). */
  setType?: string;
  /** What the row hints now (`fillForSet`: with the reps it was topped up by). */
  hintKg?: number | null;
  hintReps?: number | null;
}

export interface KgProgress {
  done: number;
  left: number;
  /** The open working sets as their rows show them, in order (empty when the target is reached or none are open). */
  next: KgSet[];
  /** The open sets as shown cannot reach the target. */
  short: boolean;
  /** T76: kg the total can be off only from weights typed as the other unit showed them (0 for most). */
  noise?: number;
  /**
   * Working sets not ticked yet (warm-ups and drop sets left out). Owner, 12 Nov 2026: the line turns
   * green only when this is 0 (`lineGreen`). Absent (an older caller) = `next.length`.
   */
  open?: number;
}

/**
 * How far the workout is against the target (`plan.total`). Ticked working sets count (drop sets too: they
 * help, never block). An open row counts as it shows (its hint, else the plan's set for its place, else what
 * is typed), so the box never disagrees with the rows. PURE.
 */
export function kgProgress(plan: KgPlan, rows: readonly KgRow[]): KgProgress {
  let done = 0;
  const next: KgSet[] = [];
  let ordinal = 0;
  let open = 0;
  const ticked: KgSet[] = [];
  const pos = (n: number | null | undefined): number | null => (n != null && Number.isFinite(n) && n > 0 ? n : null);
  for (const r of rows) {
    if (r.isWarmup) continue;
    const drop = r.setType === 'drop';
    const planned = drop ? undefined : plan.sets[ordinal];
    if (!drop) ordinal += 1;
    if (r.done) {
      // R-60: a rep plan counts every rep once, whatever the row's weight (blank on a "Reps only" move).
      if (plan.reps) {
        if (r.reps != null && r.reps > 0) done += r.reps;
      } else if (r.weightKg != null && r.reps != null && r.weightKg > 0 && r.reps > 0) {
        done += r.weightKg * r.reps;
        ticked.push({ weightKg: r.weightKg, reps: r.reps });
      }
      continue;
    }
    if (drop) continue;
    open += 1;
    const weightKg = plan.reps ? 1 : pos(r.weightKg) ?? pos(r.hintKg) ?? planned?.weightKg ?? 0;
    const reps = pos(r.hintReps) ?? planned?.reps ?? pos(r.reps) ?? 0;
    if (weightKg > 0 && reps > 0) next.push({ weightKg, reps });
  }
  const left = Math.max(0, plan.total - done);
  const noise = plan.reps ? 0 : shownTotalNoise([...ticked, ...plan.sets]);
  const room = Math.max(1e-9, noise);
  const extras = noise > 0 ? { noise } : {};
  if (left <= room || next.length === 0) return { done, left, next: [], short: left > room, ...extras, open };
  const sum = next.reduce((a, s) => a + s.weightKg * s.reps, 0);
  return { done, left, next, short: sum < left - room, ...extras, open };
}

/**
 * What moves the live line: the rows that exist and which are ticked, with a ticked row's numbers.
 * Typing into an open row changes nothing here, so the card never moves under the box being typed
 * into (phone runs 39095656699 / 39095657897, part UR: keys were lost). PURE.
 */
export function kgTickKey(rows: readonly KgRow[]): string {
  return rows.map((r) => `${r.isWarmup ? 'w' : r.setType === 'drop' ? 'd' : 's'}${r.done ? `+${r.weightKg ?? ''}x${r.reps ?? ''}` : '-'}`).join('|');
}

// ------------------------------------------------------------------ words (never "volume", "PR", "session")
// (owner exceptions: R-498's green line "Previous set volume beaten!" / "... matched", `greenLines`, and R-516's
// box head "Previous set volume:" / "Today's target:", `liveBox`)

/** "1,765 kg": a total in whole units of the member's choice. */
export type TotalFmt = (kg: number) => string;
/** "42.5 kg": one set's weight. */
export type WeightFmt = (kg: number) => string;

/** "45 reps" / "1 rep". */
const repsText = (n: number): string => `${Math.round(n)} ${Math.round(n) === 1 ? 'rep' : 'reps'}`;

/** R-1154 (T17): " for 2 sets" when the previous workout had more sets than the card, else "". PURE. */
const forSets = (p: KgPlan): string => (p.lastFor ? ` for ${p.lastFor} ${p.lastFor === 1 ? 'set' : 'sets'}` : '');

/** "+1 set" / "2 sets fewer", or null with the same number of sets as the previous workout. PURE. */
function setDiffWords(p: KgPlan): string | null {
  if (!p.setDiff) return null;
  const n = Math.abs(p.setDiff);
  const sets = `${n} ${n === 1 ? 'set' : 'sets'}`;
  return p.setDiff > 0 ? `+${sets}` : `${sets} fewer`;
}

/** R-60 (R-499 words: never "last time" / "today"): "+3 on previous", "same as previous", "fewer than previous", or null. PURE. */
export function repDiffWords(p: KgPlan): string | null {
  if (p.last == null) return null;
  const d = Math.round(p.total - p.last);
  if (d === 0) return 'same as previous';
  return d < 0 ? 'fewer than previous' : `+${d} on previous`;
}

/**
 * R-673 (7b): the gap between two totals AS THEY ARE SHOWN, so the numbers on one line always add up
 * ("338 kg done · 877 kg to go" under a 1,215 kg target, never 878 from rounding the raw 877.5 kg). `d`:
 * shown(a) − shown(b); `text`: |d| in the same format (unit and all). Falls back to the raw gap when a total
 * does not start with a number. PURE.
 */
export function shownGap(fmt: TotalFmt, a: number, b: number): { d: number; text: string } {
  const lead = /^-?[\d,]+(?:\.\d+)?/;
  const num = (s: string): number | null => {
    const m = lead.exec(s.trim());
    return m ? Number(m[0].split(',').join('')) : null;
  };
  const sa = fmt(a);
  const na = num(sa);
  const nb = num(fmt(b));
  if (na == null || nb == null || !Number.isFinite(na) || !Number.isFinite(nb)) {
    const text = fmt(Math.abs(a - b));
    return { d: /[1-9]/.test(text) ? a - b : 0, text };
  }
  const places = Math.max(0, ...[sa, fmt(b)].map((s) => /\.(\d+)/.exec(lead.exec(s.trim())?.[0] ?? '')?.[1].length ?? 0));
  const d = Math.round((na - nb) * 10 ** places) / 10 ** places;
  const [whole, part] = Math.abs(d).toFixed(places).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const shown = part ? `${grouped}.${part}` : grouped;
  return { d, text: sa.trim().replace(lead, shown) };
}

/** "+6% on previous", "same as previous", "lighter than previous", or null (R-499: never "last time"). PURE. */
export function pctWords(pct: number | null): string | null {
  if (pct == null || !Number.isFinite(pct)) return null;
  if (Math.abs(pct) < 0.005) return 'same as previous';
  if (pct < 0) return 'lighter than previous';
  return `+${Math.max(1, Math.round(pct * 100))}% on previous`;
}

/** Before the workout: "765 kg target · +6% on previous" ("· +1 set" with more sets than the previous workout). PURE. */
export function kgToBeatLine(p: KgPlan, total: TotalFmt): string {
  // R-660: a planned-lower day is not "lighter than previous". R-1154 (W6): the weight has its own line (`weightDayLine`).
  const parts = [`${total(p.total)} target`, setDiffWords(p), p.weightDay || p.lower ? null : pctWords(p.pct)].filter((x): x is string => x != null);
  return parts.join(' · ');
}

/** R-1154 (W2, W6): "New weight 105 kg" / "Lighter weight 35 kg"; null on a day the weight stays. PURE. */
export function weightDayLine(p: KgPlan, weight: WeightFmt): string | null {
  return p.weightDay ? `${p.weightDay.dir === 'up' ? 'New weight' : 'Lighter weight'} ${weight(p.weightDay.kg)}` : null;
}

/** R-60, before the workout: "45 reps target · +3 on previous" (" per side" when counted per side). PURE. */
export function repsToBeatLine(p: KgPlan, perSide = false): string {
  const parts = [`${repsText(p.total)} target${perSide ? ' per side' : ''}`, setDiffWords(p), repDiffWords(p)].filter((x): x is string => x != null);
  return parts.join(' · ');
}

/** The opened row: "Set 1 · 42.5 kg × 7" (a set planned as last time says "(as previous)"). PURE. */
export function kgSetLines(p: KgPlan, weight: WeightFmt): string[] {
  return p.sets.map((s, i) => `Set ${i + 1} · ${weight(s.weightKg)} × ${s.reps}${s.asLast ? ' (as previous)' : ''}`);
}

/** R-60, the opened row: "Set 1 · 12 reps". PURE. */
export function repSetLines(p: KgPlan): string[] {
  return p.sets.map((s, i) => `Set ${i + 1} · ${repsText(s.reps)}`);
}

/** Every kilo (or rep) of the target is done. PURE. */
export function kgBeaten(g: KgProgress): boolean {
  return g.left <= Math.max(1e-9, g.noise ?? 0);
}

/**
 * What was done against Previous, as the finished line prints it: within the kg/lb switch allowance (T76) or
 * under half a unit apart is 'same'. null with no previous workout. PURE.
 */
function vsLast(p: KgPlan, done: number, noise = 0): 'more' | 'same' | 'less' | null {
  if (p.last == null) return null;
  const d = done - p.last;
  if (Math.abs(d) <= noise || Math.round(Math.abs(d)) === 0) return 'same';
  return d > 0 ? 'more' : 'less';
}

/**
 * Owner, 12 Nov 2026 ("consistent ... across"): ONE rule for kilos and reps. The line is green when every
 * working set is ticked AND the total is at least Previous (more, or the same), even when the target was not
 * all reached. With no previous workout, the target must be reached. PURE.
 */
export function lineGreen(p: KgPlan, g: KgProgress): boolean {
  if ((g.open ?? g.next.length) > 0) return false;
  // R-660: on a planned-lower day the bar is TODAY'S target (reaching it is the goal met).
  if (p.lower) return kgBeaten(g);
  const cmp = vsLast(p, p.reps ? Math.round(g.done) : g.done, g.noise ?? 0);
  return cmp == null ? kgBeaten(g) : cmp !== 'less';
}

/** R-498: the green line's two lines are joined by this; the card draws the first big and bold, the second small. */
export const GREEN_LINE_BREAK = String.fromCharCode(10);
/** A no-break space: "+200 kg" never splits over two lines. */
const NBSP = String.fromCharCode(160);
/** A number, its space(s), then a unit (kg, lb, min, h, s, reps, sets) as a whole word. */
const NUMBER_UNIT = /(\d) +(?=(?:kg|lbs?|min|h|sec|s|reps?|sets?)(?![A-Za-z]))/g;

/**
 * Every number keeps its unit on the same line: the space between them becomes a no-break space
 * ("+200 kg" on the green line; R-499 follow-up, owner's phone 14 Nov 2026: the Profile Next line wrapped
 * "610 kg more than previous (7,910" / "kg)."). Words only: other spaces still wrap. PURE.
 */
export function keepUnitsTogether(s: string): string {
  return s.replace(NUMBER_UNIT, `$1${NBSP}`);
}

// R-498 (owner, 14 Nov 2026) green lines; R-660 (29 Nov 2026, coach finding 2.2 / 2.3): "Previous total", the
// whole exercise last time ("set volume" read as one set, next to the record "Most lifted in one workout").
const KG_BEATEN = 'Previous total beaten!';
const KG_MATCHED = 'Previous total matched';
/** R-660: a planned-lower day (heavier weight, step back) with every set ticked at today's target. */
const TARGET_REACHED = 'Target reached!';
const REPS_BEATEN = 'Previous reps beaten!';
const REPS_MATCHED = 'Previous reps matched';

/**
 * R-496/R-497/R-498 (owner, 14 Nov 2026: "more encouraging and more celebratory", "Previous" because the card
 * header already says "Previous: <date>"): the GREEN finished line, with a previous workout to compare. Line 1
 * shouts, line 2 names both totals ("Previous set volume beaten! +200 kg" / "Done 1,650 kg · Previous 1,450
 * kg"; "Previous reps beaten! +3" / "Done 46 reps · Previous 43 reps"; "... matched" when equal). A different
 * number of sets keeps its note on line 2 ("+1 set"). R-1154 (T18): against the first sets of a longer previous workout it
 * never says "total" ("Previous beaten for 2 sets! +80 kg"). Joined by GREEN_LINE_BREAK. PURE.
 */
function greenLines(p: KgPlan, today: number, fmt: TotalFmt, totalFmt: TotalFmt, cmp: 'more' | 'same' | 'less' | null): string {
  const last = p.last ?? today;
  // R-673 (7b): "+200 kg" is the gap between the two totals on line 2, as shown.
  const { d, text } = shownGap(totalFmt, today, last);
  const shown = fmt === totalFmt ? text : fmt(Math.abs(d));
  // T76: within the unit-switch allowance it is the same total, never "+3 kg" by a hair.
  const beaten = cmp === 'more' && d > 0;
  const [won, level] = p.lastFor ? [`Previous beaten${forSets(p)}!`, `Previous matched${forSets(p)}`] : p.reps ? [REPS_BEATEN, REPS_MATCHED] : [KG_BEATEN, KG_MATCHED];
  const head = beaten ? `${won} +${keepUnitsTogether(shown)}` : level;
  const sub = [`Done ${totalFmt(today)}`, `Previous ${totalFmt(last)}${forSets(p)}`, setDiffWords(p)].filter((x): x is string => x != null);
  return `${head}${GREEN_LINE_BREAK}${sub.join(' · ')}`;
}

/**
 * Owner, 12 Nov 2026 ("Make it simpler"): the one finished line that is not green: "1,640 kg done · Previous:
 * 1,720 kg · -80 kg", "First time" with no previous workout. With a previous workout and green, the R-498
 * lines instead (`greenLines`). PURE.
 */
function doneLine(p: KgPlan, done: number, fmt: TotalFmt, doneFmt: TotalFmt = fmt, noise = 0, green = false): string {
  // T76: a total within the unit-switch allowance of the previous one IS the previous one.
  const cmp = vsLast(p, done, noise);
  const same = cmp === 'same' && p.last != null;
  // R-660: a planned-lower day reached is "Target reached!", never a minus against the heavier Previous. At
  // Previous or above it is the usual "Previous total matched / beaten!" (the bigger news).
  if (p.lower && green && cmp === 'less') return `${TARGET_REACHED}${GREEN_LINE_BREAK}${[`Done ${doneFmt(done)}`, `Target ${fmt(p.total)}`, setDiffWords(p)].filter((x): x is string => x != null).join(' · ')}`;
  if (green && p.last != null) return greenLines(p, same ? p.last : done, fmt, doneFmt, cmp);
  const parts = [`${doneFmt(same && p.last != null ? p.last : done)} done`];
  if (p.lower) parts.splice(0, 1, `${doneFmt(done)} done`, `target ${fmt(p.total)}`);
  else if (p.last == null) parts.push('First time');
  else {
    parts.push(`Previous: ${fmt(p.last)}`);
    // R-673 (7b): the gap between the two shown totals ("1,640 kg done · Previous: 1,720 kg · -80 kg").
    const { d, text: shown } = shownGap(doneFmt, done, p.last);
    if (cmp !== 'same' && d !== 0) parts.push(`${d > 0 ? '+' : '-'}${fmt === doneFmt ? shown : fmt(Math.abs(d))}`);
    else parts.push('same as previous');
  }
  const diff = setDiffWords(p);
  if (diff) parts.push(diff);
  return parts.join(' · ');
}

/** R-1154 (T14): suggestions off, every set done, under the previous total: "Done 1,500 kg · Previous 1,620 kg". PURE. */
function underPrevious(p: KgPlan, done: number, fmt: TotalFmt): string {
  return `Done ${fmt(done)} · Previous ${fmt(p.total)}${forSets(p)}`;
}

/**
 * The line once no working set is open (while one is, the card shows the box, `liveBox`): green "Previous set
 * volume beaten! +80 kg" / "Done 1,800 kg · Previous 1,720 kg" (R-498), else "Done: 1,640 of 1,800 kg · 160 kg
 * less, fine for this workout" (R-300: never "add a set"). A caller with open sets and no box gets "Next set:
 * 42.5 kg × 7 · Done: 410 of 765 kg". PURE.
 */
export function kgLiveLine(p: KgPlan, g: KgProgress, total: TotalFmt, weight: WeightFmt): string {
  if (p.previousOnly && g.next.length === 0 && !lineGreen(p, g)) return underPrevious(p, g.done, total);
  if (kgBeaten(g) || lineGreen(p, g)) return doneLine(p, g.done, total, total, g.noise ?? 0, lineGreen(p, g));
  // Release review: only the number before "of" ("410 of 765 kg", never "410 kg of 765 kg").
  const doneN = total(g.done).trim().split(/\s+/)[0];
  // R-673 (7b): "less" is the gap between the two shown totals.
  if (g.next.length === 0) return `Done: ${doneN} of ${total(p.total)} · ${shownGap(total, p.total, g.done).text} less, fine for this workout`;
  return `Next set: ${weight(g.next[0].weightKg)} × ${g.next[0].reps} · Done: ${doneN} of ${total(p.total)}${g.short ? ' (a little less is fine)' : ''}`;
}

/** R-60: the same in reps ("Previous reps beaten! +3" / "Done 46 reps · Previous 43 reps"; "Next sets: 12, 13 reps · ..."). PURE. */
export function repLiveLine(p: KgPlan, g: KgProgress): string {
  const done = Math.round(g.done);
  const plain = (n: number): string => `${Math.round(n)}`;
  if (p.previousOnly && g.next.length === 0 && !lineGreen(p, g)) return underPrevious(p, done, repsText);
  if (kgBeaten(g) || lineGreen(p, g)) return doneLine(p, done, plain, repsText, 0, lineGreen(p, g));
  if (g.next.length === 0) return `Done: ${done} of ${repsText(p.total)} · ${repsText(g.left)} less, fine for this workout`;
  return `Next set${g.next.length === 1 ? '' : 's'}: ${g.next.map((s) => s.reps).join(', ')} reps · Done: ${done} of ${repsText(p.total)}${g.short ? ' (a little less is fine)' : ''}`;
}

// R-516 (owner, 14 Nov 2026, "build it"): the live box's first line; R-660: "Previous total:" (was "Previous set
// volume:", 2.2 / 2.3).
// R-951 (F349, owner 8 Dec 2026: "this line ... wraps to second line ... i dont like it"): short words so the line
// fits one line on his phone at his text size (was "Previous total: 980 kg · Today's target: 1,000 kg", 50 characters;
// now "Previous 980 kg · Target 1,000 kg", 34). Reps say their unit: "Previous 39 reps · Target 40 reps".
const PREVIOUS_WORD = 'Previous';
const TARGET_WORD = 'Target';

/** R-516: the live box while a working set is still open (`liveBox`). */
export interface LiveBox {
  /** Line 1: "Previous set volume: 360 kg · Today's target: 380 kg" (no previous: "Today's target: 380 kg"). */
  head: string;
  /** Under the bar: "720 kg done · 160 kg to go", or past the target "920 kg done · +40 kg over target". */
  done: string;
  /** How much of the bar is filled, 0..1 (full once the target is passed). */
  share: number;
  over: boolean;
  /** R-1154 (W3): where "TOTAL OF ALL SETS" stands: on the done line when the head names a weight (a weight is no total). */
  titleOn: 'head' | 'done';
}

/**
 * R-516 (owner, 14 Nov 2026): the box while a working set is open. Previous (rule 1) · Today's target (rule
 * 2: the rows added up, `p.total`), a bar, and what is done / to go. Numbers keep their units on one line. R-1154
 * (W2): on a weight-change day the head names the weight, not Previous (`weight`: how the card writes it). R-1154 (T13):
 * with suggestions off it names Previous alone, and the done line says "to match" and "on previous". PURE.
 */
export function liveBox(p: KgPlan, g: KgProgress, total: TotalFmt, weight?: WeightFmt): LiveBox {
  const reps = p.reps === true;
  const fmt: TotalFmt = reps ? (n) => repsText(n) : total;
  /** The "to go" / "over" amount: kilos keep their unit; reps are a bare number ("14 to go"). */
  const amount: TotalFmt = reps ? (n) => `${Math.round(n)}` : total;
  const target = p.total;
  const noise = reps ? 0 : g.noise ?? 0;
  const newWeight = weight ? weightDayLine(p, weight) : null;
  const [toGo, past] = p.previousOnly ? ['to match', 'on previous'] : ['to go', 'over target'];
  const head = p.previousOnly ? `${PREVIOUS_WORD} ${fmt(target)}${forSets(p)}` : [
    ...(newWeight != null ? [newWeight] : p.last != null ? [`${PREVIOUS_WORD} ${fmt(p.last)}`] : []),
    `${TARGET_WORD} ${fmt(target)}`,
  ].join(' · ');
  const diff = g.done - target;
  // R-673 (7b): done + to go add up to the target as shown. Within the kg/lb switch allowance (T76) the
  // target is reached: the done figure IS the target.
  const within = Math.abs(diff) <= Math.max(1e-9, noise);
  const gap = shownGap(amount, g.done, target);
  const over = !within && diff > 0 && gap.d > 0;
  const done = over
    ? `${fmt(g.done)} done · +${gap.text} ${past}`
    : within
      ? `${fmt(target)} done · ${amount(0)} ${toGo}`
      : `${fmt(g.done)} done · ${gap.d < 0 ? gap.text : amount(0)} ${toGo}`;
  const share = over || target <= 0 ? (over ? 1 : 0) : Math.max(0, Math.min(1, g.done / target));
  return { head: keepUnitsTogether(head), done: keepUnitsTogether(done), share, over, titleOn: newWeight != null ? 'done' : 'head' };
}

/**
 * R-951 (feel review, 10 Dec 2026): the live box's small heading. "Previous 900 kg · Target 990 kg" did not say the
 * numbers are every set added up (nobody curls 900 kg); the heading says it once, above the one-line head, so the
 * head stays short enough for one line at the largest text.
 */
export const BOX_TITLE = 'Total of all sets';

/**
 * R-1154 (W8): a line that breaks only at its "·": every space inside a part is non-breaking, and so is the one before
 * each "·" ("2,835 kg to go" never leaves "go" alone on a line). For drawing only; a spoken label keeps plain words. PURE.
 */
export function glueParts(s: string): string {
  return s
    .split(' · ')
    .map((part) => part.replace(/ /g, NBSP))
    .join(`${NBSP}· `);
}

/**
 * R-1047 (approved card layout, 13 Dec 2026): the live box's first line is ONE sentence, "TOTAL OF ALL SETS:" (small,
 * muted) then the head ("Previous 980 kg · Target 1,000 kg", bold accent). It never shrinks; it wraps, but only after
 * the colon or at a "·": every space inside a part is non-breaking, and so is the one before each "·". PURE.
 */
export function liveBoxLine(head: string): { title: string; words: string } {
  return { title: `${BOX_TITLE.toUpperCase()}:`, words: glueParts(head) };
}

/**
 * R-951 (family fix): the live box's words as a screen reader says them after "Target 60 kg · 10, 9, 7": the box
 * opens with its heading and its "Target" is lower-case ("Total of all sets: Previous 980 kg · target 1,000 kg"),
 * so "Target" is never said twice for two different things. Anything that is not the live box is spoken as written.
 * R-1154 (W4): on a weight-change day (`titleOn` 'done') the heading stands before the done line, as it is drawn. PURE.
 */
export function spokenBox(text: string, isBox: boolean, titleOn: 'head' | 'done' = 'head'): string {
  if (!isBox) return text;
  if (titleOn === 'done') {
    // "New weight 105 kg · target 3,150 kg. Total of all sets: 0 kg done · 3,150 kg to go"
    const at = text.indexOf('. ');
    const head = (at < 0 ? text : text.slice(0, at)).replace(`· ${TARGET_WORD} `, `· ${TARGET_WORD.toLowerCase()} `);
    return at < 0 ? head : `${head}. ${BOX_TITLE}: ${text.slice(at + 2)}`;
  }
  return `${BOX_TITLE}: ${text.replace(new RegExp(`(^|· )${TARGET_WORD} `), `$1${TARGET_WORD.toLowerCase()} `)}`;
}

/** R-516: a working set is still open, so the card shows the live box (`liveBox`), else the finished line. PURE. */
export function liveBoxShows(g: KgProgress): boolean {
  return (g.open ?? g.next.length) > 0;
}
