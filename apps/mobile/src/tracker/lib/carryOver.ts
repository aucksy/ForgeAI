/**
 * R-750 (F249, owner observation O-06, 27 Nov 2026: "When replacing an exercise with a similar one, a simple option to
 * carry over the old exercise's past data."). PURE.
 *
 * When a member swaps a card in a live workout for an exercise they have never logged, the swap sheet's switch
 * ("Use my <old move> numbers", on by default) keeps the old move's numbers with the new card as `startFrom`:
 *  - a line on the card, information only: "Your Bench Press · 3 Oct: 60 kg × 8, 8, 7" (the kg only for a close
 *    variation below; reps only for every other pair; nothing for a timed or distance move);
 *  - grey hints in the boxes (and so the watch's next-set numbers) ONLY for a close variation: 70% of each old
 *    set rounded DOWN to a weight the member can load, never above the old set, the same reps.
 * PREVIOUS, history, records and past workouts never see any of it (docs/designs/R-750.md).
 *
 * Member safety (G2 review, 30 Nov 2026): a generic "same equipment" rule put a rack pull's weight on a deadlift
 * and an air squat's reps on a pistol squat. So the hints come only from the hand-made list below: no hinge, no
 * harder version, no one-side move, no machine or cable, no chin-up -> pull-up.
 */
import { KG_PER_LB } from '@/lib/units';
import { catalogEntry } from '@/tracker/catalog/exerciseCatalog';
import { dumbbellSeries, kgToUnit, unitToKg } from '@/tracker/engine/weightLadder';
import { convertCounting, type LoadMode, type LogType } from '@/tracker/engine/logTypes';
import type { UnitSystem } from '@/types/models';
import type { PrevSet } from '@/tracker/store/activeWorkoutStore';

/** Each hint is this share of the old set's weight, before rounding down. */
export const START_SHARE = 0.7;

/**
 * Old numbers older than this many days give the line only, no weight hints. The app's own "long break" (progression
 * LONG_BREAK_DAYS, 42); a test keeps the two equal.
 */
export const START_MAX_AGE_DAYS = 42;

type GroupKind = 'weight' | 'reps';

interface CloseGroup {
  id: string;
  kind: GroupKind;
  keys: readonly string[];
}

/** The close variations (catalog keys). Both moves in one group = hints; anything else = the line only. */
export const CLOSE_GROUPS: readonly CloseGroup[] = [
  { id: 'bb_bench', kind: 'weight', keys: ['barbell_bench_press', 'incline_barbell_press', 'decline_barbell_bench_press', 'wide_grip_bench_press'] },
  { id: 'bb_squat', kind: 'weight', keys: ['barbell_back_squat', 'front_squat', 'pause_squat', 'box_squat'] },
  { id: 'bb_ohp', kind: 'weight', keys: ['overhead_press', 'seated_barbell_shoulder_press'] },
  { id: 'bb_row', kind: 'weight', keys: ['barbell_row', 'pendlay_row', 'reverse_grip_barbell_row'] },
  {
    id: 'bb_curl',
    kind: 'weight',
    keys: ['barbell_curl', 'ez_bar_curl', 'wide_grip_barbell_curl', 'close_grip_barbell_curl', 'wide_grip_ez_bar_curl', 'close_grip_ez_bar_curl'],
  },
  { id: 'bb_skull', kind: 'weight', keys: ['barbell_skull_crusher', 'ez_bar_skull_crusher', 'incline_barbell_skull_crusher', 'decline_ez_bar_skull_crusher'] },
  {
    id: 'db_press',
    kind: 'weight',
    keys: [
      'dumbbell_bench_press',
      'incline_dumbbell_press',
      'decline_dumbbell_press',
      'dumbbell_floor_press',
      'neutral_grip_dumbbell_press',
      'incline_neutral_grip_dumbbell_press',
    ],
  },
  { id: 'db_shoulder', kind: 'weight', keys: ['dumbbell_shoulder_press', 'standing_dumbbell_shoulder_press', 'arnold_press'] },
  { id: 'db_lateral', kind: 'weight', keys: ['lateral_raise', 'seated_lateral_raise'] },
  {
    id: 'db_curl',
    kind: 'weight',
    keys: [
      'dumbbell_curl',
      'hammer_curl',
      'seated_dumbbell_curl',
      'alternating_dumbbell_curl',
      'alternating_hammer_curl',
      'seated_hammer_curl',
      'cross_body_hammer_curl',
    ],
  },
  { id: 'db_row', kind: 'weight', keys: ['dumbbell_bent_over_row', 'chest_supported_dumbbell_row'] },
  { id: 'db_skull', kind: 'weight', keys: ['dumbbell_skull_crusher', 'incline_dumbbell_skull_crusher', 'decline_dumbbell_skull_crusher'] },
  { id: 'pull_up', kind: 'reps', keys: ['pull_up', 'neutral_grip_pull_up'] },
  { id: 'push_up', kind: 'reps', keys: ['push_up', 'wide_push_up'] },
  { id: 'dip', kind: 'reps', keys: ['chest_dip', 'triceps_dip'] },
];

