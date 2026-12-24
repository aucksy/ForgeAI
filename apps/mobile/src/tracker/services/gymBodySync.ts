/**
 * Measurements the gym's trainer took and the gym's diet plans (R-120, 24 Oct 2026): asked from the
 * gym and kept on the phone, the way the gym's workout plans "appear by themselves"
 * (gymPlansSync.ts). Asked when the Body page or the Gym tab opens, at most every 10 minutes (a pull
 * to refresh can ask sooner, and so does the gym's pop-up about a change, R-1136, shop/gymFresh.ts). Kept in AsyncStorage, so both still show offline after
 * the first answer. Offline, an older server (no 0035) or a "see the desk" answer change nothing.
 * Rules (who wins on a day, what stays after leaving): shop/gymBody.ts. Never throws.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { hasFeature } from '@forgeai/theme';

import { apiGymDiets, apiGymMeasures } from '@/shop/gymApi';
import { freshCovered, freshNumber, freshWanted } from '@/shop/gymFresh';
import {
  parseGymDietsCopy,
  parseGymMeasuresStore,
  withGymAnswer,
  type GymDietsCopy,
  type GymMeasuresStore,
  type GymProblem,
} from '@/shop/gymBody';
import { beginGymJob, GymJobStopped } from '@/shop/gymJob';
import type { GymLink } from '@/shop/types';

/** The gym's measurements, by gym (kept after leaving the gym). Erase all data removes it. */
export const GYM_MEASURES_KEY = 'forgeai-gym-measures';
/** The gym's diet plans (the last answer). Leaving the gym or Erase all data removes it. */
export const GYM_DIETS_KEY = 'forgeai-gym-diets';
/** At most this often (ms) on its own. */
export const GYM_BODY_EVERY_MS = 10 * 60 * 1000;

const lastAsked = new Map<string, { key: string; at: number }>();

/** R-1136: the number of the newest read of each slot that started. */
const newest = new Map<string, number>();
/** R-1136: the number of the newest read of each slot with a GOOD answer. An older answer that lands later never writes over it. */
const newestGood = new Map<string, number>();

/** May this read start now? Its number, or null: asked too short ago. `wanted`: the gym's pop-up said that it changed. */
function due(what: string, link: GymLink, now: number, force: boolean | undefined, wanted: boolean): number | null {
  const last = lastAsked.get(what);
  if (!force && !wanted && last?.key === link.memberKey && now - last.at < GYM_BODY_EVERY_MS) return null;
  lastAsked.set(what, { key: link.memberKey, at: now });
  const no = (newest.get(what) ?? 0) + 1;
  newest.set(what, no);
  return no;
}

/** A read of this slot that started after read `no` had a good answer. One that failed takes nothing from read `no`. */
const overtaken = (what: string, no: number): boolean => (newestGood.get(what) ?? 0) > no;

/**
 * R-764 (D-46): a failure for no internet (or no answer in time) does not count as asked, so the
 * next look asks again instead of waiting 10 minutes. A server error still waits (no hammering).
 * True when the gym did answer (R-1136: its pop-up's mark is then done), false for no internet or no answer in time.
 */
function quietFail(what: string, slot: string, no: number, r: { ok: false } & ({ missing: true } | { error: { kind: string } })): boolean {
  if ('missing' in r) return true;
  if (r.error.kind === 'offline' || r.error.kind === 'timeout') {
    // An older read that fails says nothing about the newer one on its way.
    if (newest.get(slot) === no) lastAsked.delete(slot);
    return false;
  }
  console.warn(`[ForgeErr] gym ${what}`, r.error);
  return true;
}

/** R-1132: the phone, the account or the gym changed while the gym answered: nothing was kept, and the next look asks again. */
function stopped(slot: string, e: unknown): boolean {
  if (!(e instanceof GymJobStopped)) return false;
  lastAsked.delete(slot);
  return true;
}

// ------------------------------------------------------------------ measurements

export async function readGymMeasures(): Promise<GymMeasuresStore> {
  try {
    return parseGymMeasuresStore(await AsyncStorage.getItem(GYM_MEASURES_KEY));
  } catch (e) {
    console.warn('[ForgeErr] gym measurements: reading the kept copy', e);
    return {};
  }
}

