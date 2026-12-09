/**
 * R-947 (family D-14, finding FN-L8-phone-tracker-engine-01): exercise clips used to stay on the
 * phone for ever. Now the clip folder has a cap (200 MB); past it, the clips opened longest ago go
 * first. A clip for today's routine and the one just downloaded are never removed.
 */
import { describe, expect, it } from 'vitest';

import { CLIP_CAP_BYTES, clipsOverCap, createClipCache, type ClipFs } from '@/tracker/clips/clipCache';
import type { ClipFiles } from '@/tracker/clips/clipManifest';

const MB = 1024 * 1024;
const DIR = '/docs/exercise-clips/';

const files = (key: string): ClipFiles => ({
  key,
  version: 1,
  clipName: `${key}.v1.webp`,
  clipUrl: `https://cdn/${key}.v1.webp`,
  posterName: `${key}.v1.poster.webp`,
  posterUrl: `https://cdn/${key}.v1.poster.webp`,
});

/** In-memory phone files with sizes; every download is `size` bytes. */
function sizedFs(size: number) {
  const disk = new Map<string, number>();
  const texts = new Map<string, string>();
  const fs: ClipFs = {
    dir: DIR,
    exists: async (p) => (disk.get(p) ?? 0) > 0,
    makeDir: async () => undefined,
    download: async (_url, path) => {
      disk.set(path, size);
    },
    move: async (from, to) => {
      disk.set(to, disk.get(from) ?? 0);
      disk.delete(from);
    },
    remove: async (p) => {
      disk.delete(p);
    },
    list: async (dir) => [...disk.keys()].filter((p) => p.startsWith(dir)).map((p) => p.slice(dir.length)),
    size: async (p) => disk.get(p) ?? 0,
    readText: async (p) => texts.get(p) ?? null,
    writeText: async (p, t) => {
      texts.set(p, t);
    },
  };
  return { fs, disk, texts };
}

describe('R-947: the exercise clip folder has a cap', () => {
  it('the cap is 200 MB (about 350 clips)', () => {
    expect(CLIP_CAP_BYTES).toBe(200 * MB);
  });

  it('picks the clips opened longest ago until the folder fits (PURE)', () => {
    const out = clipsOverCap(
      [
        { name: 'a.v1.webp', size: 80 * MB, openedAt: 300 },
        { name: 'b.v1.webp', size: 80 * MB, openedAt: 100 },
        { name: 'c.v1.webp', size: 80 * MB, openedAt: 200 },
      ],
      200 * MB,
      new Set(),
    );
    expect(out).toEqual(['b.v1.webp']);
  });

  it("never picks today's routine clips or a protected one, even when that leaves the folder over", () => {
    const out = clipsOverCap(
      [
        { name: 'squat.v1.webp', size: 150 * MB, openedAt: 1 },
        { name: 'squat.v1.poster.webp', size: 1 * MB, openedAt: 1 },
        { name: 'row.v1.webp', size: 100 * MB, openedAt: 2 },
      ],
      200 * MB,
      new Set(['squat']),
      new Set(['row.v1.webp']),
    );
    expect(out).toEqual([]);
  });

  it('a clip never opened since the cap came counts as the oldest', () => {
    const out = clipsOverCap(
      [
        { name: 'old.v1.webp', size: 150 * MB, openedAt: null },
        { name: 'new.v1.webp', size: 150 * MB, openedAt: 5 },
      ],
      200 * MB,
      new Set(),
    );
    expect(out).toEqual(['old.v1.webp']);
  });

  it('on the phone: the oldest-opened clip goes when a new one does not fit, and the open times survive a restart', async () => {
    const m = sizedFs(90 * MB);
    let t = 1000;
    const cache = createClipCache(m.fs, () => undefined, () => t);
    await cache.clip(files('bench'));
    t += 1000;
    await cache.clip(files('row'));
    t += 1000;
    // Bench opened again: row is now the one opened longest ago.
    await cache.clip(files('bench'));
    t += 1000;
    await cache.clip(files('squat'));
    await cache.settled();
    const left = [...m.disk.keys()].map((p) => p.slice(DIR.length)).sort();
    expect(left).toEqual(['bench.v1.webp', 'squat.v1.webp']);
    // A fresh start of the app reads the same open times.
    const again = createClipCache(m.fs, () => undefined, () => t + 1000);
    await again.clip(files('deadlift'));
    await again.settled();
    expect([...m.disk.keys()].map((p) => p.slice(DIR.length)).sort()).toEqual(['deadlift.v1.webp', 'squat.v1.webp']);
  });

  it("keeps today's routine clips the screen names", async () => {
    const m = sizedFs(90 * MB);
    let t = 1000;
    const cache = createClipCache(m.fs, () => undefined, () => t, { keepKeys: () => ['bench'] });
    await cache.clip(files('bench'));
    t += 1000;
    await cache.clip(files('row'));
    t += 1000;
    await cache.clip(files('squat'));
    await cache.settled();
    expect([...m.disk.keys()].map((p) => p.slice(DIR.length)).sort()).toEqual(['bench.v1.webp', 'squat.v1.webp']);
  });
});
