/**
 * F438 (part A, task 4.2): what "Pick exercises" lists. PURE (the readers are passed in, so tests need no phone).
 *  - `readPickData`: every exercise and the hidden ones. A failed hidden read counts as none hidden (as today's
 *    list); a failed exercise read throws, and the screen shows "Couldn't load your exercises" with "Try again".
 *  - `pickSections`: one section per ticked part (all 6 when none is ticked) in body order, each the 5 most common
 *    exercises of the part, or all of them once "See all" was tapped.
 *  - F438 lab (owner, 19 Dec 2026: "two rows of pills ... the body part or the muscle, and ... the type of
 *    equipment"): `pickGears` lists the equipment pills, `pickSections(..., gear)` keeps only that equipment in
 *    every section (most common first still), and `noGearLine` says when a section has none.
 */
import type { Exercise } from '@/types/models';

import { PART_ORDER, type Part } from '../store/pickStore';
import { homePart, partExercises, type PartExercise } from './partExercises';

export type Gear = Exercise['equipment'];

/** The equipment pills, in the order of the routine "Add exercise" screen's row. */
export const GEAR_ORDER: readonly Gear[] = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'other'];

/** Member-words (19 Dec 2026): the first pill of each row. */
export const ALL_PARTS_WORD = 'All body parts';
export const ALL_GEAR_WORD = 'All equipment';

/** The line under a section's heading when the chosen equipment has no exercise of that part. */
export function noGearLine(part: Part): string {
  return `None of the ${SEE_ALL_WORD[part]} exercises use this equipment. Tap “${ALL_GEAR_WORD}” to see them again.`;
}

/** The equipment pills to show: only equipment that some body-part exercise uses (as the routine screen's row). */
export function pickGears<T extends PartExercise>(all: readonly T[], hidden: ReadonlySet<string>): Gear[] {
  const seen = new Set<string>();
  for (const e of all) if (!hidden.has(e.id) && e.equipment && homePart(e) != null) seen.add(e.equipment);
  return GEAR_ORDER.filter((g) => seen.has(g));
}

/** How many exercises a section shows before "See all <part> exercises". */
export const SECTION_FIRST = 5;

/**
 * F438 task 4.4 (owner, 18 Dec 2026: "Yes, same fix"): the words of the Pick screen's button. With no pick it reads
 * "Start workout", greyed out and disabled by the screen (the same off look as the card's greyed "Next"); with picks
 * it counts them. PURE.
 */
export function pickStartLabel(n: number): string {
  if (!(n > 0)) return 'Start workout';
  return n === 1 ? 'Start workout (1 exercise)' : `Start workout (${n} exercises)`;
}

/** The word in "See all <word> exercises". */
export const SEE_ALL_WORD: Record<Part, string> = { chest: 'chest', back: 'back', shoulder: 'shoulder', arm: 'arm', leg: 'leg', core: 'core' };

export async function readPickData<T>(read: { all: () => Promise<T[]>; hidden: () => Promise<Set<string>> }): Promise<{ all: T[]; hidden: Set<string> }> {
  const [all, hidden] = await Promise.all([read.all(), read.hidden().catch(() => new Set<string>())]);
  return { all, hidden };
}

export interface PickSection<T> {
  part: Part;
  /** The rows shown now. */
  data: T[];
  /** True while "See all <word> exercises" still has more to show. */
  more: boolean;
}

export function pickSections<T extends PartExercise>(
  all: readonly T[],
  hidden: ReadonlySet<string>,
  parts: readonly Part[],
  expanded: ReadonlySet<Part>,
  gear: Gear | null = null,
): PickSection<T>[] {
  const shown = parts.length > 0 ? PART_ORDER.filter((p) => parts.includes(p)) : PART_ORDER;
  const pool = gear ? all.filter((e) => e.equipment === gear) : all;
  return shown.map((part) => {
    const list = partExercises(pool, part, hidden);
    const open = expanded.has(part);
    return { part, data: open ? list : list.slice(0, SECTION_FIRST), more: !open && list.length > SECTION_FIRST };
  });
}

/**
 * Where a sideways pill row scrolls so the tapped pill is whole, or null when it already is. `pad` is the room kept at
 * the screen's edge. PURE.
 */
export function pillScrollTo(pill: { x: number; w: number }, row: { x: number; w: number }, pad: number): number | null {
  if (row.w <= 0) return null;
  if (pill.x - pad < row.x) return row.x > 0 ? Math.max(0, pill.x - pad) : null;
  const right = pill.x + pill.w + pad;
  return right > row.x + row.w ? right - row.w : null;
}
