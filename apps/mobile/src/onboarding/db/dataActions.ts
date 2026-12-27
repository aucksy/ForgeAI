/**
 * The data lifecycle actions — Phase O2 (W1 real onboarding), Phase 1 packet D.
 *
 *   completeOnboarding()      a REAL member starts EMPTY (profile + exercise catalog only)
 *   loadDemoData()            the Arjun demo, on purpose, for a sales pitch
 *   removeDemoData()          the demo goes; every workout the member logged THEMSELVES stays
 *   prepareImportOverDemo()   a history import over the demo: the whole demo goes first
 *   eraseAllData()            wipe back to a fresh install — never regenerates fake data
 *
 * Before O2 the app auto-seeded 13 weeks of invented history on first launch and
 * "Reset" regenerated it. A member handed the app by their real gym must never see
 * someone else's numbers, so the seed now runs ONLY from an explicit demo action.
 *
 * Phase 1 (owner decision D5 = A): "Load demo data" lives on the welcome screen only (plus a
 * hidden sales switch in Profile), and demo data is a sandbox — real history arriving over it
 * (an import) or "Remove demo data" takes away EVERY demo row (profile, body weight,
 * measurements, meals, chat, the demo plan, records, sessions) and keeps the member's own.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import { getDb, getMeta, setMeta } from '@/db';
import { eraseMark, noteErased, stopIfErased } from '@/db/eraseMark';
import { enqueueWrite } from '@/db/writeQueue';
import { PLAN_NAME } from '@/db/seed/plan';
import { SEED_PROFILE } from '@/db/seed/profile';
import { forceReseed } from '@/db/seed';
import { addDays, todayISO } from '@/lib/date';
import { uuid } from '@/lib/uuid';
import { GYM_NAME_FROM_COPY_KEY } from '@/cloud/profileKeeps';
import { useSettings } from '@/store/settingsStore';
import { applyCatalogSync, forgetCatalogSync, markCatalogSynced, resyncExerciseCatalog } from '@/tracker/catalog/catalogSync';
import { seedDemoMeasurements } from '@/tracker/db/demoBody';
import { deleteAllProgressPhotoFiles } from '@/tracker/services/progressPhotos';
import { deleteAllWorkoutPhotoFiles } from '@/tracker/services/workoutPhotos';

import { catalogRows, EXERCISE_COLUMNS, insertExerciseCatalog } from './catalog';
import { computeTargets, normalizeName, type OnboardingInput } from '../form';
import { eraseDeviceData, eraseExerciseMedia, eraseRestoreCopy } from '../eraseDevice';

type TxLike = Pick<SQLiteDatabase, 'runAsync' | 'getFirstAsync'>;

/** Why a demo action did nothing: the data on this phone is not (or no longer) the demo. */
export const NOT_DEMO_REASON = 'This isn’t demo data, so nothing was removed.';

/**
 * Read INSIDE the job: the screen's demo flag is a cached read from before the confirm, and a
 * restore, an import or another tab may have replaced the demo since. Only a stored '1' lets a
 * demo action delete anything — on a member's real data it would delete their history.
 */
async function storedDemoFlag(tx: Pick<SQLiteDatabase, 'getFirstAsync'>): Promise<boolean> {
  const row = await tx.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', [DEMO_FLAG]);
  return row?.value === '1';
}

/**
 * Thrown when onboarding is asked to run against a database that already holds
 * a member's PROFILE. See completeOnboarding — this is the last line of defence
 * for the owner's own 487-workout history.
 */
export class ExistingDataError extends Error {
  constructor() {
    super('This device already has training data.');
    this.name = 'ExistingDataError';
  }
}

/**
 * Every table an erase clears, CHILDREN BEFORE PARENTS so foreign keys never trip
 * (`PRAGMA foreign_keys = ON` — see db/index.ts). `sync_outbox` is included: a
 * pending push describing data that no longer exists must not reach the gym.
 * `exercise_prefs` (each exercise's own rest length, QA-22) goes before `exercises`.
 * `meta` is NOT here — see KEPT_META_KEYS.
 */
