/**
 * F420 (owner test 17 Dec 2026): a routine made by "New routine" shows "Save routine" as its main button, with
 * "Start routine" under it. Every change in the editor is already saved at once (RP-15), so the button only finishes
 * the open edits (typed notes, the name), waits for the saves, and goes back to the Workout tab.
 *
 * The "new" mark lives for this app run only: it survives going to "Add exercise" and back, and every way out of the
 * editor forgets it (the editor's unmount clean-up). Editing an existing routine is unchanged.
 *
 * R-1133: the editor also keeps WHICH changes could not be saved, each by its key, so a later save that works never
 * hides an earlier one that failed, and "Try again" writes what the page shows now, never an older value.
 */
import type { RoutineFull } from '../db/folderRepo';
import type { RoutineExercisePatch } from '../db/routineRepo';
import { RoutineGoneError } from './routineGone';

const marked = new Set<string>();

export function markNewRoutine(id: string): void {
  marked.add(id);
}

export function isNewRoutine(id: string): boolean {
  return marked.has(id);
}

export function forgetNewRoutine(id: string): void {
  marked.delete(id);
}

/** A routine just made by "New routine": that exact name and no exercises yet. PURE. */
export function looksNew(r: { name: string; exercises: readonly unknown[] }): boolean {
  return r.name === 'New routine' && r.exercises.length === 0;
}

/**
 * "Save routine": (a) save every typed note, (b) save a typed name, (c) wait for every save still running, then
 * (d) stay when any change is not saved (the editor already shows "Couldn't save your last change", with Try again)
 * or when the member went on to another page meanwhile (going back would close THAT page), or (e) open the routine's
 * folder on the Workout tab and leave. For a member with a plan a new "My routines" is shut there, so without this she
 * would not see the routine she just saved. A folder that cannot be read never holds her here. Returns what happened.
 */
export async function saveNewRoutine(d: {
  commitNotes: () => void;
  commitName: () => void;
  pending: () => Promise<unknown>[];
  failed: () => boolean;
  /** The id of the folder that holds the routine, or null. */
  folder: () => Promise<string | null>;
  inFront: () => boolean;
  openFolder: (folderId: string) => void;
  leave: () => void;
}): Promise<'left' | 'stayed'> {
  d.commitNotes();
  d.commitName();
  await Promise.allSettled(d.pending());
  const folderId = await d.folder().catch((e: unknown) => {
    console.warn('[routine] its folder could not be read', e);
    return null;
  });
  if (d.failed() || !d.inFront()) return 'stayed';
  if (folderId) d.openFolder(folderId);
  d.leave();
  return 'left';
}

/**
 * "Start routine" (R-1133): wait for the saves that run, ask about a workout that is open, make the workout, show it.
 * Each wait can be long, and the member may be on another page after it. Then this stops: no question over that page, no
 * workout made, nothing opened. 'stayed' lets go of the button, so it works when she comes back. Returns what happened.
 */
export async function startRoutine(d: {
  pending: () => Promise<unknown>[];
  hydrate: () => Promise<unknown>;
  ask: () => Promise<'none' | 'resume' | 'replaced'>;
  /** Makes the workout, unless `wanted` says no just before that. False = none was made. */
  start: (wanted: () => boolean) => Promise<boolean>;
  inFront: () => boolean;
  show: () => void;
}): Promise<'left' | 'stayed'> {
  await Promise.allSettled(d.pending());
  await d.hydrate();
  if (!d.inFront()) return 'stayed';
  const open = await d.ask();
  if (!d.inFront()) return 'stayed';
  if (open !== 'resume' && !(await d.start(d.inFront))) return 'stayed';
  d.show();
  return 'left';
}

/** The change that saves a typed note, or null when the row is gone or already holds that note. PURE. */
export function openNote(typed: Readonly<Record<string, string>>, shown: RoutineFull | null, rowId: string): { note: string | null } | null {
  const row = shown?.exercises.find((x) => x.id === rowId);
  const text = typed[rowId]?.trim();
  if (!row || text == null || text === (row.note ?? '')) return null;
  return { note: text || null };
}

// ---------------------------------------------------------------- the changes that could not be saved

/**
 * The keys of one exercise's change: `<row id>:<field>` for each field it sets. The routine's own keys are `name`,
 * `dayType` and `order` (the order of its exercises). PURE.
 */
export function rowKeys(rowId: string, patch: RoutineExercisePatch): string[] {
  return (Object.keys(patch) as (keyof RoutineExercisePatch)[]).filter((f) => patch[f] !== undefined).map((f) => `${rowId}:${f}`);
}

/** What a save that worked has settled: its own keys, and with a set list the set count, which is written with it. */
function settledKeys(keys: readonly string[]): string[] {
  return keys.flatMap((k) => (k.endsWith(':sets') ? [k, k.replace(/:sets$/, ':targetSets')] : [k]));
}

/** The exercises in the order of `ids`. One that `ids` does not name (just added) comes after them. PURE. */
export function inOrderOf<T extends { id: string }>(rows: readonly T[], ids: readonly string[]): T[] {
  const place = (r: T): number => (ids.includes(r.id) ? ids.indexOf(r.id) : ids.length);
  return [...rows].sort((a, b) => place(a) - place(b));
}

