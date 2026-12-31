/**
 * Redesign R2 — the Profile photo (Edit profile: camera / gallery / remove), kept like the
 * progress photos are (`progressPhotos.ts`): the picked picture is COPIED into the app's own
 * `profile-photo/` folder, so deleting it from the gallery later does not lose it. One photo:
 * a new one replaces the old file. It stays on this phone — the Drive backup keeps only its
 * path, and "Erase all data" deletes the folder (`PHOTO_FOLDERS` in onboarding/eraseList.ts).
 *
 * R-917 (F325): `profile-photo/` is in no automatic backup, so after a reinstall the Profile showed the first
 * letter. Now every photo set also leaves ONE shrunk copy (512 px JPEG, at most 200 KB) in `profile-backup/`,
 * which Android's backup includes (inside the 22 MB budget). At start, a photo that is missing but has a copy
 * comes back (`profilePhotoAtStart`, called by `photoBackupAtStart`). Removing the photo deletes the copy, and
 * "Erase all data" deletes the folder (`PHOTO_FOLDERS`).
 */
import * as FileSystem from 'expo-file-system/legacy';
import { ImageManipulator } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { eraseMark } from '@/db/eraseMark';
import { photoCameraMissing } from '@/lib/cameraCheck';
import { launchFor, takePendingPick } from '@/lib/pendingPick';
import { uuid } from '@/lib/uuid';

import { getProfileExtras, setProfileExtras, turnProfilePhoto } from '../db/profileExtras';
import { feedPhotoWith, type FeedPhotoDeps } from './feedPhoto';
import { filesGone } from './filesGone';
import { PROFILE_BACKUP_FOLDER, PROFILE_BACKUP_LONG_SIDE, PROFILE_BACKUP_MAX_BYTES, PROFILE_BACKUP_NAME, shrinkPhoto } from './photoBackup';
import { presentDocDir, rebasePath } from './photoPaths';
import { photoExtension } from './progressPhotos';

export const PROFILE_PHOTO_FOLDER = 'profile-photo/';
const DIR = `${FileSystem.documentDirectory ?? ''}${PROFILE_PHOTO_FOLDER}`;

/** Is this path one of ours (never delete anything outside the folder)? PURE. */
export function isOwnProfilePhoto(uri: string | null | undefined, dir: string = DIR): boolean {
  return typeof uri === 'string' && dir.length > PROFILE_PHOTO_FOLDER.length && uri.startsWith(dir) && !uri.slice(dir.length).includes('/');
}

/** What keeping a photo touches, so the order can be tested. */
export interface ProfilePhotoDeps {
  dir: string;
  cacheDir: string | null;
  mkdir: (dir: string) => Promise<void>;
  copy: (from: string, to: string) => Promise<void>;
  remove: (uri: string) => Promise<void>;
  previous: () => Promise<string | null>;
  save: (uri: string | null) => Promise<void>;
  newId: () => string;
}

/**
 * Copy the picture in, save its path, THEN remove the old photo and the picker's cache copy. A
 * failed save removes the new copy and keeps the old photo as it was.
 */
export async function keepProfilePhoto(asset: { uri: string }, d: ProfilePhotoDeps): Promise<string> {
  await d.mkdir(d.dir).catch(() => undefined);
  const dest = `${d.dir}${d.newId()}.${photoExtension(asset.uri)}`;
  const saved = await d.previous().catch(() => null);
  // R-1152: the row may still hold the app's old folder (the address step at the start failed).
  const before = saved && rebasePath(saved, d.dir.slice(0, -PROFILE_PHOTO_FOLDER.length));
  await d.copy(asset.uri, dest);
  try {
    await d.save(dest);
  } catch (e) {
    await d.remove(dest).catch(() => undefined);
    throw e;
  }
  if (before && before !== dest && isOwnProfilePhoto(before, d.dir)) await d.remove(before).catch(() => undefined);
  if (d.cacheDir && asset.uri.startsWith(d.cacheDir)) await d.remove(asset.uri).catch(() => undefined);
  return dest;
}

function deps(): ProfilePhotoDeps {
  return {
    dir: DIR,
    cacheDir: FileSystem.cacheDirectory,
    mkdir: (dir) => FileSystem.makeDirectoryAsync(dir, { intermediates: true }),
    copy: (from, to) => FileSystem.copyAsync({ from, to }),
    remove: (uri) => FileSystem.deleteAsync(uri, { idempotent: true }),
    previous: async () => (await getProfileExtras()).photoUri,
    save: (uri) => setProfileExtras({ photoUri: uri }),
    newId: uuid,
  };
}