export const WIPE_TABLES_IN_ORDER = [
  'set_entries',
  'personal_records',
  'plan_exercises',
  'plan_days',
  'workout_plans',
  // 15 Oct 2026: photos on a workout (no foreign key). The FILES go after the wipe commits, and
  // again in the erase's own 'workout-photos' step (eraseDevice.ts), which reports a failure.
  'workout_photos',
  'workout_sessions',
  'meals',
  'chat_messages',
  'body_weight',
  // Phase 3 (tracker schema v6). The photo FILES are deleted after the wipe commits.
  'body_measurements',
  'progress_photos',
  'user_profile',
  'exercise_prefs',
  'exercises',
  'sync_outbox',
] as const;

/**
 * The only `meta` keys an erase KEEPS (DS-13: erase means a fresh install). Everything else —
 * the demo flags, a workout draft, the rest-timer default, the gym link (`cloud_identity`), the
 * Drive link, import bookkeeping — goes.
 *   schema_version / tracker_schema_version / member_schema_version — the migrations already ran
 *     on this database; forgetting them would re-run them.
 *   exercise_catalog_version — the library stamp (onboarding writes the library and stamps it).
 *   cloud_client_version — a monotonic push counter, not personal data: resetting it would make
 *     a later push look STALE to the server.
 *   first_run_at — when MettleUp first ran here (not personal data). "Send past workouts" keeps
 *     older workouts (the old ForgeAI app's) out by default; a reset would move that line to the
 *     erase and keep MettleUp's own earlier workouts out too.
 */
export const KEPT_META_KEYS = [
  'schema_version',
  'tracker_schema_version',
  'member_schema_version',
  'exercise_catalog_version',
  'cloud_client_version',
  'first_run_at',
] as const;

/**
 * R-452: kept when the demo is LOADED (not by "Erase all data"): this phone's anonymous help id and its help
 * questions. The id is how the help box knows the replies are this phone's; before, loading the demo made a
 * new id, and the replies to every question asked before could never be read again.
 */
export const DEMO_KEEPS_META_KEYS = ['feedback_sender', 'help_questions'] as const;

/** The demo's own `meta` keys (kept exported for older callers; an erase now clears all but KEPT). */
export const OWNED_META_KEYS = ['seeded', 'demo_data', 'activeWorkoutDraft'] as const;

const DEMO_FLAG = 'demo_data';
/** The last day the demo's invented rows cover (its load day). Written by loadDemoData. */
const DEMO_UNTIL = 'demo_until';
/** Set once the pre-v0.20 "seeded but never flagged" check has run on this install. */
const LEGACY_CHECKED = 'demo_legacy_checked';

const PROFILE_COLUMNS = [
  'id',
  'name',
  'phone',
  'age',
  'height_cm',
  'goal',
  'experience',
  'gym_name',
  'member_since_iso',
  'calorie_target',
  'protein_target_g',
  'carbs_target_g',
  'fat_target_g',
  'unit_system',
  'language',
] as const;

// ---------------------------------------------------------------- reads

/** True once a real profile exists — the ONLY signal that onboarding is done.
 *  Keying off the row (not a flag) means every pre-O2 install, demo or real,
 *  upgrades straight into the app instead of being sent back to a welcome screen. */
export async function hasMemberProfile(): Promise<boolean> {
  const row = await getDb().getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM user_profile');
  return (row?.n ?? 0) > 0;
}

/**
 * True when the CURRENT data is the demo (set by loadDemoData, cleared by erase / remove /
 * an import). DS-05: installs from before v0.20 were auto-seeded with Arjun and only ever got
 * `seeded` — once, they are recognised by that flag plus the seed's own profile name.
 */
