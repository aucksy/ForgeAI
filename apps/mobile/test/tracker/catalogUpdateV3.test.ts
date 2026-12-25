/**
 * F597: the library update from version 2 to 3 on a phone that is in use, on REAL SQLite. The member keeps every
 * workout, routine, own exercise and setting; the new exercises come in; a raw code name from an older app is repaired
 * and never stops the update (openspec exercises-and-pictures, design D2, D2b, D4).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import { ADDED, LIBRARY_SIZE, NEW_KEYS, phoneAtV2, storedWords, storeWords } from '../helpers/libraryV2';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 60_000 });

vi.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  getInfoAsync: async () => ({ exists: false, size: 0 }),
  deleteAsync: async () => undefined,
  readDirectoryAsync: async () => [],
}));
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@react-native-google-signin/google-signin', () => ({ GoogleSignin: {}, isErrorWithCode: () => false, statusCodes: {} }));

const MEMBER: OnboardingInput = {
  name: 'Update Owner',
  phoneE164: '+919876500000',
  goal: 'muscle',
  experience: 'intermediate',
  age: 30,
  heightCm: 175,
  gymName: '',
  bodyWeightKg: 78,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};

const T = Date.UTC(2026, 9, 1, 6);
const DAY = 86_400_000;

interface Row {
  id: string;
  name: string;
  aliases: string;
  muscle_group: string;
  secondary_muscles: string;
  equipment: string;
  is_compound: number;
  increment_kg: number;
  catalog_key: string | null;
  log_type: string | null;
  load_mode: string | null;
  muscles: string | null;
}

let db: RealDb;

/** Steps 1 and 2: a member's phone with library version 2. */
async function oldPhone(): Promise<void> {
  db = await bootRealApp();
  await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
  phoneAtV2(db);
}

/** Step 4: the new app starts on the same data. Import app modules only after it. */
async function update(): Promise<void> {
  await bootRealApp({ db });
}

const version = (): string => db.all<{ value: string }>("SELECT value FROM meta WHERE key = 'exercise_catalog_version'")[0].value;
const byName = (name: string): Row[] => db.all<Row>('SELECT * FROM exercises WHERE name = ?', [name]);
const byKey = (key: string): Row[] => db.all<Row>('SELECT * FROM exercises WHERE catalog_key = ?', [key]);
const byId = (id: string): Row => db.all<Row>('SELECT * FROM exercises WHERE id = ?', [id])[0];
const setsOf = (id: string): number => db.count('set_entries', `exercise_id = '${id}'`);
const rowCount = (): number => db.count('exercises');
const libraryKeys = (): string[] => db.all<{ k: string }>('SELECT catalog_key AS k FROM exercises WHERE catalog_key IS NOT NULL ORDER BY k').map((r) => r.k);

/** The line that says the update ran: version 3 with the new exercises, each once. */
function updated(library = LIBRARY_SIZE): void {
  expect(version()).toBe('3');
  expect(byKey('v_squat_machine')).toHaveLength(1);
  const keys = libraryKeys();
  expect(new Set(keys).size).toBe(keys.length);
  expect(keys).toHaveLength(library);
}

async function own(name: string): Promise<string> {
  const { createCustomExercise } = await import('@/tracker/db/customExercise');
  return createCustomExercise(
    { name, logType: 'weight_reps', muscles: { primary: ['quads'], secondary: [] }, equipment: 'other', isCompound: true, incrementKg: 2.5, countsBodyweight: false },
    { uri: null, type: null },
  );
}

let made = 0;
function insertRow(name: string, catalogKey: string | null): string {
  const id = `row-${++made}`;
  db.raw.run(
    `INSERT INTO exercises(id, name, aliases, muscle_group, secondary_muscles, equipment, is_compound, increment_kg, catalog_key)
     VALUES(?, ?, '[]', 'core', '[]', 'other', 0, 2.5, ?)`,
    [id, name, catalogKey],
  );
  return id;
}
/** As an older app wrote a library exercise it did not know (src/cloud/copyLocal.ts): its key is its name. */
const rawRow = (key: string): string => insertRow(key, key);
/** As a Hevy import or the chat coach made it: a name, no key, no muscles of its own. */
const importedRow = (name: string): string => insertRow(name, null);