const GROUP_OF = new Map<string, CloseGroup>();
for (const g of CLOSE_GROUPS) for (const k of g.keys) GROUP_OF.set(k, g);

/** The close-variation group of a catalog exercise (null = none, e.g. a member's own exercise). */
export function closeGroupOf(catalogKey: string | null | undefined): string | null {
  return catalogKey ? GROUP_OF.get(catalogKey)?.id ?? null : null;
}

function groupById(id: string | null): CloseGroup | null {
  return id ? CLOSE_GROUPS.find((g) => g.id === id) ?? null : null;
}

/** One side of a swap, as the card knows it. */
export interface StartSide {
  /** Close-variation group (from `closeGroupOf`), null = none. Never an exercise id. */
  group: string | null;
  equipment: string | null | undefined;
  logType?: LogType;
  loadMode?: LoadMode;
}

/** What the new card keeps (docs/designs/R-750.md section 9). Optional on the draft; old drafts have none. */
export interface StartFrom {
  /** The SOURCE move's group (kept so a chain is judged on the move the numbers came from). */
  group: string | null;
  equipment: string | null;
  logType: LogType;
  loadMode: LoadMode;
  name: string;
  dateISO: string;
  /** The source's working sets, typed form, in its own Counting (for the line and a chain). */
  raw: PrevSet[];
  /** Safe hints for the new card's rows ([] = the line only). Read by the fill path, never by PREVIOUS. */
  hints: PrevSet[];
  /** The line may show the old kg (a close variation); else reps only. */
  showKg: boolean;
}

const countsReps = (lt: LogType): boolean => lt === 'weight_reps' || lt === 'reps' || lt === 'weighted' || lt === 'assisted';

