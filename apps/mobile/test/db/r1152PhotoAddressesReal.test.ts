/**
 * R-1152 (F327): an iPhone may give the app another folder (an app update, a new iPhone set up from iCloud Backup). The
 * files move along; the photo rows held the old folder, so the app found no photo, left photos out of the member's own
 * file, and kept the file of a photo that was deleted. The addresses are put right at each start, and after a restore.
 *
 * Real SQLite (test/helpers/realDb.ts); the phone's files are an in-memory stand-in whose folder can move.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });

const OLD = 'file:///var/mobile/Containers/Data/Application/AAAA-1111/Documents/';
const NEW = 'file:///var/mobile/Containers/Data/Application/BBBB-2222/Documents/';

const phone = vi.hoisted(() => ({ docs: '' as unknown, files: new Map<string, string>() }));
const inside = (dir: string): string[] => [...phone.files.keys()].filter((k) => k.startsWith(dir.endsWith('/') ? dir : `${dir}/`));

// The phone's native packages share one stand-in module (vitest.config.ts): what the start reads of them stands here too.
vi.mock('expo-file-system/legacy', () => ({
  Platform: { OS: 'ios', select: (o: { ios?: unknown; default?: unknown }) => o.ios ?? o.default },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  NativeModules: {},
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
  get documentDirectory() {
    return phone.docs;
  },
  cacheDirectory: 'file:///cache/',
  getInfoAsync: async (uri: string) => {
    if (phone.files.has(uri)) return { exists: true, isDirectory: false, size: phone.files.get(uri)?.length ?? 0 };
    return inside(uri).length > 0 ? { exists: true, isDirectory: true } : { exists: false };
  },
  readDirectoryAsync: async (dir: string) => inside(dir).map((k) => k.slice(dir.length)),
  makeDirectoryAsync: async () => undefined,
  copyAsync: async ({ from, to }: { from: string; to: string }) => {
    const x = phone.files.get(from);
    if (x === undefined) throw new Error(`no such file: ${from}`);
    phone.files.set(to, x);
  },
  moveAsync: async () => {
    throw new Error('not used here');
  },
  writeAsStringAsync: async (uri: string, text: string) => void phone.files.set(uri, text),
  readAsStringAsync: async (uri: string) => {
    const t = phone.files.get(uri);
    if (t === undefined) throw new Error(`no such file: ${uri}`);
    return t;
  },
  deleteAsync: async (uri: string) => {
    for (const k of [uri, ...inside(uri)]) phone.files.delete(k);
  },
}));
vi.mock('@/backup/backupIo', () => ({ deviceBackupIo: { cacheDir: 'file:///cache/', docDir: '', remove: (uri: string) => void phone.files.delete(uri) } }));
vi.mock('@/store/chatStore', () => ({ useChat: { getState: () => ({ load: async () => undefined }) } }));
vi.mock('@/store/dashboardStore', () => ({ useDashboard: { getState: () => ({ refresh: async () => undefined }) } }));
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@react-native-google-signin/google-signin', () => ({ GoogleSignin: {}, isErrorWithCode: () => false, statusCodes: {} }));

const MEMBER: OnboardingInput = {
  name: 'Test Member',
  phoneE164: '+919876543210',
  goal: 'muscle',
  experience: 'beginner',
  age: 30,
  heightCm: 175,
  gymName: 'Test Gym',
  bodyWeightKg: null,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};

let db: RealDb;
let bench = '';
let workout = '';
let warned: string[] = [];

/** The four kinds, each under its folder. The progress photo is a PNG, so its small copy has another name. */
const NAMES = { progress: 'progress-photos/p1.png', workout: 'workout-photos/w1.jpg', exercise: 'exercise-media/170-abc.jpg', profile: 'profile-photo/me.jpg' };
const at = (docs: string): string[] => [NAMES.progress, NAMES.workout, NAMES.exercise, NAMES.profile].map((n) => docs + n);

