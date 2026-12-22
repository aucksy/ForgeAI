/**
 * The exercise catalog a REAL member starts with — Phase O2 (W1), grown in Phase 2.
 *
 * The catalog is REFERENCE data (names, aliases, muscle groups, load increments), not
 * fake history, so a genuinely empty start still ships it: without a library there is
 * nothing to log on day one. Everything else the demo seed invents — Arjun's profile,
 * 13 weeks of sessions, PRs, meals, chat — is NOT written here. That distinction is the
 * whole of W1.
 *
 * Phase 2: a new member gets the whole bundled library (400+ exercises with pictures,
 * steps, log types), each row linked to its library entry. If the bundle were ever empty
 * the original ~40-movement seed catalog is the fallback.
 *
 * Import-only against the seed module: nothing in `src/db/seed/*` is edited.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import { EXERCISES } from '@/db/seed/exercises';
import { uuid } from '@/lib/uuid';
import { insertCatalogEntries } from '@/tracker/catalog/catalogSync';
import { CATALOG } from '@/tracker/catalog/exerciseCatalog';

type SqlValue = string | number | null;
type TxLike = Pick<SQLiteDatabase, 'runAsync'>;
/** R-1103 #2: what the empty-library fill needs (a count read, then the inserts). */
type FillDb = Pick<SQLiteDatabase, 'runAsync' | 'getFirstAsync'>;

export const EXERCISE_COLUMNS = [
  'id',
  'name',
  'aliases',
  'muscle_group',
  'secondary_muscles',
  'equipment',
  'is_compound',
  'increment_kg',
] as const;

/** Flatten the original seed catalog to INSERT rows (fresh ids each call). */
export function catalogRows(): SqlValue[][] {
  return EXERCISES.map((ex) => [
    uuid(),
    ex.name,
    JSON.stringify(ex.aliases),
    ex.muscleGroup,
    JSON.stringify(ex.secondaryMuscles),
    ex.equipment,
    ex.isCompound ? 1 : 0,
    ex.incrementKg,
  ]);
}

/**
 * Insert the catalog inside the caller's transaction. Chunked to stay under
 * SQLite's bind-variable limit, mirroring the seed's batchInsert.
 */
export async function insertExerciseCatalog(tx: TxLike): Promise<number> {
  if (CATALOG.length > 0) return insertCatalogEntries(tx, CATALOG);
  const rows = catalogRows();
  const cols = EXERCISE_COLUMNS;
  const perChunk = Math.max(1, Math.floor(800 / cols.length));
  const tuple = `(${cols.map(() => '?').join(', ')})`;
  for (let i = 0; i < rows.length; i += perChunk) {
    const chunk = rows.slice(i, i + perChunk);
    await tx.runAsync(
      `INSERT INTO exercises (${cols.join(', ')}) VALUES ${chunk.map(() => tuple).join(', ')}`,
      chunk.flat(),
    );
  }
  return rows.length;
}

/**
 * R-1103 #2 (owner, 19 Dec 2026: "there are no exercises to be found to add"): every exercise picker reads the
 * exercises table, and only the end of onboarding fills it. A member who reaches the app with an EMPTY table (a way
 * in that skips that step) gets the whole bundled library here, at app start. Additive: a table with any row is left
 * alone (the catalog sync links and tops it up). Returns how many rows went in (0 = nothing to do).
 */
export async function fillEmptyExerciseLibrary(db: FillDb): Promise<number> {
  const have = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM exercises');
  if ((have?.n ?? 0) > 0) return 0;
  return insertExerciseCatalog(db);
}