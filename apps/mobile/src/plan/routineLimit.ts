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
import { PLAN_NAME } from '@/db/seed/plan';

import { memberAccessNow } from './memberPlanStore';

/**
 * A folder from the gym (its `settings` JSON carries "fromGym", also once the gym removed it): never counted.
 * The same test the backup uses (backupRestore.ts: settings LIKE '%"fromGym"%'). PURE.
 */
export function isGymFolder(settings: string | null | undefined): boolean {
  return typeof settings === 'string' && settings.includes('"fromGym"');
}

/**
 * Review fix (G5, 30 Nov 2026): a routine the MEMBER makes counts wherever it lands, also in a gym folder
 * (otherwise "Add new routine" in a gym folder, a duplicate there, or moving their own routines into one would
 * free their 4 places). The routine table has no "who made it" column (schema.ts is frozen), so the ids the
 * member put into a gym folder are kept here, in `meta`. Lost (a new phone)? Then they stop counting: never
 * refuse on a doubt.
 */
export const OWN_IN_GYM_KEY = 'own_routines_in_gym_folders';

/** The ids in OWN_IN_GYM_KEY; anything unreadable = none. PURE. */
export function readOwnInGym(raw: string | null | undefined): string[] {
  try {
    const v = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** The demo's own plan ("Load demo data"): the app made it, so it never counts (dataActions.ts removes it the same way). */
const DEMO_PLAN = `(wp.name = ? AND wp.source IS NULL)`;

/** Where a routine is written. */
export type RoutineWrite =
  | { kind: 'new' }
  | { kind: 'folder'; routines: number }
  | { kind: 'update'; before: number; after: number }
  | { kind: 'move'; counted: boolean; to: 'own' | 'gym' };

/**
 * How many routines of the member's own a write adds: a new or duplicated routine adds 1 wherever it lands; a new
 * folder adds all of its routines; a folder brought in again adds only what it grew by; a routine that did not
 * count (the gym's) moved into the member's own folders adds 1. PURE.
 */
export function routinesAdded(w: RoutineWrite): number {
  switch (w.kind) {
    case 'new':
      return 1;
    case 'folder':
      return Math.max(0, Math.floor(w.routines));
    case 'update':
      return Math.max(0, Math.floor(w.after) - Math.floor(w.before));
    case 'move':
      return !w.counted && w.to === 'own' ? 1 : 0;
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

/**
 * The member's own routines: those in folders that did not come from a gym (the demo's plan aside), plus the ones
 * the member put into a gym folder (OWN_IN_GYM_KEY). Call inside the caller's queued job, or for a pre-check.
 */
export async function countOwnRoutines(): Promise<number> {
  const db = getDb();
  const r = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM plan_days pd JOIN workout_plans wp ON wp.id = pd.plan_id
      WHERE (wp.settings IS NULL OR wp.settings NOT LIKE '%"fromGym"%') AND NOT ${DEMO_PLAN}`,
    [PLAN_NAME],
  );
  const mine = new Set(await ownInGymUnqueued());
  let inGym = 0;
  if (mine.size > 0) {
    const rows = await db.getAllAsync<{ id: string }>(
      `SELECT pd.id FROM plan_days pd JOIN workout_plans wp ON wp.id = pd.plan_id WHERE wp.settings LIKE '%"fromGym"%'`,
    );
    inGym = rows.filter((x) => mine.has(x.id)).length;
  }
  return (r?.n ?? 0) + inGym;
}

/** The ids the member put into a gym folder (none when unreadable). */
async function ownInGymUnqueued(): Promise<string[]> {
  try {
    const row = await getDb().getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', [OWN_IN_GYM_KEY]);
    return readOwnInGym(row?.value);
  } catch {
    return [];
  }
}

/**
 * Remember that the member put routine `dayId` into folder `folderId` when that is a gym folder (inside the
 * write's own queued job, so a rolled-back write forgets it too). Never fails the write.
 */
export async function noteOwnRoutineUnqueued(dayId: string, folderId: string): Promise<void> {
  try {
    if ((await folderKind(folderId)) !== 'gym') return;
    // Read here, not with ownInGymUnqueued(): a list that cannot be read is not written over (R-1132, D-87).
    const row = await getDb().getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', [OWN_IN_GYM_KEY]);
    const ids = readOwnInGym(row?.value);
    if (ids.includes(dayId)) return;
    // Only ids still in a routine table row are kept (a deleted routine drops out here).
    const live = new Set(
      (await getDb().getAllAsync<{ id: string }>('SELECT id FROM plan_days')).map((x) => x.id),
    );
    const next = [...ids.filter((x) => live.has(x)), dayId];
    await getDb().runAsync('INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [
      OWN_IN_GYM_KEY,
      JSON.stringify(next),
    ]);
  } catch (e) {
    console.warn('[plan] could not note a routine in a gym folder', e);
  }
}

/** Does routine `dayId` count as one of the member's own now? A doubt answers true (no new routine is added). */
async function countsNow(dayId: string): Promise<boolean> {
  const r = await getDb().getFirstAsync<{ settings: string | null; name: string; source: string | null }>(
    'SELECT wp.settings, wp.name, wp.source FROM plan_days pd JOIN workout_plans wp ON wp.id = pd.plan_id WHERE pd.id = ?',
    [dayId],
  );
  if (!r) return true;
  if (isGymFolder(r.settings)) return (await ownInGymUnqueued()).includes(dayId);
  return !(r.name === PLAN_NAME && r.source == null);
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
 * R-1406: how many more routines of the member's own fit now, or null = no limit (Plus, the free month, a gym, an
 * iPhone, or a count that cannot be read: never limit on a doubt).
 */
export async function routineRoom(): Promise<number | null> {
  if (accessNow().all) return null;
  try {
    return Math.max(0, FREE_OWN_ROUTINES - (await countOwnRoutines()));
  } catch (e) {
    console.warn('[plan] routine count failed; nothing is limited', e);
    return null;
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

/**
 * The store's check before ONE new routine (new, duplicate, saved from a workout) lands in a folder: it counts
 * wherever it lands. After the insert, call noteOwnRoutineUnqueued so one in a gym folder keeps counting.
 */
export async function refuseNewRoutineUnqueued(): Promise<void> {
  await refuseIfOverUnqueued(routinesAdded({ kind: 'new' }));
}

/**
 * The store's check before routine `dayId` moves into folder `toFolderId`: only one that did not count (the gym's,
 * or the demo's) moving into the member's own folders adds one. One of the member's own moved into a gym folder is
 * noted there, so it keeps counting (call noteOwnRoutineUnqueued after the move).
 */
export async function refuseMoveUnqueued(dayId: string, toFolderId: string): Promise<{ counted: boolean }> {
  let counted: boolean;
  let to: 'own' | 'gym';
  try {
    counted = await countsNow(dayId);
    to = await folderKind(toFolderId);
  } catch (e) {
    console.warn('[plan] folder check failed; nothing is limited', e);
    return { counted: false };
  }
  await refuseIfOverUnqueued(routinesAdded({ kind: 'move', counted, to }));
  return { counted };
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
