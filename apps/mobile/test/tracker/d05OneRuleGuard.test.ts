/**
 * D-05 family guard (R-792 slice 1; later D-05 slices add their own number here).
 *
 * The family: the same number is worked out by separate rules in different places, so screens disagree (the finish
 * screen's big card said "Lighter than previous" while every row under it said "same"). The one rule for "today's
 * total against the previous workout" lives in apps/mobile/src/tracker/lib/kgVerdict.ts. This test reads every
 * .ts/.tsx file under apps/mobile/src and fails on:
 *  1. a COMPARISON of two workout totals outside kgVerdict.ts: two total reads (`.totalVolumeKg`, `today.kg`,
 *     `last.kg`, `today.reps`, `last.reps`) joined by `-`, `/`, `<`, `<=`, `>` or `>=` inside one clause
 *     (clauses split at && || , ; ? : = { return). A read against a fixed number or a shown total passes;
 *  2. a BAND of its own: a line that defines SAME_SHARE or SHORT_SHARE outside kgVerdict.ts, or holds a total
 *     read together with 0.05, 0.6, `>= 5` or `< 5`. Re-exports pass.
 * Known exceptions are listed in ALLOW with the slice that removes each.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { describe, expect, it } from 'vitest';

const pending = it.fails;

const SRC = join(__dirname, '..', '..', 'src');
const HOME = 'tracker/lib/kgVerdict.ts';

const READ = /\.totalVolumeKg\b|\btoday\.kg\b|\blast\.kg\b|\btoday\.reps\b|\blast\.reps\b/g;
const OP = /(^|[^=!<>])(-|\/|<=?|>=?)(?![=>])/;
const CLAUSE_SPLIT = /&&|\|\||[,;?{]|:(?!:)|(?<![=!<>])=(?![=>])|\breturn\b/;

/** Does one line compare two workout totals? PURE. */
export function comparesTotals(line: string): boolean {
  for (const clause of line.split(CLAUSE_SPLIT)) {
    const reads = [...clause.matchAll(READ)];
    if (reads.length < 2) continue;
    const first = reads[0];
    const last = reads[reads.length - 1];
    const between = clause.slice((first.index ?? 0) + first[0].length, last.index ?? 0);
    if (OP.test(between)) return true;
  }
  return false;
}

/** Does one line set a band of its own? PURE. */
export function ownBand(line: string): boolean {
  if (/^\s*export\s*\{[^}]*\}\s*from\s/.test(line)) return false;
  if (/\b(const|let|var)\s+(SAME_SHARE|SHORT_SHARE)\b/.test(line)) return true;
  READ.lastIndex = 0;
  const hasRead = new RegExp(READ.source).test(line);
  return hasRead && /(?<![\d.])0\.05(?!\d)|(?<![\d.])0\.6(?!\d)|>=\s*5(?![\d.])|<\s*5(?![\d.])/.test(line);
}

interface Allow {
  file: string;
  contains: string;
  fn: string;
  why: string;
  slice: string;
}
const ALLOW: Allow[] = [
  {
    file: 'tracker/services/coachNote.ts',
    contains: '((data.totalVolumeKg - prevSameType.totalVolumeKg) / prevSameType.totalVolumeKg) * 100',
    fn: 'factSheet',
    why: 'the AI coach note fact sheet (coach switched off for members)',
    slice: 'D-05 slice 9',
  },
];

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.d\.ts$/.test(name)) out.push(p);
  }
  return out;
}

const isComment = (line: string): boolean => /^\s*(\/\/|\*|\/\*)/.test(line);

function hits(): string[] {
  const out: string[] = [];
  for (const p of files(SRC)) {
    const rel = relative(SRC, p).split(sep).join('/');
    if (rel === HOME) continue;
    readFileSync(p, 'utf8')
      .split(/\r?\n/)
      .forEach((line, i) => {
        if (isComment(line)) return;
        if (!comparesTotals(line) && !ownBand(line)) return;
        if (ALLOW.some((a) => a.file === rel && line.includes(a.contains))) return;
        out.push(`${rel}:${i + 1}: ${line.trim()}`);
      });
  }
  return out;
}

describe('D-05 guard: the matcher itself', () => {
  it('catches a second rule', () => {
    expect(comparesTotals('const short = today.kg < SHORT * last.kg;')).toBe(true);
    expect(comparesTotals('const big = (a.totalVolumeKg - b.totalVolumeKg) / b.totalVolumeKg >= 0.05;')).toBe(true);
    expect(comparesTotals('const diff = Math.abs(today.kg - last.kg) <= noiseKg ? 0 : 1;')).toBe(true);
    expect(ownBand('const SAME_SHARE = 0.05;')).toBe(true);
    expect(ownBand('if (Math.abs(moved) / cmp.detail.totalVolumeKg >= 0.05) x();')).toBe(true);
  });

  it('lets reads, shown totals, re-exports and body weight through', () => {
    expect(comparesTotals('fmtVol(data.totalVolumeKg)')).toBe(false);
    expect(comparesTotals('const ok = last.kg > 0.5;')).toBe(false);
    expect(comparesTotals('if (than && prev && prev.totalVolumeKg > 0 && data.totalVolumeKg > 0) {')).toBe(false);
    expect(comparesTotals('if (item.totalVolumeKg > 0.5) metric = fmtVol(item.totalVolumeKg);')).toBe(false);
    expect(comparesTotals('return top != null && top > 0 ? Math.max(last.reps, Math.min(top, last.reps + 1)) : last.reps;')).toBe(false);
    expect(comparesTotals('const now = shown(kgMode ? today.kg : today.reps);')).toBe(false);
    expect(ownBand("export { SAME_SHARE } from './kgVerdict';")).toBe(false);
    expect(ownBand('if (Math.abs(changeKg) >= 0.05) return tone;')).toBe(false);
    expect(comparesTotals('if (Math.abs(changeKg) >= 0.05) return tone;')).toBe(false);
  });

  it('every allowlist line names its file, function, reason and slice, and still exists', () => {
    for (const a of ALLOW) {
      expect(a.fn && a.why && a.slice).toBeTruthy();
      expect(readFileSync(join(SRC, a.file), 'utf8')).toContain(a.contains);
    }
  });
});

describe('D-05 guard: one rule for "today against the previous workout"', () => {
  pending('no file outside tracker/lib/kgVerdict.ts compares two workout totals or keeps its own band', () => {
    expect(hits()).toEqual([]);
  });

  pending('the home of the rule exists and holds the bands', () => {
    const home = readFileSync(join(SRC, HOME), 'utf8');
    expect(home).toMatch(/export const SAME_SHARE = 0\.05/);
    expect(home).toMatch(/export const SHORT_SHARE = 0\.6/);
  });
});
