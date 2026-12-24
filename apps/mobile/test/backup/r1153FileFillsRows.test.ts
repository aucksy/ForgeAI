/**
 * R-1153 (F327): after a reinstall the phone had the photo rows but not the photos, and the member's own backup file did
 * not bring them back: a row counted as "here". Now a photo whose picture is not on the phone comes in, a failed restore
 * keeps every picture that was here, and an undo keeps what the file filled.
 *
 * Real SQLite (test/helpers/realDb.ts); the phone's files are in memory (memIo.ts), also behind the older file API.
 * The case names are the scenario names of openspec/changes/file-fills-photos. Made-up data.
 */
import fs from 'node:fs';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { OpenedBackup } from '@/backup/backupOpen';
import type { RestoreMode, RestoreProgress, RestoreResult } from '@/backup/backupRestore';
import type { SettingsIo } from '@/backup/backupSettings';
import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp, type RealDb } from '../helpers/realDb';
import { fakePicture, MemIo } from './memIo';

vi.setConfig({ testTimeout: 30_000 });

const h = vi.hoisted(() => ({ io: null as unknown as MemIo, shrunk: 0, onShrink: null as (() => Promise<void> | void) | null }));
// The phone's native packages share one stub module (vitest.config.ts): one mock with all their shapes.
vi.mock('expo-file-system/legacy', async () => {
  const image = (from: string) => ({
    width: 100,
    height: 100,
    saveAsync: async () => {
      const uri = `file:///cache/shrunk-${++h.shrunk}.jpg`;
      h.io.put(uri, h.io.files.get(from)!.slice(0, 300));
      const wait = h.onShrink;
      h.onShrink = null; // this one only
      await wait?.();
      return { uri };
    },
  });
  return Object.assign((await import('./memIo')).legacyFiles(() => h.io), {
    Platform: { OS: 'android', select: (o: { android?: unknown; default?: unknown }) => o.android ?? o.default },
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    NativeModules: {},
    ImageManipulator: { manipulate: (from: string) => ({ renderAsync: async () => image(from) }) },
    default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
  });
});
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '0.57.0', extra: {} } } }));
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));
vi.mock('@react-native-google-signin/google-signin', () => ({ GoogleSignin: {}, isErrorWithCode: () => false, statusCodes: {} }));
// The whole start of the app loads the coach chat and the dashboard; both pull in phone-only code.
vi.mock('@/store/chatStore', () => ({ useChat: { getState: () => ({ load: async () => undefined }) } }));
vi.mock('@/store/dashboardStore', () => ({ useDashboard: { getState: () => ({ refresh: async () => undefined }) } }));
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

const MEMBER: OnboardingInput = {
  name: 'Test Member',
  phoneE164: null,
  goal: 'muscle',
  experience: 'beginner',
  age: 30,
  heightCm: 175,
  gymName: '',
  bodyWeightKg: null,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};
const D = 'file:///docs/';
const T = Date.UTC(2026, 8, 1, 1, 30);
const PICS: Record<string, Uint8Array> = {
  wp1: fakePicture(1, 3000),
  wp2: fakePicture(2, 3100),
  wp3: fakePicture(3, 3200),
  pp1: fakePicture(4, 3300),
  ex: fakePicture(5, 3400),
  me: fakePicture(6, 3500),
  other: fakePicture(7, 2000),
  otherMe: fakePicture(8, 2100),
};
const small = (k: string): Uint8Array => PICS[k].slice(0, 300);
/** Where each photo is before the reinstall. */
const AT: Record<string, string> = {
  wp1: 'workout-photos/wp1.jpg',
  wp2: 'workout-photos/wp2.jpg',
  wp3: 'workout-photos/wp3.jpg',
  pp1: 'progress-photos/pp1.jpg',
  ex: 'exercise-media/ex.jpg',
  me: 'profile-photo/me.jpg',
};
const ALL = Object.keys(AT);

let db: RealDb;

const run = (sql: string, p: (string | number | null)[] = []): void => void db.raw.run(sql, p);

async function phone(member = true): Promise<void> {
  h.io = new MemIo();
  db = await bootRealApp();
  if (member) await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
}

function workout(id: string, start: number): void {
  const bench = db.all<{ id: string }>("SELECT id FROM exercises WHERE name = 'Barbell Bench Press'")[0].id;
  run("INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, source, title) VALUES (?, ?, ?, ?, 'push', 'manual', 'Push')", [
    id,
    new Date(start).toISOString().slice(0, 10),
    start,
    start + 3600_000,
  ]);
  run('INSERT INTO set_entries (id, session_id, exercise_id, set_number, weight_kg, reps, is_warmup) VALUES (?, ?, ?, 1, 90, 5, 0)', [`s-${id}`, id, bench]);
}

const workoutPhoto = (id: string, session: string, n: number): void =>
  run('INSERT INTO workout_photos (id, session_id, uri, position, created_at) VALUES (?, ?, ?, ?, ?)', [id, session, `${D}${AT[id]}`, n, T]);