const addresses = (): (string | null | undefined)[] => [
  db.all<{ u: string }>("SELECT uri AS u FROM progress_photos WHERE id = 'p1'")[0]?.u,
  db.all<{ u: string }>("SELECT uri AS u FROM workout_photos WHERE id = 'w1'")[0]?.u,
  db.all<{ u: string | null }>('SELECT media_uri AS u FROM exercises WHERE id = ?', [bench])[0]?.u,
  db.all<{ u: string | null }>('SELECT photo_uri AS u FROM user_profile')[0]?.u,
];

function watchWarnings(): void {
  warned = [];
  vi.spyOn(console, 'warn').mockImplementation((...a: unknown[]) => void warned.push(a.map(String).join(' ')));
}

/** A member with one photo of each kind; the files lie in `docs`. */
async function memberWithPhotos(docs: string): Promise<void> {
  phone.docs = docs;
  db = await bootRealApp();
  const { completeOnboarding } = await import('@/onboarding/db/dataActions');
  await completeOnboarding(MEMBER);
  const { createSession } = await import('@/db/repos/workoutRepo');
  workout = (await createSession({ dateISO: '2026-10-01', dayType: 'push', source: 'manual' })).id;
  bench = db.all<{ id: string }>("SELECT id FROM exercises WHERE name = 'Barbell Bench Press'")[0].id;
  db.raw.run('INSERT INTO progress_photos (id, date_iso, uri, created_at) VALUES (?, ?, ?, ?)', ['p1', '2026-10-01', docs + NAMES.progress, 1]);
  db.raw.run('INSERT INTO workout_photos (id, session_id, uri, position, created_at) VALUES (?, ?, ?, ?, ?)', ['w1', workout, docs + NAMES.workout, 0, 1]);
  db.raw.run("UPDATE exercises SET media_uri = ?, media_type = 'image' WHERE id = ?", [docs + NAMES.exercise, bench]);
  db.raw.run('UPDATE user_profile SET photo_uri = ?', [docs + NAMES.profile]);
  for (const f of at(docs)) phone.files.set(f, `full size ${f.slice(docs.length)}`);
}

/** The iPhone gives the app a new folder: every file moves along, no row changes. */
function folderMoves(from = OLD, to = NEW): void {
  for (const [k, v] of [...phone.files]) {
    if (!k.startsWith(from)) continue;
    phone.files.delete(k);
    phone.files.set(to + k.slice(from.length), v);
  }
  phone.docs = to;
}

/** The app starts again on the same database, the way the app itself starts. */
async function start() {
  await bootRealApp({ db, startup: false });
  const { useOnboarding } = await import('@/onboarding/store/onboardingStore');
  await useOnboarding.getState().start();
  return useOnboarding.getState().status;
}

/** The database refuses to write a new address of a workout photo (or of another table's photo). */
function refuseAddresses(write = 'UPDATE workout_photos SET uri = ?'): () => void {
  const real = db.runAsync.bind(db);
  db.runAsync = (async (sql: string, ...p: unknown[]) => {
    if (sql.startsWith(write)) throw new Error('disk I/O error (code 10)');
    return (real as (s: string, ...x: unknown[]) => Promise<unknown>)(sql, ...p);
  }) as typeof db.runAsync;
  return () => {
    db.runAsync = real as typeof db.runAsync;
  };
}

