/**
 * R-170: download an exercise's clip once, keep it on the phone, play it offline after that.
 *
 * Files live in the folder `exercise-clips/` (clipDirFor). Each file is downloaded to a `.part` name
 * and renamed only when it is complete and has the size that the list says, so a download cut off
 * half-way is never played. When a clip gets a new number, the newest older film plays until the new
 * film is complete; then the old files of that exercise are deleted. A failed download is remembered
 * for a few minutes (one try per exercise, not one per screen visit) and logged; the screen then
 * shows the drawings in its place.
 *
 * R-1295: each try asks a new address (`?t=<time>`), because the answer "not there" of our site can
 * carry "keep for one year": without it the phone would never see a film that comes later.
 *
 * The file system is passed in (`ClipFs`), so this logic runs in the tests; clipFs.ts is the
 * phone's own.
 *
 * R-947 (family D-14): the folder has a cap (`CLIP_CAP_BYTES`, 200 MB). The time each clip was last
 * opened is kept in the folder (`OPENED_FILE`), and after each download the clips opened longest ago
 * go first until the folder fits. Never removed: the clip just downloaded, one downloading now, and
 * the clips of today's routine (`keepKeys`). A removed clip simply downloads again the next time.
 */
import { exerciseOf, type ClipList } from './clipList';
import type { ClipFiles } from './clipManifest';

export interface ClipFs {
  /** Folder for the clips, ending in '/'. */
  dir: string;
  /** True when the file is there and not empty. */
  exists(path: string): Promise<boolean>;
  makeDir(path: string): Promise<void>;
  /** Download `url` to `path`; throws on a network error or a non-200 answer. */
  download(url: string, path: string): Promise<void>;
  move(from: string, to: string): Promise<void>;
  remove(path: string): Promise<void>;
  /** File names in the folder (empty when it does not exist). */
  list(dir: string): Promise<string[]>;
  /** R-947: bytes of the file (0 when missing). Without it there is no cap. */
  size?(path: string): Promise<number>;
  /** R-947: a small text file (null when missing), for the last-opened times. */
  readText?(path: string): Promise<string | null>;
  writeText?(path: string, text: string): Promise<void>;
}

export type ClipLog = (message: string, error?: unknown) => void;

/** A failed download is not tried again for this long (the next visit after it tries again). */
export const RETRY_AFTER_MS = 5 * 60 * 1000;

/**
 * R-947, the clip part: ON since R-1295 (his start message of 23 Dec 2026 is the yes). The clip folder has its limit,
 * and on the iPhone it stands in the caches folder, so clips never go into the member's iCloud backup.
 */
export const R947_PHONE_CLIPS = true;

/** R-947: the phone's clip folder and whether it is capped, for the switch's state. PURE. */
export function phoneClipSetup(
  on: boolean,
  os: string,
  documentDir: string | null | undefined,
  cacheDir: string | null | undefined,
): { dir: string; cap: boolean } {
  if (!on) return { dir: `${documentDir ?? ''}exercise-clips/`, cap: false };
  return { dir: clipDirFor(os, documentDir, cacheDir), cap: true };
}

/** R-947: the most the clip folder may hold (about 700 clips of ~280 KB). */
export const CLIP_CAP_BYTES = 200 * 1024 * 1024;

/**
 * R-947: where the clips live. Android: the app's documents folder (Android does not throw it away
 * when space runs low). iPhone: the caches folder, because iPhone backs up the documents folder to
 * iCloud and clips are not the member's data (they download again); iPhone may empty the caches
 * folder when the phone is full, and a clip then simply downloads again. PURE.
 */
export function clipDirFor(os: string, documentDir: string | null | undefined, cacheDir: string | null | undefined): string {
  const base = os === 'ios' ? (cacheDir ?? documentDir) : documentDir;
  return `${base ?? ''}exercise-clips/`;
}

