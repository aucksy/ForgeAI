/**
 * R-170, R-1295: exercise demo clips — which exercises have one (clips/clipManifest.ts, clips/clipList.ts) and the
 * download-once cache (clips/clipCache.ts), on an in-memory file system. The list itself: clipList.test.ts.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { CATALOG, catalogEntry } from '@/tracker/catalog/exerciseCatalog';
import { pictureChoice } from '@/tracker/catalog/pictureChoice';
import { picturesFor } from '@/tracker/catalog/pictures';
import { clipsOverCap, createClipCache, goneFiles, olderFilm, RETRY_AFTER_MS, staleFiles, type ClipFs } from '@/tracker/clips/clipCache';
import { exerciseOf, goodList, OWN_LIST, setClipList, type ClipList } from '@/tracker/clips/clipList';
import { CLIP_BASE_URL, CLIP_LIST_NAME, clipFor, hasClip, otherFilm } from '@/tracker/clips/clipManifest';

const SITE_LIST = resolve(__dirname, '../../../../deploy/clips/list-1.json');

afterEach(() => setClipList(OWN_LIST));

describe('which exercises have a clip', () => {
  it("the app's own list is the list of the site (deploy/clips/list-1.json; else run: python scripts/clips_site.py app)", () => {
    expect(OWN_LIST).toEqual(JSON.parse(readFileSync(SITE_LIST, 'utf8')));
    expect(CLIP_LIST_NAME).toBe('list-1.json');
  });

  it('every clip belongs to a real library exercise', () => {
    for (const key of Object.keys(OWN_LIST.clips)) expect(catalogEntry(exerciseOf(key))?.key, key).toBe(exerciseOf(key));
  });

  it('builds the file names, links and sizes from the key and its row', () => {
    const row = OWN_LIST.clips.lateral_raise;
    expect(clipFor('lateral_raise')).toEqual({
      key: 'lateral_raise',
      version: row.n,
      clipName: `lateral_raise.v${row.n}.mp4`,
      clipUrl: `${CLIP_BASE_URL}lateral_raise.v${row.n}.mp4`,
      clipBytes: row.mp4,
      posterName: `lateral_raise.v${row.n}.still.webp`,
      posterUrl: `${CLIP_BASE_URL}lateral_raise.v${row.n}.still.webp`,
      posterBytes: row.still,
    });
    expect(CLIP_BASE_URL).toBe('https://clips.mettleup.fit/');
  });

  it('an exercise without a clip has none (it looks as before)', () => {
    expect(clipFor('stomach_vacuum')).toBeNull();
    expect(clipFor(null)).toBeNull();
    expect(clipFor(undefined)).toBeNull();
    expect(clipFor('toString')).toBeNull();
    expect(hasClip('lateral_raise')).toBe(true);
    expect(hasClip('not_in_the_library')).toBe(false);
  });

  it('film or drawings, never both and never neither, also after the list changed', () => {
    const key = 'lateral_raise';
    expect(picturesFor(key)).not.toBeNull();
    expect([hasClip(key), pictureChoice(key)]).toEqual([true, null]);
    const { lateral_raise: _gone, ...rest } = OWN_LIST.clips;
    setClipList({ ...OWN_LIST, rev: OWN_LIST.rev + 1, clips: rest });
    expect(hasClip(key)).toBe(false);
    expect(pictureChoice(key)).toEqual(picturesFor(key));
  });
});

/** The address without the `?t=` that each try adds. */
const plain = (url: string): string => url.replace(/\?t=\d+$/, '');

/** In-memory file system; downloads answer from `remote` (missing = a failed download). */
function memFs(remote: Record<string, string>) {
  const files = new Map<string, string>();
  const calls = { downloads: [] as string[], removed: [] as string[] };
  let online = true;
  const fs: ClipFs = {
    dir: '/docs/exercise-clips/',
    exists: async (p) => (files.get(p) ?? '').length > 0,
    makeDir: async () => undefined,
    download: async (url, path) => {
      calls.downloads.push(url);
      if (!online) throw new Error('offline');
      const body = remote[plain(url)];
      if (body == null) throw new Error('download answered 404');
      files.set(path, body);
    },
    move: async (from, to) => {
      const body = files.get(from);
      if (body == null) throw new Error('no such file');
      files.delete(from);
      files.set(to, body);
    },
    remove: async (p) => {
      calls.removed.push(p);
      files.delete(p);
    },
    list: async (dir) => [...files.keys()].filter((p) => p.startsWith(dir)).map((p) => p.slice(dir.length)),
  };
  return { fs, files, calls, setOnline: (v: boolean) => (online = v) };
}

