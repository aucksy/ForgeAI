/**
 * R-1153 (F327), design D11: at each start the app brings small backup copies of photos back. It took "could not be
 * read" for "not there", so a small copy went over the full photo for ever, and an exercise lost its picture. And while
 * a copy was on its way, the row could change (a restore, a new profile photo): the small copy then won.
 *
 * Real SQLite (test/helpers/realDb.ts); the phone's files are in memory (test/backup/memIo.ts). Made-up data.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SettingsIo } from '@/backup/backupSettings';
import type { OnboardingInput } from '@/onboarding/form';
import { fakePicture, MemIo } from '../backup/memIo';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });

const h = vi.hoisted(() => ({ io: null as unknown as MemIo }));
vi.mock('expo-file-system/legacy', async () => ({
  ...(await import('../backup/memIo')).legacyFiles(() => h.io),
  Platform: { OS: 'android', select: (o: { android?: unknown; default?: unknown }) => o.android ?? o.default },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  NativeModules: {},
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '0.57.0', extra: {} } } }));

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
const FULL = fakePicture(1, 90_000);
const SMALL = fakePicture(2, 9_000);

let db: RealDb;

async function newPhone(): Promise<void> {
  h.io = new MemIo();
  db = await bootRealApp();
  const { completeOnboarding } = await import('@/onboarding/db/dataActions');
  await completeOnboarding(MEMBER);
}

const progress = (id = 'p1'): string => db.all<{ uri: string }>('SELECT uri FROM progress_photos WHERE id = ?', [id])[0].uri;
const profile = (): string | null => db.all<{ photo_uri: string | null }>('SELECT photo_uri FROM user_profile')[0].photo_uri;
const inFolder = (folder: string): string[] => h.io.list(`${D}${folder}/`).sort();
const same = (uri: string | null, b: Uint8Array): boolean => uri != null && Buffer.compare(Buffer.from(h.io.files.get(uri) ?? []), Buffer.from(b)) === 0;
const rowFor = (uri: string): void => void db.raw.run('INSERT INTO progress_photos (id, date_iso, uri, created_at) VALUES (?, ?, ?, ?)', ['p1', '2026-10-01', uri, 1]);

/** The phone's own file functions, over the files in memory. `copyWaits`: a copy waits for it before it writes. */
async function files(copyWaits: () => Promise<void> = async () => undefined) {
  const io = h.io;
  const { legacyFiles } = await import('../backup/memIo');
  const fs = legacyFiles(() => io);
  return {
    docDir: io.docDir,
    size: async (uri: string) => io.fileSize(uri),
    gone: (uris: readonly string[]) => io.gone(uris),
    isDir: async (uri: string) => io.list(uri).length > 0,
    copy: async (from: string, to: string) => {
      await copyWaits();
      await fs.copyAsync({ from, to });
    },
    shrink: async (_from: string, to: string) => io.put(to, SMALL),
    remove: (uri: string) => fs.deleteAsync(uri),
    mkdir: async () => undefined,
    list: async (dir: string) => io.list(dir),
  };
}

async function bringBack(copyWaits?: () => Promise<void>): Promise<number> {
  return (await import('@/tracker/services/photoBackup')).relinkPhotosFromBackup(await files(copyWaits));
}

async function profileAtStart(copyWaits?: () => Promise<void>): Promise<string> {
  const { profilePhotoAtStartWith } = await import('@/tracker/services/profilePhoto');
  const { getProfileExtras, turnProfilePhoto } = await import('@/tracker/db/profileExtras');
  return profilePhotoAtStartWith({ fs: await files(copyWaits), current: async () => (await getProfileExtras()).photoUri, save: turnProfilePhoto, newId: () => 'back' });
}

// One fixed day: the dates below never grow old against the real clock.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-24T06:30:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
});

beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  await newPhone();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('Picture that cannot be read (R-1153)', () => {
  it('a progress photo: the small copy is not written over it, and the row stays', async () => {
    rowFor(`${D}progress-photos/p1.jpg`);
    h.io.put(`${D}progress-photos/p1.jpg`, FULL);
    h.io.unreadable.add(`${D}progress-photos/p1.jpg`);
    h.io.put(`${D}photo-backup/p1.jpg`, SMALL);
    expect(await bringBack()).toBe(0);
    expect(progress()).toBe(`${D}progress-photos/p1.jpg`);
    expect(same(progress(), FULL)).toBe(true);
  });

  it('a progress photo whose row names an old folder: nothing is touched while it cannot be read', async () => {
    rowFor('file:///old/Documents/progress-photos/p1.png');
    h.io.put(`${D}progress-photos/p1.png`, FULL);
    h.io.unreadable.add(`${D}progress-photos/p1.png`);
    h.io.put(`${D}photo-backup/p1.jpg`, SMALL);
    expect(await bringBack()).toBe(0);
    expect(progress()).toBe('file:///old/Documents/progress-photos/p1.png');
    expect(inFolder('progress-photos')).toEqual(['p1.png']);
  });

  it('a small copy that was brought back before and cannot be read now: nothing is written over it', async () => {
    rowFor(`${D}progress-photos/p1.png`);
    h.io.put(`${D}progress-photos/p1.jpg`, FULL);
    h.io.unreadable.add(`${D}progress-photos/p1.jpg`);
    h.io.put(`${D}photo-backup/p1.jpg`, SMALL);
    expect(await bringBack()).toBe(0);
    expect(progress()).toBe(`${D}progress-photos/p1.png`);
    expect(same(`${D}progress-photos/p1.jpg`, FULL)).toBe(true);
  });

  it('the profile photo: it stays, and no small copy is written', async () => {
    db.raw.run('UPDATE user_profile SET photo_uri = ?', [`${D}profile-photo/me.jpg`]);
    h.io.put(`${D}profile-photo/me.jpg`, FULL);
    h.io.unreadable.add(`${D}profile-photo/me.jpg`);
    h.io.put(`${D}profile-backup/profile.jpg`, SMALL);
    expect(await profileAtStart()).toBe('ok');
    expect(profile()).toBe(`${D}profile-photo/me.jpg`);
    expect(inFolder('profile-photo')).toEqual(['me.jpg']);
  });

  it('the picture of an exercise: only one that is surely gone is cleared', async () => {
    const [a, b] = db.all<{ id: string }>('SELECT id FROM exercises ORDER BY rowid LIMIT 2').map((r) => r.id);
    db.raw.run("UPDATE exercises SET media_uri = ?, media_type = 'image' WHERE id = ?", [`${D}exercise-media/a.jpg`, a]);
    db.raw.run("UPDATE exercises SET media_uri = ?, media_type = 'image' WHERE id = ?", [`${D}exercise-media/b.jpg`, b]);
    h.io.put(`${D}exercise-media/a.jpg`, FULL);
    h.io.unreadable.add(`${D}exercise-media/a.jpg`);
    const { clearMissingExerciseMedia } = await import('@/tracker/services/exerciseMedia');
    expect(await clearMissingExerciseMedia()).toBe(1);
    const media = (id: string): string | null => db.all<{ u: string | null }>('SELECT media_uri AS u FROM exercises WHERE id = ?', [id])[0].u;
    expect(media(a)).toBe(`${D}exercise-media/a.jpg`);
    expect(media(b)).toBeNull();
  });
});

describe('still works: small copies come back at the start', () => {
  it('a progress photo that is gone', async () => {
    rowFor(`${D}progress-photos/p1.png`);
    h.io.put(`${D}photo-backup/p1.jpg`, SMALL);
    expect(await bringBack()).toBe(1);
    expect(progress()).toBe(`${D}progress-photos/p1.jpg`);
    expect(same(progress(), SMALL)).toBe(true);
    // The next start does nothing.
    expect(await bringBack()).toBe(0);
  });

  it('the profile photo that is gone', async () => {
    db.raw.run('UPDATE user_profile SET photo_uri = ?', [`${D}profile-photo/me.jpg`]);
    h.io.put(`${D}profile-backup/profile.jpg`, SMALL);
    expect(await profileAtStart()).toBe('relinked');
    expect(profile()).toBe(`${D}profile-photo/back.jpg`);
    expect(same(profile(), SMALL)).toBe(true);
  });
});

