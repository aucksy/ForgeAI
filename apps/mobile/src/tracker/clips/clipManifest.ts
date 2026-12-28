/**
 * R-170, R-1295: the exercise demo clips, and where each one is downloaded from.
 *
 * A clip is a short looping film of the grey 3D athlete doing the exercise. It is NOT bundled in the app: the files
 * sit on our own site (deploy/clips) and the phone downloads them the first time the member opens that exercise, then
 * keeps them (clipCache.ts).
 *
 * ADDING A CLIP needs no app update: `python scripts/clips_site.py add …` writes one row in deploy/clips/list-1.json,
 * and each phone reads that list again after 24 hours (clipList.ts). A newer number of a clip is the same one-row change.
 *
 * PURE: no native imports, so the tests can read it.
 */
import type { BodyFigure } from '../catalog/bodyMapPaths';
import { currentClipList, WOMAN } from './clipList';

/** Our own site for the clips: files only (deploy/clips/wrangler.jsonc). */
export const CLIP_BASE_URL = 'https://clips.mettleup.fit/';

/** The list of clips on the site (the same file as deploy/clips/list-1.json). */
export const CLIP_LIST_NAME = 'list-1.json';

let base = CLIP_BASE_URL;

/** The address that the clips come from now. */
export function clipBase(): string {
  return base;
}

/** A test build only (clipFs.ts): the clips come from the test machine. */
export function setClipBase(url: string): void {
  base = url;
}

export interface ClipFiles {
  key: string;
  version: number;
  /** The looping film (about 280 KB). */
  clipName: string;
  clipUrl: string;
  /** The size that the list promises: a file with another size is not kept. */
  clipBytes?: number;
  /** The first picture of the film (about 20 KB): shown while the film downloads, and alone under "reduce motion". */
  posterName: string;
  posterUrl: string;
  posterBytes?: number;
}

/**
 * The files for an exercise's clip in the current list, or null when it has no clip (it looks as before). `figure` = the
 * member's "Body figure": the woman's film has a row of its own (`<key>__w`); without that row the man's film counts.
 * The row of the man says if the exercise has a film at all (a list that lost only his row shows the drawings).
 */
export function clipFor(catalogKey: string | null | undefined, figure: BodyFigure = 'male'): ClipFiles | null {
  if (!catalogKey) return null;
  const man = filesOf(catalogKey);
  return man && figure === 'female' ? filesOf(catalogKey + WOMAN) ?? man : man;
}

/** The film of the other person, for a phone with no internet that has only that one. Null when there is none. */
export function otherFilm(catalogKey: string | null | undefined, figure: BodyFigure): ClipFiles | null {
  const mine = clipFor(catalogKey, figure);
  const other = clipFor(catalogKey, figure === 'female' ? 'male' : 'female');
  return mine && other && other.key !== mine.key ? other : null;
}

function filesOf(key: string): ClipFiles | null {
  const clips = currentClipList().clips;
  if (!Object.prototype.hasOwnProperty.call(clips, key)) return null;
  const row = clips[key];
  const clipName = `${key}.v${row.n}.mp4`;
  const posterName = `${key}.v${row.n}.still.webp`;
  return {
    key,
    version: row.n,
    clipName,
    clipUrl: base + clipName,
    clipBytes: row.mp4,
    posterName,
    posterUrl: base + posterName,
    posterBytes: row.still,
  };
}

/** True when the exercise has a clip in the current list. */
export function hasClip(catalogKey: string | null | undefined): boolean {
  return clipFor(catalogKey) != null;
}
