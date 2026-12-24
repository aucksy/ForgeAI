/**
 * Backups that keep a member's data (audit DS-01, DS-10).
 *
 *  1. Android's own restore puts back a database from whatever version the old phone ran. The
 *     app must open it like an update: every upgrade step runs, the history is there, and a
 *     restored profile skips the welcome screen. (Real SQLite, an old release's schema.)
 *  2. The (still hidden) Google Drive backup keeps 5 dated copies and never lets an empty phone
 *     back up over a real history. (The pure rules behind it.)
 *  3. "Restore from Google Drive" ends on a line that is silent, with true words (R-1142).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** What never answers in this test: Google's silent sign-in, or Google's key. */
const google = vi.hoisted(() => ({ silent: null as 'signInSilently' | 'getTokens' | null }));

vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: { googleWebClientId: '123-abc.apps.googleusercontent.com' } } } }));
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));
// AsyncStorage and the legacy file system share one stub module (vitest.config.ts): both shapes here.
vi.mock('@react-native-async-storage/async-storage', () => ({
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  getInfoAsync: async () => ({ exists: false }),
  readDirectoryAsync: async () => [],
  deleteAsync: async () => undefined,
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));
vi.mock('@/backup/backupIo', () => ({ deviceBackupIo: { cacheDir: 'file:///cache/', docDir: 'file:///docs/', remove: () => undefined } }));
vi.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: () => undefined,
    signInSilently: () => (google.silent === 'signInSilently' ? new Promise(() => undefined) : Promise.resolve({ type: 'success' })),
    getTokens: () => (google.silent === 'getTokens' ? new Promise(() => undefined) : Promise.resolve({ accessToken: 'tok' })),
  },
  isErrorWithCode: () => false,
  statusCodes: {},
}));

import { bootRealApp, uninstallRealDb } from '../helpers/realDb';

afterEach(() => uninstallRealDb());

describe('Android restored an older phone\'s database before the first launch', () => {
  it('v0.21.0 database: upgrade steps run, workouts are there, the welcome screen is skipped', async () => {
    const db = await bootRealApp({
      before: (d) => {
        d.raw.exec(readFileSync(join(__dirname, '../fixtures/db/schema-v0.21.0.sql'), 'utf8'));
        d.raw.run(
          `INSERT INTO user_profile (id, name, age, height_cm, goal, experience, gym_name, member_since_iso,
             calorie_target, protein_target_g, carbs_target_g, fat_target_g, unit_system, language)
           VALUES ('p1', 'Restored Member', 31, 176, 'muscle', 'intermediate', 'Iron', '2025-11-02', 2600, 150, 300, 70, 'metric', 'en')`,
        );
        d.raw.run("INSERT INTO workout_sessions (id, date_iso, started_at, day_type, source) VALUES ('s1', '2026-03-01', 1772339400000, 'push', 'manual')");
      },
    });
    const { hasMemberProfile } = await import('@/onboarding/db/dataActions');
    const { TRACKER_SCHEMA_VERSION } = await import('@/tracker/db/trackerSchema');
    expect(await hasMemberProfile()).toBe(true); // → status 'ready', not 'welcome'
    expect(db.count('workout_sessions')).toBe(1);
    const meta = Object.fromEntries(db.all<{ key: string; value: string }>('SELECT key, value FROM meta').map((r) => [r.key, r.value]));
    expect(meta.tracker_schema_version).toBe(String(TRACKER_SCHEMA_VERSION));
    expect(db.columns('set_entries').map((c) => c.name)).toContain('distance_m');
  }, 30_000);
});