/** One workout with 3 photos, a progress photo, an own exercise with a picture, a profile photo; all in full size. */
async function fullPhone(): Promise<void> {
  await phone();
  workout('w1', T);
  ['wp1', 'wp2', 'wp3'].forEach((id, i) => workoutPhoto(id, 'w1', i));
  run('INSERT INTO progress_photos (id, date_iso, uri, created_at) VALUES (?, ?, ?, ?)', ['pp1', '2026-09-01', `${D}${AT.pp1}`, T]);
  run(`INSERT INTO exercises (id, name, aliases, muscle_group, secondary_muscles, equipment, is_compound, increment_kg, media_uri, media_type)
       VALUES ('own', 'Cable Y Raise', '[]', 'shoulders', '[]', 'cable', 0, 1.25, ?, 'image')`, [`${D}${AT.ex}`]);
  run('UPDATE user_profile SET photo_uri = ?', [`${D}${AT.me}`]);
  for (const k of ALL) h.io.put(`${D}${AT[k]}`, PICS[k]);
}

async function save(): Promise<Uint8Array> {
  const { saveBackupZip } = await import('@/backup/backupSave');
  const r = await saveBackupZip(h.io, { app: 'MettleUp', appVersion: '0.57.0', units: 'metric', settings: {} });
  if (r.kind !== 'saved') throw new Error(r.kind);
  return h.io.files.get(r.uri)!;
}

/** The member's file, then a reinstall: the rows are back, no picture is. */
async function rowsOnly(): Promise<Uint8Array> {
  await fullPhone();
  const zip = await save();
  h.io.files.clear();
  return zip;
}

const settings = { read: async () => ({}), apply: async () => ({ healthConnectWasOn: false }) } as unknown as SettingsIo;
type Restored = Extract<RestoreResult, { kind: 'restored' }>;

async function start(zip: Uint8Array, mode: RestoreMode, o: { change?: (b: OpenedBackup) => void; onProgress?: (p: RestoreProgress) => void } = {}): Promise<RestoreResult> {
  h.io.put('file:///cache/picked.zip', zip);
  const { openBackup } = await import('@/backup/backupOpen');
  const { restoreBackup } = await import('@/backup/backupRestore');
  const opened = await openBackup(h.io, 'file:///cache/picked.zip');
  if (!opened.ok) throw new Error(opened.why);
  o.change?.(opened.backup);
  return restoreBackup(h.io, opened.backup, mode, { settings, onProgress: o.onProgress });
}

async function restore(zip: Uint8Array, mode: RestoreMode, o: Parameters<typeof start>[2] = {}): Promise<Restored> {
  const r = await start(zip, mode, o);
  if (r.kind !== 'restored') throw new Error(r.kind);
  return r;
}

async function undo(r: Restored): Promise<void> {
  await (await import('@/backup/backupRestore')).undoRestore(h.io, r.undo, settings);
}

async function errorOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
  return 'no error';
}

/** The address each photo row names. */
function uris(): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const r of db.all<{ id: string; uri: string }>('SELECT id, uri FROM workout_photos UNION ALL SELECT id, uri FROM progress_photos')) out[r.id] = r.uri;
  out.ex = db.all<{ u: string | null }>("SELECT media_uri AS u FROM exercises WHERE id = 'own'")[0]?.u ?? null;
  out.me = db.all<{ u: string | null }>('SELECT photo_uri AS u FROM user_profile')[0]?.u ?? null;
  return out;
}

const pictureAt = (uri: string | null): string => {
  const b = uri ? h.io.files.get(uri) : undefined;
  if (!b) return 'none';
  const is = (x: Uint8Array): boolean => Buffer.compare(Buffer.from(b), Buffer.from(x)) === 0;
  for (const k of Object.keys(PICS)) {
    if (is(PICS[k])) return k;
    if (is(small(k))) return `small ${k}`;
  }
  return 'unknown';
};

/** What the member sees in each place. */
const shows = (): Record<string, string> => Object.fromEntries(Object.entries(uris()).map(([k, u]) => [k, pictureAt(u)]));
const FULL = Object.fromEntries(ALL.map((k) => [k, k]));

const pictureFiles = (): string[] => [...h.io.files.keys()].filter((k) => /\/(workout-photos|progress-photos|exercise-media|profile-photo)\//.test(k)).sort();
const namedFiles = (): string[] => Object.values(uris()).filter((u): u is string => u != null).sort();
const meta = (key: string): string | null => db.all<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])[0]?.value ?? null;

/** The app is closed and opened again on the same phone. */
async function restart(sweep = true): Promise<void> {
  await bootRealApp({ db, startup: false });
  await (await import('@/db')).initDb();
  if (sweep) await (await import('@/backup/restoreLeftovers')).sweepAtStart();
}

