/**
 * R-721 (owner, 30 Nov 2026): Basic has up to 4 routines of the member's own; MettleUp Plus (free through a gym
 * that uses MettleUp) has no limit. Routines from the gym (the gym's plans, a trainer's, the workout of the day)
 * never count, and nothing is ever deleted or hidden: only adding past the limit is refused.
 *
 * This file is the store's side: the count, what "adding" means, and the refusal the routine store throws INSIDE
 * its queued write job (so two quick taps at 3 routines cannot make 5). The pop-up a screen shows is in
 * routineLimitPrompt.ts. The rule itself is `ownRoutinesWouldGoOver` in packages/theme (iPhone: never refused,
 * because accessOf answers everything open there). Never refuses on a doubt (a failed count = nothing refused).
 */
import { FREE_OWN_ROUTINES, ownRoutinesWouldGoOver, type MemberAccess } from '@forgeai/theme';

import { getDb } from '@/db';

import { memberAccessNow } from './memberPlanStore';

/**
 * A folder from the gym (its `settings` JSON carries "fromGym", also once the gym removed it): never counted.
 * The same test the backup uses (backupRestore.ts: settings LIKE '%"fromGym"%'). PURE.
 */
export function isGymFolder(settings: string | null | undefined): boolean {
  return typeof settings === 'string' && settings.includes('"fromGym"');
}

/** Where a routine is written. */
export type RoutineWrite =
  | { kind: 'new'; into: 'own' | 'gym' }
  | { kind: 'folder'; routines: number }
  | { kind: 'update'; before: number; after: number }
  | { kind: 'move'; from: 'own' | 'gym'; to: 'own' | 'gym' };

/**
 * How many routines of the member's own a write adds, counted by the folder a routine LANDS in: a new or
 * duplicated routine in a gym folder adds 0; a new folder adds all of its routines; a folder brought in again
 * adds only what it grew by; a routine moved out of a gym folder into the member's own adds 1. PURE.
 */
export function routinesAdded(w: RoutineWrite): number {
  switch (w.kind) {
    case 'new':
      return w.into === 'own' ? 1 : 0;
    case 'folder':
      return Math.max(0, Math.floor(w.routines));
    case 'update':
      return Math.max(0, Math.floor(w.after) - Math.floor(w.before));
    case 'move':
      return w.from === 'gym' && w.to === 'own' ? 1 : 0;
  }
}

/** The routine store's refusal: `have` routines of the member's own now, `adding` more asked for. */
export class RoutineLimitError extends Error {
  readonly have: number;
  readonly adding: number;
  constructor(have: number, adding: number) {
    super(`Basic allows ${FREE_OWN_ROUTINES} routines of your own (have ${have}, adding ${adding})`);
    this.name = 'RoutineLimitError';
    this.have = have;
    this.adding = adding;
  }
}

/** Is this the routine store's refusal? (By name too, in case an error crossed a module copy.) PURE. */
export function isRoutineLimitError(e: unknown): e is RoutineLimitError {
  return e instanceof RoutineLimitError || (e instanceof Error && e.name === 'RoutineLimitError');
}

/** Routines in folders that did not come from a gym. Call inside the caller's queued job, or for a pre-check. */
export async function countOwnRoutines(): Promise<number> {
  const r = await getDb().getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM plan_days pd JOIN workout_plans wp ON wp.id = pd.plan_id
      WHERE wp.settings IS NULL OR wp.settings NOT LIKE '%"fromGym"%'`,
  );
  return r?.n ?? 0;
}

/** Is this folder one of the member's own (not the gym's)? A folder that cannot be read counts as own. */
export async function folderKind(folderId: string): Promise<'own' | 'gym'> {
  const r = await getDb().getFirstAsync<{ settings: string | null }>('SELECT settings FROM workout_plans WHERE id = ?', [folderId]);
  return isGymFolder(r?.settings ?? null) ? 'gym' : 'own';
}

/** Who gets what now, or everything open when it cannot be read (never refuse on a doubt). */
function accessNow(): MemberAccess {
  try {
    return memberAccessNow();
  } catch {
    return { all: true, why: 'off' };
  }
}

/**
 * The store's check BEFORE a write that adds `adding` routines of the member's own (inside its queued job).
 * Throws RoutineLimitError when Basic would go over; a failed count refuses nothing.
 */
export async function refuseIfOverUnqueued(adding: number): Promise<void> {
  if (adding <= 0) return;
  const a = accessNow();
  if (a.all) return;
  let have: number;
  try {
    have = await countOwnRoutines();
  } catch (e) {
    console.warn('[plan] routine count failed; nothing is limited', e);
    return;
  }
  if (ownRoutinesWouldGoOver(a, have, adding)) throw new RoutineLimitError(have, adding);
}

/** The store's check before ONE new routine (new, duplicate, saved from a workout) lands in `folderId`. */
export async function refuseNewRoutineUnqueued(folderId: string): Promise<void> {
  if (accessNow().all) return;
  let into: 'own' | 'gym';
  try {
    into = await folderKind(folderId);
  } catch (e) {
    console.warn('[plan] folder check failed; nothing is limited', e);
    return;
  }
  await refuseIfOverUnqueued(routinesAdded({ kind: 'new', into }));
}

/** The store's check before routine `dayId` moves into folder `toFolderId` (only gym -> own adds one). */
export async function refuseMoveUnqueued(dayId: string, toFolderId: string): Promise<void> {
  if (accessNow().all) return;
  let from: 'own' | 'gym';
  let to: 'own' | 'gym';
  try {
    const r = await getDb().getFirstAsync<{ settings: string | null }>(
      'SELECT wp.settings FROM plan_days pd JOIN workout_plans wp ON wp.id = pd.plan_id WHERE pd.id = ?',
      [dayId],
    );
    if (!r) return;
    from = isGymFolder(r.settings) ? 'gym' : 'own';
    to = await folderKind(toFolderId);
  } catch (e) {
    console.warn('[plan] folder check failed; nothing is limited', e);
    return;
  }
  await refuseIfOverUnqueued(routinesAdded({ kind: 'move', from, to }));
}

/**
 * The store's check for a whole-folder write, AFTER its rows are written and before its transaction commits:
 * `before` = the count read at the start of the same transaction. Throwing rolls the whole write back.
 */
export async function refuseIfGrewOverUnqueued(before: number | null): Promise<void> {
  if (before == null) return;
  const a = accessNow();
  if (a.all) return;
  let after: number;
  try {
    after = await countOwnRoutines();
  } catch (e) {
    console.warn('[plan] routine count failed; nothing is limited', e);
    return;
  }
  const adding = routinesAdded({ kind: 'update', before, after });
  if (ownRoutinesWouldGoOver(a, before, adding)) throw new RoutineLimitError(before, adding);
}

/** The count at the start of a whole-folder write, or null when nothing can be refused (Plus, or a failed read). */
export async function countBeforeUnqueued(): Promise<number | null> {
  if (accessNow().all) return null;
  try {
    return await countOwnRoutines();
  } catch (e) {
    console.warn('[plan] routine count failed; nothing is limited', e);
    return null;
  }
}
