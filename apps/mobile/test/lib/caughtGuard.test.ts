/**
 * R-634 guard for the family "a caught failure that leaves no trace" (docs/designs/R-634.md).
 *
 * Every `catch (e) { ... }` block and every `.catch(...)` handler in a guarded file must do ONE of:
 *   - report it: reportCaught(...), a "[ForgeErr]" line, console.warn(...) or console.error(...);
 *   - throw (hand it on);
 *   - be a passed function whose name says it reports or logs (`.catch(logIt)`);
 *   - say why it is quiet: a `// quiet: <reason>` comment inside the handler or on its last line.
 *
 * Each slice of R-634 adds its files to GUARDED; the list only grows. A file that still has
 * silent catches is listed in OPEN and its test is `it.fails` (G3, tests first): the build fixes
 * the file, removes it from OPEN, and the test becomes a plain `it`.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../../src');

/** Slice 1: the 10 screen files plus the start-up file. */
const GUARDED = [
  'app/calendar.tsx',
  'app/edit-profile.tsx',
  'app/measures/index.tsx',
  'app/measures/add.tsx',
  'app/exercise/[id].tsx',
  'app/import/index.tsx',
  'app/(tabs)/workout.tsx',
  'app/(tabs)/profile.tsx',
  'app/photos/index.tsx',
  'app/_layout.tsx',
  'components/settings/ProfileCard.tsx',
];

/** Files whose silent catches are not fixed yet. Slice 1 is built (G4, 29 Nov 2026): none. */
const OPEN = new Set<string>([]);

/** Index just after the bracket that closes the one opening at `open` (skips strings and comments). */
export function closeOf(src: string, open: number): number {
  const pair: Record<string, string> = { '(': ')', '{': '}', '[': ']' };
  const stack: string[] = [];
  let i = open;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (c === '/' && n === '/') {
      const e = src.indexOf('\n', i);
      i = e < 0 ? src.length : e;
      continue;
    }
    if (c === '/' && n === '*') {
      const e = src.indexOf('*/', i + 2);
      i = e < 0 ? src.length : e + 2;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      i++;
      while (i < src.length && src[i] !== c) i += src[i] === '\\' ? 2 : 1;
      i++;
      continue;
    }
    if (pair[c]) stack.push(pair[c]);
    else if (c === ')' || c === '}' || c === ']') {
      if (stack.pop() !== c) return -1;
      if (stack.length === 0) return i + 1;
    }
    i++;
  }
  return -1;
}

export interface Handler {
  line: number;
  text: string;
}

/** Every catch handler in a file: block catches and `.catch(...)` arguments. */
export function handlersOf(src: string): Handler[] {
  const out: Handler[] = [];
  const lineAt = (i: number) => src.slice(0, i).split('\n').length;
  const restOfLine = (end: number) => {
    const e = src.indexOf('\n', end);
    return src.slice(end, e < 0 ? src.length : e);
  };
  const block = /\bcatch\s*(\([^)]*\))?\s*\{/g;
  for (let m = block.exec(src); m; m = block.exec(src)) {
    if (src.slice(Math.max(0, m.index - 1), m.index) === '.') continue;
    const open = m.index + m[0].length - 1;
    const end = closeOf(src, open);
    out.push({ line: lineAt(m.index), text: end < 0 ? src.slice(open) : src.slice(open, end) + restOfLine(end) });
  }
  const promise = /\.catch\(/g;
  for (let m = promise.exec(src); m; m = promise.exec(src)) {
    const open = m.index + m[0].length - 1;
    const end = closeOf(src, open);
    out.push({ line: lineAt(m.index), text: end < 0 ? src.slice(open) : src.slice(open, end) + restOfLine(end) });
  }
  return out;
}

/** Does this handler leave a trace or say why it is quiet? */
export function handled(h: Handler): boolean {
  const t = h.text;
  if (/reportCaught\(|\[ForgeErr\]|console\.(warn|error)\(|\bthrow\b/.test(t)) return true;
  if (/\/\/\s*quiet:\s*\S.{4,}/.test(t) || /\/\*\s*quiet:\s*\S.{4,}\*\//.test(t)) return true;
  // `.catch(logIt)`: a passed function named for reporting.
  const passed = /^\(\s*([A-Za-z_$][\w$.]*)\s*\)/.exec(t);
  return passed != null && /report|warn|log/i.test(passed[1]);
}

const silentIn = (file: string): string[] => {
  const src = readFileSync(resolve(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
  return handlersOf(src)
    .filter((h) => !handled(h))
    .map((h) => `${file}:${h.line}`);
};

describe('the guard reads both catch forms (self-test)', () => {
  const sample = [
    'try { a(); } catch { setX(null); }',
    'try { a(); } catch (e) { reportCaught("x/y", e); }',
    'load().catch(() => [] as Item[]);',
    'load().catch((e) => reportCaught("x/z", e));',
    'load().catch(() => undefined); // quiet: the next focus reads it again',
    'load().catch(() => undefined); // quiet:',
    'load().catch(logWarn);',
    'load().catch(setFailed);',
    "try { a('}'); } catch { /* quiet: a missing file is already gone */ }",
  ].join('\n');
  const hs = handlersOf(sample);

  it('finds every handler, block and short form', () => {
    expect(hs.map((h) => h.line)).toEqual([1, 2, 9, 3, 4, 5, 6, 7, 8]);
  });

  it('flags the silent ones and passes the reported, logged and explained ones', () => {
    const silent = hs.filter((h) => !handled(h)).map((h) => h.line).sort((a, b) => a - b);
    // 1: silent block; 3: silent short form; 6: "quiet:" with no reason; 8: a setter is not a report.
    expect(silent).toEqual([1, 3, 6, 8]);
  });
});

describe('R-634: every catch in a guarded file reports, logs, rethrows or says why it is quiet', () => {
  for (const file of GUARDED) {
    const name = `${file}: no silent catch`;
    if (OPEN.has(file)) {
      it.fails(`${name} (known defect, R-634 slice 1)`, () => {
        expect(silentIn(file)).toEqual([]);
      });
    } else {
      it(name, () => {
        expect(silentIn(file)).toEqual([]);
      });
    }
  }
});
