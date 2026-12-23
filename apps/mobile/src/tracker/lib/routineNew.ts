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
 * or (e) leave. Returns what happened.
 */
export async function saveNewRoutine(d: {
  commitNotes: () => void;
  commitName: () => void;
  pending: () => Promise<unknown>[];
  failed: () => boolean;
  leave: () => void;
}): Promise<'left' | 'stayed'> {
  d.commitNotes();
  d.commitName();
  await Promise.allSettled(d.pending());
  if (d.failed()) return 'stayed';
  d.leave();
  return 'left';
}

// ---------------------------------------------------------------- the changes that could not be saved

/**
 * The keys of one exercise's change: `<row id>:<field>` for each field it sets. The routine's own keys are `name` and
 * `dayType`. PURE.
 */
export function rowKeys(rowId: string, patch: RoutineExercisePatch): string[] {
  return (Object.keys(patch) as (keyof RoutineExercisePatch)[]).filter((f) => patch[f] !== undefined).map((f) => `${rowId}:${f}`);
}

/** Runs one save: its keys leave `failed` when it works and join it when it does not. Never rejects. */
export function trackSave(failed: Set<string>, keys: readonly string[], job: () => Promise<unknown>): Promise<void> {
  return job().then(
    () => keys.forEach((k) => failed.delete(k)),
    () => keys.forEach((k) => failed.add(k)),
  );
}

export type RetryWrite =
  | { keys: string[]; rowId: null; patch: { name: string } | { dayType: RoutineFull['dayType'] } }
  | { keys: string[]; rowId: string; patch: RoutineExercisePatch };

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
  for (const [rowId, fields] of failedByRow(failed)) {
    const keys = fields.map((f) => `${rowId}:${f}`);
    const row = shown.exercises.find((x) => x.id === rowId);
    if (row) out.push({ keys, rowId, patch: shownFields(row, fields) });
    else keys.forEach((k) => failed.delete(k));
  }
  return out;
}

/**
 * The page reads the routine again when the member comes back from "Add exercise". A change that could not be saved is
 * not in that read, so it is kept from the page: it "is still shown here", and "Try again" still has it. PURE.
 */
export function keepFailed(read: RoutineFull, shown: RoutineFull | null, failed: ReadonlySet<string>): RoutineFull {
  if (!shown || shown.id !== read.id || failed.size === 0) return read;
  const byRow = failedByRow(failed);
  return {
    ...read,
    name: failed.has('name') ? shown.name : read.name,
    dayType: failed.has('dayType') ? shown.dayType : read.dayType,
    exercises: read.exercises.map((row) => {
      const fields = byRow.get(row.id);
      const was = fields && shown.exercises.find((x) => x.id === row.id);
      return fields && was ? { ...row, ...shownFields(was, fields) } : row;
    }),
  };
}
