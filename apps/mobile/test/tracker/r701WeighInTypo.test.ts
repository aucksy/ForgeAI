/**
 * R-701 (FIX-QUEUE #146, audit family C-86, FN-A5-phone-tracker-engine-1-01): the body-weight
 * typo question ("76.5 kg - that's far below your last (765 kg). Keep it?") must never compare the
 * new weigh-in with the weigh-in the save is about to REPLACE. One weigh-in per day is kept, so a
 * save on a day that already has one replaces it: that day's own entry is never "your last".
 *
 * Siblings with the same cause, all through the one engine rule: Add measures for today (the
 * report), Add measures for an earlier day, and the Body history edit sheet moving an entry onto a
 * day that already has one. Worked weigh-ins in kg; days are the member's own day (CI runs this
 * file under TZ=Asia/Kolkata and America/New_York).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { todayISO } from '@/lib/date';
import { bodyWeightTypo, bodyWeightTypoText } from '@/tracker/engine/bodyCheck';

const w = (id: string, dateISO: string, weightKg: number) => ({ id, dateISO, weightKg });

describe('R-701: the typo question never compares with the weigh-in being replaced', () => {
  it('empty history: 80 asks nothing; 800 asks "not a usual body weight"', () => {
    expect(bodyWeightTypo(80, [], { dateISO: '2026-11-30' })).toBeNull();
    const hit = bodyWeightTypo(800, [], { dateISO: '2026-11-30' });
    expect(bodyWeightTypoText(hit!, 800, 'metric')).toBe("800 kg — that's not a usual body weight. Keep it?");
  });

  it('only entry is today\'s mistake 765: fixing it to 76.5 today asks nothing (before: "far below your last (765 kg)")', () => {
    expect(bodyWeightTypo(76.5, [w('t', '2026-11-30', 765)], { dateISO: '2026-11-30' })).toBeNull();
  });

  it('28 Nov 76 and today 765: fixing today to 76.5 asks nothing', () => {
    expect(bodyWeightTypo(76.5, [w('a', '2026-11-28', 76), w('t', '2026-11-30', 765)], { dateISO: '2026-11-30' })).toBeNull();
  });

  it('a real typo 80 -> 800 still asks, compared with the other day (80), not today\'s 82 it replaces', () => {
    const hit = bodyWeightTypo(800, [w('a', '2026-11-28', 80), w('t', '2026-11-30', 82)], { dateISO: '2026-11-30' });
    expect(hit?.lastKg).toBe(80);
    expect(bodyWeightTypoText(hit!, 800, 'metric')).toBe("800 kg — that's 10× your last. Keep it?");
  });

  it('an earlier day: 27 Nov holds 765, picking 27 Nov and typing 76.5 asks no typo question', () => {
    expect(bodyWeightTypo(76.5, [w('a', '2026-11-26', 76), w('b', '2026-11-27', 765)], { dateISO: '2026-11-27' })).toBeNull();
  });

  it('edit sheet: 29 Nov 76.4 moved onto 30 Nov (which holds 765) asks nothing', () => {
    const history = [w('a', '2026-11-28', 76), w('c', '2026-11-29', 76.4), w('d', '2026-11-30', 765)];
    expect(bodyWeightTypo(76.4, history, { dateISO: '2026-11-30', excludeId: 'c' })).toBeNull();
  });

  it('yesterday\'s 765 is NOT replaced by a weigh-in today, so 76.5 today still asks against 765', () => {
    const hit = bodyWeightTypo(76.5, [w('a', '2026-11-28', 76), w('y', '2026-11-29', 765)], { dateISO: '2026-11-30' });
    expect(hit?.lastKg).toBe(765);
    expect(bodyWeightTypoText(hit!, 76.5, 'metric')).toBe("76.5 kg — that's far below your last (765 kg). Keep it?");
  });

  it('both weights in the question have 1 decimal: 8.25 after 80.25 reads 8.3 kg and 80.3 kg', () => {
    const hit = bodyWeightTypo(8.25, [w('a', '2026-11-28', 80.25)], { dateISO: '2026-11-30' });
    expect(bodyWeightTypoText(hit!, 8.25, 'metric')).toBe("8.3 kg — that's far below your last (80.3 kg). Keep it?");
  });

  it('the only other weigh-in is later than the chosen day: it is still the one compared with', () => {
    const hit = bodyWeightTypo(800, [w('l', '2026-11-30', 80)], { dateISO: '2026-11-20' });
    expect(hit?.lastKg).toBe(80);
  });
});

describe('R-701 G5 review: the weigh-in being replaced still counts when it is a usual body weight', () => {
  const kept765 = [w('a', '2026-11-28', 76), w('y', '2026-11-29', 765), w('t', '2026-11-30', 76.5)];

  it('29 Nov holds a kept 765 and today 76.5: re-saving today as 76.6 asks nothing (review: "far below 765")', () => {
    expect(bodyWeightTypo(76.6, kept765, { dateISO: '2026-11-30' })).toBeNull();
  });

  it('the same fix on the edit sheet (editing today\'s 76.5 to 76.6) asks nothing either', () => {
    expect(bodyWeightTypo(76.6, kept765, { dateISO: '2026-11-30', excludeId: 't' })).toBeNull();
  });

  it('a new member with only today\'s 82: re-typing 182 asks "2× your last", and 28 asks "far below 82"', () => {
    const only = [w('t', '2026-11-30', 82)];
    const high = bodyWeightTypo(182, only, { dateISO: '2026-11-30' });
    expect(bodyWeightTypoText(high!, 182, 'metric')).toBe("182 kg — that's 2× your last. Keep it?");
    const low = bodyWeightTypo(28, only, { dateISO: '2026-11-30' });
    expect(bodyWeightTypoText(low!, 28, 'metric')).toBe("28 kg — that's far below your last (82 kg). Keep it?");
    expect(bodyWeightTypo(82.4, only, { dateISO: '2026-11-30' })).toBeNull();
  });

  it('a replaced 765 still never counts, so fixing it is never "far below your last (765 kg)"', () => {
    expect(bodyWeightTypo(76.5, [w('t', '2026-11-30', 765)], { dateISO: '2026-11-30' })).toBeNull();
    expect(bodyWeightTypo(76.5, [w('t', '2026-11-30', 765)], { dateISO: '2026-11-30', excludeId: 't' })).toBeNull();
  });
});

describe('R-701: the day edge (the member\'s own day; CI runs Asia/Kolkata)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  const history = [w('a', '2026-11-28', 76), w('y', '2026-11-29', 765)];

  it('23:55 on 29 Nov: fixing that day\'s 765 to 76.5 asks nothing', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 29, 23, 55));
    expect(todayISO()).toBe('2026-11-29');
    expect(bodyWeightTypo(76.5, history, { dateISO: todayISO() })).toBeNull();
  });

  it('00:05 on 30 Nov: a new day, 29 Nov\'s 765 stays, so 76.5 asks against 765', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 30, 0, 5));
    expect(todayISO()).toBe('2026-11-30');
    expect(bodyWeightTypo(76.5, history, { dateISO: todayISO() })?.lastKg).toBe(765);
  });
});

describe('R-701 family check: every weigh-in screen uses the one shared rule', () => {
  const src = resolve(__dirname, '../../src');
  const files: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(name)) files.push(p);
    }
  };
  walk(src);
  const rel = (p: string) => relative(src, p).split('\\').join('/');

  it('bodyWeightTypo is called only by Add measures and the Body history edit sheet', () => {
    const callers = files.filter((p) => /\bbodyWeightTypo\(/.test(readFileSync(p, 'utf8'))).map(rel).filter((p) => p !== 'tracker/engine/bodyCheck.ts');
    expect(callers.sort()).toEqual(['app/measures/add.tsx', 'app/measures/index.tsx']);
  });

  it('no screen picks its own comparison weigh-in: each passes the full history it read', () => {
    for (const f of ['app/measures/add.tsx', 'app/measures/index.tsx']) {
      const text = readFileSync(join(src, f), 'utf8');
      const calls = text.match(/bodyWeightTypo\(([^,]+),\s*([^,]+),/g) ?? [];
      expect(calls.length, f).toBe(1);
      expect(calls[0], f).not.toMatch(/\.filter\(|\.slice\(/);
    }
  });
});