/** R-947: the exercises of the workout in progress, whose clips the cap never removes. PURE. */
export function routineClipKeys(exercises: readonly { catalogKey?: string | null }[] | null | undefined): string[] {
  const out = new Set<string>();
  for (const e of exercises ?? []) if (e && typeof e.catalogKey === 'string' && e.catalogKey) out.add(e.catalogKey);
  return [...out];
}

/** R-947: last-opened time of each clip file, kept beside the clips. */
export const OPENED_FILE = '_opened.json';

/** The exercise a clip file belongs to (`lateral_raise.v7.still.webp` -> `lateral_raise`). PURE. */
export function clipKeyOf(name: string): string | null {
  const m = /^(.+?)\.v\d+\./.exec(name);
  return m ? m[1] : null;
}

export interface ClipOnPhone {
  name: string;
  size: number;
  /** Epoch ms it was last shown; null = not since the cap came (counts as the oldest). */
  openedAt: number | null;
}

/**
 * R-947: which clips to remove so the folder fits in `cap`: opened longest ago first; never a clip
 * of `keepKeys` (today's routine) or a `protect`ed file. It may still be over when only those are
 * left (they are needed today). PURE.
 */
export function clipsOverCap(
  clips: readonly ClipOnPhone[],
  cap: number,
  keepKeys: ReadonlySet<string>,
  protect: ReadonlySet<string> = new Set(),
): string[] {
  let total = clips.reduce((sum, c) => sum + Math.max(0, c.size), 0);
  if (total <= cap) return [];
  const candidates = clips
    .filter((c) => !protect.has(c.name) && !keepKeys.has(exerciseOf(clipKeyOf(c.name) ?? '')))
    .sort((a, b) => (a.openedAt ?? -Infinity) - (b.openedAt ?? -Infinity) || a.name.localeCompare(b.name));
  const out: string[] = [];
  for (const c of candidates) {
    if (total <= cap) break;
    out.push(c.name);
    total -= Math.max(0, c.size);
  }
  return out;
}

export interface ClipCache {
  /** Local path of the still picture (downloads it the first time); null when it cannot be had. */
  poster(files: ClipFiles): Promise<string | null>;
  /** Local path of the looping film (downloads it the first time); null when it cannot be had. */
  clip(files: ClipFiles): Promise<string | null>;
  /** The file when it is on the phone; never downloads (the film of the other person, with no internet). */
  onPhone(name: string): Promise<string | null>;
  /** The newest film with an older number that is on the phone, for the time until the new film is complete. */
  older(files: ClipFiles): Promise<string | null>;
  /** The phone could not play this file: it goes, and is loaded one time more after 5 minutes. */
  broken(path: string): Promise<void>;
  /** Files that the list does not name go (a clip that was taken away, the look of before, a cut-off download). */
  dropGone(list: ClipList): Promise<void>;
  /** Resolves when the folder's tidy-up and cap work so far is done (tests). */
  settled(): Promise<void>;
}

export interface ClipCacheOptions {
  /** Default CLIP_CAP_BYTES. */
  capBytes?: number;
  /** Exercises of today's routine: their clips are never removed by the cap. */
  keepKeys?: () => readonly string[];
}

/** Old files of this exercise (another version, or a `.part` left by a cut-off download). PURE. */
export function staleFiles(names: readonly string[], files: ClipFiles): string[] {
  const prefix = `${files.key}.v`;
  const keep = new Set([files.clipName, files.posterName]);
  return names.filter((n) => {
    if (!n.startsWith(prefix)) return false;
    // `lateral_raise.v6.webp` must not match a key that merely starts the same way
    // (`lateral_raise_machine.v1.webp` starts with `lateral_raise_`, never with `lateral_raise.v`).
    if (!/^\d+\./.test(n.slice(prefix.length))) return false;
    if (keep.has(n)) return false;
    return true;
  });
}

/** `<key>.v<number>.mp4` or `<key>.v<number>.still.webp`: a file of today's kind. */
const CLIP_FILE = /^(.+?)\.v(\d+)\.(mp4|still\.webp)$/;