type Transaction = RealDb['withExclusiveTransactionAsync'];
/** The next exclusive transaction runs through `f`; the ones after it are the real one. */
function nextTransaction(f: (real: Transaction, task: Parameters<Transaction>[0]) => Promise<void>): void {
  const real: Transaction = db.withExclusiveTransactionAsync.bind(db);
  db.withExclusiveTransactionAsync = (task) => {
    db.withExclusiveTransactionAsync = real;
    return f(real, task);
  };
}
const atData = (f: () => void) => (p: RestoreProgress): void => {
  if (p.step === 'data') f();
};

// One fixed day: the dates below never grow old against the real clock.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-24T06:30:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  h.io = new MemIo();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('what to do with each photo of the file (design D2)', () => {
  const look = { hasRow: true, before: 'file:///docs/x.jpg' as string | null, gone: false, hereBytes: 300 as number | null, fileBytes: 300, sameMember: true };
  const own: [string, 'progress' | 'workout' | 'exercise' | 'profile', RestoreMode, Partial<typeof look>, 'bring' | 'skip'][] = [
    ['no row', 'progress', 'add', { hasRow: false, before: null, hereBytes: null }, 'bring'],
    ['the picture is gone', 'workout', 'add', { gone: true, hereBytes: null }, 'bring'],
    ['a smaller picture is here', 'progress', 'replace', { hereBytes: 299 }, 'bring'],
    ['the same size is here', 'progress', 'replace', {}, 'skip'],
    ['it cannot be read', 'workout', 'add', { hereBytes: null }, 'skip'],
    ['Replace: a picture is here', 'exercise', 'replace', {}, 'bring'],
    ['Replace: a picture is here', 'profile', 'replace', {}, 'bring'],
    ['Add: no address', 'exercise', 'add', { before: null }, 'bring'],
    ['Add: no address, a file of another person', 'profile', 'add', { before: null, sameMember: false }, 'skip'],
    ['Add: no address, a file of this member', 'profile', 'add', { before: null }, 'bring'],
    ['Add: no address, a file of another person', 'exercise', 'add', { before: null, sameMember: false }, 'bring'],
    ['Replace: an empty phone', 'profile', 'replace', { before: null, sameMember: false }, 'bring'],
    ['Add: the picture is gone', 'exercise', 'add', { gone: true, sameMember: false }, 'bring'],
    ['Add: gone, a file of this member', 'profile', 'add', { gone: true }, 'bring'],
    ['Add: gone, a file of another person', 'profile', 'add', { gone: true, sameMember: false }, 'skip'],
    ['Add: a smaller picture is here', 'exercise', 'add', { hereBytes: 1 }, 'skip'],
    ['Add: it cannot be read', 'profile', 'add', { hereBytes: null }, 'skip'],
  ];
  for (const [what, kind, mode, l, step] of own) {
    it(`${kind}, ${what}: ${step}`, async () => {
      const { photoStep } = await import('@/backup/backupRestore');
      expect(photoStep(kind, mode, { ...look, ...l })).toBe(step);
    });
  }
});

