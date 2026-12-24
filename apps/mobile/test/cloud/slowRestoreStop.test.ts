/**
 * R-1132 (saved-data-safe 2.2): bringing a backup back is a slow job too. One that began before an erase writes
 * nothing after it: not in the database, not in the settings and no file. Without an erase all of it arrives.
 * On a REAL database; Google Drive and the phone's files are stand-ins in memory. Made-up data.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { SettingsBlob } from '@/backup/backupFormat';
import type { OnboardingInput } from '@/onboarding/form';
import { fakePicture, MemIo } from '../backup/memIo';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 60_000 });

const h = vi.hoisted(() => ({
  io: null as unknown as MemIo,
  store: new Map<string, string>(),
  docs: new Map<string, string>(),
  drive: null as Uint8Array | null,
  uploads: 0,
  /** Called right after a backup file is made. */
  onSaved: null as null | (() => Promise<void>),
  /** Called before each write / read of a text file: a test holds the write (or the read) there. */
  onWrite: null as null | (() => Promise<void>),
  onRead: null as null | (() => Promise<void>),
  onDownload: null as null | (() => Promise<void>),
}));

vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '1.0.0', extra: {} } } }));
vi.mock('@react-native-google-signin/google-signin', () => ({ GoogleSignin: {}, isErrorWithCode: () => false, statusCodes: {} }));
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
vi.mock('@/cloud/drive', () => ({
  DriveError: class extends Error {},
  isDriveConfigured: () => true,
  getCurrentDriveUser: async () => 'member@example.com',
  signInToDrive: async () => 'member@example.com',
  signOutDrive: async () => undefined,
  refuseEmptyOverwrite: () => null,
  newestDriveBackup: async () => null,
  uploadBackupFile: async (uri: string) => {
    h.uploads += 1;
    h.drive = h.io.files.get(uri)!.slice();
    return new Date().toISOString();
  },
  downloadNewestBackup: async (dir: string) => {
    if (!h.drive) return null;
    const uri = `${dir}drive-1.zip`;
    h.io.files.set(uri, h.drive.slice());
    await h.onDownload?.();
    return { uri, name: 'drive-1.zip', old: false };
  },
}));
// AsyncStorage and the legacy file system share one stub module (vitest.config.ts): both shapes here, last.
vi.mock('@react-native-async-storage/async-storage', () => ({
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  getInfoAsync: async (uri: string) => ({ exists: h.docs.has(uri), size: h.docs.get(uri)?.length ?? 0 }),
  writeAsStringAsync: async (uri: string, text: string) => {
    await h.onWrite?.();
    h.docs.set(uri, text);
  },
  readAsStringAsync: async (uri: string) => {
    const t = h.docs.get(uri);
    if (t === undefined) throw new Error('no such file');
    await h.onRead?.();
    return t;
  },
  deleteAsync: async (uri: string) => void h.docs.delete(uri),
  readDirectoryAsync: async (dir: string) => [...h.docs.keys()].filter((k) => k.startsWith(dir)).map((k) => k.slice(dir.length)),
  default: {
    getItem: async (k: string) => h.store.get(k) ?? null,
    setItem: async (k: string, v: string) => void h.store.set(k, v),
    removeItem: async (k: string) => void h.store.delete(k),
    getAllKeys: async () => [...h.store.keys()],
    multiRemove: async (keys: string[]) => keys.forEach((k) => h.store.delete(k)),
  },
}));

const MEMBER: OnboardingInput = {
  name: 'Drive Owner',
  phoneE164: null,
  goal: 'muscle',
  experience: 'intermediate',
  age: 29,
  heightCm: 172,
  gymName: '',
  bodyWeightKg: null,
  targets: { calorieTarget: 2500, proteinTargetG: 140, carbsTargetG: 300, fatTargetG: 70 },
};
const SAFETY = 'file:///docs/forgeai-before-restore.json';
const DAY = 86_400_000;
/** 90 days before this run, so no date here grows old. */
const T = Math.floor(Date.now() / DAY) * DAY - 90 * DAY + 1.5 * 3600_000;
const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