export async function isDemoData(): Promise<boolean> {
  const flag = await getMeta(DEMO_FLAG);
  if (flag === '1') return true;
  if (flag === null && (await getMeta(LEGACY_CHECKED)) === null) {
    const seeded = (await getMeta('seeded')) === '1';
    const row = seeded
      ? await getDb().getFirstAsync<{ name: string }>('SELECT name FROM user_profile LIMIT 1')
      : null;
    await setMeta(LEGACY_CHECKED, '1');
    if (seeded && row?.name === SEED_PROFILE.name) {
      await setMeta(DEMO_FLAG, '1');
      return true;
    }
  }
  return false;
}

/** The member's mobile number (digits, optional leading +), or null when none was given. */
export async function getMemberPhone(): Promise<string | null> {
  const row = await getDb().getFirstAsync<{ phone: string | null }>(
    'SELECT phone FROM user_profile LIMIT 1',
  );
  const phone = row?.phone ?? null;
  return phone && phone.length > 0 ? phone : null;
}

/** Add, change or (with null) remove the member's number — Profile's mobile row (SH-10). */
export async function setMemberPhone(phone: string | null): Promise<void> {
  await enqueueWrite(() => getDb().runAsync('UPDATE user_profile SET phone = ?', [phone]));
}

/**
 * R-966 (F360): the number the gym's WhatsApp check proved goes into Profile's mobile row ONLY when that row is empty.
 * 'noProfile' = setup is not finished yet (the welcome), so nothing was written; 'kept' = she has a number already.
 */
export async function fillMemberPhoneIfEmpty(phone: string): Promise<'filled' | 'kept' | 'noProfile'> {
  return enqueueWrite(async () => {
    const db = getDb();
    const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM user_profile');
    if (!row || row.n === 0) return 'noProfile';
    const r = await db.runAsync("UPDATE user_profile SET phone = ? WHERE phone IS NULL OR phone = ''", [phone]);
    return r.changes > 0 ? 'filled' : 'kept';
  });
}

// ---------------------------------------------------------------- the demo's rows

/**
 * Which workouts are the demo's: the seed writes `source = 'seed'`, and `'chat'` for the few
 * its coach conversation "logged". A member's own coach-logged workout is dated after the
 * demo was loaded (the seed's history ends the day before), so `date_iso <= demo_until`
 * tells the two apart. Imports and live logging write other sources and always stay.
 */
const DEMO_SESSION_WHERE = `(source = 'seed' OR (source = 'chat' AND date_iso <= ?))`;

/**
 * The demo's last day. Recorded at load since Phase 1; for an older demo, the newest seed meal
 * (the seed logs meals up to its load day) or the day after the newest seed workout.
 */
export async function demoUntil(): Promise<string> {
  const stored = await getMeta(DEMO_UNTIL);
  if (stored) return stored;
  const db = getDb();
  const meal = await db.getFirstAsync<{ d: string | null }>("SELECT MAX(date_iso) AS d FROM meals WHERE source = 'seed'");
  if (meal?.d) return meal.d;
  const session = await db.getFirstAsync<{ d: string | null }>(
    "SELECT MAX(date_iso) AS d FROM workout_sessions WHERE source = 'seed'",
  );
  if (session?.d) return addDays(session.d, 1);
  return todayISO();
}

