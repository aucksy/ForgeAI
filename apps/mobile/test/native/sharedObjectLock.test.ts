/**
 * F443 / TF-138 (20 Dec 2026): on Android, a database read in the first second after a quick restart failed with
 * "Cannot use shared object that was already released" (and, at other times, "doesn't contain valid id": R-1051,
 * F346). Cause: expo-modules-core 56's Android SharedObjectRegistry changes its live-object map under a lock but read
 * it with no lock, from the modules-queue thread, while the JS thread kept adding objects; a read during a resize
 * missed a live database link. scripts/patch-native.js now makes every read take the same lock (iPhone already did).
 *
 * These tests read the INSTALLED library (npm ci runs the patch in CI) and the stock 56.0.27 file (fixture).
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../../../..');
const REGISTRY =
  'node_modules/expo-modules-core/android/src/main/java/expo/modules/kotlin/sharedobjects/SharedObjectRegistry.kt';
const STOCK = readFileSync(resolve(__dirname, '../fixtures/expo-modules-core-56.0.27-SharedObjectRegistry.kt.txt'), 'utf8')
  .replace(/\r\n/g, '\n');

type Swap = { old: string; new: string };
type Patch = { pkg: string; file: string; swaps: Swap[] };
const require = createRequire(import.meta.url);
const patcher = require('../../../../scripts/patch-native.js') as {
  PATCHES: Patch[];
  applySwaps: (text: string, swaps: Swap[]) => { text: string; changed: boolean; failed: boolean };
};

/** The lines (trimmed) that use the `pairs` map outside a `synchronized(...) { }` block. PURE. */
function unlockedReads(src: string): string[] {
  const out: string[] = [];
  const stack: boolean[] = []; // one entry per open brace: true when a synchronized block opened it
  for (const raw of src.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.replace(/\/\/.*$/, '');
    if (/^\s*internal var pairs\b/.test(line)) continue; // the declaration
    const tokens = /synchronized\s*\([^)]*\)\s*\{|\{|\}|\bpairs\b/g;
    for (let m = tokens.exec(line); m; m = tokens.exec(line)) {
      if (m[0] === '{') stack.push(false);
      else if (m[0] === '}') stack.pop();
      else if (m[0].startsWith('synchronized')) stack.push(true);
      else if (!stack.includes(true) && !out.includes(raw.trim())) out.push(raw.trim());
    }
  }
  return out;
}

function patch(): Patch {
  const p = patcher.PATCHES.find((x) => x.pkg === 'expo-modules-core');
  if (!p) throw new Error('scripts/patch-native.js has no expo-modules-core patch');
  return p;
}

/** The text of one Kotlin member function, from its `fun` line to its closing brace (2-space indent). PURE. */
function fnText(src: string, head: string): string {
  const i = src.indexOf(head);
  if (i < 0) throw new Error(`no ${head}`);
  const end = src.indexOf('\n  }\n', i);
  if (end < 0) throw new Error(`no end of ${head}`);
  return src.slice(i, end + 4);
}

describe('F443: Android reads its live database links only under a lock', () => {
  it('the installed library has no read of its live-object list outside a lock', () => {
    // A missing file throws here, so this test fails (never skips) if npm ever moves the package.
    const installed = readFileSync(resolve(ROOT, REGISTRY), 'utf8');
    expect(unlockedReads(installed)).toEqual([]);
  });

  it('negative: the checker finds the 3 unlocked reads in the stock 56.0.27 file', () => {
    expect(unlockedReads(STOCK)).toEqual([
      'val native = pairs[id.ensureWasNotRelease()]?.first',
      'return pairs[id]?.first',
      'if (!pairs.contains(this) && value != 0 && value < currentId.value) {',
    ]);
  });

  it('the patch turns the stock file into one with every read locked, with the right lock, once', () => {
    const p = patch();
    expect(p.file).toBe(REGISTRY);
    const first = patcher.applySwaps(STOCK, p.swaps);
    expect(first).toMatchObject({ changed: true, failed: false });
    expect(unlockedReads(first.text)).toEqual([]);
    // In the extension function `this` is the SharedObjectId value: the lock must be the registry itself.
    expect(fnText(first.text, 'private fun SharedObjectId.ensureWasNotRelease()')).toContain(
      'synchronized(this@SharedObjectRegistry) {',
    );
    // The JS-thread call stays outside the lock.
    const byJs = fnText(first.text, 'internal fun toNativeObjectOrNull(js: JavaScriptObject)');
    expect(byJs.indexOf('js.getProperty(')).toBeGreaterThan(-1);
    expect(byJs.indexOf('js.getProperty(')).toBeLessThan(byJs.indexOf('synchronized(this)'));
    // The writers are untouched: still exactly one put and one remove.
    expect(first.text.match(/pairs\[id\] = native to jsWeakObject/g)).toHaveLength(1);
    expect(first.text.match(/pairs\.remove\(id\)/g)).toHaveLength(1);
    const again = patcher.applySwaps(first.text, p.swaps);
    expect(again).toEqual({ changed: false, failed: false, text: first.text });
  });

  it('negative: a changed library file is never patched blindly', () => {
    const upgraded = STOCK.replace('val native = pairs[id.ensureWasNotRelease()]?.first', 'val native = lookUp(id)');
    const r = patcher.applySwaps(upgraded, patch().swaps);
    expect(r.failed).toBe(true);
    expect(r.text).toBe(upgraded);
  });

  it('still works: the expo-task-manager patch is still in the list', () => {
    expect(patcher.PATCHES.map((x) => x.pkg)).toEqual(['expo-task-manager', 'expo-modules-core']);
  });
});
