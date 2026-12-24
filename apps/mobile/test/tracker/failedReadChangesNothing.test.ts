/**
 * R-1132 (data-holds-full-phone, D-87): a read that fails is not "nothing there". Each line of the table in
 * openspec/changes/data-holds-full-phone/design.md D2 on the REAL test database: a read of the named mark throws, and
 * then nothing is written. And: each one-time repair that fails leaves one log line and never stops the start.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import type { BackupFs } from '@/tracker/services/photoBackup';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 60_000 });

const h = vi.hoisted(() => {
  const mem = new Map<string, string>();
  const native = {
    default: {
      getItem: async (k: string) => mem.get(k) ?? null,
      setItem: async (k: string, v: string) => void mem.set(k, v),
      removeItem: async (k: string) => void mem.delete(k),
      getAllKeys: async () => [...mem.keys()],
      multiRemove: async (keys: string[]) => keys.forEach((k) => mem.delete(k)),
    },
    documentDirectory: 'file:///docs/',
    cacheDirectory: 'file:///cache/',
    getInfoAsync: async () => ({ exists: false, size: 0 }),
    deleteAsync: async () => undefined,
    readDirectoryAsync: async () => [] as string[],
    Platform: { OS: 'android', Version: 34, select: (o: Record<string, unknown>) => o.android ?? o.default },
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  };
  return { mem, native };
});
// vitest aliases these packages to ONE stub file: whichever mock runs last stands for all, so both are the same.
vi.mock('react-native', () => h.native);
vi.mock('@react-native-async-storage/async-storage', () => h.native);
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '1.0.0', extra: {} } } }));
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));
vi.mock('@react-native-google-signin/google-signin', () => ({ GoogleSignin: {}, isErrorWithCode: () => false, statusCodes: {} }));
vi.mock('@/cloud/forgetSession', () => ({ forgetSession: async (alsoHere?: () => Promise<void>) => alsoHere?.() }));
vi.mock('@/cloud/client', () => ({ getSupabase: () => ({ auth: {} }), hasSupabase: () => false }));
vi.mock('@/tracker/phone/phoneSync', () => ({ phoneAfterDelete: async () => undefined, phoneAfterWorkout: async () => undefined }));
vi.mock('@/store/chatStore', () => ({ useChat: { getState: () => ({ load: async () => undefined }) } }));

const MEMBER: OnboardingInput = {
  name: 'Test Member',
  phoneE164: null,
  goal: 'muscle',
  experience: 'intermediate',
  age: 30,
  heightCm: 175,
  gymName: '',
  bodyWeightKg: 78,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};
const CLOCK = 'import_clock_real_v1';
const ORIGINALS = 'importOriginalStarts';
const LINKS = 'link_folder_repair_v1';
const MARKS = 'routine_import_marks';
const GUESSED = 'link_guessed_exercise_types';
const BACKFILL = 'hevy_timed_backfill_done';
const PHOTOS = 'photo_backup_on';
const OWN_IN_GYM = 'own_routines_in_gym_folders';
const LINK = 'https://hevy.com/folder/test';

let db: RealDb;
let logged: string[] = [];
/** A statement that throws (its text and its parameters), or null. */
let broken: ((sql: string, params: unknown[]) => boolean) | null = null;
let failed = 0;

function watch(): void {
  const ask = (sql: string, p: unknown[]): void => {
    if (!broken?.(sql, p.flat())) return;
    failed += 1;
    throw new Error('disk I/O error (code 10)');
  };
  const first = db.getFirstAsync.bind(db);
  const all = db.getAllAsync.bind(db);
  const exec = db.execAsync.bind(db);
  vi.spyOn(db, 'getFirstAsync').mockImplementation(async (sql: string, ...p: unknown[]) => {
    ask(sql, p);
    return first(sql, ...p);
  });
  vi.spyOn(db, 'getAllAsync').mockImplementation(async (sql: string, ...p: unknown[]) => {
    ask(sql, p);
    return all(sql, ...p);
  });
  vi.spyOn(db, 'execAsync').mockImplementation(async (sql: string) => {
    ask(sql, []);
    return exec(sql);
  });
}
/** The next `times` reads of this mark fail. */
function unread(key: string, times = Infinity): void {
  let n = 0;
  broken = (sql, p) => /^\s*SELECT value FROM meta/.test(sql) && p[0] === key && ++n <= times;
}
const brokenSql = (re: RegExp): void => {
  broken = (sql) => re.test(sql);
};

