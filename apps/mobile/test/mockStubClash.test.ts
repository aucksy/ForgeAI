/**
 * TF-192 lock (F444 CI run 50726204787, 21 Dec 2026): a new test mocked 'react-native' and
 * '@react-native-async-storage/async-storage' with two DIFFERENT objects. vitest.config.ts sends both names to the
 * same file (test/stubs/native.ts), so the second vi.mock replaced the first and the test read the wrong mock; the
 * app code was fine. d24Freshness.test.ts already knew the trap (one shared object for both); nothing told a new test.
 *
 * This guard reads vitest.config.ts's alias list and every test file. A file that calls vi.mock for two or more
 * names that land on the SAME stub file must give them the same factory text (e.g. `() => fakeRN` both times).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');

type Alias = { find: string | RegExp; target: string };

/** PURE. `{ find: X, replacement: someStub }` entries whose replacement is a plain name (a stub file variable). */
export function readAliases(config: string): Alias[] {
  const out: Alias[] = [];
  const re = /\{\s*find:\s*('([^']+)'|"([^"]+)"|\/((?:\\\/|[^/])+)\/)\s*,\s*replacement:\s*([A-Za-z_]\w*)\s*\}/g;
  for (const m of config.matchAll(re)) {
    const find = m[4] !== undefined ? new RegExp(m[4].replace(/\\\//g, '/')) : (m[2] ?? m[3]);
    out.push({ find, target: m[5] });
  }
  return out;
}

/** PURE. Vite rule: a string find matches the name itself or `<find>/...`; a RegExp find is tested. */
export function stubOf(name: string, aliases: Alias[]): string | null {
  for (const a of aliases) {
    if (typeof a.find === 'string' ? name === a.find || name.startsWith(a.find + '/') : a.find.test(name)) {
      return a.target;
    }
  }
  return null;
}

/** PURE. Each vi.mock('<name>', <factory>) with its factory text (whitespace squeezed). */
export function readMocks(src: string): { name: string; factory: string }[] {
  const out: { name: string; factory: string }[] = [];
  const head = /vi\.mock\(\s*(['"])([^'"]+)\1\s*,/g;
  let m: RegExpExecArray | null;
  while ((m = head.exec(src))) {
    let depth = 1;
    let i = head.lastIndex;
    for (; i < src.length && depth > 0; i++) {
      if (src[i] === '(') depth++;
      else if (src[i] === ')') depth--;
    }
    out.push({ name: m[2], factory: src.slice(head.lastIndex, i - 1).replace(/\s+/g, ' ').trim() });
  }
  return out;
}

/** PURE. One problem line per stub that gets two or more different factories in one file. */
export function clashes(src: string, aliases: Alias[]): string[] {
  const byStub = new Map<string, { name: string; factory: string }[]>();
  for (const mk of readMocks(src)) {
    const stub = stubOf(mk.name, aliases);
    if (stub) byStub.set(stub, [...(byStub.get(stub) ?? []), mk]);
  }
  const out: string[] = [];
  for (const [stub, list] of byStub) {
    if (list.length > 1 && new Set(list.map((x) => x.factory)).size > 1) {
      out.push(`${list.map((x) => `'${x.name}'`).join(' and ')} all go to ${stub} but get different mocks: ` +
        'the last one wins. Give them ONE shared object (see test/shop/d24Freshness.test.ts).');
    }
  }
  return out;
}

function testFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? testFiles(p) : p.endsWith('.test.ts') ? [p] : [];
  });
}

// Older tests that already mock one stub two ways and pass (21 Dec 2026). d46Outbox and r917EraseForgetsGym do it
// on purpose (the last mock is built to carry what both need); r726WeakDay and sleepLink pass because the code they
// test never reads the lost async-storage mock. A ratchet: no new file joins this list; fix one, then drop it here.
const KNOWN = new Set([
  'test/lib/d46Outbox.test.ts',
  'test/onboarding/r917EraseForgetsGym.test.ts',
  'test/tracker/r726WeakDay.test.ts',
  'test/tracker/sleepLink.test.ts',
]);
const SELF = 'test/mockStubClash.test.ts';

const ALIASES = readAliases(readFileSync(join(ROOT, 'vitest.config.ts'), 'utf8'));

describe('TF-192: two vi.mock calls on one aliased stub', () => {
  it('reads the native stub aliases from vitest.config.ts', () => {
    expect(stubOf('react-native', ALIASES)).toBe('nativeStub');
    expect(stubOf('@react-native-async-storage/async-storage', ALIASES)).toBe('nativeStub');
    expect(stubOf('@/shop/gymApi', ALIASES)).toBeNull();
  });

  it('flags the real F444 case: two different objects for react-native and async-storage', () => {
    const src = `vi.mock('react-native', () => ({ Platform: h.plat }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: vi.fn(async (k: string) => h.store.get(k) ?? null) },
}));
vi.mock('@/shop/gymApi', () => ({ apiSavePushToken: h.saved }));`;
    const got = clashes(src, ALIASES);
    expect(got).toHaveLength(1);
    expect(got[0]).toContain("'react-native'");
    expect(got[0]).toContain('nativeStub');
  });

  it('passes one shared object (the d24Freshness way)', () => {
    const src = `vi.mock('@react-native-async-storage/async-storage', () => fakeRN);
vi.mock('react-native', () => fakeRN);`;
    expect(clashes(src, ALIASES)).toEqual([]);
  });

  it('no test file mocks one stub two different ways', () => {
    const rel = (f: string) => relative(ROOT, f).replace(/\\/g, '/');
    const files = testFiles(join(ROOT, 'test')).filter((f) => rel(f) !== SELF);
    const bad = files
      .filter((f) => !KNOWN.has(rel(f)))
      .flatMap((f) => clashes(readFileSync(f, 'utf8'), ALIASES).map((x) => `${rel(f)}: ${x}`));
    expect(bad).toEqual([]);
    // the ratchet only shrinks: a listed file that no longer clashes must leave the list
    const healed = [...KNOWN].filter((k) => clashes(readFileSync(join(ROOT, k), 'utf8'), ALIASES).length === 0);
    expect(healed).toEqual([]);
  });
});
