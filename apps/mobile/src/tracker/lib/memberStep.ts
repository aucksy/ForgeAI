/**
 * R-1143: one step of weight for this exercise, in kg. The member's own choice for machines and cables
 * (Settings -> Plates and bars -> "Machine and cable steps") counts at the keyboard, in the warm-up sets and
 * on the watch, as it does in the suggested weights (engine/progression). "Automatic" and every other
 * exercise: the exercise's own step. PURE.
 */
import type { LogType } from '../engine/logTypes';
import { machineStepKg } from '../engine/weightLadder';

export function memberStepKg(ex: { equipment?: string | null; logType?: LogType | null; incrementKg?: number | null }, machineStep: unknown): number {
  const own = ex.incrementKg != null && ex.incrementKg > 0 ? ex.incrementKg : 2.5;
  const stack = (ex.equipment === 'machine' || ex.equipment === 'cable') && (ex.logType ?? 'weight_reps') === 'weight_reps';
  return (stack ? machineStepKg(machineStep) : null) ?? own;
}
