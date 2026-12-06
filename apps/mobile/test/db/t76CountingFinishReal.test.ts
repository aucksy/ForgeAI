/**
 * T76 (owner's full test round, 5 Nov 2026), against REAL SQL (test/helpers/realDb.ts): the finish
 * screen never compares kg lifted across a Counting change (the R-358 family).
 *
 * The owner's Dumbbell Preacher Curl: 22 Oct "Weight as typed" 10 × 15, 10 × 12 (270 kg, counted
 * once); then Counting "One side at a time" and 10 × 13, 10 × 18, 10 × 15 (counted twice: 920 kg).
 * The big card said "+650 kg more than last time" for about the same work; switching back, the
 * other way, said "Lighter than last time" and put a sleep or protein line under it. Now: no
 * comparison (the number to beat next time), and the next workout in the same Counting is
 * compared again (positive control).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });

let db: RealDb;
let curl: string;
let clock = Date.now() - 10 * 86_400_000;

beforeEach(async () => {
  db = await bootRealApp();
  const { setDisplayUnits } = await import('@/lib/units');
  setDisplayUnits('metric');
  const { createExercise } = await import('@/db/repos/exerciseRepo');
  curl = (
    await createExercise({
      name: 'Dumbbell Preacher Curl T76',
      aliases: [],
      muscleGroup: 'biceps',
      secondaryMuscles: [],
      equipment: 'dumbbell',
      isCompound: false,
      incrementKg: 2.5,
    })
  ).id;
  clock = Date.now() - 10 * 86_400_000;
});

/** A pull workout `daysAgo` days back with these curl sets (kg, reps). */
async function logPull(daysAgo: number, sets: [number, number][], dayType: 'pull' | 'full' = 'pull'): Promise<string> {
  const { createSession } = await import('@/db/repos/workoutRepo');
  const { addSetsWithMeta } = await import('@/tracker/db/trackerSets');
  const { addDays, todayISO } = await import('@/lib/date');
  clock += 86_400_000;
  const s = await createSession({ dateISO: addDays(todayISO(), -daysAgo), dayType, source: 'manual', startedAt: clock });
  await addSetsWithMeta(
    s.id,
    sets.map(([w, r]) => ({ exerciseId: curl, weightKg: w, reps: r, isWarmup: false, rpe: null })),
  );
  return s.id;
}

async function noteOf(id: string) {
  const { getSessionSummary } = await import('@/tracker/services/finishSummary');
  const { getSessionCoachNote } = await import('@/tracker/services/coachNote');
  return getSessionCoachNote((await getSessionSummary(id))!);
}

async function setCounting(mode: 'one' | 'side') {
  const { setExerciseLoadMode } = await import('@/tracker/db/exerciseInfo');
  await setExerciseLoadMode(curl, mode);
}