/** Workouts the member logged or imported themselves (everything that is not the demo's). */
export async function countOwnWorkouts(): Promise<number> {
  const db = getDb();
  if (!(await isDemoData())) {
    const all = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM workout_sessions');
    return all?.n ?? 0;
  }
  const until = await demoUntil();
  const own = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM workout_sessions WHERE NOT ${DEMO_SESSION_WHERE}`,
    [until],
  );
  return own?.n ?? 0;
}

/**
 * R-1132: does this phone hold anything its member made: a workout, a routine or a folder of their own name, body
 * weight, a measurement, a progress photo, an exercise of their own, a rest time, a workout in progress? What a phone has by itself does not
 * count: the exercise library, the empty "My routines" folder, the demo's rows. Nor do the set-up answers alone (the
 * profile and the ONE body weight completeOnboarding writes): a new member who answered them may still sign in with
 * another account. Reads only.
 */
export async function holdsOwnData(): Promise<boolean> {
  const db = getDb();
  const demo = await isDemoData();
  // Not the demo: no date is before '' and no row is the demo's, so every row counts.
  const until = demo ? await demoUntil() : '';
  const on = demo ? 1 : 0;
  // The first library's names: a row the catalog has not linked yet has no catalog_key either.
  const seeded = catalogRows().map((r) => r[EXERCISE_COLUMNS.indexOf('name')]);
  const row = await db.getFirstAsync<{ own: number }>(
    `SELECT (
       EXISTS (SELECT 1 FROM workout_sessions WHERE ? = 0 OR NOT ${DEMO_SESSION_WHERE})
       OR EXISTS (SELECT 1 FROM workout_plans p
                   WHERE NOT (? = 1 AND p.name = ? AND p.source IS NULL)
                     AND (LOWER(TRIM(p.name)) NOT IN ('my routines', 'other routines')
                          OR EXISTS (SELECT 1 FROM plan_days d WHERE d.plan_id = p.id)))
       OR (SELECT COUNT(*) FROM body_weight WHERE date_iso > ?)
          > (CASE WHEN ? = 0 AND EXISTS (SELECT 1 FROM user_profile) THEN 1 ELSE 0 END)
       OR EXISTS (SELECT 1 FROM body_measurements WHERE date_iso > ?)
       OR EXISTS (SELECT 1 FROM progress_photos)
       OR EXISTS (SELECT 1 FROM exercises WHERE catalog_key IS NULL AND name NOT IN (${seeded.map(() => '?').join(', ')}))
       OR EXISTS (SELECT 1 FROM exercise_prefs WHERE rest_sec IS NOT NULL OR records_from IS NOT NULL)
     ) AS own`,
    [on, until, on, PLAN_NAME, until, on, until, ...seeded],
  );
  return (row?.own ?? 0) === 1 || (await workoutInProgress());
}

/** Workouts on this phone that started after a moment, finished or not (R-1291). */
export async function workoutsSince(at: number): Promise<number> {
  const row = await getDb().getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM workout_sessions WHERE started_at > ?', [at]);
  return row?.n ?? 0;
}

/**
 * The workout in progress, and an older one set aside (activeWorkoutStore.ts DRAFT_KEY, KEPT_DRAFT_KEY). One with no
 * exercise yet does not count; one that cannot be read does.
 */
export async function workoutInProgress(): Promise<boolean> {
  const rows = await getDb().getAllAsync<{ value: string | null }>("SELECT value FROM meta WHERE key IN ('activeWorkoutDraft', 'activeWorkoutDraftKept')");
  return rows.some((r) => {
    if (!r.value) return false;
    try {
      const exercises = (JSON.parse(r.value) as { exercises?: unknown } | null)?.exercises;
      return !Array.isArray(exercises) || exercises.length > 0;
    } catch (e) {
      console.warn('[ForgeErr] the workout in progress could not be read; it counts as one', e);
      return true;
    }
  });
}

/** Ids of the demo's workouts (empty when the data is not the demo). */
export async function demoSessionIds(): Promise<Set<string>> {
  if (!(await isDemoData())) return new Set();
  const until = await demoUntil();
  const rows = await getDb().getAllAsync<{ id: string }>(
    `SELECT id FROM workout_sessions WHERE ${DEMO_SESSION_WHERE}`,
    [until],
  );
  return new Set(rows.map((r) => r.id));
}

/**
 * Delete every demo row and keep the member's own. Inside the caller's transaction.
 * Exercises (the library, now linked to the demo's ~40) and each exercise's rest stay: they
 * are the library, not the demo member's training.
 */
async function stripDemo(tx: TxLike, until: string): Promise<void> {
  const demoSessions = `SELECT id FROM workout_sessions WHERE ${DEMO_SESSION_WHERE}`;
  await tx.runAsync(`DELETE FROM personal_records WHERE session_id IN (${demoSessions})`, [until]);
  await tx.runAsync(`DELETE FROM set_entries WHERE session_id IN (${demoSessions})`, [until]);
  await tx.runAsync(`DELETE FROM workout_sessions WHERE ${DEMO_SESSION_WHERE}`, [until]);
  // The demo's plan (its folder and routines). The member's own folders have other names or a source.
  const plan = 'SELECT id FROM workout_plans WHERE name = ? AND source IS NULL';
  await tx.runAsync(
    `DELETE FROM plan_exercises WHERE plan_day_id IN (SELECT id FROM plan_days WHERE plan_id IN (${plan}))`,
    [PLAN_NAME],
  );
  await tx.runAsync(`DELETE FROM plan_days WHERE plan_id IN (${plan})`, [PLAN_NAME]);
  await tx.runAsync('DELETE FROM workout_plans WHERE name = ? AND source IS NULL', [PLAN_NAME]);
  // Food, body weight and measurements of the demo's 13 weeks. The coach chat is the demo's
  // own conversation (the coach is hidden from members, D4).
  await tx.runAsync("DELETE FROM meals WHERE source = 'seed' OR date_iso <= ?", [until]);
  await tx.runAsync('DELETE FROM chat_messages');
  await tx.runAsync('DELETE FROM body_weight WHERE date_iso <= ?', [until]);
  await tx.runAsync('DELETE FROM body_measurements WHERE date_iso <= ?', [until]);
  // Nothing describing the demo may reach a gym.
  await tx.runAsync('DELETE FROM sync_outbox');
  for (const key of [DEMO_FLAG, 'seeded', DEMO_UNTIL]) await tx.runAsync('DELETE FROM meta WHERE key = ?', [key]);
  // Never re-flag this install as an old demo.
  await tx.runAsync(
    `INSERT INTO meta(key, value) VALUES(?, '1') ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [LEGACY_CHECKED],
  );
}

