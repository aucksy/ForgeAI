/**
 * R-1143: one step of weight for this exercise, in kg. The member's own choice for machines and cables
 * (Settings -> Plates and bars -> "Machine and cable steps") counts at the keyboard, in the warm-up sets and
 * on the watch, as it does in the suggested weights (engine/progression). "Automatic" and every other
 * exercise: the exercise's own step. R-1414: with the small plates off (`gym`), a barbell, and on "Automatic" a
 * machine or cable, never moves by less than the plates that are on. PURE.
 */
import type { LogType } from '../engine/logTypes';
import { machineStepKg } from '../engine/weightLadder';
import { gymStepKg, plateMachineStepKg, type GymPlates } from '../services/plateMath';

export function memberStepKg(
  ex: { equipment?: string | null; logType?: LogType | null; incrementKg?: number | null; name?: string | null },
  machineStep: unknown,
  gym: GymPlates | null = null,
): number {
  const own = ex.incrementKg != null && ex.incrementKg > 0 ? ex.incrementKg : 2.5;
  const lifts = (ex.logType ?? 'weight_reps') === 'weight_reps';
  const stack = (ex.equipment === 'machine' || ex.equipment === 'cable') && lifts;
  if (ex.equipment === 'barbell' && lifts && gym && gym.platesKg.length > 0) return Math.max(own, gymStepKg(gym));
  if (!stack) return own;
  return machineStepKg(machineStep) ?? Math.max(own, plateMachineStepKg(gym, ex.name) ?? 0);
}