describe('T76: the finish screen after a Counting change', () => {
  it('as typed, then one side at a time: not compared (no "+... more than last time", no share brag)', async () => {
    await logPull(3, [[10, 15], [10, 12]]);
    await setCounting('side');
    const today = await logPull(2, [[10, 13], [10, 18], [10, 15]]);
    const note = await noteOf(today);
    expect(note.hero?.tone).toBe('first');
    expect(note.hero?.line).toBe('Your number to beat next time.');
    expect(note.hero?.shareLine ?? null).toBeNull();
    expect(note.hero?.lastLine ?? null).toBeNull();
    expect(note.againstId ?? null).toBeNull();
    expect(note.text ?? '').not.toMatch(/more|less|same/i);
  });

  it('switched back (per side, then as typed): never "Lighter than last time" (so no sleep or protein line)', async () => {
    await setCounting('side');
    await logPull(3, [[10, 13], [10, 18], [10, 15]]);
    await setCounting('one');
    const today = await logPull(2, [[10, 15], [10, 12]]);
    const note = await noteOf(today);
    expect(note.hero?.tone).not.toBe('down');
    expect(note.hero?.line ?? '').not.toMatch(/Lighter/);
    expect(note.text ?? '').not.toMatch(/less/i);
  });

  it('positive control: the next workout in the same Counting is compared again', async () => {
    await logPull(4, [[10, 15], [10, 12]]);
    await setCounting('side');
    const first = await logPull(3, [[10, 13], [10, 18], [10, 15]]);
    const second = await logPull(2, [[10, 14], [10, 18], [10, 16]]);
    const note = await noteOf(second);
    expect(note.againstId).toBe(first);
    expect(note.hero?.tone).toBe('up');
    expect(note.hero?.line).toMatch(/more than previous/);
  });

  it('units switched to lb, the same dumbbells typed as shown (22.0 lb for 10 kg): never "Lighter than last time"', async () => {
    const { KG_PER_LB, setDisplayUnits } = await import('@/lib/units');
    await logPull(3, [[10, 10], [10, 10], [10, 10]]);
    setDisplayUnits('imperial');
    const w = 22 * KG_PER_LB;
    const today = await logPull(2, [[w, 10], [w, 10], [w, 10]]);
    const note = await noteOf(today);
    expect(note.hero?.tone).toBe('same');
    expect(note.hero?.line).toBe('Same as previous');
    setDisplayUnits('metric');
  });

  it('R-792: 3 % lighter reads "About the same as previous", with no reason line', async () => {
    await logPull(3, [[10, 10], [10, 10], [10, 10]]);
    const note = await noteOf(await logPull(2, [[10, 10], [10, 10], [10, 9]]));
    expect(note.hero?.tone).toBe('same');
    expect(note.hero?.line).toBe('About the same as previous');
    expect(note.cause ?? null).toBeNull();
  });

  it('R-792: 3 % more still names its reason, and slice 3: the named row shows that move, not "same"', async () => {
    await logPull(3, [[10, 10], [10, 10], [10, 10]]);
    const note = await noteOf(await logPull(2, [[10, 10], [10, 10], [10, 11]]));
    expect(note.hero?.line).toBe('+10 kg more than previous');
    expect(note.exercises?.[0]?.kind).toBe('up');
    expect(note.exercises?.[0]?.small).toBe(true);
    expect(note.exercises?.[0]?.reason).toBe('1 more rep');
    expect(note.cause).toBe('Mostly Dumbbell Preacher Curl T76: 1 more rep.');
  });

  it('R-792 G5 review: an empty workout (no routine, no line under the card) still gets its list and reason', async () => {
    await logPull(3, [[10, 10], [10, 10], [10, 10]], 'full');
    const note = await noteOf(await logPull(2, [[10, 10], [10, 10], [10, 11]], 'full'));
    expect(note.hero?.line).toBe('+10 kg more than previous');
    expect(note.text ?? null).toBeNull();
    expect(note.exercises?.length).toBe(1);
    expect(note.cause).toBe('Mostly Dumbbell Preacher Curl T76: 1 more rep.');
  });

  it('R-792 (Example B): a much shorter workout is not compared anywhere: no line, no list, no reason', async () => {
    await logPull(3, [[10, 15], [10, 12], [10, 12]]);
    const note = await noteOf(await logPull(2, [[10, 5]]));
    expect(note.hero?.line).toBe('A shorter workout than the previous one. Every workout counts.');
    expect(note.text ?? null).toBeNull();
    expect(note.exercises ?? null).toBeNull();
    expect(note.cause ?? null).toBeNull();
  });

  it('R-792 slice 2 (b), owner yes 6 Dec 2026: every target met on a lighter day: no "Mostly ..." reason line', async () => {
    await logPull(3, [[10, 10], [10, 10], [10, 10]]);
    const today = await logPull(2, [[10, 10], [10, 10], [10, 8]]);
    const { getSessionSummary } = await import('@/tracker/services/finishSummary');
    const { getSessionCoachNote } = await import('@/tracker/services/coachNote');
    const summary = (await getSessionSummary(today))!;
    // Negative control: the same day without every target met is "lighter" and names its reason.
    const missed = await getSessionCoachNote(summary, false);
    expect(missed.hero?.tone).toBe('down');
    expect(missed.cause).toBe('Mostly Dumbbell Preacher Curl T76: 2 fewer reps.');
    const met = await getSessionCoachNote(summary, true);
    expect(met.hero?.tone).toBe('met');
    expect(met.hero?.line).toBe('Every target met.');
    expect(met.cause ?? null).toBeNull();
    // Each row keeps its own mark.
    expect(met.exercises?.length).toBe(1);
    expect(met.exercises?.[0]?.kind).toBe('down');
  });

  it('positive control: no Counting change at all is compared as before (a real lighter day says so)', async () => {
    const first = await logPull(3, [[10, 15], [10, 12], [10, 12]]);
    const second = await logPull(2, [[10, 8], [10, 8], [10, 8]]);
    const note = await noteOf(second);
    expect(note.againstId).toBe(first);
    expect(note.hero?.tone).toBe('down');
  });
});
