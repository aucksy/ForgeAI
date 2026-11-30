/**
 * R-769 (No Gaps, Full lane): family C-81. Every chart range (opening, remembered, tapped) goes through ONE plan
 * check, so a Basic member's chart never draws past 3 months, and the tap reads the plan at the tap.
 * Design: docs/designs/R-769.md (FN-A5-phone-tracker-components-1-2-01; G2 fixes A1, A2 and the exact guard).
 * G3: written before the build as expected-to-fail (`it.fails`); the G4 build flipped them back to `it`.
 * The hook module is loaded by name (it did not exist when these were written).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const plan = vi.hoisted(() => {
  const FREE = { all: false, why: 'free', trialEndedOn: '2026-01-30', gymEnded: null };
  const OPEN = { all: true, why: 'off' };
  return { FREE, OPEN, drawn: FREE as unknown, now: FREE as unknown, push: vi.fn(), explain: vi.fn(async (_kind: string, _openPlus: () => void): Promise<void> => undefined) };
});

vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('expo-modules-core', () => ({ requireOptionalNativeModule: () => null }));
vi.mock('expo-router', () => ({ useRouter: () => ({ push: plan.push }) }));
// The plan answer of the redraw and the plan answer at the tap are kept apart, so a test can change the stored
// plan between them (G2 A2).
vi.mock('@/plan/memberPlanStore', () => ({
  useMemberAccess: () => plan.drawn,
  memberAccessNow: () => plan.now,
}));
vi.mock('@/cloud/limitsPrompt', () => ({ explainLimit: plan.explain }));

import * as L from '@/cloud/limits';
import { CHART_RANGES as EXERCISE_RANGES } from '@/tracker/services/exerciseChart';
import { CHART_RANGES as PROFILE_RANGES } from '@/tracker/engine/historyChart';
import { STAT_RANGES } from '@/tracker/engine/statistics';

type PlanPick<R extends string> = { range: R; pick: (r: R) => void };
type Hook = {
  usePlanRange: <R extends string>(picked: R, freeFallback: R, onAllowed: (r: R) => void) => PlanPick<R>;
  rangeNeedsRead: <R>(lastRead: R | null, drawn: R) => boolean;
};
const HOOK = '@/plan/usePlanRange';
const hook = async (): Promise<Hook> => (await import(/* @vite-ignore */ HOOK)) as Hook;
const F = L as unknown as Record<string, (...a: unknown[]) => unknown>;
const SRC = join(__dirname, '../../src');

/** Each chart with a range control: its long ranges and the free range it falls back to. */
const CHARTS = [
  { name: 'exercise chart', fallback: '3m', long: ['1y', 'all'] },
  { name: 'Profile chart', fallback: 'weeks', long: ['year', 'all'] },
  { name: 'Statistics range', fallback: '3m', long: ['1y', 'all'] },
  { name: 'Statistics period', fallback: '30d', long: ['1y'] },
] as const;

beforeEach(() => {
  plan.drawn = plan.FREE;
  plan.now = plan.FREE;
  plan.push.mockClear();
  plan.explain.mockClear();
});

