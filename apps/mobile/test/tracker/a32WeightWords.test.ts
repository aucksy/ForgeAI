/**
 * A-32 (R-1147, names-and-numbers-agree): a set's weight reads the same on each screen. One rule and one rounding,
 * `wNum`: up to 2 decimals in kilos, 1 in pounds. A plate has 2 in both units (1.25 is a real plate). Estimates,
 * body weight and averages keep 1. Part D is the family's search: a new place that rounds by itself fails here.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { fmtWeight, kgNum, kgText } from '@/lib/format';
import { KG_PER_LB, setDisplayUnits } from '@/lib/units';
import { rupees } from '@/shop/money';
import { setW } from '@/tracker/components/setRowLayout';
import { kgToTyped, showW, showWU, typedToKg } from '@/tracker/components/unitText';
import type { TrackedSetEntry } from '@/tracker/db/exerciseHistory';
import { replaceWeighInQuestion } from '@/tracker/engine/bodyCheck';
import { targetKgText } from '@/tracker/engine/progression';
import { setLabel } from '@/tracker/services/exerciseHeadline';
import { historySetText } from '@/tracker/services/exerciseWorkoutStats';
import { wasText } from '@/tracker/services/liveRecords';
import { recordValueText, type RecordTextContext } from '@/tracker/services/recordText';
import { bestSetText } from '@/tracker/share/workoutInput';

const set = (weightKg: number, reps: number): TrackedSetEntry =>
  ({ id: 's1', sessionId: 'w1', exerciseId: 'b', setNumber: 1, weightKg, reps, isWarmup: false, isPR: false }) as unknown as TrackedSetEntry;
const CTX: RecordTextContext = { logType: 'weight_reps', loadMode: 'one', distUnit: 'km', units: 'metric' };

afterEach(() => setDisplayUnits('metric'));

describe('A: kilos keep up to 2 decimals in every place', () => {
  it('the shared functions', () => {
    expect(showW(1.25, 'metric')).toBe('1.25');
    expect(showWU(21.25, 'metric')).toBe('21.25 kg');
    expect(fmtWeight(11.25, 'metric')).toBe('11.25 kg');
    expect(kgText(61.25, 'metric')).toBe('61.25 kg');
  });
  it('the exercise page and the "before:" part of a record', () => {
    expect(setLabel(set(61.25, 5), 'weight_reps', 'metric', 'km')).toBe('61.25 × 5');
    expect(historySetText(set(61.25, 5), 'weight_reps', 'metric', 'km')).toBe('61.25 kg × 5');
    expect(wasText({ weightKg: 11.25, reps: 10 }, { reps: 12, loadMode: null }, CTX)).toBe('before: 11.25 kg × 10');
  });
  it('the top set on the share picture, never 11.3 kg', () => {
    expect(bestSetText([set(11.25, 10)], { logType: 'weight_reps', loadMode: 'one', distUnit: 'km' }, {})).toBe('11.25 kg × 10');
  });
  it('the weight box: short text, and what is typed is what is saved', () => {
    expect(kgToTyped(61.23496995, 'metric')).toBe('61.23');
    expect(typedToKg('61.5', 'metric')).toBe(61.5);
  });
  it('one rounding: 61.235 kg is 61.24 everywhere', () => {
    expect(showW(61.235, 'metric')).toBe('61.24');
    expect(kgNum(61.235, 'metric')).toBe('61.24');
    expect(kgToTyped(61.235, 'metric')).toBe('61.24');
    expect(setW(61.235, 'metric')).toBe('61.24');
    expect(fmtWeight(61.235, 'metric')).toBe('61.24 kg');
    expect(targetKgText(61.235)).toBe('61.24 kg');
  });
  it('a set that was logged as 50 lb', () => {
    expect(fmtWeight(50 * KG_PER_LB, 'metric')).toBe('22.68 kg');
  });
});

describe('B: pounds keep 1 decimal, and a plate has its true weight', () => {
  it('a weight, and a 1.25 lb plate', () => {
    expect(showW(100, 'imperial')).toBe('220.5');
    expect(showW(1.25 * KG_PER_LB, 'imperial', 2)).toBe('1.25');
    expect(kgToTyped(100, 'imperial')).toBe('220.5');
    expect(kgToTyped(typedToKg('135', 'imperial'), 'imperial')).toBe('135');
    expect(showWU(45 * KG_PER_LB, 'imperial')).toBe('45 lb');
  });
});

describe('C: what stays as it is', () => {
  it('whole and half kilos', () => {
    for (const [kg, text] of [[60, '60'], [62.5, '62.5']] as const) {
      expect(showW(kg, 'metric')).toBe(text);
      expect(setW(kg, 'metric')).toBe(text);
      expect(kgNum(kg, 'metric')).toBe(text);
      expect(fmtWeight(kg, 'metric')).toBe(`${text} kg`);
      expect(kgToTyped(kg, 'metric')).toBe(text);
    }
  });
  it('the body weight question has 1 decimal', () => {
    expect(replaceWeighInQuestion({ dateISO: '2026-12-10', weightKg: 80.25 }, 'metric', '2026-12-24')).toMatch(/^Replace 80\.3 kg on /);
  });
  it('an estimate has 1 decimal, and a price shows its paise', () => {
    expect(recordValueText({ kind: 'e1rm', value: 101.27, set: null, sessionId: '', dateISO: '' }, CTX)).toBe('101.3 kg');
    expect(rupees(149950)).toBe('₹1,499.50');
  });
});

// ------------------------------------------------------------------ D: the search that finds every place

const ROOT = join(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
/** The code with its comments taken out. */
const code = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
function files(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    if (statSync(join(ROOT, rel)).isDirectory()) return files(rel);
    return /\.tsx?$/.test(name) ? [rel] : [];
  });
}