beforeEach(async () => {
  vi.restoreAllMocks();
  logged = [];
  broken = null;
  failed = 0;
  vi.spyOn(console, 'warn').mockImplementation((...a: unknown[]) => void logged.push(String(a[0])));
  h.mem.clear();
  db = await bootRealApp();
  await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
  watch();
});

const meta = (key: string): string | null => db.all<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])[0]?.value ?? null;
const setMark = (key: string, value: string): void => {
  db.raw.run('INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
};
const clearMark = (key: string): void => {
  db.raw.run('DELETE FROM meta WHERE key = ?', [key]);
};
const TABLES = ['meta', 'exercises', 'workout_sessions', 'set_entries', 'personal_records', 'workout_plans', 'plan_days', 'plan_exercises', 'exercise_prefs'];
/** Every row of the member's data: the same text before and after = nothing was written. */
const everything = (): string => JSON.stringify(TABLES.map((t) => db.all(`SELECT * FROM ${t} ORDER BY rowid`)));
const outcome = (p: Promise<unknown>): Promise<string> => p.then(() => 'ended', () => 'threw');
const idOf = (name: string): string => db.all<{ id: string }>('SELECT id FROM exercises WHERE name = ?', [name])[0].id;
const waiting = async (): Promise<unknown[]> => (await (await import('@/lib/outbox')).readOutbox()).map((x) => x.data);

const HEAD = 'title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe';
/** A made-up Hevy export: one evening workout. */
const CSV = [HEAD, '"Push","1 Jul 2026, 21:00","1 Jul 2026, 22:00","",Bench Press (Barbell),,"",0,normal,80,5,,,'].join('\n');
async function parsed() {
  return (await import('@/tracker/services/hevyImport')).parseHevyBase64(Buffer.from(CSV, 'utf8').toString('base64'));
}
async function runCsv(): Promise<unknown> {
  return (await import('@/tracker/services/hevyImport')).runImport(await parsed(), { mode: 'merge' });
}
const repairClock = async (): Promise<number> => (await import('@/tracker/services/importClockRepair')).repairImportedClockTimes();
const starts = (): number[] => db.all<{ started_at: number }>('SELECT started_at FROM workout_sessions ORDER BY started_at').map((r) => r.started_at);

/** The case runs on a phone in India: in UTC no time would move, and the test would prove nothing. */
async function inIndia(job: () => Promise<void>): Promise<void> {
  const before = process.env.TZ;
  process.env.TZ = 'Asia/Kolkata';
  try {
    expect(new Date(2026, 6, 1, 21).getTimezoneOffset()).toBe(-330);
    await job();
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
}
const NINE_PM = Date.UTC(2026, 6, 1, 15, 30);

/** A folder from a link or of the gym, with one routine of one exercise. */
async function folder(settings: string): Promise<string> {
  const { createFolder } = await import('@/tracker/db/folderRepo');
  const { createRoutine, addExerciseToRoutine } = await import('@/tracker/db/routineRepo');
  const id = await createFolder('Plan');
  const day = await createRoutine({ name: 'Push', dayType: 'push', folderId: id });
  await addExerciseToRoutine(day, idOf('Barbell Bench Press'), { targetSets: 3, repRangeMin: 5, repRangeMax: 8 });
  db.raw.run("UPDATE workout_plans SET settings = ?, source = 'import' WHERE id = ?", [settings, id]);
  return id;
}

describe('the times of imported workouts', () => {
  it('the done mark is unread one or two times: a workout of 21:00 keeps its start', async () => {
    await inIndia(async () => {
      await runCsv();
      expect(starts()).toEqual([NINE_PM]);
      expect(meta(CLOCK)).toBe('1');
      const before = everything();
      for (const times of [2, 1]) {
        unread(CLOCK, times);
        const end = await outcome(repairClock());
        expect(starts()).toEqual([NINE_PM]);
        expect(end).toBe('threw');
      }
      expect(everything()).toBe(before);
    });
  });

  it('the list of first starts is unread in the repair: nothing moves, the mark stays clear, and the next run ends it', async () => {
    await inIndia(async () => {
      const old = Date.UTC(2026, 6, 1, 21);
      db.raw.run(`INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, source) VALUES ('w-1', '2026-07-01', ${old}, ${old + 3_600_000}, 'push', 'manual')`);
      setMark(ORIGINALS, JSON.stringify({ 'w-1': { startedAt: old, dateISO: '2026-07-01' } }));
      clearMark(CLOCK);
      unread(ORIGINALS);
      expect(await outcome(repairClock())).toBe('threw');
      expect([starts(), meta(CLOCK)]).toEqual([[old], null]);
      broken = null;
      expect(await repairClock()).toBe(1);
      expect([starts(), meta(CLOCK)]).toEqual([[NINE_PM], '1']);
      expect(JSON.parse(meta(ORIGINALS) as string)).toEqual({ 'w-1': { startedAt: NINE_PM, dateISO: '2026-07-01' } });
    });
  });
});

describe('an import', () => {
  it('the same file again while the first starts are unread: nothing is added', async () => {
    await runCsv();
    const { saveSessionEdits } = await import('@/tracker/db/sessionEdit');
    const w = db.all<{ id: string }>('SELECT id FROM workout_sessions')[0].id;
    const moved = new Date(2026, 6, 9, 8).getTime();
    const sets = [{ exerciseId: db.all<{ exercise_id: string }>('SELECT exercise_id FROM set_entries')[0].exercise_id, weightKg: 80, reps: 5, isWarmup: false }];
    await saveSessionEdits(w, { dateISO: '2026-07-09', dayType: 'push', notes: null, startedAt: moved, endedAt: moved + 3_600_000, sets });
    const before = everything();
    unread(ORIGINALS);
    expect(await outcome(runCsv())).toBe('threw');
    expect(starts()).toEqual([moved]);
    expect(everything()).toBe(before);
    broken = null;
    await runCsv();
    expect(starts()).toEqual([moved]); // still works: known by its first start
  });

  for (const [name, how] of [
    ['the names of the workouts', () => brokenSql(/^SELECT id, title FROM workout_sessions/)],
    ['the mark of the timed sets', () => unread(BACKFILL)],
    ['the list of guessed types', () => unread(GUESSED)],
  ] as [string, () => void][]) {
    it(`${name} cannot be read: the import stops before it writes`, async () => {
      await repairClock();
      const before = everything();
      how();
      expect(await outcome(runCsv())).toBe('threw');
      expect(everything()).toBe(before);
      expect(failed).toBeGreaterThan(0);
      broken = null;
      await runCsv();
      expect(starts()).toHaveLength(1);
    });
  }

  it('a link with a new exercise while the list of guessed types is unread: no exercise is made', async () => {
    const { exerciseIdsCreating } = await import('@/tracker/services/hevyImport');
    const before = everything();
    unread(GUESSED);
    expect(await outcome(exerciseIdsCreating([{ title: 'Zebra Stance Hold', timed: true }]))).toBe('threw');
    expect(everything()).toBe(before);
    setMark(GUESSED, '["x-1"]');
    broken = null;
    const made = await exerciseIdsCreating([{ title: 'Zebra Stance Hold', timed: true }]);
    expect(JSON.parse(meta(GUESSED) as string)).toEqual(['x-1', made.ids.get('Zebra Stance Hold')]);
  });

  it('the records step of an import cannot read its list: the workout stays, and all records wait to be worked out', async () => {
    brokenSql(/^SELECT exercise_id FROM exercise_prefs WHERE records_from IS NOT NULL$/);
    await runCsv();
    expect(starts()).toHaveLength(1);
    expect(await waiting()).toEqual([{ ids: ['*'] }]);
    expect(logged.some((l) => l.includes('records that count from a day could not be read'))).toBe(true);
  });
});

describe('folders and routines', () => {
  it('linked folders: an unread mark or unread notes about own edits change nothing', async () => {
    await folder(JSON.stringify({ fromLink: LINK }));
    const { repairLinkFolders, LINK_REPAIR_KEY } = await import('@/tracker/services/linkFolderRepair');
    for (const key of [LINK_REPAIR_KEY, MARKS]) {
      clearMark(LINK_REPAIR_KEY);
      const before = everything();
      unread(key);
      expect([key, await outcome(repairLinkFolders())]).toEqual([key, 'threw']);
      expect(everything()).toBe(before);
    }
    broken = null;
    await repairLinkFolders();
    expect(meta(LINK_REPAIR_KEY)).toBe('1');
  });

  it('a folder is updated while the notes about own edits are unread: it stays as it is', async () => {
    const id = await folder(JSON.stringify({ fromLink: LINK }));
    const { listFolders } = await import('@/tracker/db/folderRepo');
    const { saveImportedFolder } = await import('@/tracker/services/routineMerge');
    const target = (await listFolders()).find((f) => f.id === id)!;
    const save = () =>
      saveImportedFolder(target, target.name, [{ name: 'Push', dayType: 'push', exercises: [{ exerciseId: idOf('Barbell Bench Press'), sets: 5, repMin: 1, repMax: 2 }] }], {}, { follow: false, todayISO: '2026-10-10' });
    const before = everything();
    unread(MARKS, 1); // one failed read: the next ones work
    expect(await outcome(save())).toBe('threw');
    expect(everything()).toBe(before);
    broken = null;
    expect(await outcome(save())).toBe('ended');
  });

  it('the list of own routines in a gym folder is unread: the list is not written over', async () => {
    const id = await folder('{"fromGym":{"id":"g-1"}}');
    const day = db.all<{ id: string }>('SELECT id FROM plan_days WHERE plan_id = ?', [id])[0].id;
    const { noteOwnRoutineUnqueued } = await import('@/plan/routineLimit');
    setMark(OWN_IN_GYM, JSON.stringify([day]));
    unread(OWN_IN_GYM);
    await noteOwnRoutineUnqueued('d-new', id);
    expect(meta(OWN_IN_GYM)).toBe(JSON.stringify([day]));
    broken = null;
    await noteOwnRoutineUnqueued('d-new', id);
    expect(meta(OWN_IN_GYM)).toBe(JSON.stringify([day, 'd-new']));
  });
});

describe('records that count from a day', () => {
  it('unread: the reader throws, the two repairs keep a note for every exercise and do not throw', async () => {
    const pr = await import('@/tracker/services/prRebuild');
    brokenSql(/records_from IS NOT NULL/);
    expect(await outcome(pr.exercisesWithRecordStart([idOf('Barbell Squat')]))).toBe('threw');
    for (const job of [() => pr.reconcileRecordStartsForSession('w-1'), () => pr.reconcileAllRecordStarts()]) {
      h.mem.clear();
      expect(await outcome(job())).toBe('ended');
      expect(await waiting()).toEqual([{ ids: ['*'] }]);
    }
  });

  it('a database from before the column still answers "none", and nothing waits', async () => {
    const pr = await import('@/tracker/services/prRebuild');
    vi.spyOn(db, 'getAllAsync').mockImplementation(async () => {
      throw new Error('no such column: records_from');
    });
    expect((await pr.exercisesWithRecordStart(['x-1'])).size).toBe(0);
    await pr.reconcileRecordStartsForSession('w-1');
    await pr.reconcileAllRecordStarts();
    expect(await waiting()).toEqual([]);
  });
});

describe('the copies of the progress photos', () => {
  const DIR = 'file:///docs/photo-backup/';
  function files(): { fs: BackupFs; there: () => boolean } {
    let there = true;
    const fs: BackupFs = {
      docDir: 'file:///docs/',
      size: async () => null,
      gone: async (uris) => new Set(uris),
      isDir: async (uri) => uri === DIR && there,
      copy: async () => undefined,
      remove: async (uri) => {
        if (uri === DIR) there = false;
      },
      mkdir: async () => undefined,
      list: async () => [],
    };
    return { fs, there: () => there };
  }

  it('at the start: a choice that cannot be read deletes nothing', async () => {
    const { photoBackupAtStart } = await import('@/tracker/services/photoBackup');
    setMark(PHOTOS, '1');
    const f = files();
    unread(PHOTOS);
    await photoBackupAtStart(f.fs);
    expect([f.there(), failed > 0]).toEqual([true, true]);
    broken = null;
    setMark(PHOTOS, '0');
    await photoBackupAtStart(f.fs);
    expect(f.there()).toBe(false);
  });

  it('switched off: a choice that cannot be read deletes nothing, and the member sees "off" with no error', async () => {
    const { togglePhotoBackup } = await import('@/tracker/services/photoBackup');
    setMark(PHOTOS, '1');
    const f = files();
    unread(PHOTOS);
    expect(await togglePhotoBackup(false, f.fs)).toEqual({ on: false, state: null, failed: false });
    expect([f.there(), meta(PHOTOS)]).toEqual([true, '0']);
    broken = null;
    await togglePhotoBackup(false, f.fs);
    expect(f.there()).toBe(false);
  });

  it('switched on: a choice that cannot be read right after it is still shown as "on"', async () => {
    const { togglePhotoBackup } = await import('@/tracker/services/photoBackup');
    unread(PHOTOS);
    expect((await togglePhotoBackup(true, files().fs)).on).toBe(true);
    expect(meta(PHOTOS)).toBe('1');
  });
});

describe('the start of the app', () => {
  const startApp = async () => {
    const { useOnboarding } = await import('@/onboarding/store/onboardingStore');
    await useOnboarding.getState().start();
    return useOnboarding.getState();
  };
  const line = (name: string): string => `[ForgeErr] start-up repair: ${name} failed (tries again next start)`;

  for (const [name, how] of [
    ['history index', () => brokenSql(/idx_sessions_date_start_id/)],
    ['single record fix', () => unread('pr_single_e1rm_fix')],
    ['long-set record fix', () => unread('pr_long_set_e1rm_fix')],
    ['imported times', () => unread(CLOCK)],
    ['linked folders', () => unread(LINKS)],
  ] as [string, () => void][]) {
    it(`"${name}" fails: one log line names it, and the app opens`, async () => {
      how();
      const s = await startApp();
      expect(failed).toBeGreaterThan(0);
      expect([s.status, s.bootError]).toEqual(['ready', null]);
      expect(logged.filter((l) => l.startsWith('[ForgeErr] start-up repair:'))).toEqual([line(name)]);
    });
  }

  it('the look at a file before an import: the failed repair is named, and the look goes on', async () => {
    unread(CLOCK);
    const { previewImport } = await import('@/tracker/services/hevyImport');
    expect((await previewImport(await parsed())).workouts).toBe(1);
    expect(logged).toEqual([line('imported times')]);
  });

  it('a new member: each repair writes its mark and moves nothing, now or at the next start', async () => {
    const keys = ['pr_single_e1rm_fix', 'pr_long_set_e1rm_fix', CLOCK, LINKS];
    for (const k of keys) clearMark(k);
    expect((await startApp()).status).toBe('ready');
    expect(keys.map(meta)).toEqual(['1', '1', '1', '1']);
    expect(logged.filter((l) => l.startsWith('[ForgeErr]'))).toEqual([]);
    await inIndia(async () => {
      await runCsv();
      expect((await startApp()).status).toBe('ready');
      expect(starts()).toEqual([NINE_PM]);
    });
  });
});