describe("The member's own file fills missing photos", () => {
  it('File after a Google restore; Profile photo whose small copy came back', async () => {
    const zip = await rowsOnly();
    h.io.put(`${D}${AT.me}`, small('me'));
    const r = await restore(zip, 'add');
    expect(shows()).toEqual({ ...FULL, me: 'small me' });
    expect(r.photos).toBe(5);
    expect(h.io.goneCalls).toBe(1);
    expect(db.count('workout_photos')).toBe(3);
    expect(db.count('progress_photos')).toBe(1);
    // Never the name of before: a write that breaks off could not hurt a picture.
    expect(uris().wp1).toMatch(/\/workout-photos\/wp1-[0-9a-f]{8}\.jpg$/);
    expect(uris().pp1).toMatch(/\/progress-photos\/pp1-[0-9a-f]{8}\.jpg$/);
    const { restoredText } = await import('@/backup/backupText');
    const o = r.outcome;
    expect(restoredText({ mode: 'add', ...o, photos: r.photos, photosFailed: r.photosFailed })).toBe(
      'Restored 0 workouts, 0 routines, 0 measurements and 5 photos. 1 workout was already here, so it was left out.',
    );
    expect(meta('restore_new_files')).toBeNull();
    // "Replace" brings the full profile photo.
    await restore(zip, 'replace');
    expect(shows()).toEqual(FULL);
  });

  it('Profile photo that is gone', async () => {
    const zip = await rowsOnly();
    await restore(zip, 'add');
    expect(shows()).toEqual(FULL);
  });

  it('File of another person', async () => {
    const zip = await rowsOnly();
    await phone();
    run('UPDATE user_profile SET photo_uri = ?', [`${D}profile-photo/mine.jpg`]);
    const r = await restore(zip, 'add');
    expect(r.photos).toBe(5);
    expect(uris().me).toBe(`${D}profile-photo/mine.jpg`);
    expect(pictureFiles().filter((f) => f.includes('/profile-photo/'))).toEqual([]);
  });

  it('Only a small copy is here', async () => {
    const zip = await rowsOnly();
    for (const k of ALL) h.io.put(`${D}${AT[k]}`, small(k));
    const r = await restore(zip, 'add');
    expect(shows()).toEqual({ ...FULL, ex: 'small ex', me: 'small me' });
    expect(r.photos).toBe(4);
    // The small ones are removed, and nothing else stays.
    expect(pictureFiles()).toEqual(namedFiles());
  });

  it('Picture that is here; still works: undo a restore', async () => {
    await fullPhone();
    const zip = await save();
    h.io.put(`${D}${AT.pp1}`, fakePicture(4, 9000));
    const before = { uris: uris(), files: pictureFiles() };
    const r = await restore(zip, 'add');
    expect(r.photos).toBe(0);
    expect({ uris: uris(), files: pictureFiles() }).toEqual(before);
    await undo(r);
    expect({ uris: uris(), files: pictureFiles() }).toEqual(before);
  });

  it('Picture that cannot be read', async () => {
    await fullPhone();
    const zip = await save();
    for (const k of ALL) {
      h.io.put(`${D}${AT[k]}`, small(k));
      h.io.unreadable.add(`${D}${AT[k]}`);
    }
    const before = { uris: uris(), files: pictureFiles() };
    expect((await restore(zip, 'add')).photos).toBe(0);
    expect({ uris: uris(), files: pictureFiles() }).toEqual(before);
  });

  it('Another picture of an exercise', async () => {
    const zip = await rowsOnly();
    h.io.put(`${D}${AT.ex}`, PICS.other);
    const r = await restore(zip, 'add');
    expect(shows()).toEqual({ ...FULL, ex: 'other' });
    expect(r.photos).toBe(5);
  });

  it('Picture under another address', async () => {
    await fullPhone();
    const zip = await save();
    for (const [t, c] of [['workout_photos', 'uri'], ['progress_photos', 'uri'], ['exercises', 'media_uri'], ['user_profile', 'photo_uri']]) {
      run(`UPDATE ${t} SET ${c} = replace(${c}, 'file:///docs/', 'file:///old/Documents/')`);
    }
    const files = pictureFiles();
    expect((await restore(zip, 'add')).photos).toBe(0);
    expect(shows()).toEqual(FULL);
    expect(pictureFiles()).toEqual(files);
  });

  it('The same photo two times in the file', async () => {
    const zip = await rowsOnly();
    const r = await restore(zip, 'add', {
      change: (b) => {
        const of = (kind: string, id?: string) => b.file.photos.find((p) => p.kind === kind && (!id || p.id === id))!;
        // The second entry of each names another picture: the first counts.
        for (const p of [of('progress'), of('workout', 'wp1'), of('exercise'), of('profile')]) b.file.photos.push({ ...p, file: of('workout', 'wp2').file });
      },
    });
    expect(shows()).toEqual(FULL);
    expect(r.photos).toBe(6);
    expect(pictureFiles()).toEqual(namedFiles());
  });

  it('Workout that is here from another import', async () => {
    const zip = await rowsOnly();
    await phone();
    workout('from-hevy', T);
    const r = await restore(zip, 'add');
    expect(r.outcome.photosOtherWorkout).toBe(3);
    expect(db.count('workout_photos')).toBe(0);
    expect(pictureFiles()).toEqual(namedFiles());
    const { restoredText } = await import('@/backup/backupText');
    const text = (photosOtherWorkout: number, photosFailed = 0): string =>
      restoredText({ mode: 'add', workouts: 0, routines: 0, measurements: 0, photos: r.photos, photosFailed, alreadyHere: 1, photosOtherWorkout });
    const head = 'Restored 0 workouts, 0 routines, 0 measurements and 2 photos. 1 workout was already here, so it was left out.';
    expect(text(3, 2)).toBe(`${head} 3 photos were not added, because their workout is already here from another import. 2 photos couldn’t be put back.`);
    expect(text(1)).toBe(`${head} 1 photo was not added, because its workout is already here from another import.`);
    expect(text(0)).toBe(head);
  });

  it('the photos of a workout that is here from another import need no room, and are not unpacked', async () => {
    const zip = await rowsOnly();
    await phone();
    workout('from-hevy', T);
    h.io.free = 30 * 1024 * 1024 + PICS.pp1.length + PICS.ex.length;
    const written: string[] = [];
    const openWrite = h.io.openWrite.bind(h.io);
    h.io.openWrite = (uri) => {
      written.push(uri);
      return openWrite(uri);
    };
    const r = await restore(zip, 'add');
    expect(r.outcome.photosOtherWorkout).toBe(3);
    expect(written.filter((u) => u.includes('/workout-photos/'))).toEqual([]);
  });

  it('File of another person, and the member has no profile photo', async () => {
    const zip = await rowsOnly();
    await phone();
    const r = await restore(zip, 'add');
    expect(uris().me).toBeNull();
    expect(r.photos).toBe(5);
  });

  it('a photo whose workout is not in the file stays out without a word', async () => {
    const zip = await rowsOnly();
    await phone();
    const r = await restore(zip, 'add', { change: (b) => void (b.file.items = b.file.items.filter((i) => i[0] !== 'w')) });
    expect(r.outcome.photosOtherWorkout).toBe(0);
    expect(db.count('workout_photos')).toBe(0);
    expect(pictureFiles()).toEqual(namedFiles());
  });

  it('Number of photos in the result', async () => {
    const zip = await rowsOnly();
    run("DELETE FROM workout_photos WHERE id = 'wp2'");
    run('DELETE FROM progress_photos');
    h.io.put(`${D}${AT.wp3}`, PICS.wp3);
    const r = await restore(zip, 'add');
    expect(shows()).toEqual(FULL);
    expect(r.photos).toBe(5);
  });

  it('No room for the photos', async () => {
    const zip = await rowsOnly();
    const before = uris();
    h.io.free = 1000;
    const r = await start(zip, 'add');
    expect(r.kind).toBe('no-space');
    if (r.kind === 'no-space') expect(r.needBytes).toBe(30 * 1024 * 1024 + ALL.reduce((s, k) => s + PICS[k].length, 0));
    expect(uris()).toEqual(before);
    expect(pictureFiles()).toEqual([]);
  });

  it('still works: restore on an empty phone', async () => {
    const zip = await rowsOnly();
    await phone(false);
    const r = await restore(zip, 'replace');
    expect(shows()).toEqual(FULL);
    expect([r.photos, r.outcome.workouts, db.count('user_profile')]).toEqual([6, 1, 1]);
  });

  it('still works: Download my data', async () => {
    const zip = await rowsOnly();
    await restore(zip, 'add');
    const again = await save();
    await phone(false);
    expect((await restore(again, 'replace')).photos).toBe(6);
    expect(shows()).toEqual(FULL);
  });
});