async function logSets(exerciseId: string, sets: number, startedAt = T, kg = 60, reps = 8): Promise<string> {
  const { createSession } = await import('@/db/repos/workoutRepo');
  const { addSetsWithMeta } = await import('@/tracker/db/trackerSets');
  const s = await createSession({ dateISO: new Date(startedAt).toISOString().slice(0, 10), dayType: 'legs', source: 'manual', startedAt, endedAt: startedAt + 3_600_000 });
  await addSetsWithMeta(s.id, Array.from({ length: sets }, () => ({ exerciseId, weightKg: kg, reps, isWarmup: false })));
  return s.id;
}

beforeEach(() => {
  vi.resetModules();
});

describe('the name repair', () => {
  it('repairs a raw name: 3 sets kept, name and facts from the library', async () => {
    await oldPhone();
    const id = rawRow('plate_loaded_t_bar_row');
    await logSets(id, 3);
    await update();
    updated();
    const { catalogEntry } = await import('@/tracker/catalog/exerciseCatalog');
    const { COARSE_OF, coarseSecondaryOf } = await import('@/tracker/catalog/muscles');
    const e = catalogEntry('plate_loaded_t_bar_row')!;
    const r = byId(id);
    expect(r.name).toBe('Standing T-Bar Row Machine');
    expect(r).toMatchObject({ equipment: 'machine', increment_kg: 5, is_compound: 1, log_type: 'weight_reps', muscle_group: COARSE_OF[e.primary[0]], muscles: null });
    expect(JSON.parse(r.secondary_muscles)).toEqual(coarseSecondaryOf({ primary: [...e.primary], secondary: [...e.secondary] }));
    expect(JSON.parse(r.aliases)).toEqual([...e.aliases]);
    expect(setsOf(id)).toBe(3);
  });

  it(`name taken by an own exercise: "Standing T-Bar Row Machine 2", 3 and 5 sets kept, version 3, the other ${NEW_KEYS.length - 1} added`, async () => {
    await oldPhone();
    const mine = await own('Standing T-Bar Row Machine');
    await logSets(mine, 5);
    const before = byId(mine);
    const raw = rawRow('plate_loaded_t_bar_row');
    await logSets(raw, 3, T + DAY);
    await update();
    updated();
    expect(byId(raw).name).toBe('Standing T-Bar Row Machine 2');
    expect(setsOf(raw)).toBe(3);
    expect(byId(mine)).toEqual(before);
    expect(setsOf(mine)).toBe(5);
    for (const key of NEW_KEYS) expect(byKey(key), key).toHaveLength(1);
  });

  it('repairs a per-side raw name: load_mode stays empty and 20 kg x 10 counts as 400 kg', async () => {
    await oldPhone();
    const id = rawRow('single_arm_machine_row');
    await logSets(id, 1, T, 20, 10);
    await update();
    updated();
    expect(byId(id)).toMatchObject({ name: 'Single-Arm Machine Row', load_mode: null });
    const { getTrackerExercise } = await import('@/tracker/db/exerciseInfo');
    const { setVolumeKg } = await import('@/tracker/engine/volume');
    const s = db.all<{ weight_kg: number; reps: number; load_mode: string | null }>('SELECT weight_kg, reps, load_mode FROM set_entries WHERE exercise_id = ?', [id])[0];
    const rule = (await getTrackerExercise(id))!;
    expect(setVolumeKg({ weightKg: s.weight_kg, reps: s.reps, isWarmup: false, loadMode: s.load_mode as never }, rule, null)).toBe(400);
  });

  it('an imported "Pendulum Squat" becomes the library exercise with its history', async () => {
    await oldPhone();
    const id = importedRow('Pendulum Squat');
    await logSets(id, 4);
    await update();
    updated();
    expect(byName('Pendulum Squat').map((r) => [r.id, r.catalog_key])).toEqual([[id, 'pendulum_squat']]);
    expect(setsOf(id)).toBe(4);
  });

  it('an imported "Pendulum Squat" beside a raw row: the import stays, the raw one becomes "Pendulum Squat 2"', async () => {
    await oldPhone();
    const imported = importedRow('Pendulum Squat');
    await logSets(imported, 2);
    const raw = rawRow('pendulum_squat');
    await logSets(raw, 3, T + DAY);
    await update();
    updated();
    expect(byId(imported)).toMatchObject({ name: 'Pendulum Squat', catalog_key: null });
    expect(byId(raw)).toMatchObject({ name: 'Pendulum Squat 2', catalog_key: 'pendulum_squat' });
    expect([setsOf(imported), setsOf(raw)]).toEqual([2, 3]);
  });

  it('an import named "Pendulum Squat (Machine)" stays beside the library one, and mergeExercise joins them', async () => {
    await oldPhone();
    const imported = importedRow('Pendulum Squat (Machine)');
    await logSets(imported, 3);
    await update();
    updated();
    const lib = byKey('pendulum_squat')[0].id;
    expect(byId(imported)).toMatchObject({ name: 'Pendulum Squat (Machine)', catalog_key: null });
    const { mergeExercise } = await import('@/tracker/db/exerciseManage');
    await mergeExercise(imported, lib);
    expect(byName('Pendulum Squat (Machine)')).toEqual([]);
    expect(setsOf(lib)).toBe(3);
  });
});