describe('Google Drive backup keeps 5 copies and refuses an empty overwrite (DS-10)', () => {
  const file = (day: number, workouts: number | null = 10) => ({
    id: `f${day}`,
    name: `forgeai-backup-2026-10-${String(day).padStart(2, '0')}-180000.json`,
    modifiedTime: `2026-10-${String(day).padStart(2, '0')}T12:30:00.000Z`,
    workouts,
  });

  it('names each backup by its date and time, so a new one never overwrites the last', async () => {
    const { backupFileName, isBackupFileName } = await import('@/cloud/drive');
    const name = backupFileName(new Date(2026, 9, 10, 18, 4, 9));
    // R-123: a Drive backup is the backup file itself.
    expect(name).toBe('mettleup-backup-2026-10-10-180409.zip');
    expect(isBackupFileName(name)).toBe(true);
    expect(isBackupFileName('forgeai-backup-2026-10-10-180409.json')).toBe(true); // older versions' dated copies
    expect(isBackupFileName('forgeai-backup.json')).toBe(true); // older versions' single file
    expect(isBackupFileName('forgeai-before-restore.json')).toBe(false);
    expect(isBackupFileName('notes.txt')).toBe(false);
  });

  it('keeps the newest 5 and one a day for 14 days; deletes only the rest (R-282)', async () => {
    const { backupsToPrune, KEEP_BACKUPS, KEEP_DAILY_DAYS } = await import('@/cloud/drive');
    expect(KEEP_BACKUPS).toBe(5);
    expect(KEEP_DAILY_DAYS).toBe(14);
    // One a day, all within 14 days: every one stays.
    const files = [3, 7, 1, 9, 5, 8, 2].map((d) => file(d));
    expect(backupsToPrune(files)).toEqual([]);
    expect(backupsToPrune([])).toEqual([]);
    // The Spends trap: 8 copies on day 12 (a burst after workouts) must not delete days 1-9.
    const burst = Array.from({ length: 8 }, (_, i) => ({ ...file(12), id: `b${i}`, modifiedTime: `2026-10-12T1${i}:00:00.000Z` }));
    const pruned = backupsToPrune([...burst, ...files]).map((f) => f.id).sort();
    expect(pruned).toEqual(['b0', 'b1', 'b2']); // the oldest 3 of the burst; every older day stays
    // Older than 14 days before the newest, and not in the newest 5: deleted.
    expect(backupsToPrune([file(30), file(29), file(28), file(27), file(26), file(5)]).map((f) => f.id)).toEqual(['f5']);
  });

  it('an empty phone may not back up over a backup with workouts — it is told to restore instead', async () => {
    const { refuseEmptyOverwrite } = await import('@/cloud/drive');
    expect(refuseEmptyOverwrite(0, file(3, 412))).toMatch(/412 workouts.*Restore it instead/);
    // An older backup has no count: treat it as a real history.
    expect(refuseEmptyOverwrite(0, file(3, null))).toMatch(/Restore it instead/);
    // Fine: the phone has workouts, Drive has nothing, or Drive's newest is empty too.
    expect(refuseEmptyOverwrite(5, file(3, 412))).toBeNull();
    expect(refuseEmptyOverwrite(0, null)).toBeNull();
    expect(refuseEmptyOverwrite(0, file(3, 0))).toBeNull();
  });
});

describe('"Restore from Google Drive" on a line that is silent (R-1142)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    google.silent = null;
  });

  const folder = () => new Response(JSON.stringify({ files: [{ id: 'folder-1', name: 'MettleUp' }] }), { status: 200 });

  /** Taps Restore and tells how it ended: still busy just before 15 seconds, over just after. */
  async function tapRestore(): Promise<{ end: unknown; busyBefore: boolean; busyAfter: boolean }> {
    const { useBackup } = await import('@/store/backupStore');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let end: unknown = 'still waiting';
    void useBackup
      .getState()
      .checkForBackup()
      .then(
        (found) => {
          end = found;
        },
        (e: unknown) => {
          end = e;
        },
      );
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(14_900);
    const busyBefore = useBackup.getState().busy;
    await vi.advanceTimersByTimeAsync(200);
    return { end, busyBefore, busyAfter: useBackup.getState().busy };
  }

  async function expectNoInternetWords(got: { end: unknown; busyBefore: boolean; busyAfter: boolean }): Promise<void> {
    const { DRIVE_NO_INTERNET, DriveError } = await import('@/cloud/backupWords');
    expect(got.busyBefore).toBe(true);
    expect(got.end instanceof DriveError).toBe(true);
    expect((got.end as Error).message).toBe(DRIVE_NO_INTERNET);
    expect(got.busyAfter).toBe(false);
  }

  it('Drive never answers: the words say no internet, the row is free again, and the next tap works', async () => {
    let calls = 0;
    vi.stubGlobal('fetch', () => {
      calls += 1;
      return new Promise(() => undefined);
    });
    await expectNoInternetWords(await tapRestore());
    expect(calls).toBe(1);
    vi.useRealTimers();
    // The line is back; this Drive holds the folder and no backup in it.
    vi.stubGlobal('fetch', async () => folder());
    const { useBackup } = await import('@/store/backupStore');
    expect(await useBackup.getState().checkForBackup()).toEqual({ found: false });
  });

  it('Drive starts to answer and then stops half-way: the same words', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, headers: new Headers(), text: () => new Promise(() => undefined), json: () => new Promise(() => undefined) }));
    await expectNoInternetWords(await tapRestore());
  });

  it.each([['signInSilently'], ['getTokens']] as const)('Google never answers %s: the same words, never "sign in again", and nothing is sent', async (step) => {
    google.silent = step;
    let calls = 0;
    vi.stubGlobal('fetch', async () => {
      calls += 1;
      return folder();
    });
    await expectNoInternetWords(await tapRestore());
    expect(calls).toBe(0);
  });
});