let db: RealDb;

/** Around the real module of THIS start of the app: a vi.mock factory runs one time, so it would keep the first test's database. */
function wrapSave(): void {
  vi.doMock('@/backup/backupSave', async (orig) => {
    const real = (await orig()) as typeof import('@/backup/backupSave');
    return {
      ...real,
      saveBackupZip: async (...a: Parameters<typeof real.saveBackupZip>) => {
        const r = await real.saveBackupZip(...a);
        await h.onSaved?.();
        return r;
      },
    };
  });
}

async function phone(name: string | null): Promise<void> {
  h.store.clear();
  h.docs.clear();
  h.io = new MemIo();
  wrapSave();
  db = await bootRealApp();
  if (name) await (await import('@/onboarding/db/dataActions')).completeOnboarding({ ...MEMBER, name });
}
const workout = (id: string): void => {
  db.raw.run(`INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, source) VALUES ('${id}', '${dayOf(T)}', ${T}, ${T + 3600_000}, 'push', 'manual')`);
};
/** With a set, so the restore works its record out again (a queued job of its own). */
const withSet = (id: string): void => {
  workout(id);
  db.raw.run(`INSERT INTO set_entries (id, session_id, exercise_id, set_number, weight_kg, reps, is_warmup) SELECT 's-${id}', '${id}', id, 1, 90, 5, 0 FROM exercises WHERE name = 'Barbell Bench Press'`);
};
const count = (table: string): number => db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)[0].n;
const names = (): string[] => db.all<{ name: string }>('SELECT name FROM user_profile').map((r) => r.name);
const erase = async (): Promise<unknown> => (await import('@/onboarding/db/dataActions')).eraseAllData();
const store = async () => (await import('@/store/backupStore')).useBackup;

/** A gate: the job stops at it (`reached`) until `open()`. */
function gate(): { hold: () => Promise<void>; open: () => void; reached: Promise<void> } {
  let open = (): void => undefined;
  let here = (): void => undefined;
  const opened = new Promise<void>((r) => { open = r; });
  const reached = new Promise<void>((r) => { here = r; });
  return { hold: () => { here(); return opened; }, open, reached };
}
const ended = (p: Promise<unknown>): Promise<'done' | 'stopped'> => p.then(() => 'done' as const, () => 'stopped' as const);

/** Phone A's backup is in Drive (one workout, one progress photo); phone B has a workout of its own and has found it. */
async function found(): Promise<void> {
  await phone('Drive Owner');
  workout('w-a');
  db.raw.run(`INSERT INTO progress_photos (id, date_iso, uri, created_at) VALUES ('pp-1', '${dayOf(T + DAY)}', 'file:///docs/progress-photos/pp-1.jpg', ${T})`);
  h.io.put('file:///docs/progress-photos/pp-1.jpg', fakePicture(7, 5000));
  await (await store()).getState().backupNow();
  await phone('Before Restore');
  workout('w-b');
  expect(await (await store()).getState().checkForBackup()).toEqual({ found: true });
}
const ids = (): string[] => db.all<{ id: string }>('SELECT id FROM workout_sessions').map((r) => r.id);
const photos = (): string[] => [...h.io.files.keys()].filter((k) => k.startsWith('file:///docs/'));