const lr = clipFor('lateral_raise')!;
const remoteFor = (f = lr) => ({ [f.clipUrl]: 'CLIP', [f.posterUrl]: 'POSTER' });

describe('the clip cache', () => {
  it('downloads once, then answers from the phone (offline too)', async () => {
    const m = memFs(remoteFor());
    const logs: string[] = [];
    const cache = createClipCache(m.fs, (msg) => logs.push(msg));
    expect(await cache.clip(lr)).toBe(`/docs/exercise-clips/${lr.clipName}`);
    expect(await cache.poster(lr)).toBe(`/docs/exercise-clips/${lr.posterName}`);
    m.setOnline(false);
    expect(await cache.clip(lr)).toBe(`/docs/exercise-clips/${lr.clipName}`);
    expect(m.calls.downloads.map(plain)).toEqual([lr.clipUrl, lr.posterUrl]);
    expect(logs).toEqual([]);
  });

  it('a second screen asking at the same time shares the one download', async () => {
    const m = memFs(remoteFor());
    const cache = createClipCache(m.fs, () => undefined);
    const [a, b] = await Promise.all([cache.clip(lr), cache.clip(lr)]);
    expect(a).toBe(b);
    expect(m.calls.downloads.map(plain)).toEqual([lr.clipUrl]);
  });

  it('downloads to a .part file and renames it only when complete', async () => {
    const m = memFs(remoteFor());
    const cache = createClipCache(m.fs, () => undefined);
    await cache.clip(lr);
    expect([...m.files.keys()]).toEqual([`/docs/exercise-clips/${lr.clipName}`]);
  });

  it('no internet: null, the error is logged, no half file is left, and it is not retried at once', async () => {
    const m = memFs(remoteFor());
    m.setOnline(false);
    const logs: string[] = [];
    let t = 1_000_000;
    const cache = createClipCache(m.fs, (msg) => logs.push(msg), () => t);
    expect(await cache.clip(lr)).toBeNull();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatch(/could not be downloaded/);
    expect(m.files.size).toBe(0);
    // A minute later: no new try (one per exercise, not one per visit).
    t += 60_000;
    m.setOnline(true);
    expect(await cache.clip(lr)).toBeNull();
    expect(m.calls.downloads).toHaveLength(1);
    // After the wait: tried again, and it works.
    t += RETRY_AFTER_MS;
    expect(await cache.clip(lr)).toBe(`/docs/exercise-clips/${lr.clipName}`);
    expect(m.calls.downloads).toHaveLength(2);
  });

  it('a missing file on the release (404) answers null and is logged', async () => {
    const m = memFs({ [lr.posterUrl]: 'POSTER' });
    const logs: string[] = [];
    const cache = createClipCache(m.fs, (msg) => logs.push(msg));
    expect(await cache.clip(lr)).toBeNull();
    expect(await cache.poster(lr)).toBe(`/docs/exercise-clips/${lr.posterName}`);
    expect(logs).toHaveLength(1);
  });

  it('two tries for one film ask two addresses, so an old "not there" is never kept; the file has the plain name', async () => {
    const m = memFs(remoteFor());
    m.setOnline(false);
    let t = 5_000_000;
    const cache = createClipCache(m.fs, () => undefined, () => t);
    await cache.clip(lr);
    m.setOnline(true);
    t += RETRY_AFTER_MS;
    await cache.clip(lr);
    expect(m.calls.downloads).toEqual([`${lr.clipUrl}?t=5000000`, `${lr.clipUrl}?t=${5_000_000 + RETRY_AFTER_MS}`]);
    expect([...m.files.keys()]).toEqual([`/docs/exercise-clips/${lr.clipName}`]);
  });

  it('a file with another size than the list says is not kept', async () => {
    const m = memFs(remoteFor());
    m.fs.size = async (p) => (m.files.get(p) ?? '').length;
    const logs: unknown[] = [];
    const cache = createClipCache(m.fs, (_msg, e) => logs.push(e));
    expect(await cache.clip({ ...lr, clipBytes: 3 })).toBeNull();
    expect(String(logs[0])).toMatch(/the file has 4 bytes, the list says 3/);
    expect(m.files.size).toBe(0);
    expect(await cache.poster({ ...lr, posterBytes: 6 })).toBe(`/docs/exercise-clips/${lr.posterName}`);
  });

  it('a newer number: the old film plays until the new one is complete, then the old files go', async () => {
    const dir = '/docs/exercise-clips/';
    const v8 = { ...lr, version: 8, clipName: 'lateral_raise.v8.mp4', clipUrl: 'https://x/8.mp4', clipBytes: undefined, posterName: 'lateral_raise.v8.still.webp', posterUrl: 'https://x/8.webp', posterBytes: undefined };
    const m = memFs({ [v8.posterUrl]: 'POSTER', [v8.clipUrl]: 'NEW' });
    for (const n of ['lateral_raise.v5.mp4', 'lateral_raise.v7.mp4', 'lateral_raise.v7.still.webp', 'lateral_raise.v7.mp4.part', 'deadlift.v1.mp4', 'lateral_raise_x.v1.mp4']) m.files.set(dir + n, 'OLD');
    const cache = createClipCache(m.fs, () => undefined);
    expect(await cache.older(v8)).toBe(`${dir}lateral_raise.v7.mp4`);
    // The small still picture is there first: the old film stays.
    await cache.poster(v8);
    await cache.settled();
    expect(m.files.has(`${dir}lateral_raise.v7.mp4`)).toBe(true);
    expect(await cache.clip(v8)).toBe(`${dir}lateral_raise.v8.mp4`);
    await cache.settled();
    expect([...m.files.keys()].map((p) => p.slice(dir.length)).sort()).toEqual(['deadlift.v1.mp4', 'lateral_raise.v8.mp4', 'lateral_raise.v8.still.webp', 'lateral_raise_x.v1.mp4']);
    expect(await cache.older(v8)).toBeNull();
  });

  it('a film that the phone cannot play goes, is loaded one time more after 5 minutes, and then no more', async () => {
    const m = memFs(remoteFor());
    let t = 1_000_000;
    const cache = createClipCache(m.fs, () => undefined, () => t);
    const path = (await cache.clip(lr))!;
    await cache.broken(path);
    expect(m.files.size).toBe(0);
    expect(await cache.clip(lr)).toBeNull();
    t += RETRY_AFTER_MS;
    expect(await cache.clip(lr)).toBe(path);
    await cache.broken(path);
    t += 10 * RETRY_AFTER_MS;
    expect(await cache.clip(lr)).toBeNull();
    expect(m.calls.downloads).toHaveLength(2);
    // The still picture is another file: it goes on.
    expect(await cache.poster(lr)).not.toBeNull();
  });

  it('staleFiles never touches another exercise whose key starts the same way', () => {
    expect(
      staleFiles(['lateral_raise.v5.mp4', 'lateral_raise.v7.mp4', 'lateral_raise.v7.still.webp', 'lateral_raise_machine.v1.mp4', 'lateral_raise.vX.mp4', 'notes.txt'], {
        ...lr,
        clipName: 'lateral_raise.v7.mp4',
        posterName: 'lateral_raise.v7.still.webp',
      }),
    ).toEqual(['lateral_raise.v5.mp4']);
  });
});