describe('Small copies after a restore', () => {
  const copy = (): string => pictureAt(`${D}profile-backup/profile.jpg`);
  const renew = async (): Promise<void> => (await import('@/backup/renewPhotoCopies')).renewPhotoCopies();

  it('the small copy of the profile photo follows a changed and a removed photo', async () => {
    await fullPhone();
    h.io.put(`${D}profile-backup/profile.jpg`, small('otherMe'));
    await renew();
    expect(copy()).toBe('small me');
    run('UPDATE user_profile SET photo_uri = NULL');
    await renew();
    expect(copy()).toBe('none');
  });

  it('a profile photo that cannot be read leaves its small copy as it is', async () => {
    await fullPhone();
    h.io.put(`${D}profile-backup/profile.jpg`, small('otherMe'));
    h.io.unreadable.add(`${D}${AT.me}`);
    await renew();
    expect(copy()).toBe('small otherMe');
  });

  it('the small copies of progress photos follow, when the member keeps them', async () => {
    await fullPhone();
    run("INSERT INTO meta (key, value) VALUES ('photo_backup_on', '1')");
    h.io.put(`${D}photo-backup/gone-row.jpg`, small('other')); // the folder is there
    await renew();
    expect(h.io.list(`${D}photo-backup/`)).toEqual(['pp1.jpg']);
    expect(pictureAt(`${D}photo-backup/pp1.jpg`)).toBe('small pp1');
  });

  it('two jobs at once: the small copy shows the photo of the row, not the one before', async () => {
    await fullPhone();
    h.io.put(`${D}profile-photo/new.jpg`, PICS.otherMe);
    let go = (): void => undefined;
    const slow = new Promise<void>((started) => {
      h.onShrink = () => {
        started();
        return new Promise<void>((r) => (go = r));
      };
    });
    const first = renew();
    await slow;
    run('UPDATE user_profile SET photo_uri = ?', [`${D}profile-photo/new.jpg`]);
    const second = renew();
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
    go();
    await Promise.all([first, second]);
    expect(copy()).toBe('small otherMe');
  });

  it('a photo that is removed, or an erase, while the small copy is made: no copy stays', async () => {
    for (const how of ['removed', 'erased'] as const) {
      await fullPhone();
      let removed: Promise<void> = Promise.resolve();
      h.onShrink = async () => {
        if (how === 'removed') {
          removed = (await import('@/tracker/services/profilePhoto')).removeProfilePhoto();
          for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
        } else (await import('@/db/eraseMark')).noteErased();
      };
      await renew();
      await removed;
      expect(copy(), how).toBe('none');
    }
  });

  it('both restore pages call it, and the result does not wait', () => {
    for (const f of ['BackupFilePanels.tsx', 'BackupCard.tsx']) {
      const text = fs.readFileSync(path.resolve(__dirname, '../../src/components/settings', f), 'utf8');
      expect(text, f).toContain('void renewPhotoCopies()');
    }
  });
});