/** Exercises the kept workouts use — their records are re-derived without the demo's history. */
async function keptExerciseIds(): Promise<string[]> {
  const rows = await getDb().getAllAsync<{ exercise_id: string }>(
    'SELECT DISTINCT exercise_id FROM set_entries WHERE is_warmup = 0',
  );
  return rows.map((r) => r.exercise_id);
}

/**
 * Records beaten only by the demo's invented lifts never got a row; add them. R-764: a failed rebuild waits in
 * the outbox and is tried again (rebuildRecordsSoon); the removal itself has committed. False: the exercises could
 * not be read, so the note from before the removal must stay (R-1132).
 */
async function reconcileKeptRecords(): Promise<boolean> {
  try {
    const ids = await keptExerciseIds();
    if (ids.length === 0) return true;
    const { rebuildRecordsSoon } = await import('@/tracker/services/prRebuild');
    await rebuildRecordsSoon(ids);
    return true;
  } catch (e) {
    console.warn('[ForgeErr] records after removing the demo: the kept exercises could not be read; all records are kept to try again', e);
    return false;
  }
}

// ---------------------------------------------------------------- writes

async function wipe(tx: TxLike, keep: readonly string[] = KEPT_META_KEYS): Promise<void> {
  for (const table of WIPE_TABLES_IN_ORDER) await tx.runAsync(`DELETE FROM ${table}`);
  await tx.runAsync(`DELETE FROM meta WHERE key NOT IN (${keep.map(() => '?').join(', ')})`, [...keep]);
}

