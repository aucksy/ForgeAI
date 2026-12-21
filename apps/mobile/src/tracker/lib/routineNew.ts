/**
 * F420 (owner test 17 Dec 2026, first-day-fixes): a routine made by "New routine" shows "Save routine" as its main
 * button, with "Start routine" under it. Every change in the editor is already saved at once (RP-15), so the button
 * only finishes the open edits (typed notes, the name), waits for the saves, and goes back to the Workout tab.
 *
 * The "new" mark lives for this app run only: it survives going to "Add exercise" and back, and every way out of the
 * editor forgets it (the editor's unmount clean-up). Editing an existing routine is unchanged.
 */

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
 * (d) stay when one failed (the editor already shows "Couldn't save your last change", with Try again) or
 * (e) leave. Returns what happened.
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
