/**
 * R-170: the phone's file system for the exercise clips (clipCache.ts holds the rules).
 * Device-only: the tests use an in-memory stand-in instead.
 */
import * as FileSystem from 'expo-file-system/legacy';
import { AppState, Platform } from 'react-native';

import { fetchWithTimeout } from '@/lib/fetchTimeout';

import { catalogEntry } from '../catalog/exerciseCatalog';
import { useActiveWorkout } from '../store/activeWorkoutStore';
import {
  R947_PHONE_CLIPS,
  createClipCache,
  phoneClipSetup,
  routineClipKeys,
  type ClipCache,
  type ClipFs,
} from './clipCache';
import { LIST_FILE, createClipListReader, type ClipListReader } from './clipList';
import { CLIP_LIST_NAME, clipBase } from './clipManifest';

// R-947 switch (clipCache.ts): off = the pre-R-947 folder and no cap.
const setup = phoneClipSetup(R947_PHONE_CLIPS, Platform.OS, FileSystem.documentDirectory, FileSystem.cacheDirectory);

/**
 * R-1142: FOREGROUND, because the default is a background download, which iPhone keeps waiting for days on a silent line:
 * the how-to then stays a grey box. This kind stops after 60 seconds without data (not 60 seconds in all). Android always
 * stops like that and does not use the value.
 */
async function downloadOnce(url: string, path: string): Promise<void> {
  const res = await FileSystem.downloadAsync(url, path, { sessionType: FileSystem.FileSystemSessionType.FOREGROUND });
  if (res.status !== 200) throw new Error(`download answered ${res.status}`);
}

/**
 * R-1142, iPhone: the phone cuts a foreground download when the member leaves the app, and the failure would hide the clip
 * for 5 minutes (clipCache.ts RETRY_AFTER_MS). So a download that failed after she left starts one more time when the app
 * is in front again. A second failure, or one with the app in front all the time, ends as before.
 */
async function downloadOnIphone(url: string, path: string): Promise<void> {
  let left = AppState.currentState === 'background';
  let isBack: (() => void) | null = null;
  const sub = AppState.addEventListener('change', (state) => {
    if (state === 'background') left = true;
    if (state === 'active') isBack?.();
  });
  try {
    try {
      await downloadOnce(url, path);
    } catch (e) {
      if (!left) throw e;
      console.warn('[clips] the download stopped while the app was away; one more try', e);
      if (AppState.currentState !== 'active') {
        await new Promise<void>((done) => {
          isBack = done;
        });
      }
      await FileSystem.deleteAsync(path, { idempotent: true });
      await downloadOnce(url, path);
    }
  } finally {
    sub.remove();
  }
}

const baseFs: ClipFs = {
  // R-947 (when switched on): on iPhone the caches folder, so clips never go into the member's iCloud backup.
  dir: setup.dir,
  async exists(path) {
    const info = await FileSystem.getInfoAsync(path);
    return info.exists && !info.isDirectory && (info.size ?? 0) > 0;
  },
  async makeDir(path) {
    const info = await FileSystem.getInfoAsync(path);
    if (!info.exists) await FileSystem.makeDirectoryAsync(path, { intermediates: true });
  },
  download: (url, path) => (Platform.OS === 'ios' ? downloadOnIphone(url, path) : downloadOnce(url, path)),
  move: (from, to) => FileSystem.moveAsync({ from, to }),
  remove: (path) => FileSystem.deleteAsync(path, { idempotent: true }),
  async list(dir) {
    const info = await FileSystem.getInfoAsync(dir);
    if (!info.exists) return [];
    return FileSystem.readDirectoryAsync(dir);
  },
};

// R-947 (when switched on): sizes and the last-opened list, so the folder keeps under its 200 MB cap
// (clipCache.ts). Without them createClipCache has no cap.
const capFs: Pick<ClipFs, 'size' | 'readText' | 'writeText'> = {
  async size(path) {
    const info = await FileSystem.getInfoAsync(path);
    return info.exists && !info.isDirectory ? (info.size ?? 0) : 0;
  },
  async readText(path) {
    const info = await FileSystem.getInfoAsync(path);
    if (!info.exists) return null;
    return FileSystem.readAsStringAsync(path);
  },
  writeText: (path, text) => FileSystem.writeAsStringAsync(path, text),
};

const phoneFs: ClipFs = setup.cap ? { ...baseFs, ...capFs } : baseFs;

const log = (message: string, error?: unknown): void => console.warn(`[ForgeErr] ${message}`, error ?? '');

/**
 * R-1295, iPhone: the clips stood in the documents folder before, which goes into the iCloud backup. They are in the
 * caches folder now, so the old folder goes (it holds app files only). Android has one folder, then and now.
 */
async function dropOldFolder(): Promise<void> {
  const old = `${FileSystem.documentDirectory ?? ''}exercise-clips/`;
  if (!FileSystem.documentDirectory || old === setup.dir) return;
  await FileSystem.deleteAsync(old, { idempotent: true }).catch((e: unknown) => log('exercise clip: the old folder could not be removed', e));
}

let shared: ClipCache | null = null;

/** The one clip cache of the app (one download per file, however many screens ask). */
export function clipCache(): ClipCache {
  if (!shared) {
    void dropOldFolder();
    shared = createClipCache(
      phoneFs,
      log,
      undefined,
      // R-947 (when switched on): the clips of the workout in progress are never removed by the 200 MB cap.
      setup.cap ? { keepKeys: () => routineClipKeys(useActiveWorkout.getState().exercises) } : {},
    );
  }
  return shared;
}

/** The list is small (about 5 KB): no answer after this long is no answer. */
const LIST_LIMIT_MS = 15_000;

let lists: ClipListReader | null = null;

/** The one reader of the list of clips: the kept list on the phone, and the site one time in 24 hours. */
export function clipLists(): ClipListReader {
  if (!lists) {
    lists = createClipListReader({
      readKept: () => capFs.readText!(setup.dir + LIST_FILE),
      writeKept: async (text) => {
        await baseFs.makeDir(setup.dir);
        await capFs.writeText!(setup.dir + LIST_FILE, text);
      },
      // `?t=`: past the phone's web cache, as for the films.
      readSite: async () => {
        const res = await fetchWithTimeout(`${clipBase()}${CLIP_LIST_NAME}?t=${Date.now()}`, {}, LIST_LIMIT_MS);
        if (res.status !== 200) throw new Error(`the site answered ${res.status}`);
        return res.text();
      },
      isKnown: (key) => catalogEntry(key) != null,
      log,
      now: () => Date.now(),
      onList: (list) => void clipCache().dropGone(list),
    });
  }
  return lists;
}