beforeEach(() => {
  h.onWrite = null;
  h.onRead = null;
  h.onDownload = null;
  h.drive = null;
  h.uploads = 0;
  h.onSaved = null;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('"Restore from Drive" and an erase', () => {
  it('no erase: everything arrives, and Undo puts the phone back', async () => {
    await found();
    const b = await store();
    expect(await b.getState().restoreFound()).toBe(true);
    expect([ids(), names(), count('progress_photos'), photos().length]).toEqual([['w-a'], ['Drive Owner'], 1, 1]);
    expect([b.getState().canUndoRestore, h.docs.has(SAFETY)]).toEqual([true, true]);
    expect(await b.getState().undoRestore()).toBe(true);
    expect([ids(), names(), count('progress_photos'), photos().length]).toEqual([['w-b'], ['Before Restore'], 0, 0]);
  });

  // The 1st write is the safety copy, the 2nd adds what the backup brought beside the database.
  for (const nth of [1, 2]) {
    it(`erased while the safety copy is written (write ${nth}): the phone stays empty and no copy is left`, async () => {
      await found();
      const b = await store();
      const g = gate();
      let n = 0;
      h.onWrite = async () => {
        if (++n === nth) await g.hold();
      };
      const running = ended(b.getState().restoreFound());
      await g.reached;
      await erase();
      g.open();
      expect(await running).toBe('stopped');
      expect([count('workout_sessions'), count('user_profile'), count('progress_photos'), count('exercises')]).toEqual([0, 0, 0, 0]);
      expect([h.docs.has(SAFETY), b.getState().canUndoRestore, b.getState().busy]).toEqual([false, false, false]);
    });
  }

  it('erased after a restore: there is nothing to undo', async () => {
    await found();
    const b = await store();
    await b.getState().restoreFound();
    await erase();
    expect([h.docs.has(SAFETY), b.getState().canUndoRestore]).toEqual([false, false]);
    expect(await b.getState().undoRestore()).toBe(false);
    expect(count('workout_sessions')).toBe(0);
  });

  it('the sample data loaded after a restore: there is nothing to undo', async () => {
    await found();
    const b = await store();
    await b.getState().restoreFound();
    await (await import('@/onboarding/db/dataActions')).loadDemoData();
    expect(h.docs.has(SAFETY)).toBe(false);
    expect(await b.getState().undoRestore()).toBe(false);
  });

  it('erased while Undo reads its copy: nothing comes back', async () => {
    await found();
    const b = await store();
    await b.getState().restoreFound();
    const g = gate();
    h.onRead = g.hold;
    const running = ended(b.getState().undoRestore());
    await g.reached;
    await erase();
    g.open();
    expect(await running).toBe('stopped');
    expect([count('workout_sessions'), count('user_profile')]).toEqual([0, 0]);
  });

  it('erased while the backup downloads: it is not offered, and its file does not stay', async () => {
    await found();
    const b = await store();
    const g = gate();
    h.onDownload = g.hold;
    const running = b.getState().checkForBackup();
    await g.reached;
    await erase();
    g.open();
    expect(await running).toEqual({ found: false });
    expect([b.getState().found, h.io.files.has('file:///cache/drive-1.zip')]).toEqual([null, false]);
  });

  it('erased with a found backup not yet used: its file goes too', async () => {
    await found();
    expect(h.io.files.has('file:///cache/drive-1.zip')).toBe(true);
    await erase();
    expect(h.io.files.has('file:///cache/drive-1.zip')).toBe(false);
  });
});

describe('"Back up now" and an erase', () => {
  const upload = (): string[] => [...h.io.files.keys()].filter((k) => k.includes('drive-upload/'));

  for (const erased of [false, true]) {
    it(erased ? 'erased while the file is made: it does not go up, and it does not stay' : 'no erase: the file goes up one time, and does not stay', async () => {
      await phone('Drive Owner');
      workout('w-a');
      const g = gate();
      h.onSaved = g.hold;
      const running = ended((await store()).getState().backupNow());
      await g.reached;
      if (erased) await erase();
      g.open();
      expect(await running).toBe(erased ? 'stopped' : 'done');
      expect([h.uploads, h.drive !== null, upload()]).toEqual(erased ? [0, false, []] : [1, true, []]);
      expect((await store()).getState().busy).toBe(false);
    });
  }
});

describe('a backup file put on the phone and an erase', () => {
  /** The backup file opened on a phone (`name` null = the welcome screen), with settings that only count. */
  async function opened(name: string | null) {
    await phone('Drive Owner');
    withSet('w-a');
    db.raw.run(`INSERT INTO progress_photos (id, date_iso, uri, created_at) VALUES ('pp-1', '${dayOf(T + DAY)}', 'file:///docs/progress-photos/pp-1.jpg', ${T})`);
    h.io.put('file:///docs/progress-photos/pp-1.jpg', fakePicture(7, 5000));
    await (await store()).getState().backupNow();
    await phone(name);
    if (name) workout('w-b');
    h.io.put('file:///cache/in.zip', h.drive!);
    const { openBackup } = await import('@/backup/backupOpen');
    const o = await openBackup(h.io, 'file:///cache/in.zip');
    if (!o.ok) throw new Error(o.why);
    const applied: SettingsBlob[] = [];
    const settings = {
      read: async (): Promise<SettingsBlob> => ({}),
      apply: async (blob: SettingsBlob) => {
        applied.push(blob);
        return { healthConnectWasOn: false };
      },
    };
    const r = await import('@/backup/backupRestore');
    return { ...r, backup: o.backup, settings, applied };
  }

  it('no erase, from the welcome screen: the profile, the workouts and the settings arrive', async () => {
    const o = await opened(null);
    expect((await o.restoreBackup(h.io, o.backup, 'replace', { settings: o.settings })).kind).toBe('restored');
    expect([names(), ids(), o.applied.length]).toEqual([['Drive Owner'], ['w-a'], 1]);
  });

  it('erased before the profile is made: no profile is left', async () => {
    const o = await opened(null);
    const running = ended(o.restoreBackup(h.io, o.backup, 'replace', { settings: o.settings }));
    await erase();
    expect(await running).toBe('stopped');
    expect([count('user_profile'), count('exercises'), count('workout_sessions'), o.applied.length, photos().length]).toEqual([0, 0, 0, 0, 0]);
  });

  it('erased after the database step: the settings are not changed', async () => {
    const o = await opened('Before Restore');
    let erasing: Promise<unknown> = Promise.resolve();
    const { eraseAllData } = await import('@/onboarding/db/dataActions');
    const running = ended(
      o.restoreBackup(h.io, o.backup, 'replace', {
        settings: o.settings,
        onProgress: (p) => {
          if (p.step === 'records') erasing = eraseAllData();
        },
      }),
    );
    expect(await running).toBe('stopped');
    await erasing;
    expect([count('workout_sessions'), count('user_profile'), o.applied.length]).toEqual([0, 0, 0]);
  });

  for (const erased of [false, true]) {
    it(`Undo of that restore, ${erased ? 'erased while it runs: nothing is left and no setting changes' : 'no erase: the phone is as before'}`, async () => {
      const o = await opened('Before Restore');
      const r = await o.restoreBackup(h.io, o.backup, 'replace', { settings: o.settings });
      if (r.kind !== 'restored') throw new Error(r.kind);
      o.applied.length = 0;
      const { eraseAllData } = await import('@/onboarding/db/dataActions');
      const running = ended(o.undoRestore(h.io, r.undo, o.settings));
      if (erased) await eraseAllData();
      expect(await running).toBe(erased ? 'stopped' : 'done');
      expect([ids(), names(), o.applied.length]).toEqual(erased ? [[], [], 0] : [['w-b'], ['Before Restore'], 1]);
    });
  }

  for (const erased of [false, true]) {
    it(`the real settings, ${erased ? 'erased before their turn: nothing is written' : 'no erase: all are put back'}`, async () => {
      await phone('Drive Owner');
      const { deviceSettingsIo } = await import('@/backup/backupSettings');
      const { eraseMark } = await import('@/db/eraseMark');
      const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
      useTrackerPrefs.getState().setWeightJump('large');
      const blob = await deviceSettingsIo.read();
      const mark = eraseMark();
      useTrackerPrefs.getState().setWeightJump('small');
      if (erased) await erase();
      const before = useTrackerPrefs.getState().weightJump;
      await deviceSettingsIo.apply({ ...blob, meta: { restTimerDefaultSec: 150 } }, { fromBackup: true, mark });
      expect(useTrackerPrefs.getState().weightJump).toBe(erased ? before : 'large');
      expect(db.all('SELECT value FROM meta WHERE key = ?', ['restTimerDefaultSec'])).toEqual(erased ? [] : [{ value: '150' }]);
    });
  }
});
