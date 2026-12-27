/**
 * R-1345 (F363, F364): the records explain themselves. A record is one best that was beaten; a row of the list is one
 * set with a label for each record it earned. So the same set never stands two times, and the labels of all rows add up
 * to the one total (Profile, Charts, the Records page).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { recordsTotal } from '@/tracker/engine/headline';
import { exerciseRecords, RECORD_LABEL, type RecordKind, type RecordSession, type RecordSet } from '@/tracker/engine/records';
import { previewRows, recordSetRows } from '@/tracker/engine/recordSets';
import { recordDetailText, recordPartText, recordRowSpoken, recordRowValue, recordValueText, type RecordTextContext } from '@/tracker/services/recordText';
import { flattenEvents, type ExerciseRecordSet, type RecordEventRow } from '@/tracker/services/recordsService';

const set = (weightKg: number, reps: number, more: Partial<RecordSet> = {}): RecordSet => ({ weightKg, reps, durationSec: null, distanceM: null, loadMode: null, ...more });
const ev = (exerciseId: string, sessionId: string, dateISO: string, kind: RecordKind, value: number, s: RecordSet | null) => ({ exerciseId, sessionId, dateISO, kind, value, set: s });
const labels = (rows: readonly { hits: readonly unknown[] }[]): number => rows.reduce((a, r) => a + r.hits.length, 0);

const KG: RecordTextContext = { logType: 'weight_reps', loadMode: 'one', distUnit: 'km', units: 'metric' };
const LB: RecordTextContext = { ...KG, units: 'imperial' };

// Cable Crunch 35 kg x 14 on 9 Dec: the newest set beat two bests.
const CRUNCH = [
  ev('crunch', 'w9', '2026-12-09', 'best_set', 490, set(35, 14)),
  ev('crunch', 'w9', '2026-12-09', 'rep_record', 35, set(35, 14)),
];

describe('one set stands one time', () => {
  it('Cable Crunch 35 kg x 14 beat two bests: one row, the rep record first', () => {
    const rows = recordSetRows(CRUNCH);
    expect(rows).toHaveLength(1);
    expect(rows[0].hits.map((h) => h.kind)).toEqual(['rep_record', 'best_set']);
    expect(rows[0]).toMatchObject({ kind: 'rep_record', exerciseId: 'crunch', sessionId: 'w9', dateISO: '2026-12-09' });
  });

  it('two different sets of one workout are two rows, each with its own label', () => {
    const rows = recordSetRows([ev('bench', 'w1', '2026-12-01', 'weight', 100, set(100, 3)), ev('bench', 'w1', '2026-12-01', 'best_set', 800, set(80, 10))]);
    expect(rows.map((r) => r.hits.map((h) => h.kind))).toEqual([['weight'], ['best_set']]);
  });

  it('the same numbers in two workouts, or counted in another way, are two rows', () => {
    expect(recordSetRows([ev('bench', 'w2', '2026-12-08', 'weight', 100, set(100, 3)), ev('bench', 'w1', '2026-12-01', 'weight', 100, set(100, 3))])).toHaveLength(2);
    expect(recordSetRows([ev('curl', 'w1', '2026-12-01', 'weight', 10, set(10, 12)), ev('curl', 'w1', '2026-12-01', 'best_set', 120, set(10, 12, { loadMode: 'side' }))])).toHaveLength(2);
  });

  it('"Best workout" belongs to no set, so it keeps its own row', () => {
    const rows = recordSetRows([...CRUNCH, ev('crunch', 'w9', '2026-12-09', 'best_session', 1470, null)]);
    expect(rows.map((r) => r.kind)).toEqual(['rep_record', 'best_session']);
  });

  it('one run with the longest distance and the best pace is one row', () => {
    const run = set(0, 0, { durationSec: 1500, distanceM: 5000 });
    const rows = recordSetRows([ev('run', 'w1', '2026-12-01', 'distance', 5000, run), ev('run', 'w1', '2026-12-01', 'pace', 5000 / 1500, run)]);
    expect(rows.map((r) => r.hits.map((h) => h.kind))).toEqual([['pace', 'distance']]);
  });

  it('the order stays newest first, also when another exercise stands between two records of one set', () => {
    const rows = recordSetRows([
      CRUNCH[0],
      ev('squat', 'w9', '2026-12-09', 'weight', 120, set(120, 5)),
      CRUNCH[1],
      ev('bench', 'w1', '2026-12-01', 'weight', 100, set(100, 3)),
    ]);
    expect(rows.map((r) => [r.exerciseId, r.dateISO])).toEqual([['crunch', '2026-12-09'], ['squat', '2026-12-09'], ['bench', '2026-12-01']]);
  });

  it('no records give no rows', () => {
    expect(recordSetRows([])).toEqual([]);
    expect(previewRows([], 3)).toEqual([]);
  });

  it('the 3 rows on Charts are 3 different exercises, and one row when only one exercise has records', () => {
    const rows = recordSetRows([
      ...CRUNCH,
      ev('crunch', 'w8', '2026-12-08', 'weight', 34, set(34, 5)),
      ev('squat', 'w7', '2026-12-07', 'weight', 120, set(120, 5)),
      ev('bench', 'w6', '2026-12-06', 'weight', 100, set(100, 3)),
      ev('row', 'w5', '2026-12-05', 'weight', 60, set(60, 8)),
    ]);
    expect(previewRows(rows, 3).map((r) => [r.exerciseId, r.sessionId])).toEqual([['crunch', 'w9'], ['squat', 'w7'], ['bench', 'w6']]);
    expect(previewRows(recordSetRows(CRUNCH), 3)).toHaveLength(1);
  });
});

describe('an imported history of 500 workouts', () => {
  // Made-up but fixed numbers: 12 exercises, 4 in each workout, weights and reps that go up and down.
  const byExercise = new Map<string, RecordSession[]>();
  const start = Date.UTC(2023, 0, 2);
  for (let w = 0; w < 500; w += 1) {
    const dateISO = new Date(start + w * 2 * 86_400_000).toISOString().slice(0, 10);
    for (let k = 0; k < 4; k += 1) {
      const e = (w + k * 5) % 12;
      const sets = [0, 1, 2].map((i) => set(20 + e * 5 + Math.floor(w / 25) * 2.5 + ((w * 7 + i * 3) % 5) * 2.5, 5 + ((w * 3 + i * 5 + e) % 9)));
      if (w % 40 === 0) sets.push(set(10, 30, { loadMode: 'side' })); // a few sets counted in another way
      const id = `ex${e}`;
      byExercise.set(id, [...(byExercise.get(id) ?? []), { sessionId: `w${w}`, dateISO, startedAt: w, sets }]);
    }
  }
  const records = new Map([...byExercise].map(([id, sessions]) => [id, { info: { name: id, logType: 'weight_reps', loadMode: 'one', distUnit: 'km' }, records: exerciseRecords(sessions, { logType: 'weight_reps', loadMode: 'one', bwShare: 0 }, []) } as unknown as ExerciseRecordSet]));
  const events: RecordEventRow[] = flattenEvents(records);
  const rows = recordSetRows(events);

  it('the labels of all rows add up to the one total, in fewer rows', () => {
    expect(byExercise.size).toBe(12);
    expect(events.length).toBeGreaterThan(200);
    expect(labels(rows)).toBe(recordsTotal(events));
    expect(rows.length).toBeLessThan(events.length);
  });

  it('no two rows have the same key, and the days never go up', () => {
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
    for (let i = 1; i < rows.length; i += 1) expect(rows[i].dateISO <= rows[i - 1].dateISO).toBe(true);
  });
});

describe('the words of a row', () => {
  const parts = (hits: Parameters<typeof recordRowValue>[0], ctx: RecordTextContext) => hits.map((h) => [RECORD_LABEL[h.kind], recordPartText(h, ctx, hits.length === 1)]);

  it('Cable Crunch as a screen reader says it, whole', () => {
    const { hits } = recordSetRows(CRUNCH)[0];
    expect(recordRowValue(hits, KG)).toBe('35 kg × 14');
    expect(recordRowSpoken('Cable Crunch', '9 Dec 2026', hits, KG)).toBe(
      'Cable Crunch, 35 kg × 14, 9 Dec 2026. Rep record, more weight for these reps. Best set, 490 kg in one set.',
    );
  });

  it('heaviest weight with estimated 1-rep max: the set on the right, no number is lost', () => {
    const s = set(45, 4);
    const { hits } = recordSetRows([ev('bench', 'w1', '2026-12-01', 'e1rm', 51, s), ev('bench', 'w1', '2026-12-01', 'weight', 45, s)])[0];
    expect(recordRowValue(hits, KG)).toBe('45 kg × 4');
    expect(parts(hits, KG)).toEqual([['Heaviest weight', '45 kg'], ['Estimated 1-rep max', '51 kg']]);
    expect(recordRowValue(hits, LB)).toBe('99.2 lb × 4');
    expect(parts(hits, LB)).toEqual([['Heaviest weight', '99.2 lb'], ['Estimated 1-rep max', '112.4 lb']]);
  });

  it('an added-weight move says "+10 kg × 8"', () => {
    const s = set(10, 8);
    const { hits } = recordSetRows([ev('dip', 'w1', '2026-12-01', 'weight', 10, s), ev('dip', 'w1', '2026-12-01', 'reps', 8, s)])[0];
    const ctx: RecordTextContext = { ...KG, logType: 'weighted' };
    expect(recordRowValue(hits, ctx)).toBe('+10 kg × 8');
    expect(parts(hits, ctx)).toEqual([['Heaviest weight', '+10 kg'], ['Most reps', '8 reps']]);
  });

  it('bodyweight reps alone, and with a second label', () => {
    const ctx: RecordTextContext = { ...KG, logType: 'reps' };
    const reps = ev('pullup', 'w1', '2026-12-01', 'reps', 15, set(0, 15));
    expect(recordRowValue([reps], ctx)).toBe('15 reps');
    expect(recordPartText(reps, ctx, true)).toBeNull();
    // A label with no grey text is said alone.
    expect(recordRowSpoken('Pull Up', '1 Dec 2026', [reps], ctx)).toBe('Pull Up, 15 reps, 1 Dec 2026. Most reps.');
    expect(recordRowValue([ev('pullup', 'w1', '2026-12-01', 'best_set', 900, set(0, 15)), reps], ctx)).toBe('15 reps');
  });

  it('a run with two labels: both numbers and its time can be read', () => {
    const run = set(0, 0, { durationSec: 1500, distanceM: 5000 });
    const ctx: RecordTextContext = { ...KG, logType: 'time_distance' };
    const { hits } = recordSetRows([ev('run', 'w1', '2026-12-01', 'distance', 5000, run), ev('run', 'w1', '2026-12-01', 'pace', 5000 / 1500, run)])[0];
    expect(recordRowValue(hits, ctx)).toBe('5:00 /km');
    expect(parts(hits, ctx)).toEqual([['Best pace', '5:00 /km, 5 km in 25:00'], ['Longest distance', '5 km']]);
  });

  it('one record alone keeps the same value and grey text as before, in kg and in lb', () => {
    const all = [
      ev('bench', 'w1', '2026-12-01', 'weight', 45, set(45, 4)),
      ev('bench', 'w1', '2026-12-01', 'e1rm', 51, set(45, 4)),
      CRUNCH[0],
      CRUNCH[1],
      ev('bench', 'w1', '2026-12-01', 'best_session', 1470, null),
    ];
    for (const ctx of [KG, LB]) {
      for (const h of all) {
        expect(recordRowValue([h], ctx)).toBe(recordValueText(h, ctx));
        expect(recordPartText(h, ctx, true)).toBe(recordDetailText(h, ctx));
      }
    }
  });
});

describe('the Records page', () => {
  it('draws one row for each set, and no grey line is cut', () => {
    const page = readFileSync(join(__dirname, '..', '..', 'src', 'app', 'records.tsx'), 'utf8');
    expect(page).toMatch(/recordSetRows\(rows\)/);
    expect(page).toMatch(/withMonthHeadings\(sets\)/);
    expect(page).not.toMatch(/numberOfLines=\{1\}/);
    expect(page).toMatch(/recordRowSpoken\(/);
    expect(page).toMatch(/sets\.length < rows\.length \?/);
    expect(page).toContain('testID="records-see-all"');
    expect(page).toContain('One set can earn more than one record.');
  });
});
