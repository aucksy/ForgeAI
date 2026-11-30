/**
 * R-728 (D-79 + D-80 + D-77 + C-54): Profile and progress screens tell the truth about their
 * numbers. The family guard: the words or the tap next to a number read the same record as the
 * number itself.
 *   D-79  Ready today: the line under a tapped muscle names the workout its sets come from.
 *   D-80  Charts > Strength score: when the score is lower than the point before, one line says why.
 *   D-77  Body map: a shoulder cap coloured by side shoulder sets opens Side shoulders, and says so.
 *   C-54  Before and after: every pick keeps the older photo as Before.
 *
 * Written first (change-360 G3) as expected-to-fail tests; the R-728 build made each one pass.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { computeStrengthScore } from '@/engine/strength';
import { usesBannedWord } from '@/lib/words';
import { CATALOG } from '@/tracker/catalog/catalogData';
import { MUSCLES, setShares, type Muscle } from '@/tracker/catalog/muscles';
import { capsLitBySide, levelFor, regionLevel, regionMuscle, type MapLevel } from '@/tracker/engine/bodyMap';
import { muscleReadiness, restSetsLine, type LoggedExercise } from '@/tracker/engine/readiness';
import { strengthDrop, strengthDropLine, type StrengthPoint } from '@/tracker/engine/strengthWhy';
import { inOrder, pickPhoto } from '@/tracker/share/beforeAfterCard';

const src = (p: string) => readFileSync(join(__dirname, '..', '..', p), 'utf8');
const H = 3_600_000;

// ---------------------------------------------------------------- D-79 Ready today
describe('D-79: the tapped muscle names the workout its sets come from', () => {
  const NOW = Date.UTC(2026, 10, 4, 12, 0, 0); // Wed 4 Nov 2026, 17:30 in India
  const chest = { primary: ['chest'] as Muscle[], secondary: [] as Muscle[] };
  const ex = (hoursAgo: number, working: number, id: string, day: string): LoggedExercise => ({
    at: NOW - hoursAgo * H,
    workoutId: id,
    muscles: chest,
    working,
    day,
  });

  it('an older, heavier workout sets the rest: the line names that day and its 6 sets', () => {
    // Tue: 6 sets (72 h rest, ends in 42 h). Wed: 1 set (48 h rest, ends in 38 h). Tuesday's ends last.
    const rows = muscleReadiness([ex(30, 6, 'tue', '2026-11-03'), ex(10, 1, 'wed', '2026-11-04')], NOW);
    const r = rows.find((x) => x.muscle === 'chest')!;
    expect(r.sets).toBe(6);
    expect(r.workedOn).toBe('2026-11-03');
    const line = restSetsLine(r, '2026-11-04');
    expect(line).toBe('Your workout yesterday gave it 6 sets.');
    expect(line).not.toMatch(/last workout/i);
  });

  it('says today, yesterday, or the weekday (the rest never reaches back past 3 days)', () => {
    const one = (day: string, hoursAgo: number) =>
      muscleReadiness([ex(hoursAgo, 3, day, day)], NOW).find((x) => x.muscle === 'chest')!;
    expect(restSetsLine(one('2026-11-04', 2), '2026-11-04')).toBe('Your workout today gave it 3 sets.');
    expect(restSetsLine(one('2026-11-03', 26), '2026-11-04')).toBe('Your workout yesterday gave it 3 sets.');
    const twoDays = muscleReadiness([ex(50, 6, 'mon', '2026-11-02')], NOW).find((x) => x.muscle === 'chest')!;
    expect(restSetsLine(twoDays, '2026-11-04')).toBe('Your workout on Monday gave it 6 sets.');
  });

  it('a workout that crossed midnight is named by the day History lists it under (its start day)', () => {
    // Started Tue 23:30, ended Wed 00:40 (India). History lists it on Tuesday.
    const r = muscleReadiness([ex(11, 4, 'late', '2026-11-03')], NOW).find((x) => x.muscle === 'chest')!;
    expect(r.workedOn).toBe('2026-11-03');
    expect(restSetsLine(r, '2026-11-04')).toBe('Your workout yesterday gave it 4 sets.');
  });

  it('Ready today uses the shared line, never the old "Your last workout"', () => {
    const ready = src('src/app/ready.tsx');
    expect(ready).toMatch(/restSetsLine\(/);
    expect(ready).not.toMatch(/Your last workout gave it/);
    // The reads carry the workout's History day.
    expect(src('src/tracker/services/readinessService.ts')).toMatch(/date_iso AS day|day: r\.day/);
  });

  it('the line never uses a banned member word', () => {
    const r = muscleReadiness([ex(30, 6, 'tue', '2026-11-03')], NOW).find((x) => x.muscle === 'chest')!;
    expect(usesBannedWord(restSetsLine(r, '2026-11-04'))).toBe(false);
  });
});

// ---------------------------------------------------------------- D-80 Strength score
const pt = (dateISO: string, bodyWeightKg: number, lifts: Record<string, number>): StrengthPoint => ({
  dateISO,
  bodyWeightKg,
  lifts: Object.entries(lifts).map(([exerciseName, e1rmKg]) => ({ exerciseName, e1rmKg })),
});
const kg = (n: number) => `${n} kg`;
const score = (p: StrengthPoint) => computeStrengthScore({ bodyWeightKg: p.bodyWeightKg, lifts: p.lifts }).score;

describe('D-80: when the Strength score falls, one line says why', () => {
  it('a key lift that counts for the first time', () => {
    const pts = [pt('2026-10-31', 80, { 'Bench Press': 100 }), pt('2026-11-30', 80, { 'Bench Press': 100, Deadlift: 120 })];
    expect(score(pts[1])).toBeLessThan(score(pts[0]));
    const d = strengthDrop(pts)!;
    expect(d).toMatchObject({ fromScore: score(pts[0]), toScore: score(pts[1]), fromDateISO: '2026-10-31', newLifts: ['Deadlift'], bodyWeight: null });
    expect(strengthDropLine(d, kg)).toBe(`Down from ${score(pts[0])} at the end of October: Deadlift is now part of the score.`);
  });

  it('body weight went up, with both numbers', () => {
    const pts = [pt('2026-10-31', 80, { 'Bench Press': 100 }), pt('2026-11-30', 90, { 'Bench Press': 100 })];
    const d = strengthDrop(pts)!;
    expect(d.bodyWeight).toEqual({ fromKg: 80, toKg: 90 });
    expect(strengthDropLine(d, kg)).toBe(`Down from ${score(pts[0])} at the end of October: body weight went up from 80 kg to 90 kg.`);
  });

  it('both reasons in one line', () => {
    const pts = [pt('2026-09-30', 80, { 'Bench Press': 100 }), pt('2026-10-31', 84, { 'Bench Press': 100, 'Barbell Squat': 100, Deadlift: 110 })];
    const line = strengthDropLine(strengthDrop(pts)!, kg);
    expect(line).toBe(`Down from ${score(pts[0])} at the end of September: Barbell Squat and Deadlift are now part of the score, and body weight went up from 80 kg to 84 kg.`);
  });

  it('no line when the score rose, stayed level, or has fewer than two points', () => {
    expect(strengthDrop([pt('2026-10-31', 80, { 'Bench Press': 90 }), pt('2026-11-30', 80, { 'Bench Press': 100 })])).toBeNull();
    expect(strengthDrop([pt('2026-10-31', 80, { 'Bench Press': 100 }), pt('2026-11-30', 80, { 'Bench Press': 100 })])).toBeNull();
    expect(strengthDrop([pt('2026-11-30', 80, { 'Bench Press': 100 })])).toBeNull();
    expect(strengthDrop([])).toBeNull();
  });

  it('compares the last two points that have a score (a 0 is never drawn)', () => {
    const pts = [
      pt('2026-08-31', 0, { 'Bench Press': 100 }), // no weigh-in yet: 0, not drawn
      pt('2026-09-30', 80, { 'Bench Press': 100 }),
      pt('2026-10-31', 80, {}), // nothing logged yet that counts: 0, not drawn
      pt('2026-11-30', 80, { 'Bench Press': 100, Deadlift: 120 }),
    ];
    const d = strengthDrop(pts)!;
    expect(d.fromDateISO).toBe('2026-09-30');
    expect(d.newLifts).toEqual(['Deadlift']);
  });

  it('family guard: every drop in a history where lifts only grow has a reason', () => {
    // Monthly points; each lift's best only grows (as in the score line); body weight wanders.
    const names = ['Bench Press', 'Barbell Squat', 'Deadlift', 'Overhead Press', 'Barbell Row'];
    let seed = 7;
    const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    let drops = 0;
    for (let h = 0; h < 200; h++) {
      const best: Record<string, number> = {};
      let bw = 60 + rnd() * 40;
      const pts: StrengthPoint[] = [];
      for (let m = 0; m < 6; m++) {
        for (const n of names) if (rnd() < 0.35) best[n] = Math.max(best[n] ?? 0, 40 + rnd() * 160);
        bw = Math.max(45, bw + (rnd() - 0.5) * 6);
        pts.push(pt(`2026-${String(m + 1).padStart(2, '0')}-28`, Math.round(bw * 10) / 10, { ...best }));
        const scored = pts.filter((p) => score(p) > 0);
        if (scored.length >= 2 && score(scored[scored.length - 1]) < score(scored[scored.length - 2])) {
          drops++;
          const d = strengthDrop(pts);
          expect(d, JSON.stringify(pts)).not.toBeNull();
          expect(d!.newLifts.length > 0 || d!.bodyWeight != null).toBe(true);
          const line = strengthDropLine(d!, kg);
          expect(line.length).toBeGreaterThan(0);
          expect(usesBannedWord(line)).toBe(false);
        }
      }
    }
    expect(drops).toBeGreaterThan(10);
  });

  it('the Charts card shows the line under the chart, from the same points the line is drawn from', () => {
    expect(src('src/components/analytics/StrengthSection.tsx')).toMatch(/why/);
    const stats = src('src/app/stats.tsx');
    expect(stats).toMatch(/strengthDrop\(/);
    expect(src('src/services/analytics.ts')).toMatch(/export async function getStrengthPoints/);
  });
});

// ---------------------------------------------------------------- D-77 body map
const levelsOf = (sets: Partial<Record<Muscle, number>>): Map<Muscle, MapLevel> =>
  new Map(Object.entries(sets).map(([m, n]) => [m as Muscle, levelFor(n as number)]));

describe('D-77: a shoulder cap opens the muscle whose sets gave it its colour', () => {
  it('side raises only: both caps open Side shoulders, and the note shows', () => {
    const lv = levelsOf({ side_delts: 4 });
    expect(regionLevel('front_delts', lv)).toBe(2);
    expect(regionMuscle('front_delts', lv)).toBe('side_delts');
    expect(regionMuscle('rear_delts', lv)).toBe('side_delts');
    expect(capsLitBySide(lv)).toBe(true);
  });

  it('a cap whose own head is at least as trained opens its own head', () => {
    const lv = levelsOf({ front_delts: 6, side_delts: 4 });
    expect(regionMuscle('front_delts', lv)).toBe('front_delts');
    expect(regionMuscle('rear_delts', lv)).toBe('side_delts');
    expect(capsLitBySide(lv)).toBe(true);
  });

  it('no side shoulder work: every region opens itself and no note', () => {
    const lv = levelsOf({ front_delts: 3, rear_delts: 3, chest: 8 });
    expect(regionMuscle('front_delts', lv)).toBe('front_delts');
    expect(regionMuscle('rear_delts', lv)).toBe('rear_delts');
    expect(regionMuscle('chest', lv)).toBe('chest');
    expect(regionMuscle('body', lv)).toBeNull();
    expect(capsLitBySide(lv)).toBe(false);
  });

  it('family guard: for every catalog exercise, every drawn region opens the muscle whose level it shows', () => {
    const regions = MUSCLES.filter((m) => m !== 'cardio');
    const bad: string[] = [];
    for (const e of CATALOG) {
      for (const sets of [1, 4, 12]) {
        const slices = new Map<Muscle, number>();
        for (const [m, share] of setShares({ primary: e.primary as Muscle[], secondary: (e.secondary ?? []) as Muscle[] })) {
          slices.set(m, (slices.get(m) ?? 0) + share * sets);
        }
        const lv = new Map<Muscle, MapLevel>([...slices].map(([m, n]) => [m, levelFor(n)]));
        for (const r of regions) {
          const shown = regionLevel(r, lv);
          const opened = regionMuscle(r, lv);
          if (shown > 0 && (opened == null || (lv.get(opened) ?? 0) !== shown)) bad.push(`${e.name} x${sets}: ${r} -> ${opened}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('the drawing taps through regionMuscle and shows the note', () => {
    const map = src('src/tracker/components/BodyMap.tsx');
    expect(map).toMatch(/regionMuscle\(/);
    expect(map).toMatch(/capsLitBySide\(/);
    expect(map).not.toMatch(/onPressMuscle\(p\.region as Muscle\)/);
  });

  // Device run 46458641041: a finger on the red biceps and shoulder cap changed nothing. On Android,
  // react-native-svg hit-tests a fill="none" path by its whole outline, and the outline is drawn last
  // (on top), so it took every tap inside the body. Every drawn part above a tappable one must let
  // taps through.
  it('the outline drawn over the muscles lets a finger through to them', () => {
    const map = src('src/tracker/components/BodyMap.tsx');
    const outline = map.match(/<Path\s+d=\{view\.outline\}[^>]*\/>/);
    expect(outline?.[0]).toMatch(/pointerEvents="none"/);
  });
});

// ---------------------------------------------------------------- C-54 before and after
type P = { id: string; dateISO: string; createdAt: number };
const A: P = { id: 'a', dateISO: '2026-01-10', createdAt: 1 };
const B: P = { id: 'b', dateISO: '2026-06-10', createdAt: 2 };
const C: P = { id: 'c', dateISO: '2026-09-01', createdAt: 3 };
const older = (x: P, y: P) => x.dateISO < y.dateISO || (x.dateISO === y.dateISO && x.createdAt <= y.createdAt);

describe('C-54: every pick keeps the older photo as Before', () => {
  it('picking the After photo for Before leaves the pair as it was (older first)', () => {
    expect(pickPhoto([A, B], 'before', B)).toEqual([A, B]);
    expect(pickPhoto([A, B], 'after', A)).toEqual([A, B]);
  });

  it('a newer photo picked for Before goes to After, and the old After becomes Before', () => {
    expect(pickPhoto([A, B], 'before', C)).toEqual([B, C]);
    expect(pickPhoto([B, C], 'after', A)).toEqual([A, B]);
  });

  it('family guard: every pick of every pair from photos on the same and different days stays older first', () => {
    const photos: P[] = [A, B, C, { id: 'd', dateISO: '2026-06-10', createdAt: 9 }, { id: 'e', dateISO: '2026-06-10', createdAt: 0 }];
    for (const x of photos) for (const y of photos) {
      if (x.id === y.id) continue;
      const pair = inOrder(x, y) as [P, P];
      for (const slot of ['before', 'after'] as const) for (const p of photos) {
        const out = pickPhoto(pair, slot, p);
        expect(out[0].id).not.toBe(out[1].id);
        expect(older(out[0], out[1]), `${pair.map((q) => q.id)} ${slot} ${p.id} -> ${out.map((q) => q.id)}`).toBe(true);
      }
    }
  });

  it('the share sheet and Compare use the shared rules', () => {
    const share = src('src/tracker/components/BeforeAfterShare.tsx');
    expect(share).toMatch(/pickPhoto\(/);
    expect(share).not.toMatch(/setPair\(\[pair\[1\], pair\[0\]\]\)/);
    const compare = src('src/app/photos/compare.tsx');
    expect(compare).toMatch(/inOrder\(/);
  });
});
