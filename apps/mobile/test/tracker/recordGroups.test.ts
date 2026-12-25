/**
 * R-1159 (F364): one set that beats several bests is ONE row of the Records list, with a badge for each record.
 * The total stays the number of records, so the badges on the page add up to the number on Profile and Charts.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { liftsBeatingBest, recordsByWorkout, recordsFromText, recordsTotal } from '@/tracker/engine/headline';
import { groupRecordsBySet, latestPerExercise } from '@/tracker/engine/recordGroups';
import { exerciseRecords, type RecordSession } from '@/tracker/engine/records';
import type { VolumeRule } from '@/tracker/engine/volume';
import { recordBadgeText, recordGroupValue, recordRowSpoken, withMonthHeadings } from '@/tracker/services/recordText';
import { flattenEvents, type RecordEventRow } from '@/tracker/services/recordsService';

const W: VolumeRule = { logType: 'weight_reps', loadMode: 'one', bwShare: 0 };
const RUN: VolumeRule = { logType: 'time_distance', loadMode: 'one', bwShare: 0 };

const workout = (sessionId: string, dateISO: string, startedAt: number, sets: Partial<RecordSession['sets'][number]>[]): RecordSession => ({
  sessionId,
  dateISO,
  startedAt,
  sets: sets.map((s) => ({ weightKg: 0, reps: 0, ...s })),
});

function rowsOf(lifts: { id: string; name: string; rule: VolumeRule; sessions: RecordSession[] }[]): RecordEventRow[] {
  const by = new Map(lifts.map((l) => [l.id, { info: { ...l.rule, id: l.id, name: l.name, distUnit: 'km' }, records: exerciseRecords(l.sessions, l.rule, []) }]));
  return flattenEvents(by as never);
}

/** Workout A sets the first bests (never news); workout B beats them. */
const rows = rowsOf([
  {
    id: 'bench',
    name: 'Bench Press',
    rule: W,
    sessions: [workout('A', '2026-12-02', 1, [{ weightKg: 80, reps: 8 }]), workout('B', '2026-12-09', 2, [{ weightKg: 85, reps: 8 }, { weightKg: 85, reps: 6 }])],
  },
  {
    id: 'crunch',
    name: 'Cable Crunch',
    rule: W,
    sessions: [workout('A', '2026-12-02', 1, [{ weightKg: 35, reps: 12 }]), workout('B', '2026-12-09', 2, [{ weightKg: 35, reps: 14 }])],
  },
]);