describe('files that the list does not name (R-1295)', () => {
  const list: ClipList = { v: 1, rev: 9, clips: { row: { n: 3, mp4: 1, still: 1 }, squat: { n: 2, mp4: 1, still: 1 } } };

  it('a clip that was taken away, the look of before, a cut-off download and a number that the list went back from go', () => {
    expect(goneFiles(['press.v1.mp4', 'press.v1.still.webp', 'row.v6.webp', 'row.v6.poster.webp', 'row.v3.mp4.part', 'row.v4.mp4', 'row.v3.mp4', 'row.v3.still.webp', '_list.json', '_opened.json'], list)).toEqual([
      'press.v1.mp4', 'press.v1.still.webp', 'row.v6.webp', 'row.v6.poster.webp', 'row.v3.mp4.part', 'row.v4.mp4',
    ]);
  });

  it('an older film stays only until the film of the list is on the phone', () => {
    expect(goneFiles(['squat.v1.mp4', 'squat.v1.still.webp', 'squat.v2.still.webp'], list)).toEqual(['squat.v1.still.webp']);
    expect(goneFiles(['squat.v1.mp4', 'squat.v2.mp4'], list)).toEqual(['squat.v1.mp4']);
  });

  it('olderFilm: the newest film with a lower number, never a picture or a half file', () => {
    const files = { ...lr, version: 7 };
    expect(olderFilm(['lateral_raise.v2.mp4', 'lateral_raise.v10.mp4', 'lateral_raise.v6.still.webp', 'lateral_raise.v5.mp4', 'lateral_raise.v6.mp4.part'], files)).toBe('lateral_raise.v5.mp4');
    expect(olderFilm([], files)).toBeNull();
  });

  it('on the phone: dropGone removes them, and never the film that downloads now', async () => {
    const m = memFs({});
    let go = (): void => undefined;
    m.fs.download = async (_url, path) => {
      m.files.set(path, 'HALF');
      await new Promise<void>((done) => (go = done));
      m.files.set(path, 'WHOLE');
    };
    m.files.set('/docs/exercise-clips/press.v1.mp4', 'OLD');
    const cache = createClipCache(m.fs, () => undefined);
    const film = cache.clip({ ...lr, clipBytes: undefined });
    await new Promise((r) => setTimeout(r, 5));
    await cache.dropGone(OWN_LIST);
    expect([...m.files.keys()]).toEqual([`/docs/exercise-clips/${lr.clipName}.part`]);
    go();
    expect(await film).toBe(`/docs/exercise-clips/${lr.clipName}`);
  });
});

