/**
 * R-170: the phone's file system for the exercise clips (clipCache.ts holds the rules).
 * Device-only: the tests use an in-memory stand-in instead.
 */
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

import { useActiveWorkout } from '../store/activeWorkoutStore';
import {
  R947_PHONE_CLIPS,
  createClipCache,
  phoneClipSetup,
  routineClipKeys,
  type ClipCache,
  type ClipFs,
} from './clipCache';

// R-947 switch (clipCache.ts): off = the pre-R-947 folder and no cap.
const setup = phoneClipSetup(R947_PHONE_CLIPS, Platform.OS, FileSystem.documentDirectory, FileSystem.cacheDirectory);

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
  async download(url, path) {
    const res = await FileSystem.downloadAsync(url, path);
    if (res.status !== 200) throw new Error(`download answered ${res.status}`);
  },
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

let shared: ClipCache | null = null;

/** The one clip cache of the app (one download per file, however many screens ask). */
export function clipCache(): ClipCache {
  if (!shared) {
    shared = createClipCache(
      phoneFs,
      (message, error) => console.warn(`[ForgeErr] ${message}`, error ?? ''),
      undefined,
      // R-947 (when switched on): the clips of the workout in progress are never removed by the 200 MB cap.
      setup.cap ? { keepKeys: () => routineClipKeys(useActiveWorkout.getState().exercises) } : {},
    );
  }
  return shared;
}