/**
 * Runs one save: its keys leave `failed` when it works and join it when it does not. Never rejects. R-1136: what it
 * changes is no longer in the routine: nothing is left to try again, so the keys leave `failed` and `onGone` tells it.
 */
export function trackSave(failed: Set<string>, keys: readonly string[], job: () => Promise<unknown>, onGone?: (e: RoutineGoneError) => void): Promise<void> {
  return job().then(
    () => settledKeys(keys).forEach((k) => failed.delete(k)),
    (e: unknown) => {
      if (onGone && e instanceof RoutineGoneError) {
        keys.forEach((k) => failed.delete(k));
        onGone(e);
      } else keys.forEach((k) => failed.add(k));
    },
  );
}

/** An exercise was removed: nothing of it is left to save. */
export function forgetRow(failed: Set<string>, rowId: string): void {
  for (const f of failedByRow(failed).get(rowId) ?? []) failed.delete(`${rowId}:${f}`);
}

/** Every change the phone may not hold yet: the ones that failed and the ones being saved right now. PURE. */
export function unsavedKeys(failed: ReadonlySet<string>, saving: ReadonlyMap<unknown, readonly string[]>): Set<string> {
  return new Set([...failed, ...[...saving.values()].flat()]);
}

export type RetryWrite =
  | { keys: string[]; rowId: null; patch: { name: string } | { dayType: RoutineFull['dayType'] } }
  | { keys: string[]; rowId: string; patch: RoutineExercisePatch }
  | { keys: string[]; order: string[] };

/** The failed fields, by exercise row. A row id may hold ":", a field never does. */
function failedByRow(failed: ReadonlySet<string>): Map<string, (keyof RoutineExercisePatch)[]> {
  const by = new Map<string, (keyof RoutineExercisePatch)[]>();
  for (const key of failed) {
    const at = key.lastIndexOf(':');
    if (at < 0) continue;
    const rowId = key.slice(0, at);
    by.set(rowId, [...(by.get(rowId) ?? []), key.slice(at + 1) as keyof RoutineExercisePatch]);
  }
  return by;
}

/** One exercise's fields as the page shows them, ready to save. A set list goes with its set count. */
function shownFields(row: RoutineFull['exercises'][number], fields: readonly (keyof RoutineExercisePatch)[]): RoutineExercisePatch {
  const out: RoutineExercisePatch = {};
  for (const f of fields) {
    if (f === 'sets') {
      out.sets = row.sets ?? null;
      out.targetSets = row.targetSets;
    } else if (f === 'targetSets') out.targetSets = row.targetSets;
    else if (f === 'repRangeMin') out.repRangeMin = row.repRangeMin;
    else if (f === 'repRangeMax') out.repRangeMax = row.repRangeMax;
    else if (f === 'restSec') out.restSec = row.restSec ?? null;
    else if (f === 'supersetGroup') out.supersetGroup = row.supersetGroup ?? null;
    else if (f === 'note') out.note = row.note ?? null;
  }
  return out;
}

/**
 * "Try again": the writes that save every failed change with the value the page shows NOW, one per exercise. The keys
 * of an exercise that is no longer in the routine are dropped from `failed`: there is nothing left to save.
 */
export function retryWrites(failed: Set<string>, shown: RoutineFull): RetryWrite[] {
  const out: RetryWrite[] = [];
  if (failed.has('name')) out.push({ keys: ['name'], rowId: null, patch: { name: shown.name } });
  if (failed.has('dayType')) out.push({ keys: ['dayType'], rowId: null, patch: { dayType: shown.dayType } });
  if (failed.has('order')) out.push({ keys: ['order'], order: shown.exercises.map((x) => x.id) });
  for (const [rowId, fields] of failedByRow(failed)) {
    const keys = fields.map((f) => `${rowId}:${f}`);
    const row = shown.exercises.find((x) => x.id === rowId);
    if (row) out.push({ keys, rowId, patch: shownFields(row, fields) });
    else keys.forEach((k) => failed.delete(k));
  }
  return out;
}

/**
 * The page reads the routine again when the member comes back from "Add exercise". A change that could not be saved, or
 * is still being saved, may be missing from that read, so it is kept from the page (`unsaved`, from `unsavedKeys`): it
 * "is still shown here", and "Try again" still has it. PURE.
 */
export function keepFailed(read: RoutineFull, shown: RoutineFull | null, unsaved: ReadonlySet<string>): RoutineFull {
  if (!shown || shown.id !== read.id || unsaved.size === 0) return read;
  const byRow = failedByRow(unsaved);
  const rows = unsaved.has('order') ? inOrderOf(read.exercises, shown.exercises.map((x) => x.id)) : read.exercises;
  return {
    ...read,
    name: unsaved.has('name') ? shown.name : read.name,
    dayType: unsaved.has('dayType') ? shown.dayType : read.dayType,
    exercises: rows.map((row) => {
      const fields = byRow.get(row.id);
      const was = fields && shown.exercises.find((x) => x.id === row.id);
      return fields && was ? { ...row, ...shownFields(was, fields) } : row;
    }),
  };
}
