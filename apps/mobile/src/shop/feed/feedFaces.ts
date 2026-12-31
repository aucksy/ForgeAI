/**
 * F153 Gym feed: the photos of gym mates on this phone (design D2.2): small JPEG files `<cache>/gym-feed/<person>-<version>.jpg`,
 * at most 300, the oldest out first. The folder itself is the list, so a photo that the phone cleaned away is asked for again.
 * Nothing here throws: a photo that cannot be kept or read shows the initials.
 */
import * as FileSystem from 'expo-file-system/legacy';

import type { FeedPerson, FeedPhoto } from './feedTypes';

export const FEED_FACES_FOLDER = 'gym-feed/';
export const FEED_FACES_MAX = 300;
const NAME = /^(\d{1,16})-(\d{1,9})\.jpg$/;

/** The phone's files, or a stand-in in tests. */
export interface FaceFs {
  /** The app's cache folder, ending in "/"; '' = unknown, then nothing is kept. */
  cacheDir: string;
  list: (dir: string) => Promise<string[]>;
  mkdir: (dir: string) => Promise<void>;
  /** Writes base64. */
  write: (uri: string, base64: string) => Promise<void>;
  /** When the file was written (seconds); 0 = not known. */
  writtenAt: (uri: string) => Promise<number>;
  /** Deletes a file or folder; no error when it is not there. */
  remove: (uri: string) => Promise<void>;
}

/** Person and version of each photo that the phone holds: the `faces` of a question to the server. */
export type FaceVersions = [person: number, v: number][];

export interface FeedFaces {
  /** Reads the folder one time; later calls answer from memory. */
  held: () => Promise<FaceVersions>;
  /** The photos by person, as an address for an image. */
  uris: () => Record<string, string>;
  /** Keeps the photos of an answer; an older photo of the same person goes. */
  save: (photos: readonly FeedPhoto[]) => Promise<void>;
  /** A person of an answer who has no photo now, or another one: the old file goes. */
  tidy: (people: readonly Pick<FeedPerson, 'person' | 'photoV'>[]) => Promise<void>;
  /** The whole folder goes. */
  empty: () => Promise<void>;
}

export function createFeedFaces(fs: () => FaceFs): FeedFaces {
  /** By person; null = the folder was not read yet. */
  let have: Map<number, number> | null = null;
  // One job after the other: a slow save never writes a face back into a folder that was emptied after it.
  let tail: Promise<unknown> = Promise.resolve();
  const next = <T>(job: (f: FaceFs) => Promise<T>, or: T): Promise<T> => {
    const run = tail.then(async () => {
      try {
        const f = fs();
        return f.cacheDir ? await job(f) : or;
      } catch (e) {
        console.warn('[feed] the photos could not be kept', e);
        return or;
      }
    });
    tail = run;
    return run;
  };
  const dir = (f: FaceFs): string => `${f.cacheDir}${FEED_FACES_FOLDER}`;
  const uri = (f: FaceFs, p: number, v: number): string => `${dir(f)}${p}-${v}.jpg`;

  async function read(f: FaceFs): Promise<Map<number, number>> {
    if (have) return have;
    const found = new Map<number, number>();
    // No folder yet: nothing is held.
    for (const name of await f.list(dir(f)).catch(() => [] as string[])) {
      const m = NAME.exec(name);
      if (!m) continue;
      const [p, v] = [Number(m[1]), Number(m[2])];
      const old = found.get(p);
      if (old != null) await f.remove(uri(f, p, Math.min(old, v)));
      found.set(p, Math.max(old ?? 0, v));
    }
    have = found;
    return found;
  }

  async function capped(f: FaceFs, map: Map<number, number>): Promise<void> {
    if (map.size <= FEED_FACES_MAX) return;
    const ages = await Promise.all([...map].map(async ([p, v]) => ({ p, v, at: await f.writtenAt(uri(f, p, v)).catch(() => 0) })));
    for (const x of ages.sort((a, b) => a.at - b.at).slice(0, map.size - FEED_FACES_MAX)) {
      await f.remove(uri(f, x.p, x.v));
      map.delete(x.p);
    }
  }

  return {
    held: () => next(async (f) => [...(await read(f))], []),
    uris: () => {
      const f = fs();
      return Object.fromEntries([...(have ?? [])].map(([p, v]) => [String(p), uri(f, p, v)]));
    },
    save: (photos) =>
      next(async (f) => {
        if (photos.length === 0) return;
        const map = await read(f);
        await f.mkdir(dir(f));
        for (const p of photos) {
          const old = map.get(p.person);
          await f.write(uri(f, p.person, p.v), p.data);
          map.set(p.person, p.v);
          if (old != null && old !== p.v) await f.remove(uri(f, p.person, old));
        }
        await capped(f, map);
      }, undefined),
    tidy: (people) =>
      next(async (f) => {
        const map = await read(f);
        for (const p of people) {
          const v = map.get(p.person);
          if (v == null || v === p.photoV) continue;
          map.delete(p.person);
          await f.remove(uri(f, p.person, v));
        }
      }, undefined),
    empty: () =>
      next(async (f) => {
        // Forgotten first: when the folder cannot be deleted now, no face of it shows.
        have = new Map();
        await f.remove(dir(f));
      }, undefined),
  };
}

export const feedFaces = createFeedFaces(() => ({
  cacheDir: FileSystem.cacheDirectory ?? '',
  list: (d) => FileSystem.readDirectoryAsync(d),
  mkdir: (d) => FileSystem.makeDirectoryAsync(d, { intermediates: true }).catch(() => undefined),
  write: (to, base64) => FileSystem.writeAsStringAsync(to, base64, { encoding: FileSystem.EncodingType.Base64 }),
  writtenAt: async (u) => {
    const info = await FileSystem.getInfoAsync(u);
    return info.exists ? info.modificationTime : 0;
  },
  remove: (u) => FileSystem.deleteAsync(u, { idempotent: true }),
}));
