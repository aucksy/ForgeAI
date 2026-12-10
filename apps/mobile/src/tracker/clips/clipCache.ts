/**
 * R-170: download an exercise's clip once, keep it on the phone, play it offline after that.
 *
 * Files live in the app's own documents folder (`exercise-clips/`), not the cache folder, so
 * Android does not throw them away when space runs low. Each file is downloaded to a `.part` name
 * and renamed only when complete, so a download cut off half-way is never played. When a clip's
 * version changes (manifest v7 for v6), the old files of that exercise are deleted after the new
 * one arrives. A failed download is remembered for a few minutes (one try per exercise, not one
 * per screen visit) and logged; the screen then shows nothing in its place.
 *
 * The file system is passed in (`ClipFs`), so this logic runs in the tests; clipFs.ts is the
 * phone's own.
 *
 * R-947 (family D-14): the folder has a cap (`CLIP_CAP_BYTES`, 200 MB). The time each clip was last
 * opened is kept in the folder (`OPENED_FILE`), and after each download the clips opened longest ago
 * go first until the folder fits. Never removed: the clip just downloaded, one downloading now, and
 * the clips of today's routine (`keepKeys`). A removed clip simply downloads again the next time.
 */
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
 * R-947 is ON HOLD (owner, 10 Dec 2026: "I'll tell you when to fix these data issues"). The phone
 * ships with this switch OFF: the clip folder stays where it always was (the documents folder, on
 * iPhone too) and has no cap, exactly as before R-947. scripts/ci/card_check.py reads this line as
 * the card's switch_proof; test/tracker/r947PhoneOff.test.ts proves "off" keeps the old behaviour.
 */
export const R947_PHONE_CLIPS = false;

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

/** R-947: the most the clip folder may hold (about 350 clips of ~560 KB). */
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

/** The exercise a clip file belongs to (`lateral_raise.v6.poster.webp` -> `lateral_raise`). PURE. */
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
    .filter((c) => !protect.has(c.name) && !keepKeys.has(clipKeyOf(c.name) ?? ''))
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
  /** Local path of the still frame (downloads it the first time); null when it cannot be had. */
  poster(files: ClipFiles): Promise<string | null>;
  /** Local path of the looping clip (downloads it the first time); null when it cannot be had. */
  clip(files: ClipFiles): Promise<string | null>;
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

export function createClipCache(
  fs: ClipFs,
  log: ClipLog,
  now: () => number = () => Date.now(),
  opts: ClipCacheOptions = {},
): ClipCache {
  const inFlight = new Map<string, Promise<string | null>>();
  const failedAt = new Map<string, number>();
  let dirReady: Promise<void> | null = null;
  const cap = opts.capBytes ?? CLIP_CAP_BYTES;
  const capOn = Boolean(fs.size && fs.readText && fs.writeText);
  const indexPath = fs.dir + OPENED_FILE;

  // R-947: last-opened times, read once from the folder; every change is written back in order.
  let opened: Map<string, number> | null = null;
  let work: Promise<void> = Promise.resolve();
  const later = (job: () => Promise<void>): Promise<void> => {
    work = work.then(job).catch((e: unknown) => log('exercise clip: could not keep the clip folder under its cap', e));
    return work;
  };
  const openedTimes = async (): Promise<Map<string, number>> => {
    if (opened) return opened;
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
    opened = map;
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

  const fetchOne = (name: string, url: string, files: ClipFiles): Promise<string | null> => {
    const running = inFlight.get(name);
    if (running) return running;
    const path = fs.dir + name;
    const job = (async () => {
      try {
        if (await fs.exists(path)) {
          markOpened(name, false);
          return path;
        }
        const failed = failedAt.get(name);
        if (failed != null && now() - failed < RETRY_AFTER_MS) return null;
        await ensureDir();
        const part = `${path}.part`;
        await fs.remove(part);
        await fs.download(url, part);
        await fs.move(part, path);
        failedAt.delete(name);
        void later(() => tidy(files));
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
    poster: (files) => fetchOne(files.posterName, files.posterUrl, files),
    clip: (files) => fetchOne(files.clipName, files.clipUrl, files),
    settled: () => work,
  };
}
