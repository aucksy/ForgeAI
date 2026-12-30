import type { SQLiteDatabase } from 'expo-sqlite';

import { getDb } from '@/db';
import { whileLocked } from '@/db/locked';

type Tx = Parameters<Parameters<SQLiteDatabase['withExclusiveTransactionAsync']>[0]>[0];

/** Changes no row, but SQLite must give this link the write place before it runs. */
const TAKE_WRITE_PLACE = 'UPDATE meta SET value = value WHERE 0';

/**
 * R-1407 (F650): EVERY big save of the app that has its own link (setup, import, restore, erase, bring-back).
 *
 * `withExclusiveTransactionAsync` is not exclusive: it sends a plain BEGIN, so the write place is taken only at the first
 * change. A job that reads first and then writes failed with "database is locked" when any other save of the app landed
 * between the two, and waiting does not help then. A new member who had just joined was asked "Kilograms or pounds?".
 *
 * So the write place is taken first, tried again for about 3 seconds. After that no other save can come in between.
 * `task` runs ONE time only: it may add to a list outside the database.
 *
 * Call it inside `enqueueWrite`. Inside `task` use `tx` for every change, never `getDb()`: that link must wait for this one.
 */
export async function exclusiveWrite(task: (tx: Tx) => Promise<void>): Promise<void> {
  await getDb().withExclusiveTransactionAsync(async (tx) => {
    await whileLocked(() => tx.runAsync(TAKE_WRITE_PLACE));
    await task(tx);
  });
}
