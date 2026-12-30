/**
 * R-1407 (F650): the phone's database takes one save at a time, over all its links. A save that meets another one on a
 * different link is refused AT ONCE with "database is locked": expo-sqlite sets no wait time. Here it waits and tries again.
 */

/** About 3 seconds in all. A small save of the app takes a few milliseconds. */
export const LOCK_WAITS_MS: readonly number[] = [30, 100, 250, 600, 1000, 1000];

/** "database is locked": expo-sqlite puts SQLite's own words into the message, after "Caused by". Also in the cause of our own errors. */
export function isDbLocked(e: unknown): boolean {
  for (let c: unknown = e, i = 0; c != null && typeof c === 'object' && i < 5; c = (c as { cause?: unknown }).cause, i++) {
    if (/database is locked|SQLITE_BUSY/i.test(String((c as { message?: unknown }).message ?? ''))) return true;
  }
  return false;
}

/**
 * Runs `save`, and again while the database is locked. Any other fault is thrown at once; after the last wait the lock
 * itself is thrown. ONLY for a save that may run two times: the empty change of exclusiveWrite, the start-up step.
 * NOT for a small save of the app: one that waited could land after "Erase all data", or after a newer one.
 */
export async function whileLocked<T>(save: () => Promise<T>, waits: readonly number[] = LOCK_WAITS_MS): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await save();
    } catch (e) {
      const wait = waits[i];
      if (wait === undefined || !isDbLocked(e)) throw e;
      await new Promise<void>((r) => setTimeout(r, wait));
    }
  }
}
