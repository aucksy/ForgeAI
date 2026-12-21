/**
 * F438 part B (design D1, D2): who gets "Save as routine and finish" in the Finish sheet, and the routine's name.
 * PURE: the active workout screen reads the routines and the exercises' muscles, then asks these two.
 *
 * Owner question 2, pick A (18 Dec 2026): the save is offered only while the member has fewer than 4 routines of
 * their own, on every access level, so nobody piles up routines in the free month and meets the limit on day 31.
 * More routines stay possible from "New routine" and the workout menu.
 */
import { FREE_OWN_ROUTINES } from '@forgeai/theme';

import type { Muscle } from '../catalog/muscles';
import { PART_LABEL, PART_ORDER, type Part } from '../store/pickStore';
import { homePart } from './partExercises';

export interface RoutineSaveChoiceInput {
  /** The workout's routine id ('' or null = none). */
  routineId: string | null | undefined;
  /** That routine is still on the phone (a deleted routine counts as none). */
  routineExists: boolean;
  /** The plan day the workout started from, if any. */
  planDayId: string | null | undefined;
  /** An edit of a past workout. */
  editing: boolean;
  /** The exercises with a ticked set. */
  doneExerciseIds: readonly string[];
  /** Each own routine's exercise ids. */
  ownRoutineExerciseSets: readonly (readonly string[])[];
  /** Routines of the member's own (gym and demo routines do not count). */
  ownCount: number;
}

const sameSet = (a: readonly string[], b: readonly string[]): boolean => {
  const x = new Set(a);
  const y = new Set(b);
  return x.size === y.size && [...x].every((id) => y.has(id));
};

/** True when the Finish sheet offers "Save as routine and finish" (design D1). PURE. */
export function routineSaveChoice(i: RoutineSaveChoiceInput): boolean {
  if (typeof i.routineId === 'string' && i.routineId !== '' && i.routineExists) return false;
  if (i.planDayId) return false;
  if (i.editing) return false;
  if (i.doneExerciseIds.length === 0) return false;
  if (i.ownRoutineExerciseSets.some((set) => sameSet(set, i.doneExerciseIds))) return false;
  if (i.ownCount >= FREE_OWN_ROUTINES) return false;
  return true;
}

/** "A", "A & B", "A, B & C". */
const joinParts = (words: string[]): string =>
  words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} & ${words[words.length - 1]}`;

/**
 * The routine's name (design D2): a workout that already has a name keeps it; else the body parts of its
 * exercises in body order ("Chest & Arms", "Chest, Arms & Core", 4 or more "Full body"); no body part (cardio
 * only) gives `fallback`. " 2", " 3" is added when an own routine already has the name (case-blind). PURE.
 */
export function routineNameFor(
  exercises: readonly { muscles: { primary: readonly string[] } }[],
  takenNames: readonly string[],
  fallback: string,
  ownName?: string | null,
): string {
  const own = ownName?.trim();
  if (own) return own;
  const parts = new Set<Part>();
  for (const e of exercises) {
    const p = homePart({ muscles: { primary: [...e.muscles.primary] as Muscle[], secondary: [] } });
    if (p) parts.add(p);
  }
  const ordered = PART_ORDER.filter((p) => parts.has(p));
  if (ordered.length === 0) return fallback;
  const base = ordered.length >= 4 ? 'Full body' : joinParts(ordered.map((p) => PART_LABEL[p]));
  const taken = new Set(takenNames.map((n) => n.trim().toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; ; n += 1) {
    const name = `${base} ${n}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
}