/**
 * A real member's day one. ONE transaction writes exactly: their profile row, the
 * reference exercise catalog, and (only if they gave one) a first body-weight entry.
 * No session, set, PR, meal, plan or chat row is ever written here — that is the
 * W1 guarantee, and test/onboarding/dataActions.test.ts asserts it.
 *
 * Phase 1 (DS-06): "Remove demo data" keeps the member's own workouts and returns to this
 * screen, so a database with workouts but NO profile is a real state. Then nothing is
 * deleted: the profile is added, and the library topped up, around the kept workouts.
 *
 * R-1132: `mark` = the erase mark of the restore that makes this profile; after an erase nothing is written.
 */
export async function completeOnboarding(input: OnboardingInput, mark: number = eraseMark()): Promise<void> {
  const today = todayISO();
  const profileId = uuid();
  const bodyWeightRow =
    input.bodyWeightKg !== null ? { id: uuid(), dateISO: today, weightKg: input.bodyWeightKg } : null;
  // R-1340: the unit that she uses, so her account knows it from the first day.
  const units = input.units ?? useSettings.getState().unitSystem;

  await enqueueWrite(() =>
    getDb().withExclusiveTransactionAsync(async (tx) => {
      stopIfErased(mark);
      // Onboarding is only ever reached when the boot check found no profile, but
      // that check runs outside this transaction and a failed READ must never be
      // able to authorise a wipe. Re-verify against the live rows: a profile here
      // means the boot read was wrong — refuse (the caller re-boots into the app).
      const existing = await tx.getFirstAsync<{ profiles: number; sessions: number }>(
        `SELECT (SELECT COUNT(*) FROM user_profile) AS profiles,
                (SELECT COUNT(*) FROM workout_sessions) AS sessions`,
      );
      if ((existing?.profiles ?? 0) > 0) throw new ExistingDataError();
      // Nothing is wiped here. After "Remove demo data" the member's own folders, routines, body
      // weight, measurements and photos are still in the tables even with no workout logged;
      // a wipe would take them. A stray library row cannot collide: the catalog insert below
      // ignores names already there.
      const library = await tx.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM exercises');

      await tx.runAsync(
        `INSERT INTO user_profile (${PROFILE_COLUMNS.join(', ')})
         VALUES (${PROFILE_COLUMNS.map(() => '?').join(', ')})`,
        [
          profileId,
          input.name,
          input.phoneE164,
          input.age,
          input.heightCm,
          input.goal,
          input.experience,
          input.gymName,
          today, // member since = the day they actually joined, not an invented date
          input.targets.calorieTarget,
          input.targets.proteinTargetG,
          input.targets.carbsTargetG,
          input.targets.fatTargetG,
          units,
          'en',
        ],
      );
      if (input.gymNameFromCopy) {
        await tx.runAsync('INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [
          GYM_NAME_FROM_COPY_KEY,
          input.gymNameFromCopy,
        ]);
      }

      // An empty library gets the whole bundle. A library already there (the demo's, linked to
      // the bundle, or kept workouts' exercises) goes through the catalog sync's own matching:
      // a name-only insert would add "Pull-up" next to the demo's linked "Pull Up" — two rows
      // for one library entry — and the stamp below would stop the sync from ever repairing it.
      if ((library?.n ?? 0) === 0) await insertExerciseCatalog(tx);
      else await applyCatalogSync(tx, { demo: false });

      if (bodyWeightRow) {
        await tx.runAsync(
          `INSERT INTO body_weight (id, date_iso, weight_kg) VALUES (?, ?, ?)
           ON CONFLICT(date_iso) DO UPDATE SET weight_kg = excluded.weight_kg`,
          [bodyWeightRow.id, bodyWeightRow.dateISO, bodyWeightRow.weightKg],
        );
      }
    }),
  );
  // The whole bundled library went in above; nothing to link or top up on next launch.
  if (mark === eraseMark()) await markCatalogSynced().catch((e: unknown) => console.warn('[setup] the exercise list mark was not kept; it is read again at the next start', e));
}