describe('A failed restore keeps every picture that was here', () => {
  it('Damaged photo in the file', async () => {
    const zip = await rowsOnly();
    h.io.put(`${D}${AT.pp1}`, small('pp1'));
    const r = await restore(zip, 'add', {
      change: (b) => {
        const e = b.entries.get(b.file.photos.find((p) => p.kind === 'progress')!.file)!;
        e.crc = (e.crc ^ 1) >>> 0;
      },
    });
    expect(shows()).toEqual({ ...FULL, pp1: 'small pp1' });
    expect([r.photos, r.photosFailed]).toEqual([5, 1]);
    expect(pictureFiles()).toEqual(namedFiles());
  });

  it('Database refuses the restore', async () => {
    const zip = await rowsOnly();
    h.io.put(`${D}${AT.pp1}`, small('pp1'));
    const before = { uris: uris(), files: pictureFiles() };
    const refuse = atData(() =>
      nextTransaction((real, task) =>
        real(async (tx) => {
          await task(tx);
          throw new Error('disk is full');
        }),
      ),
    );
    for (const mode of ['add', 'replace'] as const) {
      expect(await errorOf(start(zip, mode, { onProgress: refuse }))).toBe('disk is full');
      expect({ uris: uris(), files: pictureFiles() }).toEqual(before);
      expect(db.count('workout_sessions')).toBe(1);
      expect([meta('restore_new_files'), meta('restore_old_files'), meta('restore_done')]).toEqual([null, null, null]);
    }
    // A new phone is back on its welcome screen.
    await phone(false);
    expect(await errorOf(start(zip, 'replace', { onProgress: refuse }))).toBe('disk is full');
    expect([db.count('user_profile'), pictureFiles()]).toEqual([0, []]);
  });

  const commitThenFail = atData(() =>
    nextTransaction(async (real, task) => {
      await real(task);
      throw new Error('database is locked');
    }),
  );

  it('Error after the data is in', async () => {
    const zip = await rowsOnly();
    run("DELETE FROM workout_photos WHERE id = 'wp2'");
    const r = await restore(zip, 'add', { onProgress: commitThenFail });
    expect(r.photos).toBe(6);
    expect(shows()).toEqual(FULL);
    expect(meta('restore_new_files')).toBeNull();
    // A new phone keeps its profile, workouts and photos too.
    await phone(false);
    const n = await restore(zip, 'replace', { onProgress: commitThenFail });
    expect([n.photos, db.count('user_profile'), db.count('workout_sessions')]).toEqual([6, 1, 1]);
    expect(shows()).toEqual(FULL);
  });

  it('Error after the data is in, while the records are worked out: it is a restore, and the note to do them stays', async () => {
    const zip = await rowsOnly();
    const real = db.getAllAsync;
    const all = db.getAllAsync.bind(db) as (sql: string, ...p: unknown[]) => Promise<unknown[]>;
    let failed = 0;
    db.getAllAsync = (async (sql: string, ...p: unknown[]) => {
      if (sql === 'SELECT DISTINCT exercise_id FROM set_entries') {
        failed++;
        throw new Error('disk I/O error');
      }
      return all(sql, ...p);
    }) as typeof db.getAllAsync;
    const r = await restore(zip, 'replace');
    db.getAllAsync = real;
    expect([failed, r.photos, r.outcome.workouts]).toEqual([1, 6, 1]);
    expect(shows()).toEqual(FULL);
  });

  it('a small picture whose row turned goes at the next start, when the app closed right after the data was in', async () => {
    const zip = await rowsOnly();
    h.io.put(`${D}${AT.wp1}`, small('wp1'));
    const real: Transaction = db.withExclusiveTransactionAsync.bind(db);
    await new Promise<void>((stopped) => {
      void start(zip, 'add', {
        onProgress: atData(() => {
          db.withExclusiveTransactionAsync = async (task) => {
            await real(task);
            stopped();
            return new Promise<void>(() => undefined);
          };
        }),
      });
    });
    db.withExclusiveTransactionAsync = real;
    expect(pictureAt(`${D}${AT.wp1}`)).toBe('small wp1');
    await restart();
    expect(shows()).toEqual(FULL);
    expect(pictureFiles()).toEqual(namedFiles());
    expect([meta('restore_old_files'), meta('restore_new_files')]).toEqual([null, null]);
  });

  it('a new photo that no row names and that could not be removed goes at the next start', async () => {
    const zip = await rowsOnly();
    await phone();
    const remove = h.io.remove.bind(h.io);
    h.io.remove = (uri) => (uri.includes('/exercise-media/') ? undefined : remove(uri));
    // The file has a picture of an exercise that neither the phone nor the file has.
    const r = await restore(zip, 'add', { change: (b) => void (b.file.items = b.file.items.filter((i) => i[0] !== 'x')) });
    expect(r.outcome.unused).toHaveLength(1);
    expect(pictureFiles()).toHaveLength(namedFiles().length + 1);
    h.io.remove = remove;
    await restart();
    expect(pictureFiles()).toEqual(namedFiles());
    expect(meta('restore_new_files')).toBeNull();
  });

  it('Error, and the rows cannot be read', async () => {
    for (const isIn of [true, false]) {
      const zip = await rowsOnly();
      const real = { all: db.getAllAsync, first: db.getFirstAsync };
      const broken = async (): Promise<never> => {
        throw new Error('no reads');
      };
      const blind = atData(() =>
        nextTransaction(async (run1, task) => {
          await run1(async (tx) => {
            await task(tx);
            if (!isIn) throw new Error('no commit');
          }).catch(() => undefined);
          db.getAllAsync = broken;
          db.getFirstAsync = broken;
          throw new Error('database is locked');
        }),
      );
      expect(await errorOf(start(zip, 'add', { onProgress: blind }))).toBe('database is locked');
      db.getAllAsync = real.all;
      db.getFirstAsync = real.first;
      expect(pictureFiles()).toHaveLength(6);
      expect(JSON.parse(meta('restore_new_files') ?? '[]')).toHaveLength(6);
      await restart();
      expect(pictureFiles()).toEqual(isIn ? namedFiles() : []);
      expect(shows()).toEqual(isIn ? FULL : Object.fromEntries(ALL.map((k) => [k, 'none'])));
      expect(meta('restore_new_files')).toBeNull();
    }
  });

  /** The app is closed after the photos were written, before the database step. */
  async function killed(): Promise<{ zip: Uint8Array; before: string[] }> {
    const zip = await rowsOnly();
    h.io.put(`${D}${AT.pp1}`, small('pp1'));
    h.io.put(`${D}workout-photos/not-ours-to-touch.jpg`, PICS.other);
    const before = pictureFiles();
    const real: Transaction = db.withExclusiveTransactionAsync.bind(db);
    await new Promise<void>((stopped) => {
      void start(zip, 'add', {
        onProgress: atData(() => {
          db.withExclusiveTransactionAsync = () => {
            stopped();
            return new Promise<void>(() => undefined);
          };
        }),
      });
    });
    db.withExclusiveTransactionAsync = real;
    expect(pictureFiles()).toHaveLength(before.length + 6);
    return { zip, before };
  }

  it('Restore that was killed: the next start removes the new photos, and no other file', async () => {
    const { before } = await killed();
    await restart();
    expect(pictureFiles()).toEqual(before);
    expect(meta('restore_new_files')).toBeNull();
    // Nothing left behind: the next start looks at no file.
    const calls = h.io.goneCalls;
    await restart();
    expect(h.io.goneCalls).toBe(calls);
  });

  it('Restore that was killed: the next restore removes them too', async () => {
    const { zip } = await killed();
    await restart(false);
    await restore(zip, 'add');
    expect(shows()).toEqual(FULL);
    expect(pictureFiles()).toEqual([...namedFiles(), `${D}workout-photos/not-ours-to-touch.jpg`].sort());
  });

  it('a new photo that cannot be removed stays in the list for the next start', async () => {
    const { before } = await killed();
    const stuck = pictureFiles().find((f) => f.includes('/wp1-'))!;
    const remove = h.io.remove.bind(h.io);
    h.io.remove = (uri) => (uri === stuck ? undefined : remove(uri));
    await restart();
    expect(pictureFiles()).toEqual([...before, stuck].sort());
    expect(meta('restore_new_files')).toBe(JSON.stringify([stuck.slice(D.length)]));
    h.io.remove = remove;
    await restart();
    expect(pictureFiles()).toEqual(before);
  });

  it('Erased while photos come in', async () => {
    const zip = await rowsOnly();
    const { noteErased } = await import('@/db/eraseMark');
    const said = await errorOf(start(zip, 'add', { onProgress: (p) => void (p.step === 'photos' && p.done === 2 && noteErased()) }));
    expect(said).not.toBe('no error');
    expect(pictureFiles()).toEqual([]);
    expect(Object.values(shows()).every((x) => x === 'none')).toBe(true);
  });
});