describe('the film follows "Body figure" (design decision 15)', () => {
  const row = { n: 1, mp4: 5, still: 6 };
  const both: ClipList = { v: 1, rev: 999, clips: { lateral_raise: { ...row, n: 7 }, lateral_raise__w: row, deadlift: row } };
  afterEach(() => setClipList(OWN_LIST));

  it('Female: the woman; Male and no pick: the man; only the man is there: the man', () => {
    setClipList(both);
    expect(clipFor('lateral_raise', 'female')).toMatchObject({ key: 'lateral_raise__w', version: 1, clipName: 'lateral_raise__w.v1.mp4', posterName: 'lateral_raise__w.v1.still.webp' });
    expect(clipFor('lateral_raise', 'male')?.clipName).toBe('lateral_raise.v7.mp4');
    expect(clipFor('lateral_raise')?.clipName).toBe('lateral_raise.v7.mp4');
    expect(clipFor('deadlift', 'female')?.clipName).toBe('deadlift.v1.mp4');
    expect(clipFor('sissy_squat', 'female')).toBeNull();
  });

  it('a list that lost only the man: no film for both people, so the drawings show', () => {
    setClipList({ v: 1, rev: 999, clips: { lateral_raise__w: row } });
    expect([clipFor('lateral_raise', 'female'), hasClip('lateral_raise')]).toEqual([null, false]);
    expect(pictureChoice('lateral_raise')).not.toBeNull();
  });

  it('the other person: only when there are two films', () => {
    setClipList(both);
    expect(otherFilm('lateral_raise', 'female')?.key).toBe('lateral_raise');
    expect(otherFilm('lateral_raise', 'male')?.key).toBe('lateral_raise__w');
    expect(otherFilm('deadlift', 'female')).toBeNull();
    expect(otherFilm('deadlift', 'male')).toBeNull();
  });

  it('a list with women is good, a row of an unknown exercise is not taken; no library key ends with __w', () => {
    const known = (k: string) => catalogEntry(k) != null;
    const own: ClipList = { v: 1, rev: 1, clips: { lateral_raise: row } };
    const got = goodList({ v: 1, rev: 2, clips: { lateral_raise: row, lateral_raise__w: row, nothing__w: row } }, known, own);
    expect(Object.keys(got?.clips ?? {})).toEqual(['lateral_raise', 'lateral_raise__w']);
    expect(CATALOG.filter((e) => e.key.endsWith('__w'))).toEqual([]);
  });

  it('only the film of the picked person is asked for; with no internet the kept film of the other one is found, and nothing is downloaded', async () => {
    setClipList(both);
    const man = clipFor('lateral_raise', 'male')!;
    const woman = clipFor('lateral_raise', 'female')!;
    const m = memFs({});
    m.files.set(m.fs.dir + man.clipName, 'MAN');
    const cache = createClipCache(m.fs, () => {});
    expect(await cache.onPhone(man.clipName)).toBe(m.fs.dir + man.clipName);
    expect(await cache.onPhone(woman.clipName)).toBeNull();
    expect(m.calls.downloads).toEqual([]);
  });

  it('the folder limit never takes the film of a woman that is in the workout of now', () => {
    const clips = [{ name: 'lateral_raise__w.v1.mp4', size: 60, openedAt: 1 }, { name: 'deadlift.v1.mp4', size: 60, openedAt: 2 }];
    expect(clipsOverCap(clips, 100, new Set(['lateral_raise']))).toEqual(['deadlift.v1.mp4']);
  });

  it('a list that names both keeps both files; when the woman goes, only that file goes', () => {
    const names = ['lateral_raise.v7.mp4', 'lateral_raise__w.v1.mp4'];
    expect(goneFiles(names, both)).toEqual([]);
    expect(goneFiles(names, { v: 1, rev: 1000, clips: { lateral_raise: both.clips.lateral_raise } })).toEqual(['lateral_raise__w.v1.mp4']);
  });

  it('the page passes the setting (source check)', () => {
    const src = readFileSync(resolve(__dirname, '../../src/tracker/components/ExerciseClip.tsx'), 'utf8');
    expect(src).toContain('useTrackerPrefs((s) => s.bodyFigure)');
    expect(src).toContain('clipFor(catalogKey, figure)');
  });
});