describe('C-81 one plan check for every range (R-769)', () => {
  it('Basic: an opening or remembered long range is drawn as the free range, on every chart', async () => {
    const { usePlanRange } = await hook();
    for (const c of CHARTS) {
      for (const r of c.long) expect(usePlanRange<string>(r, c.fallback, vi.fn()).range, c.name).toBe(c.fallback);
      expect(usePlanRange<string>(c.fallback, c.fallback, vi.fn()).range, c.name).toBe(c.fallback);
    }
  });

  it('Basic: a tap on a long range asks once and does not change the chart', async () => {
    const { usePlanRange } = await hook();
    for (const c of CHARTS) {
      for (const r of c.long) {
        const set = vi.fn();
        plan.explain.mockClear();
        usePlanRange<string>(c.fallback, c.fallback, set).pick(r);
        expect(set, `${c.name} ${r}`).not.toHaveBeenCalled();
        expect(plan.explain).toHaveBeenCalledTimes(1);
        expect(plan.explain.mock.calls[0]?.[0]).toBe('charts');
      }
    }
  });

  it('Basic: a tap on a range inside the free part changes the chart and asks nothing', async () => {
    const { usePlanRange } = await hook();
    const set = vi.fn();
    usePlanRange<string>('3m', '30d', set).pick('30d');
    usePlanRange<string>('30d', '30d', set).pick('3m');
    expect(set.mock.calls).toEqual([['30d'], ['3m']]);
    expect(plan.explain).not.toHaveBeenCalled();
  });

  it('the "Get Plus" button in the question opens the Plus page', async () => {
    const { usePlanRange } = await hook();
    usePlanRange<string>('3m', '3m', vi.fn()).pick('all');
    const openPlus = plan.explain.mock.calls[0]?.[1] as (() => void) | undefined;
    openPlus?.();
    expect(plan.push).toHaveBeenCalledWith('/plus');
  });

  it('Plus (or every feature open): every range is kept and every tap goes through', async () => {
    const { usePlanRange } = await hook();
    plan.drawn = plan.OPEN;
    plan.now = plan.OPEN;
    for (const c of CHARTS) {
      for (const r of c.long) {
        const set = vi.fn();
        const p = usePlanRange<string>(r, c.fallback, set);
        expect(p.range, c.name).toBe(r);
        p.pick(r);
        expect(set).toHaveBeenCalledWith(r);
      }
    }
    expect(plan.explain).not.toHaveBeenCalled();
  });

  it('the tap reads the plan at the tap: drawn open, closed by the time of the tap, it asks (G2 A2)', async () => {
    const { usePlanRange } = await hook();
    plan.drawn = plan.OPEN;
    const set = vi.fn();
    const p = usePlanRange<string>('3m', '3m', set);
    plan.now = plan.FREE; // the free month ended while the screen was open
    p.pick('1y');
    expect(set).not.toHaveBeenCalled();
    expect(plan.explain).toHaveBeenCalledTimes(1);
  });

  it('the tap reads the plan at the tap: drawn closed, open by the time of the tap, it goes through', async () => {
    const { usePlanRange } = await hook();
    const set = vi.fn();
    const p = usePlanRange<string>('3m', '3m', set);
    plan.now = plan.OPEN; // a gym answer arrived
    p.pick('1y');
    expect(set).toHaveBeenCalledWith('1y');
    expect(plan.explain).not.toHaveBeenCalled();
  });

  it('Profile reads bars again when the drawn range changes without a tap (G2 A1)', async () => {
    const { rangeNeedsRead } = await hook();
    expect(rangeNeedsRead(null, 'weeks')).toBe(false); // nothing read yet: the first load reads
    expect(rangeNeedsRead('weeks', 'weeks')).toBe(false);
    expect(rangeNeedsRead('year', 'weeks')).toBe(true); // plan closed while open: read the free range
    expect(rangeNeedsRead('weeks', 'year')).toBe(true); // plan opened (or a tap): read the remembered range
  });

  it('one rule answers both the drawn range and the tap', () => {
    expect(F.rangeAllowed('3m', plan.FREE)).toBe(true);
    expect(F.rangeAllowed('weeks', plan.FREE)).toBe(true);
    expect(F.rangeAllowed('30d', plan.FREE)).toBe(true);
    expect(F.rangeAllowed('1y', plan.FREE)).toBe(false);
    expect(F.rangeAllowed('year', plan.FREE)).toBe(false);
    expect(F.rangeAllowed('all', plan.FREE)).toBe(false);
    expect(F.rangeAllowed('all', plan.OPEN)).toBe(true);
  });

  // Guards that already hold: a new range id must be known to the plan rule, and every free fallback is free.
  it('every range a chart offers, except All time, has a month count', () => {
    for (const r of [...EXERCISE_RANGES, ...PROFILE_RANGES, ...STAT_RANGES]) {
      if (r.id === 'all') expect(L.monthsOfRange(r.id)).toBeNull();
      else expect(L.monthsOfRange(r.id), r.id).not.toBeNull();
    }
  });

  it('every free fallback is inside Basic', () => {
    for (const c of CHARTS) expect(L.rangeForPlan<string>(c.fallback, 'none', plan.FREE as never), c.name).toBe(c.fallback);
  });
});

