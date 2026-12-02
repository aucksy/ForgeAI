/**
 * R-858 G5 code review, against REAL SQL (test/helpers/realDb.ts): the finish card's share-picture line
 * ("+N kg more than previous") is wired through getSessionCoachNote, not only through kgHero.
 *
 * Review finding (important): when the compared workout's Counting could not be read, the old code counted
 * that workout with today's kinds and no per-set Counting, while today kept its real Counting. Two workouts
 * counted by different rules could post a wrong number on a public picture. Now: no picture line at all in
 * that case; the finish card itself still says "up".
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { bootRealApp } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });

let failModes = false;
let curl: string;
let clock = Date.now() - 10 * 86_400_000;

beforeEach(async () => {
  failModes = false;
  vi.doMock('@/tracker/services/volumeService', async (importOriginal) => {
    const real = await importOriginal<typeof import('@/tracker/services/volumeService')>();
    return {
      ...real,
      getSetModesForSessions: (...a: Parameters<typeof real.getSetModesForSessions>) => {
        if (failModes) return Promise.reject(new Error('R-858 test: Counting read failed'));
        return real.getSetModesForSessions(...a);
      },
    };
  });
  await bootRealApp();
  const { setDisplayUnits } = await import('@/lib/units');
  setDisplayUnits('metric');
  const { createExercise } = await import('@/db/repos/exerciseRepo');
  curl = (
    await createExercise({
      name: 'Dumbbell Preacher Curl R858',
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
async function logPull(daysAgo: number, sets: [number, number][]): Promise<string> {
  const { createSession } = await import('@/db/repos/workoutRepo');
  const { addSetsWithMeta } = await import('@/tracker/db/trackerSets');
  const { addDays, todayISO } = await import('@/lib/date');
  clock += 86_400_000;
  const s = await createSession({ dateISO: addDays(todayISO(), -daysAgo), dayType: 'pull', source: 'manual', startedAt: clock });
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

describe('R-858: the share picture line through the finish note', () => {
  it('bar kg up 200 -> 240: the card says up and the picture says "+40 kg more than previous"', async () => {
    await logPull(3, [[10, 10], [10, 10]]);
    const today = await logPull(2, [[12, 10], [12, 10]]);
    const note = await noteOf(today);
    expect(note.hero?.tone).toBe('up');
    expect(note.hero?.shareLine).toBe('+40 kg more than previous');
  });

  it('the Counting of the compared workout cannot be read: the card still says up, the picture has no line', async () => {
    await logPull(3, [[10, 10], [10, 10]]);
    const today = await logPull(2, [[12, 10], [12, 10]]);
    failModes = true;
    const note = await noteOf(today);
    expect(note.hero?.tone).toBe('up');
    expect(note.hero?.shareLine ?? null).toBeNull();
  });
});