describe('Undo keeps the filled photos', () => {
  it('Undo restore', async () => {
    await fullPhone();
    // The file has one more workout with a photo, which this phone does not have.
    workout('w2', T + 86_400_000);
    run("UPDATE workout_photos SET session_id = 'w2' WHERE id = 'wp3'");
    const zip = await save();
    for (const t of ['workout_photos', 'set_entries']) run(`DELETE FROM ${t} WHERE session_id = 'w2'`);
    run("DELETE FROM workout_sessions WHERE id = 'w2'");
    h.io.files.clear();
    for (const mode of ['add', 'replace'] as const) {
      const r = await restore(zip, mode);
      expect(shows(), mode).toEqual(FULL);
      await undo(r);
      const { wp3: _added, ...filled } = FULL;
      expect(shows(), mode).toEqual(filled);
      expect(db.all('SELECT id FROM workout_sessions'), mode).toEqual([{ id: 'w1' }]);
      expect(pictureFiles(), mode).toEqual(namedFiles());
      h.io.files.clear();
    }
  });

  it('a video of an exercise stays a video', async () => {
    await fullPhone();
    run("UPDATE exercises SET media_type = 'video' WHERE id = 'own'");
    const zip = await save();
    h.io.files.clear();
    const r = await restore(zip, 'add');
    run("UPDATE exercises SET media_type = 'image' WHERE id = 'own'"); // the undo copy of an old row
    await undo(r);
    expect(db.all("SELECT media_type AS t FROM exercises WHERE id = 'own'")).toEqual([{ t: 'video' }]);
    expect(shows()).toEqual(FULL);
  });

  it('Undo after "Replace"', async () => {
    await fullPhone();
    const zip = await save();
    run('UPDATE exercises SET media_uri = ? WHERE id = ?', [`${D}exercise-media/other.jpg`, 'own']);
    run('UPDATE user_profile SET photo_uri = ?', [`${D}profile-photo/other.jpg`]);
    h.io.put(`${D}exercise-media/other.jpg`, PICS.other);
    h.io.put(`${D}profile-photo/other.jpg`, PICS.otherMe);
    h.io.remove(`${D}${AT.ex}`);
    h.io.remove(`${D}${AT.me}`);
    const r = await restore(zip, 'replace');
    expect(shows()).toEqual(FULL);
    await undo(r);
    expect(shows()).toEqual({ ...FULL, ex: 'other', me: 'otherMe' });
    // The next start knows that they are in use again.
    await restart();
    expect(shows()).toEqual({ ...FULL, ex: 'other', me: 'otherMe' });
    expect(pictureFiles()).toEqual(namedFiles());
    expect(meta('restore_old_files')).toBeNull();
    // Without an undo they go at the next start.
    await restore(zip, 'replace');
    expect(pictureFiles()).toHaveLength(8);
    await restart();
    expect(shows()).toEqual(FULL);
    expect(pictureFiles()).toEqual(namedFiles());
  });

  it('a list that is damaged stops nothing', async () => {
    await fullPhone();
    run("INSERT INTO meta (key, value) VALUES ('restore_new_files', '{broken'), ('restore_old_files', '5')");
    await restart();
    expect(shows()).toEqual(FULL);
  });
});

