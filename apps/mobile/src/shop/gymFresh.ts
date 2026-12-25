/**
 * R-1136 (D1): "the gym said that this changed". The gym's pop-up says that a workout plan, a diet plan or a
 * measurement changed; the page behind it then reads the gym at once, not after its 10 minutes. One number per kind goes
 * up with each such pop-up (tapped, arrived on Android with the app alive, or on iPhone with the app in front); the reads (gymPlansSync.ts,
 * gymBodySync.ts) say which number their good answer covered.
 * A TAP on a workout plan's pop-up also keeps the gym that it named: only a tap brings a deleted plan back (gymPlanSteps.ts).
 * Memory only: after the app was closed, each page asks the gym anyway.
 */
import { create } from 'zustand';

import { gymIdFromTap, noteKindFromTap } from './pushPlan';

export type FreshKind = 'workout_plan' | 'diet_plan' | 'measurement';
const KINDS: readonly string[] = ['workout_plan', 'diet_plan', 'measurement'];

/** How often the gym said so in this app run. A screen that is open reads again when its number goes up. */
export const useGymFresh = create<Record<FreshKind, number>>(() => ({ workout_plan: 0, diet_plan: 0, measurement: 0 }));
/** The number that the newest good answer covered. */
const covered: Record<FreshKind, number> = { workout_plan: 0, diet_plan: 0, measurement: 0 };
/** The newest TAP on a workout_plan pop-up: its number, and the gym that it named ('' = it named none). */
let planTap: { n: number; gymId: string } | null = null;

/** The number now. */
export function freshNumber(kind: FreshKind): number {
  return useGymFresh.getState()[kind];
}

/** The gym said so after the newest good answer: read again, also inside the 10 minutes. */
export function freshWanted(kind: FreshKind): boolean {
  return freshNumber(kind) > covered[kind];
}

/** A pop-up was tapped, or it arrived. Every other pop-up (a workout reminder, an order, a reply) changes nothing. */
export function gymSaidChanged(data: unknown, tapped: boolean): void {
  const kind = noteKindFromTap(data);
  if (kind === null || !KINDS.includes(kind)) return;
  const k = kind as FreshKind;
  const n = freshNumber(k) + 1;
  // The tap first: a page that is open reads the gym inside setState.
  if (tapped && k === 'workout_plan') planTap = { n, gymId: gymIdFromTap(data) };
  useGymFresh.setState((s) => ({ ...s, [k]: n }));
}

/** The gym answered a read that started at number `n`. */
export function freshCovered(kind: FreshKind, n: number): void {
  covered[kind] = Math.max(covered[kind], n);
  if (kind === 'workout_plan' && planTap && n >= planTap.n) planTap = null;
}

/** The gym of the tap that waits ('' = it named none); null = no tap waits. */
export function planTapGym(): string | null {
  return planTap ? planTap.gymId : null;
}

/** Tests only. */
export function resetGymFreshForTests(): void {
  useGymFresh.setState({ workout_plan: 0, diet_plan: 0, measurement: 0 });
  covered.workout_plan = 0;
  covered.diet_plan = 0;
  covered.measurement = 0;
  planTap = null;
}