/**
 * R-1295: the files that go when a list is in use: of an exercise that is not in the list, of another kind (the look of
 * before), a cut-off download, and of another number than the list's. One exception: an older film stays until the
 * film of the list is on the phone, because it plays until then. PURE.
 */
export function goneFiles(names: readonly string[], list: ClipList): string[] {
  const here = new Set(names);
  return names.filter((name) => {
    const key = clipKeyOf(name);
    if (!key) return false;
    const m = CLIP_FILE.exec(name);
    const row = Object.prototype.hasOwnProperty.call(list.clips, key) ? list.clips[key] : null;
    if (!m || !row) return true;
    const n = Number(m[2]);
    if (n === row.n) return false;
    return n > row.n || m[3] !== 'mp4' || here.has(`${key}.v${row.n}.mp4`);
  });
}

/** R-1295: the newest film of this exercise with an older number, or null. PURE. */
export function olderFilm(names: readonly string[], files: ClipFiles): string | null {
  let best: { name: string; n: number } | null = null;
  for (const name of names) {
    const m = CLIP_FILE.exec(name);
    if (!m || m[1] !== files.key || m[3] !== 'mp4') continue;
    const n = Number(m[2]);
    if (n < files.version && (!best || n > best.n)) best = { name, n };
  }
  return best?.name ?? null;
}