describe('One restore at a time (code review, 25 December 2026)', () => {
  const during = (n: number, f: () => void) => (p: RestoreProgress): void => {
    if (p.step === 'photos' && p.done === n) f();
  };

  it('a second restore while one runs is refused, and the photos of the first stay', async () => {
    const zip = await rowsOnly();
    let second: Promise<string> = Promise.resolve('not tried');
    const r = await restore(zip, 'add', { onProgress: during(3, () => void (second = errorOf(start(zip, 'add')))) });
    expect(await second).toBe('Your backup is still being restored. Wait a minute, then try again.');
    expect(r.photos).toBe(6);
    expect(shows()).toEqual(FULL);
    expect(pictureFiles()).toEqual(namedFiles());
    // The first is over: the next one runs.
    expect((await restore(zip, 'add')).photos).toBe(0);
  });

  it('a second start-up in the same process leaves the photos that a restore writes', async () => {
    const zip = await rowsOnly();
    let swept: Promise<void> = Promise.resolve();
    const { sweepAtStart } = await import('@/backup/restoreLeftovers');
    const r = await restore(zip, 'add', { onProgress: during(3, () => void (swept = sweepAtStart())) });
    await swept;
    expect(r.photos).toBe(6);
    expect(shows()).toEqual(FULL);
    expect(meta('restore_new_files')).toBeNull();
  });

  it('a second start-up in the same process takes nothing that "Undo restore" on the page needs', async () => {
    await fullPhone();
    const zip = await save();
    const { useOnboarding: app } = await import('@/onboarding/store/onboardingStore');
    await app.getState().start();
    workout('mine', T + 5 * 86_400_000);
    run('INSERT INTO workout_photos (id, session_id, uri, position, created_at) VALUES (?, ?, ?, 0, ?)', ['minePhoto', 'mine', `${D}workout-photos/mine.jpg`, T]);
    h.io.put(`${D}workout-photos/mine.jpg`, PICS.other);
    const before = shows();
    const r = await restore(zip, 'replace');
    await app.getState().start();
    await undo(r);
    expect(shows()).toEqual(before);
    expect(before).toEqual({ ...FULL, minePhoto: 'other' });
  });

  it('the page holds Back while a restore or its undo runs', () => {
    const text = fs.readFileSync(path.resolve(__dirname, '../../src/components/settings/BackupFilePanels.tsx'), 'utf8');
    expect(text).toContain("useHoldLeave(phase === 'working')");
  });
});