/** The member's own file with the full progress photo p1. */
async function ownFile(): Promise<Uint8Array> {
  rowFor(`${D}progress-photos/p1.jpg`);
  h.io.put(`${D}progress-photos/p1.jpg`, FULL);
  const { saveBackupZip } = await import('@/backup/backupSave');
  const r = await saveBackupZip(h.io, { app: 'MettleUp', appVersion: '0.57.0', units: 'metric', settings: {} });
  if (r.kind !== 'saved') throw new Error(r.kind);
  return h.io.files.get(r.uri)!;
}

async function restore(zip: Uint8Array, whileItRuns: () => Promise<void> = async () => undefined): Promise<void> {
  const settings = {
    // Asked after the restore looked at the photos and before it writes one.
    read: async () => {
      await whileItRuns();
      return {};
    },
    apply: async () => ({ healthConnectWasOn: false }),
  } as unknown as SettingsIo;
  h.io.put('file:///cache/picked.zip', zip);
  const { openBackup } = await import('@/backup/backupOpen');
  const { restoreBackup } = await import('@/backup/backupRestore');
  const opened = await openBackup(h.io, 'file:///cache/picked.zip');
  if (!opened.ok) throw new Error(opened.why);
  const r = await restoreBackup(h.io, opened.backup, 'replace', { settings });
  if (r.kind !== 'restored') throw new Error(r.kind);
  expect(r.photos).toBe(1);
}

describe('Restore beside the start-up bring-back (R-1153)', () => {
  for (const [what, name] of [
    ['the small copy has another name than the photo', 'p1.png'],
    ['the row names the address of the small copy already', 'p1.jpg'],
  ]) {
    describe(what, () => {
      let zip: Uint8Array;
      beforeEach(async () => {
        zip = await ownFile();
        // A reinstall: the row and the small copy are here, the photo is not.
        h.io.files.clear();
        db.raw.run('UPDATE progress_photos SET uri = ?', [`${D}progress-photos/${name}`]);
        h.io.put(`${D}photo-backup/p1.jpg`, SMALL);
      });

      const fullShowsAlone = (): void => {
        expect(same(progress(), FULL)).toBe(true);
        expect(inFolder('progress-photos')).toEqual([progress().slice(`${D}progress-photos/`.length)]);
      };

      it('the restore ends first: the full picture shows, no unused small copy stays', async () => {
        let go = (): void => undefined;
        const gate = new Promise<void>((r) => {
          go = r;
        });
        let copying = (): void => undefined;
        const started = new Promise<void>((r) => {
          copying = r;
        });
        const back = bringBack(async () => {
          copying();
          await gate;
        });
        await started;
        await restore(zip);
        go();
        expect(await back).toBe(0);
        fullShowsAlone();
      });

      it('the bring-back ends first: the full picture shows, no unused small copy stays', async () => {
        await restore(zip, async () => {
          expect(await bringBack()).toBe(1);
          expect(same(progress(), SMALL)).toBe(true);
        });
        fullShowsAlone();
      });
    });
  }
});

describe('Profile photo changes during the bring-back (R-1153)', () => {
  it('the new photo stays, and the small copy that came too late is removed', async () => {
    db.raw.run('UPDATE user_profile SET photo_uri = ?', [`${D}profile-photo/me.jpg`]);
    h.io.put(`${D}profile-backup/profile.jpg`, SMALL);
    const answer = await profileAtStart(async () => {
      h.io.put(`${D}profile-photo/new.jpg`, FULL);
      const { setProfileExtras } = await import('@/tracker/db/profileExtras');
      await setProfileExtras({ photoUri: `${D}profile-photo/new.jpg` });
    });
    expect(answer).toBe('ok');
    expect(profile()).toBe(`${D}profile-photo/new.jpg`);
    expect(inFolder('profile-photo')).toEqual(['new.jpg']);
  });
});
