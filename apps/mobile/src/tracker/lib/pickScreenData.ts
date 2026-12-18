/**
 * F438 (part A, task 4.2): what "Pick exercises" lists. PURE (the readers are passed in, so tests need no phone).
 *  - `readPickData`: every exercise and the hidden ones. A failed hidden read counts as none hidden (as today's
 *    list); a failed exercise read throws, and the screen shows "Couldn't load your exercises" with "Try again".
 *  - `pickSections`: one section per ticked part (all 6 when none is ticked) in body order, each the 5 most common
 *    exercises of the part, or all of them once "See all" was tapped.
 */
import { PART_ORDER, type Part } from '../store/pickStore';
import { partExercises, type PartExercise } from './partExercises';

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
): PickSection<T>[] {
  const shown = parts.length > 0 ? PART_ORDER.filter((p) => parts.includes(p)) : PART_ORDER;
  return shown.map((part) => {
    const list = partExercises(all, part, hidden);
    const open = expanded.has(part);
    return { part, data: open ? list : list.slice(0, SECTION_FIRST), more: !open && list.length > SECTION_FIRST };
  });
}