describe('the new library on this phone', () => {
  it(`new install: ${LIBRARY_SIZE} library exercises, each once, version 3`, async () => {
    db = await bootRealApp();
    await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
    updated();
    for (const key of NEW_KEYS) expect(byKey(key), key).toHaveLength(1);
    expect(rowCount()).toBe(LIBRARY_SIZE);
  });

  it('search on an updated phone: "t bar row machine" and "plate loaded" open Chest-Supported T-Bar Row, "neutral grip pulldown" the new pulldown', async () => {
    await oldPhone();
    for (const key of ['chest_supported_t_bar_row', 'close_grip_lat_pulldown']) storeWords(db, key, [...storedWords(db, key), 'my old row']);
    await update();
    updated();
    const { getAllTrackerExercises } = await import('@/tracker/db/exerciseInfo');
    const { filterExercises } = await import('@/tracker/services/exerciseSearch');
    const all = await getAllTrackerExercises();
    const first = (query: string): string | undefined => filterExercises(all, { query, muscle: null, equipment: null })[0]?.name;
    expect(first('t bar row machine')).toBe('Chest-Supported T-Bar Row');
    expect(first('plate loaded')).toBe('Chest-Supported T-Bar Row');
    expect(first('neutral grip pulldown')).toBe('Neutral-Grip Lat Pulldown');
    for (const key of ['chest_supported_t_bar_row', 'close_grip_lat_pulldown']) expect(storedWords(db, key), key).toContain('my old row');
  });

  it('the update adds the new words to the stored list and takes out the retired one', async () => {
    await oldPhone();
    await update();
    updated();
    for (const [key, words] of Object.entries(ADDED)) for (const w of words) expect(storedWords(db, key).filter((x) => x === w), `${key}: ${w}`).toEqual([w]);
    expect(storedWords(db, 'chest_supported_t_bar_row')).toContain('t bar row machine');
    expect(storedWords(db, 'close_grip_lat_pulldown')).not.toContain('neutral grip pulldown');
    const { findExerciseByName } = await import('@/db/repos/exerciseRepo');
    for (const q of ['plate loaded', 'plate loaded t bar row', 't bar row machine', 't-bar row machine']) {
      expect((await findExerciseByName(q))?.name, q).toBe('Chest-Supported T-Bar Row');
    }
  });
});

