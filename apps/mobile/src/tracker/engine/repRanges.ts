/**
 * Default rep range for an exercise added to a routine — PURE.
 *
 * Picked from the member's goal (already in the profile) and the kind of exercise
 * (already in the catalogue), so the member answers no new question. Only used for NEW
 * routine rows: a range the member or a trainer set is never overwritten.
 * Evidence: `Resources/Progressive-Overload-Research-v3.docx` §3.
 *
 * R-791 (OWNER-INBOX F254, his list 27 Nov 2026: "high ranges like 15 are often wrong" for isolation
 * moves): one-joint moves split by their FIRST muscle. Bigger muscles (chest, biceps, triceps, quads,
 * hamstrings, traps) take 8-12 like most programs, so a curl moves up after 3 x 12, not 3 x 15.
 * Shoulder raises, lats (straight-arm pulldown, pullovers: hard to load without swinging), upper and lower back, forearms, abs, obliques, glutes, both hip machines and calves keep
 * 10-15: one weight step there is a big share of the load (+2 kg on an 8 kg lateral raise is +25%) or the
 * muscle is usually trained for higher reps. Design: docs/designs/R-791.md.
 */
import type { CatalogEntry } from '@/tracker/catalog/types';
import { COARSE_OF, finerFromCoarse, type Muscle } from '@/tracker/catalog/muscles';
import type { Exercise, Goal, UserProfile } from '@/types/models';

/** Big = compound barbell lifts and the leg press; Mid = other compounds; Small = single-joint, bigger muscle;
 * SmallHigh = single-joint on a muscle trained with higher reps (R-791). */
export type ExerciseKind = 'big' | 'mid' | 'small' | 'smallHigh';

/** What every caller already has: a database exercise row, or a library entry through `rangeInputOf`. */
export type RangeInput = Pick<Exercise, 'name' | 'equipment' | 'isCompound' | 'muscleGroup'>;

/** R-791: one-joint moves on these first muscles keep 10-15 (Build muscle, Lose fat, General, "Muscle"). */
const HIGH_REP_MUSCLES: ReadonlySet<Muscle> = new Set<Muscle>([
  'front_delts',
  'side_delts',
  'rear_delts',
  'lats',
  'upper_back',
  'lower_back',
  'forearms',
  'abs',
  'obliques',
  'glutes',
  'abductors',
  'adductors',
  'calves',
]);

/** A library entry as the range rule reads it: its stored group is its first muscle's (as the database saves it). */
export function rangeInputOf(e: Pick<CatalogEntry, 'name' | 'equipment' | 'compound' | 'primary'>): RangeInput {
  return { name: e.name, equipment: e.equipment, isCompound: e.compound, muscleGroup: COARSE_OF[e.primary[0]] ?? 'core' };
}

export function exerciseKind(ex: RangeInput): ExerciseKind {
  if (!ex.isCompound) return HIGH_REP_MUSCLES.has(finerFromCoarse(ex.name, ex.muscleGroup)) ? 'smallHigh' : 'small';
  if (ex.equipment === 'barbell' || /leg press/i.test(ex.name)) return 'big';
  return 'mid';
}

type Range = { repRangeMin: number; repRangeMax: number };
const r = (repRangeMin: number, repRangeMax: number): Range => ({ repRangeMin, repRangeMax });

const MUSCLE: Record<ExerciseKind, Range> = { big: r(6, 10), mid: r(8, 12), small: r(8, 12), smallHigh: r(10, 15) };
const STRENGTH: Record<ExerciseKind, Range> = { big: r(3, 6), mid: r(6, 10), small: r(8, 12), smallHigh: r(8, 12) };
const STRENGTH_BEGINNER: Record<ExerciseKind, Range> = { big: r(5, 8), mid: r(6, 10), small: r(8, 12), smallHigh: r(8, 12) };
const GENERAL: Record<ExerciseKind, Range> = { big: r(8, 12), mid: r(8, 12), small: r(8, 12), smallHigh: r(10, 15) };

export function defaultRepRange(
  ex: RangeInput,
  goal: Goal | null | undefined,
  experience: UserProfile['experience'] | null | undefined,
): Range {
  const kind = exerciseKind(ex);
  switch (goal) {
    case 'strength':
      return (experience === 'beginner' ? STRENGTH_BEGINNER : STRENGTH)[kind];
    case 'general':
      return GENERAL[kind];
    case 'muscle':
    case 'fat_loss': // train like "build muscle" to keep muscle while dieting
      return MUSCLE[kind];
    default:
      return r(8, 12); // no profile: today's old default
  }
}

// ---------------------------------------------------------------- the member's "Rep range" setting

/**
 * Settings → Workouts → Rep range (Oct 2026, owner). "goal" (Recommended, the default): every
 * routine row keeps its own range, as before. Review fix: any other choice sets the range of
 * EVERY row (a program's, an edited one, a new one) - so the setting always does what it says.
 */
export type RepRangeChoice = 'goal' | 'strength' | 'muscle' | 'higher';

/** A choice this version knows. PURE. */
export function isRepRangeChoice(v: unknown): v is RepRangeChoice {
  return v === 'goal' || v === 'strength' || v === 'muscle' || v === 'higher';
}

/** Strength: 3–6 on the big compound lifts, 6–10 on everything else. */
const CHOICE_STRENGTH: Record<ExerciseKind, Range> = { big: r(3, 6), mid: r(6, 10), small: r(6, 10), smallHigh: r(6, 10) };
/** Muscle: 6–10 big lifts, 8–12 other compounds and bigger-muscle one-joint moves, 10–15 on the rest (R-791). */
const CHOICE_MUSCLE: Record<ExerciseKind, Range> = MUSCLE;
/** Higher reps: 12–20 on everything. */
const CHOICE_HIGHER: Record<ExerciseKind, Range> = { big: r(12, 20), mid: r(12, 20), small: r(12, 20), smallHigh: r(12, 20) };

/** The range a choice gives this exercise; null for "goal" (the routine row's own). PURE. */
export function choiceRepRange(ex: RangeInput, choice: RepRangeChoice): Range | null {
  const kind = exerciseKind(ex);
  switch (choice) {
    case 'strength':
      return CHOICE_STRENGTH[kind];
    case 'muscle':
      return CHOICE_MUSCLE[kind];
    case 'higher':
      return CHOICE_HIGHER[kind];
    default:
      return null;
  }
}

/**
 * The range in use for a routine row - the one its Target follows and every screen prints next to
 * it (review fix, Oct 2026). "Match my goal": the row's own range. Strength / Muscle / Higher
 * reps: the chosen range, on every row. PURE.
 */
export function rangeForRow(row: Range, ex: RangeInput, choice: RepRangeChoice): Range {
  const chosen = choiceRepRange(ex, choice);
  return chosen ? { repRangeMin: chosen.repRangeMin, repRangeMax: chosen.repRangeMax } : { repRangeMin: row.repRangeMin, repRangeMax: row.repRangeMax };
}
