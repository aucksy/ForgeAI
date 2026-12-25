/**
 * D-05 slices 2-4 (R-792, 9 Dec 2026 night): counts and records give one answer on every screen.
 *
 *  - Slice 2, records: Profile's header said "Records 40" (lifts that beat their best, added workout by workout),
 *    the Records page said "87 records" and Charts said "87 in all". Every number labelled "Records" now counts
 *    records, one per badge of the Records list (`recordsTotal`, `recordsByWorkout`): Profile, Charts, the Records
 *    page, each workout card and each workout's page, so the cards add up to the header.
 *  - Slice 3, "the last 3 months": Profile's chart counts whole Monday weeks (owner rule R-500/C2-2), so it covers
 *    91 to 97 days, while Statistics' "Last 3 months" is exactly 91 days. The Profile line now names the day it
 *    counts from ("Kg lifted since 13 Jul · 27 workouts"), so the two screens never use the same words for
 *    different days.
 * Each test failed on the code before this change.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { liftsBeatingBest, recordsByWorkout, recordsFromText, recordsTotal } from '@/tracker/engine/headline';
import { chartBars, chartTotalCaptionText, type ChartSession } from '@/tracker/engine/historyChart';
import { detailStats } from '@/tracker/services/workoutDetail';

const read = (p: string): string => readFileSync(join(__dirname, '..', '..', p), 'utf8');

describe('slice 2: one records total on Profile, Charts and the Records page', () => {
  // Two workouts: bench set 3 kinds of record in the first; bench 2 kinds and squat 1 in the second.
  const events = [
    ...['weight', 'e1rm', 'best_set'].map((kind) => ({ sessionId: 'w1', exerciseId: 'bench', dateISO: '2026-12-01', kind })),
    ...['weight', 'e1rm'].map((kind) => ({ sessionId: 'w2', exerciseId: 'bench', dateISO: '2026-12-08', kind })),
    { sessionId: 'w2', exerciseId: 'squat', dateISO: '2026-12-08', kind: 'weight' },
  ];

  it('the total is every record listed (6), not lifts added per workout (3)', () => {
    expect(recordsTotal(events)).toBe(6);
    expect(recordsTotal([])).toBe(0);
  });

  it('R-1159: the line says what the number counts: records, and the lifts they are from', () => {
    expect(recordsFromText(711, 32)).toBe('711 records from 32 lifts');
    expect(recordsFromText(1, 1)).toBe('1 record from 1 lift');
    expect(recordsFromText(2, 1)).toBe('2 records from 1 lift');
    expect(recordsFromText(1234, 40)).toBe('1,234 records from 40 lifts');
    expect(recordsFromText(recordsTotal(events), liftsBeatingBest(events))).toBe('6 records from 2 lifts');
  });

  it('Profile header, Charts and the Records page all read recordsTotal', () => {
    expect(read('src/tracker/services/profileService.ts')).toMatch(/records: recordsTotal\(events\)/);
    const stats = read('src/app/stats.tsx');
    expect(stats).toMatch(/recordsFromText\(recordsTotal\(d\.events\), liftsBeatingBest\(d\.events\)\)/);
    expect(stats).not.toMatch(/fmtInt\(d\.events\.length\)/);
    const records = read('src/app/records.tsx');
    expect(records).toMatch(/recordsTotal\(rows\)/);
    expect(records).toMatch(/recordsFromText\(shown, liftsBeatingBest\(rows\)\)/);
    expect(records).not.toMatch(/\$\{rows\.length\} \$\{rows\.length === 1/);
  });

  it('each workout card and workout page counts the same way, so the cards add up to the header', () => {
    const by = recordsByWorkout(events);
    expect(by.get('w1')).toBe(3);
    expect(by.get('w2')).toBe(3);
    expect([...by.values()].reduce((a, b) => a + b, 0)).toBe(recordsTotal(events));
    expect(read('src/tracker/services/profileService.ts')).toMatch(/const counts = recordsByWorkout\(events\)/);
    const page = detailStats({ durationSec: 0, totalVolumeKg: 100, workingSetCount: 3, records: events.filter((e) => e.sessionId === 'w2'), session: { exercises: [] }, setMeta: {} } as never, 'metric');
    expect(page.find((x) => x.label === 'Records')).toEqual({ label: 'Records', value: '3' });
  });

  it('the old Profile-only rule is gone from the app', () => {
    expect(read('src/tracker/services/feedCard.ts')).not.toMatch(/liftRecordsTotal/);
    expect(read('src/tracker/services/profileService.ts')).not.toMatch(/liftRecordsTotal/);
  });
});

describe('slice 3: Profile names the day its "3 months" start from', () => {
  const s = (dateISO: string, volumeKg = 1000): ChartSession => ({ dateISO, volumeKg, durationSec: 3600, reps: 50 });

  it('Wed 14 Oct: whole weeks from Mon 13 Jul, so the line says "since 13 Jul"', () => {
    const bars = chartBars([s('2026-07-13'), s('2026-10-13')], 'weeks', '2026-10-14');
    expect(chartTotalCaptionText(bars, 'weeks', 'volume', 'metric', '2026-10-14')).toBe('Kg lifted since 13 Jul · 2 workouts');
    expect(chartTotalCaptionText(bars, 'weeks', 'reps', 'imperial', '2026-10-14')).toBe('Reps since 13 Jul · 2 workouts');
    expect(chartTotalCaptionText(bars, 'weeks', 'volume', 'imperial', '2026-10-14')).toBe('Lb lifted since 13 Jul · 2 workouts');
  });

  it('across New Year the start day says its year (15 Jan 2027: since 12 Oct 2026)', () => {
    const bars = chartBars([], 'weeks', '2027-01-15');
    expect(chartTotalCaptionText(bars, 'weeks', 'duration', 'metric', '2027-01-15')).toBe('Time trained since 12 Oct 2026 · 0 workouts');
  });

  it('the other ranges keep their words', () => {
    const year = chartBars([s('2026-10-01')], 'year', '2026-10-14');
    expect(chartTotalCaptionText(year, 'year', 'volume', 'metric', '2026-10-14')).toBe('Kg lifted in the last 12 months · 1 workout');
    const all = chartBars([s('2023-01-05')], 'all', '2026-10-14', '2023-01-05');
    expect(chartTotalCaptionText(all, 'all', 'volume', 'metric', '2026-10-14')).toBe('Kg lifted since Jan 2023 · 1 workout');
  });

  it('the Profile card passes today, so the year rule follows the phone day', () => {
    expect(read('src/tracker/components/profile/HistoryChartCard.tsx')).toMatch(/chartTotalCaptionText\(list, range, metric, units, today\)/);
  });
});
