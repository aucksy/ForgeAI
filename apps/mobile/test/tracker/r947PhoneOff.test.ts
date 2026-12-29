/**
 * R-947 is ON HOLD (owner, 10 Dec 2026: "I'll tell you when to fix these data issues"). The phone app ships with
 * its switch OFF (clipCache.ts R947_PHONE_CLIPS = false). This file proves "off" means the phone works exactly as
 * before R-947:
 *  - the switch line itself is false (scripts/ci/card_check.py reads that line as the card's switch_proof);
 *  - the clip folder stays in the documents folder on Android AND iPhone (no move to the iPhone caches folder);
 *  - the clip folder has no cap: nothing is removed and no last-opened list is written, however much is downloaded;
 *  - clipFs.ts wires the phone through the switch (the cap's file calls and today's-routine keep list only when on);
 *  - of the other R-947 phone readings, deviceBudget.ts is imported by cloud/copySync.ts only (R-1132, D-14: the line
 *    in Settings when the phone is full), and androidBackupFit by no file in src.
 * clipCacheCap.test.ts and clipIphoneAndRoutine.test.ts keep testing the switched-on behaviour for the day he says yes.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { OPENED_FILE, R947_PHONE_CLIPS, createClipCache, phoneClipSetup, type ClipFs } from '@/tracker/clips/clipCache';
import type { ClipFiles } from '@/tracker/clips/clipManifest';

const SRC = join(__dirname, '../../src');
const MB = 1024 * 1024;
const DIR = '/docs/exercise-clips/';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? sourceFiles(join(dir, d.name)) : /\.(ts|tsx)$/.test(d.name) ? [join(dir, d.name)] : [],
  );
}

const files = (key: string): ClipFiles => ({
  key,
  version: 1,
  clipName: `${key}.v1.webp`,
  clipUrl: `https://cdn/${key}.v1.webp`,
  posterName: `${key}.v1.poster.webp`,
  posterUrl: `https://cdn/${key}.v1.poster.webp`,
});

/** In-memory phone files; every download is `size` bytes. `withCap` adds the file calls only the switch-on phone has. */
function memoryFs(size: number, withCap: boolean) {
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
    ...(withCap
      ? {
          size: async (p: string) => disk.get(p) ?? 0,
          readText: async (p: string) => texts.get(p) ?? null,
          writeText: async (p: string, t: string) => {
            texts.set(p, t);
          },
        }
      : {}),
  };
  return { fs, disk, texts };
}

describe('R-947 phone switch is off (the 0.83.0 phone works as before R-947)', () => {
  it('the switch line is false', () => {
    expect(R947_PHONE_CLIPS).toBe(false);
    const line = readFileSync(join(SRC, 'tracker/clips/clipCache.ts'), 'utf8')
      .split(/\r?\n/)
      .filter((l) => l.includes('R947_PHONE_CLIPS ='));
    expect(line).toEqual(['export const R947_PHONE_CLIPS = false;']);
  });

  it('off: clips stay in the documents folder on Android and iPhone, with no cap', () => {
    for (const os of ['android', 'ios']) {
      expect(phoneClipSetup(false, os, 'file:///doc/', 'file:///cache/')).toEqual({ dir: 'file:///doc/exercise-clips/', cap: false });
    }
    // The pre-R-947 line was `${FileSystem.documentDirectory ?? ''}exercise-clips/`.
    expect(phoneClipSetup(false, 'ios', null, 'file:///cache/')).toEqual({ dir: 'exercise-clips/', cap: false });
    // On (for the day he says yes): iPhone moves to the caches folder and the cap applies.
    expect(phoneClipSetup(true, 'ios', 'file:///doc/', 'file:///cache/')).toEqual({ dir: 'file:///cache/exercise-clips/', cap: true });
    expect(phoneClipSetup(true, 'android', 'file:///doc/', 'file:///cache/')).toEqual({ dir: 'file:///doc/exercise-clips/', cap: true });
  });

  it('off: a phone without the cap file calls removes nothing and writes no last-opened list', async () => {
    const { fs, disk, texts } = memoryFs(1 * MB, false);
    const cache = createClipCache(fs, () => undefined, () => 1_000, { capBytes: 2 * MB });
    for (const k of ['a', 'b', 'c', 'd', 'e']) expect(await cache.clip(files(k))).toBe(`${DIR}${k}.v1.webp`);
    await cache.settled();
    expect([...disk.keys()].sort()).toEqual(['a', 'b', 'c', 'd', 'e'].map((k) => `${DIR}${k}.v1.webp`));
    expect(texts.size).toBe(0);
    expect(disk.has(DIR + OPENED_FILE)).toBe(false);
  });

  it('the same downloads with the cap file calls DO trim (so the test above would catch a cap left on)', async () => {
    const { fs, disk } = memoryFs(1 * MB, true);
    const cache = createClipCache(fs, () => undefined, () => 1_000, { capBytes: 2 * MB });
    for (const k of ['a', 'b', 'c', 'd', 'e']) await cache.clip(files(k));
    await cache.settled();
    expect(disk.size).toBeLessThan(5);
  });

  it('clipFs.ts wires the phone through the switch', () => {
    const src = readFileSync(join(SRC, 'tracker/clips/clipFs.ts'), 'utf8');
    expect(src).toContain('phoneClipSetup(R947_PHONE_CLIPS, Platform.OS, FileSystem.documentDirectory, FileSystem.cacheDirectory)');
    expect(src).toContain('dir: setup.dir,');
    expect(src).toContain('const phoneFs: ClipFs = setup.cap ? { ...baseFs, ...capFs } : baseFs;');
    expect(src).toMatch(/setup\.cap \? \{ keepKeys: [^}]+\} : \{\}/);
    expect(src).not.toMatch(/clipDirFor\(/);
  });

  it('the free space is read by the account copy only, and androidBackupFit by no app file', () => {
    const using = (what: RegExp, own: string): string[] =>
      sourceFiles(SRC)
        .filter((f) => what.test(readFileSync(f, 'utf8')) && !f.endsWith(own))
        .map((f) => f.slice(SRC.length + 1).replace(/\\/g, '/'));
    expect(using(/deviceBudget/, 'deviceBudget.ts')).toEqual(['cloud/copySync.ts']);
    expect(using(/androidBackupFit|ANDROID_BACKUP_LIMIT/, 'photoBackupPlan.ts')).toEqual([]);
  });
});