/** Ask the gym and keep its answer. True when the kept copy changed. */
export async function syncGymMeasures(link: GymLink | null, opts: { force?: boolean; now?: number } = {}): Promise<boolean> {
  if (!link) return false;
  // T66: body measurements from the trainer are Pro (always allowed while PLAN_GATE_ON is off).
  if (!hasFeature(link, 'trainerPlans')) return false;
  const now = opts.now ?? Date.now();
  const no = due('measures', link, now, opts.force, freshWanted('measurement'));
  if (no === null) return false;
  const n = freshNumber('measurement');
  const stillMine = beginGymJob(link.memberKey);
  try {
    const r = await apiGymMeasures(link.memberKey);
    if (overtaken('measures', no)) return false;
    if (!r.ok) {
      if (quietFail('measurements', 'measures', no, r)) freshCovered('measurement', n);
      return false;
    }
    if (!r.data.ok) {
      freshCovered('measurement', n);
      return false;
    }
    newestGood.set('measures', no);
    const before = await readGymMeasures();
    if (overtaken('measures', no)) return false;
    const old = before[r.data.gymId];
    const next = withGymAnswer(before, r.data, now);
    const changed = !old || old.gymName !== r.data.gymName || JSON.stringify(old.days) !== JSON.stringify(r.data.days);
    await stillMine();
    if (overtaken('measures', no)) return false; // a newer answer came during the look above
    await AsyncStorage.setItem(GYM_MEASURES_KEY, JSON.stringify(next));
    freshCovered('measurement', n);
    return changed;
  } catch (e) {
    if (stopped('measures', e)) return false;
    console.warn('[ForgeErr] gym measurements: saving', e);
    return false;
  }
}

// ------------------------------------------------------------------ diet plans

/** The kept diet plans of this gym, or null (none kept, or another gym's). */
export async function readGymDiets(link: GymLink | null): Promise<GymDietsCopy | null> {
  if (!link) return null;
  try {
    const c = parseGymDietsCopy(await AsyncStorage.getItem(GYM_DIETS_KEY));
    return c && c.gymId === link.gymId ? c : null;
  } catch (e) {
    console.warn('[ForgeErr] gym diet plans: reading the kept copy', e);
    return null;
  }
}

/** The newest ask for the diet plans ended with no answer (no internet, no answer in time, a server error). */
let dietsFailed = false;

export type DietSync =
  /** The gym answered: its plans now (possibly none). */
  | { kind: 'fresh'; copy: GymDietsCopy }
  /** The gym needs one check-in at the desk first (or the like). */
  | { kind: 'problem'; problem: GymProblem }
  /** Not asked (too soon), offline, or the server has no diet plans yet: keep showing the kept copy. `failed`: the newest ask found no answer. */
  | { kind: 'kept'; failed?: true };

/** Ask the gym for its diet plans and keep them. */
export async function syncGymDiets(link: GymLink | null, opts: { force?: boolean; now?: number } = {}): Promise<DietSync> {
  if (!link) return { kind: 'kept' };
  // T66: diet plans from the trainer are Pro (always allowed while PLAN_GATE_ON is off).
  if (!hasFeature(link, 'trainerPlans')) return { kind: 'kept' };
  const now = opts.now ?? Date.now();
  const no = due('diets', link, now, opts.force, freshWanted('diet_plan'));
  // Too soon after an ask that failed (the Gym tab's own, too): still no answer.
  if (no === null) return dietsFailed ? { kind: 'kept', failed: true } : { kind: 'kept' };
  const n = freshNumber('diet_plan');
  const stillMine = beginGymJob(link.memberKey);
  try {
    const r = await apiGymDiets(link.memberKey);
    if (overtaken('diets', no)) return { kind: 'kept' };
    if (!r.ok) {
      if (quietFail('diet plans', 'diets', no, r)) freshCovered('diet_plan', n);
      dietsFailed = !('missing' in r);
      return dietsFailed ? { kind: 'kept', failed: true } : { kind: 'kept' };
    }
    dietsFailed = false;
    if (!r.data.ok) {
      freshCovered('diet_plan', n);
      return { kind: 'problem', problem: r.data.problem };
    }
    newestGood.set('diets', no);
    const copy: GymDietsCopy = { gymId: r.data.gymId, gymName: r.data.gymName, plans: r.data.plans, at: now };
    await stillMine();
    if (overtaken('diets', no)) return { kind: 'kept' }; // a newer answer came during the look above
    await AsyncStorage.setItem(GYM_DIETS_KEY, JSON.stringify(copy));
    freshCovered('diet_plan', n);
    return { kind: 'fresh', copy };
  } catch (e) {
    if (stopped('diets', e)) return { kind: 'kept' };
    console.warn('[ForgeErr] gym diet plans: saving', e);
    return { kind: 'kept', failed: true };
  }
}

/** Leaving the gym: its diet plans go (the measurements stay: they are about the member's own body). */
export async function forgetGymDiets(): Promise<void> {
  lastAsked.delete('diets');
  dietsFailed = false;
  await AsyncStorage.removeItem(GYM_DIETS_KEY);
}

/** Tests only. */
export function resetGymBodySyncForTests(): void {
  lastAsked.clear();
  newest.clear();
  newestGood.clear();
  dietsFailed = false;
}