describe('a swap to a name the member already has uses their own exercise', () => {
  const spellings: [string, string][] = [['same spelling', 'Pendulum Squat'], ['small letters', 'pendulum squat']];

  /** The updated phone of a member with that own exercise; `check` runs one swap to the id the app picks. */
  async function swapWith(name: string, swap: (id: string) => Promise<void>): Promise<void> {
    await oldPhone();
    const mine = await own(name);
    await update();
    expect(version()).toBe('3');
    const rows = rowCount();
    const { exerciseIdsForKeys } = await import('@/tracker/db/folderRepo');
    expect((await exerciseIdsForKeys(['pendulum_squat'])).get('pendulum_squat')).toBe(mine);
    await swap(mine);
    expect(rowCount()).toBe(rows);
    expect(byId(mine)).toMatchObject({ name, catalog_key: null });
  }

  for (const [label, name] of spellings) {
    it(`swap in a workout uses the own exercise: ${label}`, () =>
      swapWith(name, async (mine) => {
        const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
        const { getExerciseById } = await import('@/db/repos/exerciseRepo');
        const hack = byKey('hack_squat')[0];
        useActiveWorkout.setState({
          active: true,
          hydrated: true,
          committing: false,
          editingSessionId: null,
          startedAt: T,
          dayType: 'legs',
          planDayId: null,
          easyWeek: false,
          lastDeleted: null,
          exercises: [
            {
              key: 'c1',
              exerciseId: hack.id,
              name: hack.name,
              muscleGroup: 'quads',
              equipment: 'machine',
              catalogKey: 'hack_squat',
              previousSets: [],
              sets: [{ key: 'r1', weightKg: null, reps: null, isWarmup: false, done: false }],
            },
          ] as never,
        });
        expect(await useActiveWorkout.getState().swapExercise('c1', (await getExerciseById(mine))!)).toBe(true);
        expect(useActiveWorkout.getState().exercises.map((e) => e.exerciseId)).toEqual([mine]);
      }));

    it(`swap in a routine uses the own exercise: ${label}`, () =>
      swapWith(name, async (mine) => {
        const { createFolderWithRoutines } = await import('@/tracker/db/folderRepo');
        const { replaceRoutineExercise } = await import('@/tracker/db/routineRepo');
        await createFolderWithRoutines('Mine', [{ name: 'Leg Day', dayType: 'legs', exercises: [{ exerciseId: byKey('hack_squat')[0].id, sets: 3, repMin: 8, repMax: 12 }] }]);
        const rows = () =>
          db.all<{ id: string; exercise_id: string }>("SELECT pe.id, pe.exercise_id FROM plan_exercises pe JOIN plan_days pd ON pd.id = pe.plan_day_id WHERE pd.name = 'Leg Day'");
        await replaceRoutineExercise(rows()[0].id, mine);
        expect(rows().map((r) => r.exercise_id)).toEqual([mine]);
      }));

    it(`the plan builder saves the own exercise: ${label}`, () =>
      swapWith(name, async (mine) => {
        const { buildPlan, swapInPlan } = await import('@/tracker/plans/builder');
        const { saveBuiltPlan } = await import('@/tracker/services/plansService');
        const input = { goal: 'muscle', level: 'intermediate', days: 3, split: 'full', minutes: 60, equipment: 'gym', sore: [], avoid: [] } as Parameters<typeof buildPlan>[0];
        const plan = swapInPlan(buildPlan(input), input, 0, 0, 'pendulum_squat');
        const folder = await saveBuiltPlan(plan, input, { follow: false, easyWeeks: false });
        const saved = db.all<{ exercise_id: string }>(
          'SELECT pe.exercise_id FROM plan_exercises pe JOIN plan_days pd ON pd.id = pe.plan_day_id WHERE pd.plan_id = ?',
          [folder],
        );
        expect(saved).toHaveLength(plan.routines.reduce((n, r) => n + r.exercises.length, 0));
        expect(saved.map((r) => r.exercise_id)).toContain(mine);
      }));
  }
});