/** What the Profile photo's backup copy touches — the phone's files, or a stand-in in tests. */
export interface ProfileBackupFs {
  /** The app's files folder, ending in "/" ('' when unknown: then nothing is touched). */
  docDir: string;
  /** Size in bytes, or null when there is no such file OR it could not be read: never proof that it is gone. */
  size: (uri: string) => Promise<number | null>;
  /** R-1153: the files that are surely not there any more (`filesGone`). Never throws. */
  gone: (uris: readonly string[]) => Promise<Set<string>>;
  copy: (from: string, to: string) => Promise<void>;
  /** Write a small JPEG of `from` at `to` (long side at most `longSide`). */
  shrink: (from: string, to: string, longSide: number) => Promise<void>;
  /** Delete a file or folder; no error when it is not there. */
  remove: (uri: string) => Promise<void>;
  mkdir: (dir: string) => Promise<void>;
}

export const profileBackupUri = (docDir: string): string => `${docDir}${PROFILE_BACKUP_FOLDER}${PROFILE_BACKUP_NAME}`;

/**
 * R-917 (F325): make the backup copy of `photo` (or delete the copy when `photo` is null). The old copy goes
 * first, so a copy never shows an older photo; a copy over 200 KB is dropped. true when a copy is kept. Never throws.
 */
export async function backupProfilePhotoWith(photo: string | null, fs: ProfileBackupFs): Promise<boolean> {
  if (!fs.docDir) return false;
  const dir = `${fs.docDir}${PROFILE_BACKUP_FOLDER}`;
  const target = profileBackupUri(fs.docDir);
  try {
    if (!photo) {
      await fs.remove(dir);
      return false;
    }
    await fs.remove(target);
    await fs.mkdir(dir);
    await fs.shrink(photo, target, PROFILE_BACKUP_LONG_SIDE);
    const size = await fs.size(target);
    if (size == null) return false;
    if (size > PROFILE_BACKUP_MAX_BYTES) {
      await fs.remove(target);
      return false;
    }
    return true;
  } catch (e) {
    await fs.remove(target).catch(() => undefined);
    console.warn('[ForgeErr] profile photo: backup copy failed', e);
    return false;
  }
}

/** What the start-up check needs besides files. */
export interface ProfileStartDeps {
  fs: ProfileBackupFs;
  /** The saved photo path (throws when it cannot be read: then nothing is touched). */
  current: () => Promise<string | null>;
  /** Save the path only while the row still names `from`; false = the photo changed meanwhile. */
  save: (uri: string, from: string) => Promise<boolean>;
  newId: () => string;
}

export type ProfileStartResult = 'none' | 'ok' | 'copied' | 'relinked' | 'missing';

/**
 * R-917 (F325), at every start: a saved photo whose file is missing (a reinstall) is brought back from the backup
 * copy into `profile-photo/` and the path saved; a photo with no copy yet (set before this build) gets one; with
 * no photo, a leftover copy is deleted. Never throws.
 * R-1153: a photo the phone could not read is not "missing": it stays, and the small copy is not used.
 */
export async function profilePhotoAtStartWith(d: ProfileStartDeps): Promise<ProfileStartResult> {
  const { fs } = d;
  if (!fs.docDir) return 'none';
  try {
    const photo = await d.current();
    const copy = profileBackupUri(fs.docDir);
    if (!photo) {
      if ((await fs.size(copy)) != null) await fs.remove(`${fs.docDir}${PROFILE_BACKUP_FOLDER}`);
      return 'none';
    }
    // R-1152: the address step at the start may have failed: the photo is looked for in the app's present folder.
    const here = rebasePath(photo, fs.docDir);
    if (!(await fs.gone([here])).has(here)) {
      if ((await fs.size(here)) == null) return 'ok'; // here, but not readable now: nothing is touched
      if (here !== photo) return (await d.save(here, photo)) ? 'relinked' : 'ok';
      if ((await fs.size(copy)) != null) return 'ok';
      return (await backupProfilePhotoWith(photo, fs)) ? 'copied' : 'ok';
    }
    if ((await fs.size(copy)) == null) return 'missing';
    const dir = `${fs.docDir}${PROFILE_PHOTO_FOLDER}`;
    const to = `${dir}${d.newId()}.jpg`;
    await fs.mkdir(dir);
    await fs.copy(copy, to);
    let saved: boolean;
    try {
      saved = await d.save(to, photo);
    } catch (e) {
      await fs.remove(to).catch(() => undefined);
      throw e;
    }
    if (saved) return 'relinked';
    await fs.remove(to); // the photo changed while the copy came back: the new one stays
    return 'ok';
  } catch (e) {
    console.warn('[ForgeErr] profile photo: start check failed', e);
    return 'none';
  }
}

function backupFs(): ProfileBackupFs {
  return {
    docDir: FileSystem.documentDirectory ?? '',
    size: async (uri) => {
      const info = await FileSystem.getInfoAsync(uri).catch(() => null);
      return info && info.exists && !info.isDirectory ? info.size ?? 0 : null;
    },
    gone: filesGone,
    copy: (from, to) => FileSystem.copyAsync({ from, to }),
    shrink: (from, to, longSide) => shrinkPhoto(from, to, { longSide, compress: 0.7 }),
    remove: (uri) => FileSystem.deleteAsync(uri, { idempotent: true }),
    mkdir: (dir) => FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined),
  };
}