describe('one row for one set', () => {
  const groups = groupRecordsBySet(rows);
  const crunch = groups[2];

  it('8 records from 2 lifts are 4 rows with 4, 1, 2 and 1 badges', () => {
    expect(recordsFromText(recordsTotal(rows), liftsBeatingBest(rows))).toBe('8 records from 2 lifts');
    expect(groups.map((g) => [g.exerciseName, g.hits.length])).toEqual([
      ['Bench Press', 4],
      ['Bench Press', 1],
      ['Cable Crunch', 2],
      ['Cable Crunch', 1],
    ]);
    expect(groups[0].hits.map((h) => h.kind)).toEqual(['weight', 'e1rm', 'rep_record', 'best_set']);
  });

  it('the badges add up to the total on Profile, Charts and the workout card', () => {
    const badges = groups.reduce((sum, g) => sum + g.hits.length, 0);
    expect(badges).toBe(8);
    expect(badges).toBe(recordsTotal(rows));
    expect(badges).toBe(recordsByWorkout(rows).get('B'));
  });

  it('the value is the set, or the kg of the whole workout', () => {
    expect(groups.map((g) => recordGroupValue(g, g.info))).toEqual(['85 kg × 8', '1,190 kg', '35 kg × 14', '490 kg']);
  });

  it('each badge has its own text, so no number is lost', () => {
    expect(crunch.hits.map((h) => recordBadgeText(h, crunch, crunch.info))).toEqual(['more reps at this weight', '490 kg in one set']);
    expect(groups[0].hits.map((h) => recordBadgeText(h, groups[0], groups[0].info))).toEqual(['85 kg', '107.7 kg', 'more weight for these reps', '680 kg in one set']);
    expect(recordBadgeText(groups[1].hits[0], groups[1], groups[1].info)).toBe('in one workout');
  });

  it('a screen reader hears the name, each record, the set and the date', () => {
    const start = 'Cable Crunch, Rep record, more reps at this weight, Best set, 490 kg in one set, 35 kg × 14';
    expect(recordRowSpoken(crunch, '9 Dec 2026')).toBe(`${start}, 9 Dec 2026`);
    expect(recordRowSpoken(crunch)).toBe(start);
  });

  it('pounds: the same rows and badges, only the texts change', () => {
    expect(groups).toHaveLength(4);
    expect(groups.reduce((sum, g) => sum + g.hits.length, 0)).toBe(8);
    expect(recordGroupValue(groups[0], { ...groups[0].info, units: 'imperial' })).toBe('187.4 lb × 8');
  });

  it('a run that beats pace and distance reads as the run itself', () => {
    const run = groupRecordsBySet(
      rowsOf([
        {
          id: 'run',
          name: 'Running',
          rule: RUN,
          sessions: [workout('A', '2026-12-02', 1, [{ distanceM: 3000, durationSec: 1080 }]), workout('B', '2026-12-09', 2, [{ distanceM: 5000, durationSec: 1560 }])],
        },
      ]),
    );
    expect(run).toHaveLength(1);
    expect(run[0].hits.map((h) => h.kind)).toEqual(['pace', 'distance']);
    expect(recordGroupValue(run[0], run[0].info)).toBe('5 km in 26:00');
  });

  it('negative: two sets, two workouts and the whole workout never share a row', () => {
    const base = rows.find((r) => r.kind === 'best_set' && r.exerciseId === 'crunch') as RecordEventRow;
    const rep: RecordEventRow = { ...base, kind: 'rep_record' };
    const otherSet: RecordEventRow = { ...base, kind: 'weight', set: { weightKg: 40, reps: 3 } };
    expect(groupRecordsBySet([base, rep])).toHaveLength(1);
    expect(groupRecordsBySet([base, otherSet])).toHaveLength(2);
    expect(groupRecordsBySet([base, { ...rep, sessionId: 'C' }])).toHaveLength(2);
    expect(groupRecordsBySet([base, { ...rep, exerciseId: 'other' }])).toHaveLength(2);
    expect(groupRecordsBySet([base, { ...base, kind: 'best_session', set: null }])).toHaveLength(2);
    expect(groupRecordsBySet([])).toEqual([]);
  });

  it('the newest stays first and the month headings still work', () => {
    const older = rows.map((r) => ({ ...r, dateISO: '2026-11-20', sessionId: 'O' }));
    const items = withMonthHeadings(groupRecordsBySet([...rows, ...older]));
    expect(items.filter((i) => i.kind === 'month')).toHaveLength(2);
    expect(items.filter((i) => i.kind === 'record')).toHaveLength(8);
    expect(items[0].kind).toBe('month');
    expect(items[5].kind).toBe('month');
  });

  it('the preview on Charts shows an exercise once', () => {
    expect(latestPerExercise(groups, 3).map((g) => g.exerciseName)).toEqual(['Bench Press', 'Cable Crunch']);
    expect(latestPerExercise(groups, 1).map((g) => g.exerciseName)).toEqual(['Bench Press']);
    expect(latestPerExercise([], 3)).toEqual([]);
  });
});

describe('the screens use the one rule and the one row', () => {
  const src = (p: string): string => readFileSync(join(__dirname, '..', '..', 'src', p), 'utf8');

  it('the Records page and the month report draw the same row', () => {
    const page = src('app/records.tsx');
    expect(page).toContain('withMonthHeadings(groupRecordsBySet(rows))');
    expect(page).toContain('<RecordRow');
    expect(page).toContain('testID="records-see-all"');
    expect(page).toContain('accessibilityLabel={recordRowSpoken(');
    const report = src('app/report/[period].tsx');
    expect(report).toContain('groupRecordsBySet(data.records).slice(0, 5)');
    expect(report).toContain('<RecordRow');
    expect(report).toContain('accessibilityLabel={recordRowSpoken(');
  });

  it('a long name, value or grey line is never cut', () => {
    const row = src('tracker/components/RecordRow.tsx');
    expect(row).toContain('recordBadgeText(');
    expect(row).toContain("maxWidth: '50%'");
    expect(row).not.toContain('numberOfLines');
    expect(src('app/records.tsx')).not.toContain('numberOfLines');
  });

  it('Charts shows each exercise once and gives a long value room', () => {
    const stats = src('app/stats.tsx');
    expect(stats).toContain('latestPerExercise(groupRecordsBySet(d.events), RECENT_RECORDS)');
    expect(stats).toContain('longValue');
    expect(stats).toContain('testID="charts-record-row"');
    expect(src('components/stats/parts.tsx')).toContain('longValue');
  });
});
