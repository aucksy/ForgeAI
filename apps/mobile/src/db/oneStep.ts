/**
 * Run `fn` in ONE transaction and give its answer back: all of its writes are kept, or none (audit C-67).
 * Call it INSIDE a queued job (db/writeQueue.ts), never inside another transaction. It never queues by itself:
 * a job that queues waits for itself for ever, and then every save of the app waits.
 * An error of `fn` comes out as it was: expo-sqlite's own ROLLBACK can throw and hide it.
 */
import { getDb } from '@/db';

export async function inOneStep<T>(fn: () => Promise<T>): Promise<T> {
  let out!: T;
  const first: { is: boolean; e?: unknown } = { is: false };
  try {
    await getDb().withTransactionAsync(async () => {
      try {
        out = await fn();
      } catch (e) {
        first.is = true;
        first.e = e;
        throw e;
      }
    });
  } catch (e) {
    throw first.is ? first.e : e;
  }
  return out;
}