let tail: Promise<unknown> = Promise.resolve();

/**
 * R-1153: one job at a time for the backup copy, so a slow one never writes an older face over a newer. Its own line, not
 * the progress photos' (`exclusive` in photoBackup.ts): the member waits for a picked or removed photo, and that line may
 * be shrinking a hundred pictures. The phone was erased during the job: no copy stays.
 */
function oneCopyJob<T>(job: () => Promise<T>): Promise<T> {
  const run = tail.then(async () => {
    const mark = eraseMark();
    try {
      return await job();
    } finally {
      if (mark !== eraseMark()) await backupProfilePhotoWith(null, backupFs());
    }
  });
  tail = run.catch(() => undefined);
  return run;
}

/** The phone's start-up check (see `profilePhotoAtStartWith`). */
export function profilePhotoAtStart(): Promise<ProfileStartResult> {
  return oneCopyJob(() =>
    profilePhotoAtStartWith({
      fs: backupFs(),
      current: async () => (await getProfileExtras()).photoUri,
      save: turnProfilePhoto,
      newId: uuid,
    }),
  );
}

/**
 * R-1153: the photo changed (a pick, a removal, a restore or its undo): its backup copy follows the photo that the row
 * names when this job's turn comes. No photo: the copy goes. A photo that cannot be read: nothing is touched. The phone
 * was erased meanwhile: no copy stays. Never throws.
 * `saved` = what the member just saved: used when the row cannot be read, so the copy never keeps the face before it.
 */
export async function renewProfileCopy(saved?: { photo: string | null }): Promise<void> {
  try {
    await oneCopyJob(async () => {
      const fs = backupFs();
      const photo = await getProfileExtras().then(
        (x) => x.photoUri,
        (e: unknown) => {
          if (!saved) throw e;
          console.warn('[ForgeErr] profile photo: the row could not be read; the copy follows what was just saved', e);
          return saved.photo;
        },
      );
      const here = photo ? rebasePath(photo, fs.docDir) : null;
      if (here === null || saved?.photo === photo || (await fs.size(here)) != null) await backupProfilePhotoWith(here, fs);
    });
  } catch (e) {
    console.warn('[ForgeErr] profile photo: its backup copy did not follow (the next change tries again)', e);
  }
}

/**
 * F153: the small picture of this photo for the Gym feed, as base64 (`feedPhoto.ts`). null = none can be made: gym mates see the
 * initials. The photo itself is only read. Never throws.
 */
export async function smallProfilePhoto(uri: string): Promise<string | null> {
  try {
    return await feedPhotoWith(rebasePath(uri, presentDocDir()), {
      manipulate: (source) => ImageManipulator.manipulate(source as never) as unknown as ReturnType<FeedPhotoDeps['manipulate']>,
      remove: (file) => FileSystem.deleteAsync(file, { idempotent: true }),
    });
  } catch (e) {
    console.warn('[feed] no small picture could be made of the profile photo', e);
    return null;
  }
}

/** Keep a picked photo, then its backup copy (a failed copy never fails the pick). */
async function keepWithBackup(asset: { uri: string }): Promise<string> {
  const dest = await keepProfilePhoto(asset, deps());
  await renewProfileCopy({ photo: dest });
  return dest;
}

/** Gallery pick (square crop). null when cancelled. */
export async function pickProfilePhoto(): Promise<string | null> {
  const res = await launchFor('profile-photo', () =>
    ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85, allowsEditing: true, aspect: [1, 1] }),
  );
  if (res.canceled || res.assets.length === 0) return null;
  return keepWithBackup(res.assets[0]);
}

/** Camera (square crop). null when cancelled; throws 'camera-denied' when refused. */
export async function takeProfilePhoto(): Promise<string | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error('camera-denied');
  // R-878: a phone with no camera at all says so (choose from the gallery), never "try again".
  if (photoCameraMissing()) throw new Error('camera-missing');
  const res = await launchFor('profile-photo', () =>
    ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85, allowsEditing: true, aspect: [1, 1] }),
  );
  if (res.canceled || res.assets.length === 0) return null;
  return keepWithBackup(res.assets[0]);
}

/** The photo Android's restart left behind (it closed ForgeAI behind the camera), or null. */
export async function keepPendingProfilePhoto(): Promise<string | null> {
  const asset = await takePendingPick('profile-photo');
  return asset ? keepWithBackup(asset) : null;
}

/** Remove the photo: the path first, then the file and its backup copy (R-917). */
export async function removeProfilePhoto(): Promise<void> {
  const saved = (await getProfileExtras()).photoUri;
  await setProfileExtras({ photoUri: null });
  const before = saved && rebasePath(saved, presentDocDir()); // R-1152: as in keepProfilePhoto
  if (before && isOwnProfilePhoto(before)) await FileSystem.deleteAsync(before, { idempotent: true }).catch((e: unknown) => console.warn('[ForgeErr] profile photo: its file stays', e));
  await renewProfileCopy({ photo: null });
}