export function createClipCache(
  fs: ClipFs,
  log: ClipLog,
  now: () => number = () => Date.now(),
  opts: ClipCacheOptions = {},
): ClipCache {
  const inFlight = new Map<string, Promise<string | null>>();
  const failedAt = new Map<string, number>();
  /** How often the phone could not play a file, in this app start. */
  const brokenTimes = new Map<string, number>();
  let dirReady: Promise<void> | null = null;
  const cap = opts.capBytes ?? CLIP_CAP_BYTES;
  const capOn = Boolean(fs.size && fs.readText && fs.writeText);
  const indexPath = fs.dir + OPENED_FILE;

  // R-947: last-opened times, in a file in the folder; every change is written back in order. Read each time, never
  // held in memory: "Erase this phone" takes the file away, and the old times must not come back with the next clip.
  let work: Promise<void> = Promise.resolve();
  const later = (job: () => Promise<void>): Promise<void> => {
    work = work.then(job).catch((e: unknown) => log('exercise clip: could not keep the clip folder under its cap', e));
    return work;
  };
  const openedTimes = async (): Promise<Map<string, number>> => {
    const map = new Map<string, number>();
    try {
      const raw = await fs.readText!(indexPath);
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) if (typeof v === 'number' && Number.isFinite(v)) map.set(k, v);
      }
    } catch (e) {
      log('exercise clip: the last-opened list could not be read (all clips count as old)', e);
    }
    return map;
  };
  const writeOpened = async (map: Map<string, number>) => {
    await fs.writeText!(indexPath, JSON.stringify(Object.fromEntries(map)));
  };
  // Downloaded or opened, but its time is not in the map yet (the queue runs behind): never removed.
  const marking = new Map<string, number>();
  const markOpened = (name: string, downloaded: boolean) => {
    if (!capOn) return;
    const at = now();
    marking.set(name, (marking.get(name) ?? 0) + 1);
    void later(async () => {
      const map = await openedTimes();
      map.set(name, at);
      const left = (marking.get(name) ?? 1) - 1;
      if (left > 0) marking.set(name, left);
      else marking.delete(name);
      if (downloaded) await trim(name, map);
      await writeOpened(map);
    });
  };
  const trim = async (justGot: string, map: Map<string, number>) => {
    const names = await fs.list(fs.dir);
    const clips: ClipOnPhone[] = [];
    for (const n of names) {
      if (n === OPENED_FILE || n.endsWith('.part') || !clipKeyOf(n)) continue;
      clips.push({ name: n, size: await fs.size!(fs.dir + n), openedAt: map.get(n) ?? null });
    }
    const protect = new Set<string>([justGot, ...inFlight.keys(), ...marking.keys()]);
    const keep = new Set(opts.keepKeys?.() ?? []);
    for (const n of clipsOverCap(clips, cap, keep, protect)) {
      await fs.remove(fs.dir + n);
      map.delete(n);
    }
    // Forget files that are no longer on the phone.
    const here = new Set(names);
    for (const k of [...map.keys()]) if (!here.has(k)) map.delete(k);
  };

  const ensureDir = () => {
    if (!dirReady) {
      dirReady = fs.makeDir(fs.dir).catch((e: unknown) => {
        dirReady = null;
        throw e;
      });
    }
    return dirReady;
  };

  const tidy = async (files: ClipFiles) => {
    try {
      const names = await fs.list(fs.dir);
      for (const n of staleFiles(names, files)) {
        // A `.part` of the file being downloaded right now is not stale yet.
        if (inFlight.has(n.replace(/\.part$/, ''))) continue;
        await fs.remove(fs.dir + n);
      }
    } catch (e) {
      log(`exercise clip: could not tidy old files of ${files.key}`, e);
    }
  };

  const fetchOne = (name: string, url: string, bytes: number | undefined, files: ClipFiles): Promise<string | null> => {
    const running = inFlight.get(name);
    if (running) return running;
    const path = fs.dir + name;
    const job = (async () => {
      try {
        // The phone could not play it two times: no more tries until the app starts again.
        if ((brokenTimes.get(name) ?? 0) >= 2) return null;
        if (await fs.exists(path)) {
          markOpened(name, false);
          return path;
        }
        const failed = failedAt.get(name);
        if (failed != null && now() - failed < RETRY_AFTER_MS) return null;
        await ensureDir();
        const part = `${path}.part`;
        await fs.remove(part);
        await fs.download(`${url}?t=${now()}`, part);
        if (bytes != null && fs.size) {
          const got = await fs.size(part);
          if (got !== bytes) throw new Error(`the file has ${got} bytes, the list says ${bytes}`);
        }
        await fs.move(part, path);
        failedAt.delete(name);
        // Only the new film takes the old files away: the small still picture is there much earlier.
        if (name === files.clipName) void later(() => tidy(files));
        markOpened(name, true);
        return path;
      } catch (e) {
        failedAt.set(name, now());
        log(`exercise clip: ${name} could not be downloaded (no internet, or the file is missing)`, e);
        try {
          await fs.remove(`${path}.part`);
        } catch (cleanup) {
          log(`exercise clip: could not remove the cut-off download of ${name}`, cleanup);
        }
        return null;
      } finally {
        inFlight.delete(name);
      }
    })();
    inFlight.set(name, job);
    return job;
  };

  return {
    poster: (files) => fetchOne(files.posterName, files.posterUrl, files.posterBytes, files),
    clip: (files) => fetchOne(files.clipName, files.clipUrl, files.clipBytes, files),
    onPhone: async (name) => {
      try {
        if (!(await fs.exists(fs.dir + name))) return null;
        markOpened(name, false);
        return fs.dir + name;
      } catch (e) {
        log(`exercise clip: could not look for ${name}`, e);
        return null;
      }
    },
    older: async (files) => {
      try {
        const name = olderFilm(await fs.list(fs.dir), files);
        if (!name) return null;
        markOpened(name, false);
        return fs.dir + name;
      } catch (e) {
        log(`exercise clip: could not look for an older film of ${files.key}`, e);
        return null;
      }
    },
    broken: async (path) => {
      const name = path.slice(fs.dir.length);
      failedAt.set(name, now());
      brokenTimes.set(name, (brokenTimes.get(name) ?? 0) + 1);
      try {
        await fs.remove(path);
      } catch (e) {
        log(`exercise clip: could not remove ${name}, which the phone cannot play`, e);
      }
    },
    dropGone: (list) =>
      later(async () => {
        for (const n of goneFiles(await fs.list(fs.dir), list)) {
          if (inFlight.has(n.replace(/\.part$/, ''))) continue;
          await fs.remove(fs.dir + n);
        }
      }),
    settled: () => work,
  };
}
