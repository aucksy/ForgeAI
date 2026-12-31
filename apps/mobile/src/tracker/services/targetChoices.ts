/**
 * Oct 2026 (owner: "the suggestions must be scientific and follow two simple settings") — the
 * words of Settings → Workouts → "Weight jumps" and "Rep range". PURE (the screen draws them:
 * `components/WorkoutPrefsCard.tsx`; the rules live in `engine/progression.ts` and
 * `engine/repRanges.ts`).
 *
 * Research behind the choices: progressive-overload guidance adds about 2–10% once every set
 * reaches the top of the rep range (ACSM), and muscle grows across a wide band of reps when sets
 * end close to failure, while heavier, lower-rep work builds the most strength (Schoenfeld et al.
 * 2017 / 2021). So: three jump sizes with the middle one recommended, and the member's own goal
 * as the recommended rep range.
 */
import type { UnitSystem } from '@/lib/units';
import type { StuckChoice, WeightJump } from '../engine/progression';
import type { RepRangeChoice } from '../engine/repRanges';
import { machineStepKg, type MachineStep } from '../engine/weightLadder';
import { weightStepShown } from './setEntry';

export interface PrefChoice<T extends string> {
  value: T;
  label: string;
  /** One plain line under the label. */
  detail: string;
  /** The default, tagged "Recommended". */
  recommended?: boolean;
}

export const WEIGHT_JUMP_CHOICES: readonly PrefChoice<WeightJump>[] = [
  { value: 'small', label: 'Small', detail: 'About 2.5% more each time' },
  { value: 'standard', label: 'Standard', detail: 'About 5% more each time', recommended: true },
  { value: 'large', label: 'Large', detail: 'About 10% more each time' },
];

/** The line under "Weight jumps" (the row and the sheet). */
export const WEIGHT_JUMP_HELP = "How much to add when you reach the top of your reps. On barbell lifts we use your gym's smallest plates.";

export const REP_RANGE_CHOICES: readonly PrefChoice<RepRangeChoice>[] = [
  { value: 'goal', label: 'Match my goal', detail: 'Each exercise keeps the range in its routine', recommended: true },
  { value: 'strength', label: 'Strength', detail: '3–6 reps on big compound lifts, 6–10 on the rest' },
  { value: 'muscle', label: 'Muscle', detail: '6–10 reps on big lifts like squats, 8–12 on most, 10–15 on small moves like shoulder raises and calves' },
  { value: 'higher', label: 'Higher reps', detail: '12–20 reps on every exercise' },
];

/**
 * R-308 (owner, 3 Nov 2026): Settings → More workout choices → "When I'm stuck at a weight". Never
 * a weight drop by itself unless the member picks it.
 */
export const STUCK_CHOICES: readonly PrefChoice<StuckChoice>[] = [
  { value: 'ask', label: 'Ask me', detail: 'The exercise card offers a lighter weight. You choose.', recommended: true },
  { value: 'auto', label: 'Step back by itself', detail: 'The app picks a lighter weight for you.' },
  { value: 'never', label: 'Never suggest it', detail: 'Keep the weight and keep adding reps.' },
];

/** The line under "When I'm stuck at a weight" (the sheet). */
export const STUCK_HELP = 'Stuck means 4 workouts at the same weight with no progress.';
/**
 * Fresh-eyes review (5 Nov 2026): the sheet's subtitle stops at 3 lines, so the second sentence was
 * cut ("with more r…"). It now sits under the choices, where it wraps in full.
 */
export const STUCK_WHY = 'A slightly lighter weight with more reps often gets you moving again.';

/**
 * F194 (owner R-352, 5 Nov 2026): Settings -> Plates and bars -> "Machine and cable steps". Learn =
 * today's guess from the weights logged on each machine or cable; 2.5 kg / 5 kg = the gym's stacks.
 */
export const MACHINE_STEP_CHOICES: readonly PrefChoice<MachineStep>[] = [
  { value: 'learn', label: 'Automatic', detail: "The app learns each machine's steps from the weights you log.", recommended: true },
  { value: 'kg2_5', label: '2.5 kg', detail: "Your gym's machines and cables go up 2.5 kg at a time." },
  { value: 'kg5', label: '5 kg', detail: "Your gym's machines and cables go up 5 kg at a time." },
];

/** The line under the sheet's title: what the choice is about. */
export const MACHINE_STEP_HELP = "How much the weight goes up on your gym's machines and cables.";
/** Said under the choices: what the app does with it, and what it leaves alone. */
export const MACHINE_STEP_WHY = 'The app then suggests only weights your machines and cables really have. Barbells and dumbbells keep their own steps.';

/**
 * R-1145: the same place while the app is in pounds. The choice counts there as the nearest pound step, for the buttons,
 * the warm-up sets and the watch (lib/memberStep.ts); the suggested weights use the chosen step in kilograms only.
 */
export const MACHINE_STEP_WHY_POUNDS =
  'In pounds, 2.5 kg counts as 5 lb and 5 kg counts as 10 lb for the + and − buttons and the warm-up sets. The suggested weights follow the weights you log. Barbells and dumbbells keep their own steps.';

/** The line under "Rep range" (the row and the sheet). */
export const REP_RANGE_HELP = 'Muscle grows in any of these if you finish close to your limit. Strength likes fewer reps.';
/** Said once in the sheet (review fix): what "Match my goal" and the other choices do to a routine's ranges. */
export const REP_RANGE_KEEP = 'Match my goal keeps the range each exercise has in its routine. Any other choice sets the range for every exercise.';

/** The choice's label for a value (the first choice for one this version does not know). PURE. */
export function choiceLabel<T extends string>(choices: readonly PrefChoice<T>[], value: T): string {
  return (choices.find((c) => c.value === value) ?? choices[0]).label;
}

/** The chosen value's one plain line (shown under the row; the longer why lives in the sheet). PURE. */
export function choiceDetail<T extends string>(choices: readonly PrefChoice<T>[], value: T): string {
  return (choices.find((c) => c.value === value) ?? choices[0]).detail;
}

/** R-1414: said under the row while it is on Automatic and the plates that are on say the step. */
export const MACHINE_STEP_FROM_PLATES = 'Most machines and cables go up 5 kg at a time, because your smaller plates are off. Tap to change it.';

/**
 * R-1145: the line of the row "Machine and cable steps", in the member's own unit. R-1414: `plateKg` = the step that
 * the plates say (`plateMachineStepKg`), read on Automatic only. PURE.
 */
export function machineStepLine(step: MachineStep, units: UnitSystem, plateKg: number | null = null): string {
  const kg = machineStepKg(step) ?? plateKg;
  if (machineStepKg(step) == null && plateKg != null && units !== 'imperial') return MACHINE_STEP_FROM_PLATES;
  if (units !== 'imperial' || kg == null) return choiceDetail(MACHINE_STEP_CHOICES, step);
  return `In pounds, the + and − buttons and the warm-up sets use steps of ${weightStepShown(kg, units)} lb on machines and cables.`;
}