/** Files that turn kilos into the member's unit and also round a number by themselves, each with its reason. */
const MAY_ROUND: Record<string, string> = {
  'src/ai/unitText.ts': 'the coach chat is switched off',
  'src/lib/format.ts': 'the shared functions',
  'src/app/measures/add.tsx': 'body weight and sizes, 1 decimal',
  'src/app/measures/index.tsx': 'body weight and sizes, 1 decimal',
  'src/app/report/[period].tsx': 'body weight',
  'src/components/analytics/BodyWeightSection.tsx': 'body weight',
  'src/tracker/engine/headline.ts': 'body weight change',
  'src/tracker/engine/progressTop.ts': 'body weight and averages',
  'src/components/analytics/LiftsSection.tsx': 'on no screen',
  'src/components/exercise/ExerciseCharts.tsx': 'on no screen',
  'src/tracker/components/SessionSummary.tsx': 'RPE',
  'src/tracker/services/shareText.ts': 'RPE',
  'src/tracker/services/workoutDetail.ts': 'RPE',
  'src/tracker/engine/historyChart.ts': 'hours',
  'src/tracker/engine/reports.ts': 'sets',
  'src/tracker/services/exerciseChart.ts': "estimates and totals; a set's weight has its own 2 decimals there",
  'src/tracker/services/setEntry.ts': 'the plus and minus step',
  'src/tracker/services/vsLastTime.ts': 'a difference, 2 decimals in kilos',
};
const ROUNDS = [/trimNum\(/, /toFixed\(1\)/, /Math\.round\([^;]*\* 10\) \/ 10/];
const roundsItself = (src: string): boolean => /kgTo(?:Shown|Display)\(/.test(src) && ROUNDS.some((r) => r.test(src));

describe('D: no place rounds a weight by itself', () => {
  it('the search sees such a place, and leaves a clean one alone', () => {
    expect(roundsItself(code('const a = `${trimNum(kgToShown(kg))} kg`;'))).toBe(true);
    expect(roundsItself(code('const a = fmtW(kg, units); // trimNum(kgToShown(kg))'))).toBe(false);
  });
  it('every file with its own rounding is on the list with its reason', () => {
    const found = files('src')
      .filter((f) => !(f in MAY_ROUND) && roundsItself(code(read(f))))
      .map((f) => `${f} rounds a weight by itself: use wNum, fmtW, fmtWeight or showW, or add it here with its reason`);
    expect(found).toEqual([]);
  }, 60_000);
});

describe('E: a plate on the plate calculator and the 1-rep max page has 2 decimals in both units', () => {
  it.each([
    ['src/tracker/components/PlateCalcSheet.tsx', 2],
    ['src/app/one-rep-max.tsx', 1],
  ] as const)('%s', (file, places) => {
    const src = code(read(file));
    expect(src.match(/showW\(p, units/g)).toHaveLength(places);
    expect(src.match(/showW\(p, units, 2\)/g)).toHaveLength(places);
  });
});
