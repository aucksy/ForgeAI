/**
 * F597: a phone as it was with library version 2, for the tests of the update to version 3
 * (test/tracker/catalogUpdateV3.test.ts, test/cloud/cloudCopy.test.ts).
 *
 * The numbers stand here ONE time. Both T-bar pictures are late (openspec exercises-and-pictures, design D9), so
 * "Standing T-Bar Row Machine" (plate_loaded_t_bar_row) is not in the library yet. It comes with its picture: then add
 * its key to NEW_KEYS; every number below follows.
 */
import type { RealDb } from './realDb';

export const NEW_KEYS: readonly string[] = [
  'plate_loaded_shoulder_press', 'plate_loaded_incline_chest_press', 'v_squat_machine', 'single_arm_machine_row',
  'smith_machine_romanian_deadlift', 'smith_machine_reverse_lunge', 'smith_machine_bulgarian_split_squat',
  'single_leg_lying_leg_curl', 'single_leg_seated_leg_curl', 'behind_the_neck_lat_pulldown', 'smith_machine_front_squat',
  'single_arm_rope_pushdown', 'smith_machine_close_grip_bench_press', 'cable_side_bend', 'single_arm_machine_shoulder_press',
  'pendulum_squat', 'ez_bar_upright_row', 'neutral_grip_lat_pulldown', 'plate_loaded_decline_chest_press',
];

/** The library before (402) and after this change. */
export const LIBRARY_SIZE = 402 + NEW_KEYS.length;

/** The search words that version 3 adds to six rows of version 2 (design D4). */
export const ADDED: Readonly<Record<string, readonly string[]>> = {
  chest_supported_t_bar_row: ['plate loaded', 'chest supported', 't bar machine', 'plate loaded t bar row', 't-bar row machine'],
  hack_squat: ['plate loaded hack squat'],
  leg_press: ['plate loaded leg press'],
  iso_lateral_high_row: ['plate loaded high row'],
  iso_lateral_low_row: ['plate loaded low row'],
  cable_fly: ['high to low cable fly', 'high to low fly', 'high to low cable crossover', 'decline cable fly', 'lower chest cable fly'],
};

/** The stored search words of a library row. */
export function storedWords(db: RealDb, key: string): string[] {
  return JSON.parse(db.all<{ aliases: string }>('SELECT aliases FROM exercises WHERE catalog_key = ?', [key])[0].aliases) as string[];
}

export function storeWords(db: RealDb, key: string, words: readonly string[]): void {
  db.raw.run('UPDATE exercises SET aliases = ? WHERE catalog_key = ?', [JSON.stringify(words), key]);
}

/** Put a phone with a full library back to library version 2: no new rows, the old words, version '2'. */
export function phoneAtV2(db: RealDb): void {
  for (const key of NEW_KEYS) db.raw.run('DELETE FROM exercises WHERE catalog_key = ?', [key]);
  for (const [key, words] of Object.entries(ADDED)) storeWords(db, key, storedWords(db, key).filter((w) => !words.includes(w)));
  const close = storedWords(db, 'close_grip_lat_pulldown');
  if (!close.includes('neutral grip pulldown')) storeWords(db, 'close_grip_lat_pulldown', [...close, 'neutral grip pulldown']);
  db.raw.run("INSERT INTO meta(key, value) VALUES('exercise_catalog_version', '2') ON CONFLICT(key) DO UPDATE SET value = '2'");
}