/** The database and the files the app keeps for it. Used by erase and by loading the demo. */
async function wipeDatabaseAndFiles(keep: readonly string[] = KEPT_META_KEYS): Promise<void> {
  await enqueueWrite(async () => {
    await getDb().withExclusiveTransactionAsync((tx) => wipe(tx, keep));
    // R-1132: a slow job that began before this writes nothing any more (db/eraseMark.ts).
    noteErased();
  });
  // Phase 3: progress photos are files in the app's storage. The rows went in the wipe;
  // the pictures go now, so nothing private outlives an erase.
  await deleteAllProgressPhotoFiles().catch(() => undefined);
  await deleteAllWorkoutPhotoFiles().catch((e: unknown) => console.warn('[ForgeErr] workout photo', e));
}

/**
 * Erase everything and go back to a fresh install (the app returns to the welcome
 * screen because no profile row remains). Deliberately does NOT reseed — that was
 * the W1 defect. Phase 1 (DS-13 / EX-04 / SH-14 / AI-14 / QA-22): also every rest length
 * and preference, the member's exercise photos and videos, exports, AI keys, the gym and
 * Drive links and the app's settings (see eraseDevice.ts). Health Connect's copies cannot be
 * deleted from here; the confirm says so. Throws when the database could not be wiped (nothing
 * was deleted); otherwise returns the names of the steps outside the database that failed.
 */
export async function eraseAllData(): Promise<string[]> {
  await wipeDatabaseAndFiles();
  // Audit H1: the steps that failed reach the Erase button, which names them.
  return eraseDeviceData();
}

/**
 * Load the Arjun demo — explicit, destructive, and only ever user-initiated.
 * Erase first so the demo can't merge into real data, then reuse the existing
 * generator via forceReseed() (which bypasses the launch-seed memo).
 */
export async function loadDemoData(): Promise<void> {
  await wipeDatabaseAndFiles([...KEPT_META_KEYS, ...DEMO_KEEPS_META_KEYS]);
  // R-632: the member's own exercise photos and videos go too, as the demo's warning says (their rows went
  // in the wipe). A folder that stays is logged; the demo still loads.
  await eraseExerciseMedia().catch((e: unknown) => console.warn('[ForgeErr] demo: exercise photos and videos not deleted', e));
  // R-1132: the copy from before the last restore goes too: Undo never puts it over the sample data.
  await eraseRestoreCopy().catch((e: unknown) => console.warn('[ForgeErr] demo: the undo copy of a restore not deleted', e));
  // Flag BEFORE seeding: if the app dies mid-seed, "flagged but empty" is a
  // harmless state, whereas "seeded but unflagged" would present Arjun's 13 weeks
  // as the member's own training with no demo badge — the exact W1 failure.
  await setMeta(DEMO_FLAG, '1');
  // The demo's rows end today: what is dated after this is the member's own (DS-06).
  await setMeta(DEMO_UNTIL, todayISO());
  // Before the seed commits: a kill right after it still links the demo to the library.
  await forgetCatalogSync().catch(() => undefined);
  await forceReseed();
  // Phase 2: the demo seed writes its ~40 exercises; link them to the bundled library
  // (pictures, steps, types — the demo is known to log one dumbbell's weight) and add the
  // rest. A failure here leaves the demo usable; the next launch retries the sync.
  await resyncExerciseCatalog(true).catch(() => undefined);
  // Phase 3: a few months of waist / chest / arm measurements that follow the demo's body
  // weight, so the Measurements screen has something to show in a sales demo. No photos.
  await seedDemoMeasurements().catch(() => undefined);
}

/**
 * DS-06: "Remove demo data". Every demo row goes, including the demo profile (so the app
 * returns to the welcome screen for the member's own details); every workout the member
 * logged or imported themselves stays, with its sets. Returns how many workouts stayed.
 */
