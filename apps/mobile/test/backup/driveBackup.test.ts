/**
 * R-123 (coordinator, 25 Oct 2026: "Switch Drive backup and Drive restore to your new full backup ZIP,
 * so Drive holds exactly what 'Export backup' makes"): Settings → Backup → "Back up now" uploads the
 * SAME file "Save a backup" makes (photos and settings included), and "Restore from Drive" puts it
 * back the same way — then "Undo the last restore" takes all of it away again. Real database
 * (sql.js); Google Drive and the phone's files are in-memory stand-ins. Made-up data.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp, type RealDb } from '../helpers/realDb';
import { fakePicture, MemIo } from './memIo';

vi.setConfig({ testTimeout: 60_000 });

const h = vi.hoisted(() => ({
  io: null as unknown as MemIo,
  store: new Map<string, string>(),
  drive: [] as { name: string; bytes: Uint8Array; workouts?: number }[],
}));

// AsyncStorage and the legacy file system share one stub module (vitest.config.ts): both shapes here. The files are
// the same ones `backupIo` has below.
vi.mock('@react-native-async-storage/async-storage', async () =>
  Object.assign((await import('./memIo')).legacyFiles(() => h.io), {
    default: {
      getItem: async (k: string) => h.store.get(k) ?? null,
      setItem: async (k: string, v: string) => void h.store.set(k, v),
      removeItem: async (k: string) => void h.store.delete(k),
    },
    Platform: { OS: 'android', select: (o: { android?: unknown; default?: unknown }) => o.android ?? o.default },
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    NativeModules: {},
  }),
);
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '0.57.0', extra: {} } } }));
vi.mock('@react-native-google-signin/google-signin', () => ({ GoogleSignin: {}, isErrorWithCode: () => false, statusCodes: {} }));
// The whole start of the app loads the coach chat and the dashboard; both pull in phone-only code.
vi.mock('@/store/chatStore', () => ({ useChat: { getState: () => ({ load: async () => undefined }) } }));
vi.mock('@/store/dashboardStore', () => ({ useDashboard: { getState: () => ({ refresh: async () => undefined }) } }));
// The phone's files: the test's in-memory stand-in.
vi.mock('@/backup/backupIo', () => ({
  deviceBackupIo: new Proxy(
    {},
    {
      get: (_t, k) => {
        const v = (h.io as unknown as Record<string | symbol, unknown>)[k];
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(h.io) : v;
      },
    },
  ),
}));
// Google Drive: keeps what is uploaded, newest last.
vi.mock('@/cloud/drive', async () => {
  const words = await import('@/cloud/backupWords');
  return {
    DriveError: words.DriveError,
    isDriveConfigured: () => true,
    getCurrentDriveUser: async () => 'member@example.com',
    signInToDrive: async () => 'member@example.com',
    signOutDrive: async () => undefined,
    refuseEmptyOverwrite: () => null,
    newestDriveBackup: async () => null,
    uploadBackupFile: async (uri: string, size: number, workouts?: number) => {
      const bytes = h.io.files.get(uri);
      if (!bytes || bytes.length !== size) throw new Error('upload: the file is not there');
      h.drive.push({ name: `mettleup-backup-${h.drive.length}.zip`, bytes: bytes.slice(), workouts });
      return new Date().toISOString();
    },
    downloadNewestBackup: async (dir: string) => {
      const newest = h.drive[h.drive.length - 1];
      if (!newest) return null;
      const uri = `${dir}drive-${newest.name}`;
      h.io.files.set(uri, newest.bytes.slice());
      return { uri, name: newest.name, old: false };
    },
  };
});

const MEMBER: OnboardingInput = {
  name: 'Drive Owner',
  phoneE164: '+919876500002',
  goal: 'muscle',
  experience: 'intermediate',
  age: 29,
  heightCm: 172,
  gymName: '',
  bodyWeightKg: 74,
  targets: { calorieTarget: 2500, proteinTargetG: 140, carbsTargetG: 300, fatTargetG: 70 },
};

let db: RealDb;
const T = Date.UTC(2026, 8, 1, 1, 30);

async function phone(name: string): Promise<void> {
  h.store.clear();
  h.io = new MemIo();
  db = await bootRealApp();
  const { completeOnboarding } = await import('@/onboarding/db/dataActions');
  await completeOnboarding({ ...MEMBER, name });
}

const dump = (): unknown => ({
  folders: db.all('SELECT id, name, is_active, folder_order FROM workout_plans ORDER BY folder_order'),
  days: db.all('SELECT id, plan_id, day_order, name FROM plan_days ORDER BY plan_id, day_order'),
  workouts: db.all('SELECT id, started_at, title, routine_id FROM workout_sessions ORDER BY started_at'),
  sets: db.count('set_entries'),
  photos: db.all('SELECT id, date_iso FROM progress_photos ORDER BY id'),
  profile: db.all('SELECT name, bio FROM user_profile'),
});

beforeEach(() => {
  h.drive = [];
});

describe('Google Drive backup is the backup file', () => {
  it('"Back up now" uploads the full file; "Restore from Drive" brings everything back; Undo takes it all away', async () => {
    // Phone A: routines in their own order, a workout, a progress photo, next-weight rules changed.
    await phone('Drive Owner');
    const bench = db.all<{ id: string }>("SELECT id FROM exercises WHERE name = 'Barbell Bench Press'")[0].id;
    db.raw.run("INSERT INTO workout_plans (id, name, is_active, folder_order) VALUES ('f-1', 'My split', 1, 0)");
    db.raw.run("INSERT INTO plan_days (id, plan_id, day_type, day_order, name) VALUES ('d-b', 'f-1', 'pull', 1, 'Pull'), ('d-a', 'f-1', 'push', 0, 'Push')");
    db.raw.run(`INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, source, title, routine_id) VALUES ('w-1', '2026-09-01', ${T}, ${T + 3600_000}, 'push', 'manual', 'Push', 'd-a')`);
    db.raw.run("INSERT INTO set_entries (id, session_id, exercise_id, set_number, weight_kg, reps, is_warmup) VALUES ('s-1', 'w-1', ?, 1, 90, 5, 0)", [bench]);
    db.raw.run(`INSERT INTO progress_photos (id, date_iso, uri, created_at) VALUES ('pp-1', '2026-09-02', 'file:///docs/progress-photos/pp-1.jpg', ${T})`);
    db.raw.run("UPDATE user_profile SET bio = 'Morning lifter'");
    h.io.put('file:///docs/progress-photos/pp-1.jpg', fakePicture(7));
    const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
    useTrackerPrefs.getState().setWeightJump('large');
    useTrackerPrefs.getState().setRepRange('higher');
    const fromA = dump();

    const { useBackup } = await import('@/store/backupStore');
    await useBackup.getState().backupNow();
    expect(h.drive).toHaveLength(1);
    expect(h.drive[0].workouts).toBe(1);
    // What Drive holds is the backup file: it opens with the app's own reader, photo and settings in it.
    h.io.put('file:///cache/check.zip', h.drive[0].bytes);
    const { openBackup } = await import('@/backup/backupOpen');
    const opened = await openBackup(h.io, 'file:///cache/check.zip');
    expect(opened.ok && opened.backup.summary).toMatch(/^1 workout, 2 routines, 1 measurement and 1 photo, saved on .* by MettleUp 0\.57\.0$/);
    expect(opened.ok && opened.backup.file.settings['forgeai-tracker-prefs']).toMatchObject({ weightJump: 'large', repRange: 'higher' });
    // The local copy made for the upload is gone.
    expect([...h.io.files.keys()].filter((k) => /mettleup-backup-.*\.zip$/.test(k) && !k.includes('check'))).toEqual([]);

    // Phone B: its own little history, then "Restore from Drive".
    const zip = h.drive[0];
    await phone('Second Phone');
    h.drive = [zip];
    db.raw.run(`INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, source) VALUES ('mine', '2026-10-01', ${T + 30 * 86_400_000}, NULL, 'legs', 'manual')`);
    const { useTrackerPrefs: prefsB } = await import('@/tracker/store/trackerPrefsStore');
    prefsB.getState().setWeightJump('small');
    const beforeB = dump();
    const { useBackup: storeB } = await import('@/store/backupStore');
    expect(await storeB.getState().checkForBackup()).toEqual({ found: true });
    expect(storeB.getState().found?.summary).toMatch(/^1 workout, 2 routines/);
    expect(await storeB.getState().foundRemoves()).toBe(1);
    expect(await storeB.getState().restoreFound()).toBe(true);
    expect(dump()).toEqual(fromA);
    expect(prefsB.getState()).toMatchObject({ weightJump: 'large', repRange: 'higher' });
    const photo = db.all<{ uri: string }>("SELECT uri FROM progress_photos WHERE id = 'pp-1'")[0];
    expect(Buffer.compare(Buffer.from(h.io.files.get(photo.uri)!), Buffer.from(fakePicture(7)))).toBe(0);
    expect(storeB.getState().canUndoRestore).toBe(true);

    // Undo: the database, the photo and the settings are this phone's own again.
    expect(await storeB.getState().undoRestore()).toBe(true);
    expect(dump()).toEqual(beforeB);
    expect(prefsB.getState().weightJump).toBe('small');
    expect(h.io.files.has(photo.uri)).toBe(false);
  });

  it('a damaged backup in Google Drive says so, and never asks the member to pick a file (R-1301)', async () => {
    await phone('Drive Owner');
    const before = dump();
    h.drive = [{ name: 'mettleup-backup-0.zip', bytes: new Uint8Array(64).fill(7) }];
    const { DAMAGED_BACKUP } = await import('@/cloud/backupWords');
    const { useBackup } = await import('@/store/backupStore');
    await expect(useBackup.getState().checkForBackup()).rejects.toThrow(DAMAGED_BACKUP);
    expect(useBackup.getState()).toMatchObject({ found: null, busy: false });
    expect(dump()).toEqual(before);
  });
});

/** R-1153: the undo of a Google Drive restore, on the phone whose rows had lost their photos. */
describe('Undo keeps the filled photos (R-1153)', () => {
  const DAY = 86_400_000;
  const HOUR = 3_600_000;
  const COPY = 'forgeai-before-restore.json';
  const PIC = { wp: fakePicture(1, 3000), wp2: fakePicture(2, 3100), pp: fakePicture(3, 3200), video: fakePicture(4, 3300), me: fakePicture(5, 3400), old: fakePicture(6, 3500), oldMe: fakePicture(7, 3600) };
  const run = (sql: string, p: (string | number | null)[] = []): void => void db.raw.run(sql, p);
  const bench = (): string => db.all<{ id: string }>("SELECT id FROM exercises WHERE name = 'Barbell Bench Press'")[0].id;
  const addW2 = (): void => {
    run(`INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, source, title) VALUES ('w-2', '2026-09-03', ${T + 2 * DAY}, ${T + 2 * DAY + HOUR}, 'pull', 'manual', 'Pull')`);
    run("INSERT INTO set_entries (id, session_id, exercise_id, set_number, weight_kg, reps, is_warmup) VALUES ('s-2', 'w-2', ?, 1, 80, 5, 0)", [bench()]);
    run(`INSERT INTO workout_photos (id, session_id, uri, position, created_at) VALUES ('wp2', 'w-2', 'file:///docs/workout-photos/wp2.jpg', 0, ${T})`);
  };
  const removeW2 = (): void => {
    for (const t of ['set_entries', 'workout_photos']) run(`DELETE FROM ${t} WHERE session_id = 'w-2'`);
    run("DELETE FROM workout_sessions WHERE id = 'w-2'");
  };

  /** A backup in Google Drive with everything; then the phone has its rows, no photo, and no second workout. */
  async function backedUpThenReinstalled(): Promise<void> {
    await phone('Drive Owner');
    run(`INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, source, title) VALUES ('w-1', '2026-09-01', ${T}, ${T + HOUR}, 'push', 'manual', 'Push')`);
    run("INSERT INTO set_entries (id, session_id, exercise_id, set_number, weight_kg, reps, is_warmup) VALUES ('s-1', 'w-1', ?, 1, 90, 5, 0)", [bench()]);
    run(`INSERT INTO workout_photos (id, session_id, uri, position, created_at) VALUES ('wp', 'w-1', 'file:///docs/workout-photos/wp.jpg', 0, ${T})`);
    addW2();
    run(`INSERT INTO progress_photos (id, date_iso, uri, created_at) VALUES ('pp', '2026-09-02', 'file:///docs/progress-photos/pp.jpg', ${T})`);
    run("UPDATE exercises SET media_uri = 'file:///docs/exercise-media/bench.mp4', media_type = 'video' WHERE id = ?", [bench()]);
    run("UPDATE user_profile SET photo_uri = 'file:///docs/profile-photo/me.jpg'");
    h.io.put('file:///docs/workout-photos/wp.jpg', PIC.wp);
    h.io.put('file:///docs/workout-photos/wp2.jpg', PIC.wp2);
    h.io.put('file:///docs/progress-photos/pp.jpg', PIC.pp);
    h.io.put('file:///docs/exercise-media/bench.mp4', PIC.video);
    h.io.put('file:///docs/profile-photo/me.jpg', PIC.me);
    const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
    useTrackerPrefs.getState().setWeightJump('large');
    await (await store()).backupNow();
    useTrackerPrefs.getState().setWeightJump('small');
    removeW2();
    h.io.files.clear();
  }

  const store = async () => (await import('@/store/backupStore')).useBackup.getState();
  async function restoreDrive(): Promise<void> {
    expect(await (await store()).checkForBackup()).toEqual({ found: true });
    expect(await (await store()).restoreFound()).toBe(true);
  }
  /** The app is closed and opened again. */
  async function restart(sweep = false): Promise<void> {
    await bootRealApp({ db, startup: false });
    await (await import('@/db')).initDb();
    if (sweep) await (await import('@/backup/restoreLeftovers')).sweepAtStart();
  }
  const rows = (): Record<string, string | null> => ({
    ...Object.fromEntries(db.all<{ id: string; uri: string }>('SELECT id, uri FROM workout_photos UNION ALL SELECT id, uri FROM progress_photos').map((r) => [r.id, r.uri])),
    video: db.all<{ u: string | null }>('SELECT media_uri AS u FROM exercises WHERE id = ?', [bench()])[0].u,
    me: db.all<{ u: string | null }>('SELECT photo_uri AS u FROM user_profile')[0].u,
  });
  const shows = (): Record<string, string> =>
    Object.fromEntries(
      Object.entries(rows()).map(([k, uri]) => {
        const b = uri ? h.io.files.get(uri) : undefined;
        const found = b && Object.entries(PIC).find(([, x]) => Buffer.compare(Buffer.from(b), Buffer.from(x)) === 0);
        return [k, found ? found[0] : 'none'];
      }),
    );
  const pictures = (): string[] => [...h.io.files.keys()].filter((k) => /\/(workout-photos|progress-photos|exercise-media|profile-photo)\//.test(k)).sort();
  const named = (): string[] => Object.values(rows()).filter((u): u is string => u != null).sort();
  const FILLED = { wp: 'wp', pp: 'pp', video: 'video', me: 'me' };
  const mediaType = (): string | null => db.all<{ t: string | null }>('SELECT media_type AS t FROM exercises WHERE id = ?', [bench()])[0].t;

  it('Undo the last restore, a day later', async () => {
    await backedUpThenReinstalled();
    await restoreDrive();
    expect(shows()).toEqual({ ...FILLED, wp2: 'wp2' });
    // 23 hours later: the app was closed, and an iPhone gave it another folder.
    const copy = JSON.parse(Buffer.from(h.io.files.get(`file:///docs/${COPY}`)!).toString('utf8')) as { savedAt: number };
    h.io.put(`file:///docs/${COPY}`, JSON.stringify({ ...copy, savedAt: Date.now() - 23 * HOUR }));
    h.io.moveApp('file:///moved/');
    await restart();
    expect(await (await store()).undoRestore()).toBe(true);
    expect(shows()).toEqual(FILLED);
    expect(mediaType()).toBe('video');
    expect(db.all('SELECT id FROM workout_sessions')).toEqual([{ id: 'w-1' }]);
    expect(pictures()).toEqual(named());
    expect(pictures().every((u) => u.startsWith('file:///moved/'))).toBe(true);
  });

  it('Undo after a second try', async () => {
    await backedUpThenReinstalled();
    // The last steps of the first try fail: the demo badge cannot be taken off.
    const realRun = db.runAsync.bind(db);
    db.runAsync = (sql, ...p) => (sql === 'DELETE FROM meta WHERE key = ?' && JSON.stringify(p).includes('demo_data') ? Promise.reject(new Error('disk I/O error')) : realRun(sql, ...p));
    expect(await (await store()).checkForBackup()).toEqual({ found: true });
    let said = 'no error';
    try {
      await (await store()).restoreFound();
    } catch (e) {
      said = (e as Error).constructor.name;
    }
    expect(said).toBe('RestoredUntidyError');
    db.runAsync = realRun;
    // Two photos of the first try are lost before the second: one it filled, one it added.
    for (const k of ['wp', 'wp2']) h.io.remove(rows()[k]!);
    await restoreDrive();
    expect(shows()).toEqual({ ...FILLED, wp2: 'wp2' });
    expect(await (await store()).undoRestore()).toBe(true);
    expect(shows()).toEqual(FILLED);
    expect(pictures().filter((f) => f.includes('workout-photos') || f.includes('progress-photos'))).toEqual(named().filter((f) => f.includes('workout-photos') || f.includes('progress-photos')));
    expect(db.all('SELECT id FROM workout_sessions')).toEqual([{ id: 'w-1' }]);
    const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
    expect(useTrackerPrefs.getState().weightJump).toBe('small');
    // What the second try left behind goes at the next start.
    await restart(true);
    expect(shows()).toEqual(FILLED);
    expect(pictures()).toEqual(named());
  });

  it('Old pictures after "Replace"', async () => {
    await backedUpThenReinstalled();
    run("UPDATE exercises SET media_uri = 'file:///docs/exercise-media/old.jpg', media_type = 'image' WHERE id = ?", [bench()]);
    run("UPDATE user_profile SET photo_uri = 'file:///docs/profile-photo/old.jpg'");
    h.io.put('file:///docs/exercise-media/old.jpg', PIC.old);
    h.io.put('file:///docs/profile-photo/old.jpg', PIC.oldMe);
    await restoreDrive();
    expect(shows()).toEqual({ ...FILLED, wp2: 'wp2' });
    const oldOnes = ['file:///docs/exercise-media/old.jpg', 'file:///docs/profile-photo/old.jpg'];
    const left = (): string[] => oldOnes.filter((f) => h.io.files.has(f));
    // One hour old: the undo needs them. Not to be looked at: the same.
    h.io.times.set(`file:///docs/${COPY}`, Date.now() - HOUR);
    await restart(true);
    expect(left()).toEqual(oldOnes);
    h.io.unreadable.add(`file:///docs/${COPY}`);
    await restart(true);
    expect(left()).toEqual(oldOnes);
    h.io.unreadable.clear();
    // 25 hours: the undo is over.
    h.io.times.set(`file:///docs/${COPY}`, Date.now() - 25 * HOUR);
    await restart(true);
    expect(left()).toEqual([]);
    expect(shows()).toEqual({ ...FILLED, wp2: 'wp2' });
    expect(pictures()).toEqual(named());
  });

  /** The app is closed and opened again, with its own whole start-up. */
  async function reopen(): Promise<void> {
    await bootRealApp({ db, startup: false });
    await (await import('@/onboarding/store/onboardingStore')).useOnboarding.getState().start();
  }

  /** The data of the restore is in, and the app closes at that moment. */
  async function closedAfterTheData(): Promise<void> {
    expect(await (await store()).checkForBackup()).toEqual({ found: true });
    const restoring = await store();
    const real = db.withExclusiveTransactionAsync.bind(db);
    const before = metaOf('restore_done');
    await new Promise<void>((stopped) => {
      db.withExclusiveTransactionAsync = async (task) => {
        await real(task);
        if (metaOf('restore_done') === before) return;
        stopped();
        return new Promise<void>(() => undefined);
      };
      void restoring.restoreFound();
    });
    db.withExclusiveTransactionAsync = real;
  }
  const metaOf = (key: string): string | null => db.all<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])[0]?.value ?? null;

  it('the app closed right after the data was in: the undo knows what was added', async () => {
    await backedUpThenReinstalled();
    await closedAfterTheData();
    await restart(true);
    expect(shows()).toEqual({ ...FILLED, wp2: 'wp2' });
    expect(await (await store()).undoRestore()).toBe(true);
    expect(shows()).toEqual(FILLED);
    expect(pictures()).toEqual(named());
    expect(metaOf('restore_added')).toBeNull();
  });

  it('the app closed right after the data of a second try was in: the undo knows both', async () => {
    await backedUpThenReinstalled();
    const realRun = db.runAsync.bind(db);
    db.runAsync = (sql, ...p) => (sql === 'DELETE FROM meta WHERE key = ?' && JSON.stringify(p).includes('demo_data') ? Promise.reject(new Error('disk I/O error')) : realRun(sql, ...p));
    expect(await (await store()).checkForBackup()).toEqual({ found: true });
    await (await store()).restoreFound().catch(() => undefined);
    db.runAsync = realRun;
    for (const k of ['wp', 'wp2']) h.io.remove(rows()[k]!);
    await closedAfterTheData();
    await restart(true);
    expect(await (await store()).undoRestore()).toBe(true);
    await restart(true);
    expect(shows()).toEqual(FILLED);
    expect(pictures()).toEqual(named());
  });

  it('a workout that the restore took away comes back with its photo, also after a restart', async () => {
    await backedUpThenReinstalled();
    run(`INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, source, title) VALUES ('mine', '2026-10-01', ${T + 30 * DAY}, ${T + 30 * DAY + HOUR}, 'legs', 'manual', 'Legs')`);
    run(`INSERT INTO workout_photos (id, session_id, uri, position, created_at) VALUES ('mine-1', 'mine', 'file:///docs/workout-photos/mine-1.jpg', 0, ${T})`);
    h.io.put('file:///docs/workout-photos/mine-1.jpg', PIC.old);
    await restoreDrive();
    await reopen();
    expect(await (await store()).undoRestore()).toBe(true);
    expect(db.all("SELECT id FROM workout_sessions WHERE id = 'mine'")).toEqual([{ id: 'mine' }]);
    expect(shows()).toEqual({ ...FILLED, 'mine-1': 'old' });
  });

  it('after the 24 hours the photo of that workout goes, row and file', async () => {
    await backedUpThenReinstalled();
    run(`INSERT INTO workout_photos (id, session_id, uri, position, created_at) VALUES ('mine-1', 'gone-workout', 'file:///docs/workout-photos/mine-1.jpg', 0, ${T})`);
    h.io.put('file:///docs/workout-photos/mine-1.jpg', PIC.old);
    await restoreDrive();
    h.io.times.set(`file:///docs/${COPY}`, Date.now() - 25 * HOUR);
    await reopen();
    expect(Object.keys(shows())).not.toContain('mine-1');
    expect(h.io.files.has('file:///docs/workout-photos/mine-1.jpg')).toBe(false);
  });

  it('still works: old Google Drive backup', async () => {
    await backedUpThenReinstalled();
    await restoreDrive();
    const uri = `file:///docs/${COPY}`;
    const copy = JSON.parse(Buffer.from(h.io.files.get(uri)!).toString('utf8')) as { added: { refilled?: unknown } };
    expect(copy.added.refilled).toHaveLength(4);
    delete copy.added.refilled; // the version before this change
    h.io.put(uri, JSON.stringify(copy));
    await restart();
    expect(await (await store()).undoRestore()).toBe(true);
    expect(db.all('SELECT id FROM workout_sessions')).toEqual([{ id: 'w-1' }]);
    expect(Object.keys(rows())).not.toContain('wp2');
    expect(h.io.files.has(uri)).toBe(false);
  });
});