describe('what the update never touches (these hold before the change too, but for the line with version 3)', () => {
  it('a second start changes nothing', async () => {
    await oldPhone();
    await update();
    const all = () => db.all('SELECT * FROM exercises ORDER BY id');
    const before = all();
    await update();
    expect(all()).toEqual(before);
    updated();
  });

  it('negative: an own exercise, an own one named exactly "pendulum_squat" and an import named "Pull Up" keep their name and facts', async () => {
    await oldPhone();
    const ids = [await own('My Row'), await own('pendulum_squat'), importedRow('Pull Up')];
    const before = ids.map(byId);
    await update();
    expect(ids.map(byId)).toEqual(before);
    updated();
  });

  it('500 workouts, 6 routines, 3 own exercises and all exercise settings are the same after the update', async () => {
    await oldPhone();
    const mine = [await own('My Row'), await own('My Press'), await own('My Curl')];
    const lib = ['hack_squat', 'leg_press', 'chest_supported_t_bar_row', 'cable_fly', 'close_grip_lat_pulldown'].map((k) => byKey(k)[0].id);
    const ids = [...lib, ...mine];
    // One workout for each exercise through the app's own code; the others are copies of these rows on other days.
    const firsts: string[] = [];
    for (const [i, id] of ids.entries()) firsts.push(await logSets(id, 3, T + i * DAY));
    const copy = (table: string, row: Record<string, unknown>): void => {
      const cols = Object.keys(row);
      db.raw.run(`INSERT INTO ${table}(${cols.join(', ')}) VALUES(${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c] as never));
    };
    db.raw.exec('BEGIN');
    for (let n = ids.length; n < 500; n++) {
      const from = firsts[n % firsts.length];
      const at = T + n * DAY;
      const w = db.all<Record<string, unknown>>('SELECT * FROM workout_sessions WHERE id = ?', [from])[0];
      copy('workout_sessions', { ...w, id: `w${n}`, started_at: at, ended_at: at + 3_600_000, date_iso: new Date(at).toISOString().slice(0, 10) });
      for (const s of db.all<Record<string, unknown>>('SELECT * FROM set_entries WHERE session_id = ?', [from])) copy('set_entries', { ...s, id: `${s.id as string}-${n}`, session_id: `w${n}` });
    }
    db.raw.exec('COMMIT');
    const { createFolderWithRoutines } = await import('@/tracker/db/folderRepo');
    await createFolderWithRoutines(
      'My plan',
      Array.from({ length: 6 }, (_, i) => ({ name: `Day ${i + 1}`, dayType: 'full' as const, exercises: [ids[i], ids[i + 1]].map((exerciseId) => ({ exerciseId, sets: 3, repMin: 8, repMax: 12 })) })),
      { settings: { builder: { equipment: 'gym', sore: [], avoid: ['leg_extension', 'sissy_squat'] } } as never },
    );
    for (const [i, id] of ids.slice(0, 5).entries()) {
      db.raw.run('INSERT INTO exercise_prefs(exercise_id, rest_sec, records_from) VALUES(?, ?, ?)', [id, 60 + i * 15, i < 2 ? '2026-10-05' : null]);
    }
    db.raw.run("INSERT INTO meta(key, value) VALUES('hidden_exercises', ?)", [JSON.stringify(lib.slice(0, 3))]);
    const TABLES: Record<string, string> = { workout_sessions: 'id', set_entries: 'id', workout_plans: 'id', plan_days: 'id', plan_exercises: 'id', exercise_prefs: 'exercise_id' };
    const read = () => ({
      ...Object.fromEntries(Object.entries(TABLES).map(([t, key]) => [t, db.all(`SELECT * FROM ${t} ORDER BY ${key}`)])),
      own: mine.map(byId),
      hidden: db.all("SELECT value FROM meta WHERE key = 'hidden_exercises'"),
    });
    const before = read();
    expect(db.count('workout_sessions')).toBe(500);
    expect(db.count('plan_days', "name LIKE 'Day %'")).toBe(6);
    await update();
    expect(read()).toEqual(before);
    updated();
  });

  it('an own "Pendulum Squat" with 12 sets stays own and no second one is added', async () => {
    for (const name of ['Pendulum Squat', 'pendulum squat']) {
      await oldPhone();
      const mine = await own(name);
      await logSets(mine, 12);
      const before = byId(mine);
      await update();
      expect(byId(mine)).toEqual(before);
      expect(setsOf(mine)).toBe(12);
      expect(db.count('exercises', "LOWER(name) LIKE 'pendulum squat%'")).toBe(1);
      updated(LIBRARY_SIZE - 1);
    }
  });

  it('an error in the middle keeps nothing and the version stays 2', async () => {
    await oldPhone();
    const id = importedRow('Pendulum Squat');
    await logSets(id, 2);
    const real = db.runAsync.bind(db);
    let threw = false;
    db.runAsync = async (source: string, ...params: unknown[]) => {
      if (!threw && source.trimStart().startsWith('INSERT OR IGNORE INTO exercises') && source.includes('catalog_key')) {
        threw = true;
        throw new Error('the phone is full');
      }
      return real(source, ...params);
    };
    const error = await update().then(() => null, (e: unknown) => String(e));
    db.runAsync = real;
    expect(byId(id).catalog_key).toBeNull();
    expect(version()).toBe('2');
    // Red before version 3: no update runs, so nothing throws.
    expect([threw, error]).toEqual([true, 'Error: the phone is full']);
    await update();
    expect(byId(id).catalog_key).toBe('pendulum_squat');
    updated();
  });

  it('a gym plan with an unknown exercise makes an own one; after the update the plan opens the same one, no second copy', async () => {
    await oldPhone();
    const mine = await own('Pendulum Squat');
    await update();
    const { resolveSharedRoutines } = await import('@/tracker/services/plansService');
    const out = await resolveSharedRoutines({
      routines: [
        { name: 'Gym Legs', dayType: 'legs', exercises: [{ name: 'Pendulum Squat', catalogKey: 'pendulum_squat', logType: 'weight_reps', sets: 3, repMin: 8, repMax: 12, primary: ['quads'] }] },
      ] as never,
    });
    expect(out.added).toEqual([]);
    expect(out.routines[0].exercises.map((e) => e.exerciseId)).toEqual([mine]);
    expect(byName('Pendulum Squat')).toHaveLength(1);
    updated(LIBRARY_SIZE - 1);
  });

  it(`an old-style backup file keeps an own "Pendulum Squat" with 12 sets, ${LIBRARY_SIZE - 1} library exercises`, async () => {
    await oldPhone();
    const mine = await own('Pendulum Squat');
    await logSets(mine, 12);
    const json = await (await import('@/cloud/snapshot')).exportSnapshot();
    // The new phone; the same two calls as a restore in src/store/backupStore.ts.
    db = await bootRealApp();
    await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
    const { importSnapshot, parseSnapshot } = await import('@/cloud/snapshot');
    await importSnapshot(parseSnapshot(json));
    await (await import('@/tracker/catalog/catalogSync')).resyncExerciseCatalog(false);
    expect(db.count('exercises', "LOWER(name) LIKE 'pendulum squat%'")).toBe(1);
    expect(byId(mine)).toMatchObject({ name: 'Pendulum Squat', catalog_key: null });
    expect(setsOf(mine)).toBe(12);
    updated(LIBRARY_SIZE - 1);
  });
});