beforeEach(() => {
  phone.files.clear();
  watchWarnings();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('one address', () => {
  const rebase = async (uri: string, docs: string) => (await import('@/tracker/services/photoPaths')).rebasePath(uri, docs);

  it('an address in another folder of the app gets the present folder, for all four kinds and a video', async () => {
    for (const n of [...Object.values(NAMES), 'exercise-media/170-abc.mp4']) expect(await rebase(OLD + n, NEW)).toBe(NEW + n);
  });
  it('an Android address that is right stays the same', async () => {
    const docs = 'file:///data/user/0/com.mettleup.app/files/';
    for (const f of at(docs)) expect(await rebase(f, docs)).toBe(f);
  });
  it('with no known folder nothing changes', async () => {
    for (const f of at(OLD)) expect(await rebase(f, '')).toBe(f);
  });
  it('only the last photo folder counts, and a folder name inside a file name is not a folder', async () => {
    expect(await rebase(`${OLD}exercise-media/my-workout-photos.jpg`, NEW)).toBe(`${NEW}exercise-media/my-workout-photos.jpg`);
    expect(await rebase(`${OLD}exercise-media/workout-photos`, NEW)).toBe(`${NEW}exercise-media/workout-photos`);
    expect(await rebase('file:///x/profile-photo/files/progress-photos/a.jpg', NEW)).toBe(`${NEW}progress-photos/a.jpg`);
  });
  it('an address that is not directly in a photo folder stays the same', async () => {
    for (const u of [`${OLD}progress-photos/`, `${OLD}workout-photos/sub/a.jpg`, 'file:///cache/ImagePicker/a.jpg', `${OLD}my-exercise-media/a.jpg`, 'content://media/1', ''])
      expect(await rebase(u, NEW)).toBe(u);
  });
});

describe('at the start', () => {
  it('the folder moved: all four photos have an address that is there', async () => {
    await memberWithPhotos(OLD);
    folderMoves();
    expect(await start()).toBe('ready');
    expect(addresses()).toEqual(at(NEW));
    for (const a of addresses()) expect(phone.files.has(a as string)).toBe(true);
  });

  it('the photo of a workout that is gone leaves the phone too, row and file (the sweep runs after the addresses)', async () => {
    await memberWithPhotos(OLD);
    db.raw.run("INSERT INTO workout_photos (id, session_id, uri, position, created_at) VALUES ('w9', 'gone', ?, 0, 1)", [`${OLD}workout-photos/w9.jpg`]);
    phone.files.set(`${OLD}workout-photos/w9.jpg`, 'x');
    folderMoves();
    await start();
    expect(db.count('workout_photos')).toBe(1);
    expect(phone.files.has(`${NEW}workout-photos/w9.jpg`)).toBe(false);
    expect(phone.files.has(NEW + NAMES.workout)).toBe(true);
  });

  it('an address that is right is not written, and a row without an address stays without one', async () => {
    const android = 'file:///data/user/0/com.mettleup.app/files/';
    await memberWithPhotos(android);
    db.raw.run('UPDATE user_profile SET photo_uri = NULL');
    const writes: string[] = [];
    const real = db.runAsync.bind(db);
    db.runAsync = (async (sql: string, ...p: unknown[]) => {
      writes.push(sql);
      return (real as (s: string, ...x: unknown[]) => Promise<unknown>)(sql, ...p);
    }) as typeof db.runAsync;
    await start();
    expect(writes.filter((s) => /SET (uri|media_uri|photo_uri) =/.test(s))).toEqual([]);
    expect(addresses()).toEqual([...at(android).slice(0, 3), null]);
    expect(db.all('SELECT id FROM exercises WHERE media_uri IS NOT NULL')).toHaveLength(1);
  });

  it('with no known folder no row changes', async () => {
    await memberWithPhotos(OLD);
    const { rebasePhotoPaths } = await import('@/tracker/services/photoPaths');
    expect(await rebasePhotoPaths('')).toBe(0);
    phone.docs = null;
    expect(await rebasePhotoPaths()).toBe(0);
    expect(addresses()).toEqual(at(OLD));
  });
});

describe('the address step fails', () => {
  it('it is logged, the app opens, no row and no file goes, and the next start puts all right', async () => {
    await memberWithPhotos(OLD);
    db.raw.run("INSERT INTO workout_photos (id, session_id, uri, position, created_at) VALUES ('w9', 'gone', ?, 0, 1)", [`${OLD}workout-photos/w9.jpg`]);
    phone.files.set(`${OLD}workout-photos/w9.jpg`, 'x');
    folderMoves();
    const heal = refuseAddresses();
    expect(await start()).toBe('ready');
    expect(warned.join('\n')).toContain('photo addresses failed');
    expect(addresses()).toEqual(at(OLD)); // all or nothing
    expect(db.count('workout_photos')).toBe(2);
    expect(phone.files.has(`${NEW}workout-photos/w9.jpg`)).toBe(true);
    heal();
    await start();
    expect(addresses()).toEqual(at(NEW));
    expect(phone.files.has(`${NEW}workout-photos/w9.jpg`)).toBe(false);
  });

  it('the steps after it find the photo itself, never only its small copy', async () => {
    await memberWithPhotos(OLD);
    phone.files.set(`${OLD}photo-backup/p1.jpg`, 'small');
    phone.files.set(`${OLD}profile-backup/profile.jpg`, 'small');
    folderMoves();
    refuseAddresses();
    await start();
    const { photoBackupAtStart } = await import('@/tracker/services/photoBackup');
    await photoBackupAtStart();
    const now = addresses();
    expect([now[0], now[3]]).toEqual([NEW + NAMES.progress, NEW + NAMES.profile]);
    expect(inside(`${NEW}progress-photos/`)).toEqual([NEW + NAMES.progress]);
    expect(inside(`${NEW}profile-photo/`)).toEqual([NEW + NAMES.profile]);
  });
});

describe('a photo is deleted while the rows still hold the old folder', () => {
  /** The folder moved and the address step failed: the rows name the old folder. */
  async function stepFailed(): Promise<void> {
    await memberWithPhotos(OLD);
    folderMoves();
    refuseAddresses();
    await start();
    expect(addresses()).toEqual(at(OLD));
  }
  const left = (): string[] => [...phone.files.keys()].filter((k) => at(NEW).includes(k));

  it('a progress photo leaves the phone, with its small copy', async () => {
    await stepFailed();
    phone.files.set(`${NEW}photo-backup/p1.jpg`, 'small');
    await (await import('@/tracker/services/progressPhotos')).deleteProgressPhoto({ id: 'p1', uri: addresses()[0] as string });
    expect(left()).toEqual([NEW + NAMES.workout, NEW + NAMES.exercise, NEW + NAMES.profile]);
    expect(inside(`${NEW}photo-backup/`)).toEqual([]);
  });

  it('a workout photo leaves the phone', async () => {
    await stepFailed();
    await (await import('@/tracker/services/workoutPhotos')).deleteWorkoutPhoto({ id: 'w1', uri: addresses()[1] as string });
    expect(left()).toEqual([NEW + NAMES.progress, NEW + NAMES.exercise, NEW + NAMES.profile]);
  });

  it('the photos of a deleted workout leave the phone', async () => {
    await stepFailed();
    await (await import('@/tracker/services/workoutPhotos')).removeWorkoutPhotos(workout);
    expect(left()).toEqual([NEW + NAMES.progress, NEW + NAMES.exercise, NEW + NAMES.profile]);
  });

  it('an exercise photo leaves the phone', async () => {
    await stepFailed();
    await (await import('@/tracker/services/exerciseMedia')).deleteKeptMedia(addresses()[2]);
    expect(left()).toEqual([NEW + NAMES.progress, NEW + NAMES.workout, NEW + NAMES.profile]);
  });

  it('a removed profile photo leaves the phone', async () => {
    await stepFailed();
    await (await import('@/tracker/services/profilePhoto')).removeProfilePhoto();
    expect(left()).toEqual([NEW + NAMES.progress, NEW + NAMES.workout, NEW + NAMES.exercise]);
  });

  it('a new profile photo takes the old one away', async () => {
    await stepFailed();
    phone.files.set('file:///cache/ImagePicker/n.jpg', 'new face');
    const fs = await import('expo-file-system/legacy');
    await (await import('@/tracker/services/profilePhoto')).keepProfilePhoto(
      { uri: 'file:///cache/ImagePicker/n.jpg' },
      {
        dir: `${NEW}profile-photo/`,
        cacheDir: 'file:///cache/',
        mkdir: async () => undefined,
        copy: (from, to) => fs.copyAsync({ from, to }),
        remove: (uri) => fs.deleteAsync(uri),
        previous: async () => addresses()[3] ?? null,
        save: async () => undefined,
        newId: () => 'new',
      },
    );
    expect(inside(`${NEW}profile-photo/`)).toEqual([`${NEW}profile-photo/new.jpg`]);
  });

  it('an address outside the photo folder of its kind deletes no file', async () => {
    await stepFailed();
    const gallery = 'file:///var/mobile/Media/DCIM/a.jpg';
    phone.files.set(gallery, 'x');
    const { deleteProgressPhoto } = await import('@/tracker/services/progressPhotos');
    const { deleteWorkoutPhoto } = await import('@/tracker/services/workoutPhotos');
    const { deleteKeptMedia } = await import('@/tracker/services/exerciseMedia');
    for (const uri of [gallery, OLD + NAMES.profile, `${OLD}progress-photos/sub/a.jpg`]) {
      await deleteProgressPhoto({ id: 'none', uri });
      await deleteWorkoutPhoto({ id: 'none', uri });
      await deleteKeptMedia(uri);
    }
    expect(left()).toEqual(at(NEW));
    expect(phone.files.has(gallery)).toBe(true);
  });
});

describe('after the addresses are right', () => {
  it('a photo that the member deletes leaves the phone, each kind', async () => {
    await memberWithPhotos(OLD);
    folderMoves();
    await start();
    const [progress, wo, exercise] = addresses() as string[];
    const { deleteProgressPhoto } = await import('@/tracker/services/progressPhotos');
    const { deleteWorkoutPhoto } = await import('@/tracker/services/workoutPhotos');
    const { deleteKeptMedia } = await import('@/tracker/services/exerciseMedia');
    const { removeProfilePhoto } = await import('@/tracker/services/profilePhoto');
    await deleteProgressPhoto({ id: 'p1', uri: progress });
    await deleteWorkoutPhoto({ id: 'w1', uri: wo });
    await deleteKeptMedia(exercise);
    await removeProfilePhoto();
    expect([...phone.files.keys()].filter((k) => at(NEW).includes(k))).toEqual([]);
  });

  it('an open workout shows the own photo of its exercise', async () => {
    await memberWithPhotos(OLD);
    const { useActiveWorkout, flushDraft } = await import('@/tracker/store/activeWorkoutStore');
    const { getExerciseById } = await import('@/db/repos/exerciseRepo');
    useActiveWorkout.getState().startEmpty();
    const other = db.all<{ id: string }>('SELECT id FROM exercises WHERE media_uri IS NULL LIMIT 1')[0].id;
    for (const id of [bench, other]) await useActiveWorkout.getState().addExercise((await getExerciseById(id))!);
    expect(useActiveWorkout.getState().exercises[0].mediaUri).toBe(OLD + NAMES.exercise);
    await flushDraft();
    await (await import('@/db/writeQueue')).writeQueueIdle();
    folderMoves();
    await start();
    const again = (await import('@/tracker/store/activeWorkoutStore')).useActiveWorkout;
    await again.getState().hydrate();
    expect(again.getState().active).toBe(true);
    expect(again.getState().exercises.map((e) => e.mediaUri ?? null)).toEqual([NEW + NAMES.exercise, null]);
  });
});

describe('a restore from Google Drive and its undo', () => {
  /** This phone's own data as an older Drive backup, restored over it; its undo copy is on the phone. */
  async function restored() {
    const { exportSnapshot, describeSnapshot, parseSnapshot } = await import('@/cloud/snapshot');
    const json = await exportSnapshot();
    const { useBackup } = await import('@/store/backupStore');
    useBackup.setState({ found: { ...describeSnapshot(parseSnapshot(json)), json } });
    expect(await useBackup.getState().restoreFound()).toBe(true);
  }
  const undo = async () => (await import('@/store/backupStore')).useBackup.getState().undoRestore();

  it('the folder moved after the restore: the undo keeps the photos, and takes the files of the restore away', async () => {
    await memberWithPhotos(OLD);
    await restored();
    const copyUri = `${OLD}forgeai-before-restore.json`;
    const copy = JSON.parse(phone.files.get(copyUri) as string) as Record<string, unknown>;
    phone.files.set(`${OLD}progress-photos/brought.jpg`, 'x');
    phone.files.set(copyUri, JSON.stringify({ ...copy, added: { photoRows: { progress: [], workout: [], exercise: [] }, files: [`${OLD}progress-photos/brought.jpg`], settings: null } }));
    folderMoves();
    await start();
    expect(await undo()).toBe(true);
    expect(addresses()).toEqual(at(NEW));
    expect(phone.files.has(`${NEW}progress-photos/brought.jpg`)).toBe(false);
    for (const f of at(NEW)) expect(phone.files.has(f)).toBe(true);
  });

  it('a backup from before the move, restored after it, keeps the photos', async () => {
    await memberWithPhotos(OLD);
    const { exportSnapshot } = await import('@/cloud/snapshot');
    const json = await exportSnapshot();
    folderMoves();
    await start();
    const { describeSnapshot, parseSnapshot } = await import('@/cloud/snapshot');
    const { useBackup } = await import('@/store/backupStore');
    useBackup.setState({ found: { ...describeSnapshot(parseSnapshot(json)), json } });
    expect(await useBackup.getState().restoreFound()).toBe(true);
    expect(addresses()).toEqual(at(NEW));
  });

  const ANDROID = 'file:///data/user/0/com.mettleup.app/files/';
  for (const [name, from, to] of [
    ['an Android backup on an iPhone', ANDROID, NEW],
    ['an iPhone backup on an Android phone', NEW, ANDROID],
  ] as const) {
    it(`${name}: the photos that came over show, and an exercise photo that did not come over is cleared`, async () => {
      await memberWithPhotos(from);
      const { exportSnapshot, describeSnapshot, parseSnapshot } = await import('@/cloud/snapshot');
      const json = await exportSnapshot();
      phone.files.clear();
      phone.docs = to;
      phone.files.set(to + NAMES.progress, 'came over');
      const { useBackup } = await import('@/store/backupStore');
      useBackup.setState({ found: { ...describeSnapshot(parseSnapshot(json)), json } });
      expect(await useBackup.getState().restoreFound()).toBe(true);
      expect(addresses()).toEqual([to + NAMES.progress, to + NAMES.workout, null, to + NAMES.profile]);
      expect(phone.files.has(addresses()[0] as string)).toBe(true);
    });
  }

  it('a photo that is not on this phone is cleared as before', async () => {
    await memberWithPhotos(OLD);
    phone.files.delete(OLD + NAMES.exercise);
    await restored();
    expect(addresses()[2]).toBeNull();
  });

  it('the address step fails after a restore: no photo is cleared, it is logged, and the next start puts all right', async () => {
    await memberWithPhotos(OLD);
    const { exportSnapshot } = await import('@/cloud/snapshot');
    const json = await exportSnapshot();
    folderMoves();
    await start();
    const { describeSnapshot, parseSnapshot } = await import('@/cloud/snapshot');
    const { useBackup } = await import('@/store/backupStore');
    useBackup.setState({ found: { ...describeSnapshot(parseSnapshot(json)), json } });
    const heal = refuseAddresses('UPDATE exercises SET media_uri = ? WHERE media_uri = ?');
    warned = [];
    expect(await useBackup.getState().restoreFound()).toBe(true);
    expect(addresses()[2]).toBe(OLD + NAMES.exercise);
    expect(warned.join('\n')).toContain('the photo addresses were not put right');
    for (const f of at(NEW)) expect(phone.files.has(f)).toBe(true);
    heal();
    await start();
    expect(addresses()).toEqual(at(NEW));
  });

  it('the address step fails: no photo is cleared, and it is logged', async () => {
    await memberWithPhotos(OLD);
    await restored();
    folderMoves();
    refuseAddresses();
    await start();
    warned = [];
    expect(await undo()).toBe(true);
    expect(addresses()[2]).toBe(OLD + NAMES.exercise);
    expect(warned.join('\n')).toContain('the photo addresses were not put right');
  });
});
