/**
 * R-1295: which exercises have a clip. Three copies of one list (deploy/clips/list-1.json):
 *  - the app's own, from its build (clipList.generated.ts): the start, and the reserve;
 *  - the kept one on the phone (`_list.json` in the clips folder): the last good read of the site;
 *  - the site's, read when an exercise or a workout opens and the last good read is older than 24 hours.
 * The one with the highest `rev` counts. So a new clip shows with no app update, and a wrong clip is gone a day later.
 * A read that fails is quiet: the last good list stays.
 *
 * One current list in memory for the whole app: clipFor() (clipManifest.ts) and useClipList() read it. No native
 * imports: the phone's own files and network come in from clipFs.ts.
 */
import { OWN_CLIP_LIST } from './clipList.generated';

export interface ClipRow {
  /** The number of the clip: `<key>.v<n>.mp4`. */
  n: number;
  /** Bytes of the film. */
  mp4: number;
  /** Bytes of the still picture. */
  still: number;
}

export interface ClipList {
  v: 1;
  rev: number;
  clips: Readonly<Record<string, ClipRow>>;
}

/** The last good read is good for this long. */
export const LIST_GOOD_MS = 24 * 60 * 60 * 1000;
/** A read that failed is not tried again for this long. */
export const LIST_RETRY_MS = 5 * 60 * 1000;
/** The kept list, in the clips folder. */
export const LIST_FILE = '_list.json';

export const OWN_LIST: ClipList = OWN_CLIP_LIST;

/** The end of the key of a woman's film: `bench_press__w` (design decision 15). No library key ends like this. */
export const WOMAN = '__w';

/** The exercise of a row or a file: `bench_press__w` -> `bench_press`. PURE. */
export function exerciseOf(key: string): string {
  return key.endsWith(WOMAN) ? key.slice(0, -WOMAN.length) : key;
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isCount = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1;

/**
 * A list as it may be used, or null when it is refused: not a list, another `v`, no whole `rev`, or (after the bad and
 * unknown rows are out) fewer than half of the clips of the app's own list. A bad row takes only its own exercise out. PURE.
 */
export function goodList(raw: unknown, isKnown: (key: string) => boolean, own: ClipList = OWN_LIST): ClipList | null {
  if (!isObject(raw) || raw.v !== 1 || !isCount(raw.rev) || !isObject(raw.clips)) return null;
  const clips: Record<string, ClipRow> = {};
  for (const [key, row] of Object.entries(raw.clips)) {
    if (!isKnown(exerciseOf(key)) || !isObject(row) || !isCount(row.n) || !isCount(row.mp4) || !isCount(row.still)) continue;
    clips[key] = { n: row.n, mp4: row.mp4, still: row.still };
  }
  if (Object.keys(clips).length * 2 < Object.keys(own.clips).length) return null;
  return { v: 1, rev: raw.rev, clips };
}

/** The list that counts: the highest `rev`. The same `rev`: the app's own, then the kept one. PURE. */
export function pickList(own: ClipList, kept: ClipList | null, site: ClipList | null = null): ClipList {
  let best = own;
  for (const l of [kept, site]) if (l && l.rev > best.rev) best = l;
  return best;
}

/** Is it time to read the site again? Also when the phone's clock was set back. PURE. */
export function listIsOld(at: number | null, now: number): boolean {
  return at == null || at > now || now - at >= LIST_GOOD_MS;
}

// ---------- the one current list ----------

let current: ClipList = OWN_LIST;
const watchers = new Set<() => void>();

export function currentClipList(): ClipList {
  return current;
}

export function setClipList(list: ClipList): void {
  if (list === current) return;
  current = list;
  for (const f of [...watchers]) f();
}

export function watchClipList(f: () => void): () => void {
  watchers.add(f);
  return () => void watchers.delete(f);
}

// ---------- reading ----------

export interface ClipListSource {
  /** The kept file's text; null when there is none. */
  readKept(): Promise<string | null>;
  writeKept(text: string): Promise<void>;
  /** The text of the list on the site; throws when there is no good answer. */
  readSite(): Promise<string>;
  isKnown(key: string): boolean;
  log(message: string, error?: unknown): void;
  now(): number;
  /** A list of the site or the phone is in use: files that it does not name can go. */
  onList?(list: ClipList): void;
}

export interface ClipListReader {
  /** The kept list is in use after this (one read in an app start). Never rejects. */
  kept(): Promise<void>;
  /** Reads the site when the last good read is older than 24 hours. Never rejects. */
  refresh(): Promise<void>;
}

export function createClipListReader(src: ClipListSource): ClipListReader {
  let keptRead: Promise<void> | null = null;
  let siteRead: Promise<void> | null = null;
  let goodAt: number | null = null;
  let failedAt: number | null = null;

  const readKept = async (): Promise<void> => {
    try {
      const text = await src.readKept();
      if (!text) return;
      const saved: unknown = JSON.parse(text);
      const list = isObject(saved) ? goodList(saved.list, src.isKnown) : null;
      if (!list) throw new Error('the kept list is not valid');
      // The time counts only with a list that can be used: without one the site is read at once.
      if (isObject(saved) && typeof saved.at === 'number') goodAt = saved.at;
      setClipList(pickList(currentClipList(), list));
      src.onList?.(currentClipList());
    } catch (e) {
      src.log('exercise clip: the kept list of clips could not be read (the list of the app counts)', e);
    }
  };

  const readSite = async (): Promise<void> => {
    try {
      const list = goodList(JSON.parse(await src.readSite()), src.isKnown);
      if (!list) throw new Error('the list of the site is not valid');
      goodAt = src.now();
      failedAt = null;
      const use = pickList(currentClipList(), list);
      setClipList(use);
      src.onList?.(use);
      await src.writeKept(JSON.stringify({ at: goodAt, list: use }));
    } catch (e) {
      failedAt = src.now();
      src.log('exercise clip: the list of clips could not be read from the site (the last good list stays)', e);
    }
  };

  const kept = (): Promise<void> => (keptRead ??= readKept());
  return {
    kept,
    refresh: async () => {
      await kept();
      if (siteRead) return siteRead;
      const t = src.now();
      if (!listIsOld(goodAt, t)) return;
      if (failedAt != null && t >= failedAt && t - failedAt < LIST_RETRY_MS) return;
      siteRead = readSite().finally(() => {
        siteRead = null;
      });
      return siteRead;
    },
  };
}