export async function removeDemoData(): Promise<{ removed: boolean; keptWorkouts: number; reason?: string }> {
  const until = await demoUntil();
  let removed = false;
  const { withRecordsNote } = await import('@/tracker/services/prRebuild');
  const recordsDone = await enqueueWrite(() =>
    withRecordsNote(() => getDb().withExclusiveTransactionAsync(async (tx) => {
      if (!(await storedDemoFlag(tx))) return; // not the demo (any more): touch nothing
      await stripDemo(tx, until);
      await tx.runAsync('DELETE FROM user_profile');
      removed = true;
    })),
  );
  await recordsDone(!removed || (await reconcileKeptRecords()));
  const row = await getDb().getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM workout_sessions');
  if (!removed) return { removed: false, keptWorkouts: row?.n ?? 0, reason: NOT_DEMO_REASON };
  return { removed: true, keptWorkouts: row?.n ?? 0 };
}

/**
 * DS-05 / IM-01: real history is about to be imported over the demo. The whole demo goes
 * first (workouts the member logged themselves stay), and the demo member's profile becomes
 * the member's: their name, nothing else of Arjun's (age, height, gym, targets reset to
 * "not said"). Call BEFORE the import, so Merge never merges into the demo.
 */
export async function prepareImportOverDemo(name: string): Promise<{ prepared: boolean; reason?: string }> {
  const clean = normalizeName(name).slice(0, 60);
  if (clean.length === 0) throw new Error('A name is needed.');
  const until = await demoUntil();
  const targets = computeTargets('muscle', null);
  const today = todayISO();
  let prepared = false;
  const { withRecordsNote } = await import('@/tracker/services/prRebuild');
  const recordsDone = await enqueueWrite(() =>
    withRecordsNote(() => getDb().withExclusiveTransactionAsync(async (tx) => {
      if (!(await storedDemoFlag(tx))) return; // a real install: its profile and history stay
      prepared = true;
      await stripDemo(tx, until);
      const has = await tx.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM user_profile');
      if ((has?.n ?? 0) > 0) {
        await tx.runAsync(
          `UPDATE user_profile SET name = ?, age = 0, height_cm = 0, goal = 'muscle', experience = 'beginner',
             gym_name = '', member_since_iso = ?, calorie_target = ?, protein_target_g = ?,
             carbs_target_g = ?, fat_target_g = ?`,
          [clean, today, targets.calorieTarget, targets.proteinTargetG, targets.carbsTargetG, targets.fatTargetG],
        );
      } else {
        await tx.runAsync(
          `INSERT INTO user_profile (${PROFILE_COLUMNS.join(', ')})
           VALUES (${PROFILE_COLUMNS.map(() => '?').join(', ')})`,
          [uuid(), clean, null, 0, 0, 'muscle', 'beginner', '', today, targets.calorieTarget,
            targets.proteinTargetG, targets.carbsTargetG, targets.fatTargetG, 'metric', 'en'],
        );
      }
    })),
  );
  await recordsDone(!prepared || (await reconcileKeptRecords()));
  if (!prepared) return { prepared: false, reason: NOT_DEMO_REASON };
  return { prepared: true };
}

/**
 * Stop calling the data a demo. Used when real data REPLACES it wholesale — a
 * Drive restore — so the badge and the softened erase wording can't linger over
 * genuine training.
 */
export async function clearDemoFlag(): Promise<void> {
  await getDb().runAsync('DELETE FROM meta WHERE key = ?', [DEMO_FLAG]);
}

/**
 * A history import brought real training in. Since Phase 1 the import screen calls
 * `prepareImportOverDemo` BEFORE importing (the whole demo goes); this stays for any other
 * caller: over the demo, every demo row goes and the profile keeps its current name only
 * when it is not the demo member's.
 */
export async function adoptImportedData(name?: string): Promise<void> {
  if (await isDemoData()) {
    const row = await getDb().getFirstAsync<{ name: string }>('SELECT name FROM user_profile LIMIT 1');
    const current = row?.name && row.name !== SEED_PROFILE.name ? row.name : null;
    await prepareImportOverDemo(name ?? current ?? 'Member');
    return;
  }
  await clearDemoFlag();
}