/** Every .ts/.tsx file under src, as [path relative to src with forward slashes, text]. */
function sources(): [string, string][] {
  const out: [string, string][] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(name)) out.push([relative(SRC, p).split('\\').join('/'), readFileSync(p, 'utf8')]);
    }
  };
  walk(SRC);
  return out;
}

describe('C-81 family guard: no chart wires its own plan check (R-769)', () => {
  const ALL = sources();

  it('only the plan files call the chart plan rules', () => {
    const allowed = new Set(['cloud/limits.ts', 'cloud/limitsFlag.ts', 'plan/usePlanRange.ts']);
    const bad = ALL.filter(([f, t]) => !allowed.has(f) && /\b(chartAllowed|rangeForPlan|rangeAllowed|chartMonthsAllowed)\(/.test(t)).map(([f]) => f);
    expect(bad).toEqual([]);
  });

  it('every screen that holds a chart range gets it from usePlanRange', () => {
    const holders = ALL.filter(([f, t]) => f.endsWith('.tsx') && /useState<\s*(ChartRange|StatRange|DistRange)\b|\bs\.chartRange\b/.test(t));
    expect(holders.length).toBeGreaterThanOrEqual(4);
    for (const [f, t] of holders) {
      if (f === 'app/exercise/[id].tsx') {
        // Only holds the pick for ExerciseMetricChart, which runs the plan check.
        expect(t).toMatch(/onRangeChange=\{setChartRange\}/);
        expect(t).toMatch(/range=\{chartRange\}/);
      } else {
        expect(t, f).toMatch(/usePlanRange\(/);
      }
    }
  });

  it('every range control is fed by usePlanRange', () => {
    const shows = ALL.filter(([f, t]) => f.endsWith('.tsx') && /options=\{(CHART_RANGES|STAT_RANGES|DIST_RANGES)\}|CHART_RANGES\.map/.test(t));
    expect(shows.length).toBeGreaterThanOrEqual(3);
    for (const [f, t] of shows) {
      if (f === 'tracker/components/profile/HistoryChartCard.tsx') continue; // Profile fills its onRange, below
      expect(t, f).toMatch(/usePlanRange\(/);
    }
    const profile = ALL.find(([f]) => f === 'app/(tabs)/profile.tsx')?.[1] ?? '';
    expect(profile).toMatch(/pick: pickRange\b[^]*?=\s*usePlanRange\(/);
    expect(profile).toMatch(/onRange=\{pickRange\}/);
  });

  it('Statistics checks both its range and its period', () => {
    const stats = ALL.find(([f]) => f === 'app/stats.tsx')?.[1] ?? '';
    expect(stats.match(/usePlanRange\(/g)?.length).toBe(2);
  });

  it('Profile reads bars when the drawn range changes (G2 A1)', () => {
    const profile = ALL.find(([f]) => f === 'app/(tabs)/profile.tsx')?.[1] ?? '';
    expect(profile).toMatch(/rangeNeedsRead\([^)]*,\s*range\)/);
    // G5: the range is marked as asked before the wait, so a quick tap back is read too, and a read the member
    // moved on from is dropped instead of leaving a spinner.
    expect(profile).toMatch(/lastRead\.current = range;\s*\n[^]*?rangeRef\.current === range \? loadChart\(range, stamp\)/);
    expect(profile).toMatch(/if \(rangeRef\.current === r\) setChartLoading\(true\)/);
  });

  it('the exercise chart shows no picked point outside the drawn range (G5)', () => {
    const t = ALL.find(([f]) => f === 'tracker/components/ExerciseMetricChart.tsx')?.[1] ?? '';
    expect(t).toMatch(/inspect && data\.some\(\(p\) => p\.x === inspect\.x\)/);
  });
});
