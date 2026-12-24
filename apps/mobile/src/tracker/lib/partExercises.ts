/**
 * F438 (part A, design D6): the exercises of one body part on "Pick exercises", most common first. PURE.
 * An exercise belongs to the part of its FIRST main muscle (Deadlift's is the lower back, so it is Back,
 * not Legs). Order: its place in COMMON_FIRST (R-788 B1), then name A to Z. Hidden exercises are left out.
 */
import { BODY_AREA, type MuscleMap } from '../catalog/muscles';
import { COMMON_FIRST } from '../services/exerciseSearch';
import type { Part } from '../store/pickStore';

const AREA_PART: Record<string, Part> = { chest: 'chest', back: 'back', shoulder: 'shoulder', arm: 'arm', leg: 'leg', core: 'core' };
const COMMON_AT = new Map<string, number>(COMMON_FIRST.map((k, i) => [k, i]));

export interface PartExercise {
  id: string;
  name: string;
  muscles: MuscleMap;
  catalogKey?: string | null;
  /** F438 lab (owner, 19 Dec 2026): the equipment row on "Pick exercises" narrows each section by it. */
  equipment?: string;
}

/** The body part an exercise belongs to, or null (cardio, or no main muscle). */
export function homePart(ex: Pick<PartExercise, 'muscles'>): Part | null {
  const first = ex.muscles.primary[0];
  if (!first) return null;
  const word = BODY_AREA[first]?.[0];
  return word ? (AREA_PART[word] ?? null) : null;
}

/** Every exercise of `part`, not hidden, most common first, then A to Z. */
export function partExercises<T extends PartExercise>(all: readonly T[], part: Part, hidden: ReadonlySet<string>): T[] {
  const rank = (e: T): number => (e.catalogKey ? (COMMON_AT.get(e.catalogKey) ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER);
  return all
    .filter((e) => !hidden.has(e.id) && homePart(e) === part)
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