describe('the screens use it (source checks: the screens are device-only)', () => {
  const read = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');
  it('the exercise page shows the clip on Summary and How to; the member\'s own picture wins', () => {
    const page = read('src/app/exercise/[id].tsx');
    expect(page.match(/<ExerciseClip catalogKey=\{ex\.catalogKey\}[^>]*hidden=\{Boolean\(ex\.mediaUri\)\}/g)).toHaveLength(2);
  });
  it('the how-to sheet plays the clip, falling back to the credited drawings', () => {
    const sheet = read('src/tracker/components/ExerciseDemoSheet.tsx');
    expect(sheet).toMatch(/<ExerciseClip/);
    expect(sheet).toMatch(/fallback=\{[\s\S]*<FrameLoop[\s\S]*<DrawingCredit/);
  });
  it('the sheet over the page: only the film in the sheet plays', () => {
    expect(read('src/app/exercise/[id].tsx').match(/<ExerciseClip [^>]*paused=\{demo\}/g)).toHaveLength(2);
    expect(read('src/tracker/components/ExerciseClip.tsx')).toContain('playing={focused && !paused}');
  });
  it('reduce motion shows the still picture only, and the film is not downloaded', () => {
    const clip = read('src/tracker/components/ExerciseClip.tsx');
    expect(clip).toMatch(/useReduceMotion\(\)/);
    expect(clip).toMatch(/useExerciseClip\([^)]*!reduced\)/);
    expect(clip).toMatch(/if \(!moving\) \{\s+setClip\(\{ path: null, done: true \}\);\s+return;/);
  });
  it('each film in the app plays with the same quiet settings, and only two parts play one', () => {
    const src = resolve(__dirname, '../../src');
    const all = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? all(join(dir, d.name)) : /\.tsx?$/.test(d.name) ? [join(dir, d.name)] : []));
    const players = all(src).filter((f) => /\buseVideoPlayer\(|\bcreateVideoPlayer\(/.test(readFileSync(f, 'utf8')));
    expect(players.map((f) => f.slice(src.length + 1).replace(/\\/g, '/')).sort()).toEqual(['tracker/components/ExerciseClip.tsx', 'tracker/components/ExerciseDemoSheet.tsx']);
    for (const f of players) {
      const text = readFileSync(f, 'utf8');
      expect(text, f).toMatch(/quietFilm\b/);
      expect(text, f).toMatch(/<VideoView[\s\S]*?\{\.\.\.FILM_VIEW\}/);
    }
  });
});