function daysBetween(fromISO: string, toISO: string): number {
  const a = Date.UTC(+fromISO.slice(0, 4), +fromISO.slice(5, 7) - 1, +fromISO.slice(8, 10));
  const b = Date.UTC(+toISO.slice(0, 4), +toISO.slice(5, 7) - 1, +toISO.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

/** The empty bar (kg) in the member's unit: 20 kg, or 45 lb. */
export function emptyBarKg(units: UnitSystem): number {
  return units === 'imperial' ? 45 * KG_PER_LB : 20;
}

/**
 * One old working set -> the new card's starting weight (kg, typed form): 70% rounded DOWN to a weight the member
 * can load in their unit; a barbell set that was at least an empty bar never goes below the empty bar; never above
 * the old set. 0 = no weight hint for this row (nothing lighter to load).
 */
export function startWeightKg(oldKg: number, equipment: string | null | undefined, units: UnitSystem, mode: LoadMode = 'one'): number {
  if (!(oldKg > 0)) return 0;
  // G5 review (B3, 30 Nov 2026): dumbbells counted as the pair's total ("Weight as typed") are rounded per dumbbell, then
  // doubled, so each hand gets a real dumbbell (40 kg total -> 2 x 12.5 kg = 25, never 27.5 = 13.75 a hand).
  if (equipment === 'dumbbell' && mode === 'one') return 2 * startWeightKg(oldKg / 2, equipment, units, 'both');
  const target = oldKg * START_SHARE;
  // The heaviest weight at or below the target that the gym has: the 2.5 kg / 5 lb grid (two of the smallest plates),
  // and for dumbbells also a common rack. G4 CI (30 Nov 2026): the engine's floorRungKg keeps any round number as it
  // is (42 kg stayed 42 kg), so the floor is taken here, as the examples table's twin takes it.
  const w = kgToUnit(target, units);
  const step = units === 'imperial' ? 5 : 2.5;
  const pool = equipment === 'dumbbell' ? [...dumbbellSeries(units)] : [];
  pool.push(Math.floor((w + 1e-6) / step) * step);
  let best = 0;
  for (const r of pool) if (r > 1e-6 && r <= w + 1e-6 && r > best) best = r;
  let kg = best > 0 ? unitToKg(best, units) : 0;
  if (!(kg > 0) || kg > target + 1e-6) kg = 0;
  // Numbers coach (G3, 30 Nov 2026): nothing lighter to load means the same weight (a 2.5 kg dumbbell stays 2.5 kg,
  // never blank); a barbell never goes below the empty bar, or below a lighter technique bar the member used.
  if (equipment === 'barbell') kg = Math.max(kg, Math.min(emptyBarKg(units), oldKg));
  else if (kg === 0) kg = oldKg;
  return Math.min(kg, oldKg);
}

/**
 * Build `startFrom` for a swap, or null when nothing would show (no old sets, or a move that does not count reps on
 * either side). `sets` are the source's working sets (typed form, the source card's Counting; sets logged in another
 * Counting already left out by the caller).
 */
export function buildStartFrom(
  src: StartSide & { name: string; dateISO: string; sets: readonly PrevSet[] },
  to: StartSide,
  opts: { units: UnitSystem; todayISO: string; easyWeek?: boolean },
): StartFrom | null {
  const srcLt: LogType = src.logType ?? 'weight_reps';
  const toLt: LogType = to.logType ?? 'weight_reps';
  if (!countsReps(srcLt) || !countsReps(toLt)) return null;
  const srcMode: LoadMode = src.loadMode ?? 'one';
  // A set logged in another Counting is turned into the card's Counting (45 kg as a pair = 22.5 kg each), never dropped.
  const raw: PrevSet[] = src.sets
    .filter((p) => p.reps > 0)
    .map(({ counting, ...p }) => (counting != null && counting !== srcMode ? { ...p, weightKg: convertCounting(p.weightKg, counting, srcMode) } : { ...p }));
  if (raw.length === 0) return null;
  const g = groupById(src.group);
  // Same close-variation group, equipment, log type and Counting: the line may show the old weight (also an assist
  // or a belt's added weight). Hints need the plain log type on top (an assist's 70% would be HARDER).
  const sameKind =
    g != null &&
    src.group === to.group &&
    (src.equipment ?? null) === (to.equipment ?? null) &&
    srcLt === toLt &&
    srcMode === (to.loadMode ?? 'one');
  const close = sameKind && srcLt === (g.kind === 'weight' ? 'weight_reps' : 'reps');
  // Numbers coach: a bodyweight move's reps on a different move (air squat -> pistol squat) read as a goal; no line.
  if (!sameKind && (srcLt === 'reps' || toLt === 'reps')) return null;
  let hints: PrevSet[] = [];
  if (close && g && !opts.easyWeek) {
    if (g.kind === 'reps') {
      hints = raw.map((p) => ({ weightKg: 0, reps: p.reps, ...(p.setType ? { setType: p.setType } : {}) }));
    } else if (daysBetween(src.dateISO, opts.todayISO) <= START_MAX_AGE_DAYS) {
      hints = raw.map((p) => ({
        weightKg: startWeightKg(p.weightKg, src.equipment, opts.units, srcMode),
        reps: p.reps,
        ...(p.setType ? { setType: p.setType } : {}),
      }));
    }
  }
  return {
    group: src.group,
    equipment: src.equipment ?? null,
    logType: srcLt,
    loadMode: src.loadMode ?? 'one',
    name: src.name,
    dateISO: src.dateISO,
    raw,
    hints,
    showKg: sameKind && (srcLt !== 'reps'),
  };
}

/**
 * G5 review (B1, 30 Nov 2026): would picking any of these catalog exercises carry something (a line or hints)? The swap
 * sheet shows its switch only then, so the member never flips a switch that does nothing (Push-Up -> a decline push-up,
 * a bench press -> a plank). Judged on each exercise's catalog defaults; an exercise with numbers of its own still
 * starts from those. PURE.
 */
export function carriesToAny(
  src: StartSide & { name: string; dateISO: string; sets: readonly PrevSet[] },
  keys: readonly string[],
  opts: { units: UnitSystem; todayISO: string },
): boolean {
  return keys.some((k) => {
    const c = catalogEntry(k);
    return c != null && buildStartFrom(src, { group: closeGroupOf(k), equipment: c.equipment, logType: c.type, loadMode: c.loadMode }, opts) != null;
  });
}
