/**
 * F438 part B, task 9.5 ("Add to what's here", against REAL SQL, test/helpers/realDb.ts): a backup holding the
 * routine_from_workout_v1 item ("You did these exercises on <day>.") is restored onto a phone that has other
 * routines. The phone keeps its own line, gains the backup's line for a routine it has, and drops the line of a
 * routine it does not have. Negative: an item that names no routine on this phone changes nothing.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp, type RealDb } from '../helpers/realDb';

const MEMBER: OnboardingInput = {
  name: 'Test Member',
  phoneE164: '+919876543210',
  goal: 'muscle',
  experience: 'beginner',
  age: 30,
  heightCm: 175,
  gymName: 'Test Gym',
  bodyWeightKg: 78,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};

let db: RealDb;

beforeEach(async () => {
  db = await bootRealApp();
  const { completeOnboarding } = await import('@/onboarding/db/dataActions');
  await completeOnboarding(MEMBER);
});

const metaValue = (key: string): string | null =>
  db.all<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])[0]?.value ?? null;

async function restore(data: string): Promise<void> {
  const { applyExclusive } = await import('@/cloud/copyLocal');
  const pack = await import('@/cloud/pack');
  await applyExclusive({
    apply: [{ kind: 'p', id: pack.ROUTINE_FROM_ID, data, editedAt: 5 }],
    remove: [],
    remember: [],
    serverDeletes: [],
    keptLocal: 0,
  });
}

describe('F438 part B: a restored "You did these exercises on ..." line is added to what is here', () => {
  it('keeps the phone line, adds the backup line of a routine it has, drops one it does not have', async () => {
    const { createRoutine } = await import('@/tracker/db/routineRepo');
    const pushDay = await createRoutine({ name: 'Push day', dayType: 'push' });
    const pullDay = await createRoutine({ name: 'Pull day', dayType: 'pull' });
    const { ROUTINE_FROM_KEY, parseSavedFrom, serializeSavedFrom } = await import('@/tracker/services/routineFromWorkout');
    await db.runAsync('INSERT INTO meta(key, value) VALUES(?, ?)', [ROUTINE_FROM_KEY, serializeSavedFrom({ [pushDay]: '2026-12-10' })]);

    const pack = await import('@/cloud/pack');
    await restore(pack.packRoutineFrom([
      { ref: pullDay, dateISO: '2026-12-14' },
      { ref: 'not-on-this-phone', dateISO: '2026-12-15' },
    ]));

    expect(parseSavedFrom(metaValue(ROUTINE_FROM_KEY))).toEqual({ [pushDay]: '2026-12-10', [pullDay]: '2026-12-14' });
  });

  it('negative: a backup line for no routine on this phone changes nothing', async () => {
    const { createRoutine } = await import('@/tracker/db/routineRepo');
    const pushDay = await createRoutine({ name: 'Push day', dayType: 'push' });
    const { ROUTINE_FROM_KEY, parseSavedFrom, serializeSavedFrom } = await import('@/tracker/services/routineFromWorkout');
    await db.runAsync('INSERT INTO meta(key, value) VALUES(?, ?)', [ROUTINE_FROM_KEY, serializeSavedFrom({ [pushDay]: '2026-12-10' })]);

    const pack = await import('@/cloud/pack');
    await restore(pack.packRoutineFrom([{ ref: 'not-on-this-phone', dateISO: '2026-12-15' }]));

    expect(parseSavedFrom(metaValue(ROUTINE_FROM_KEY))).toEqual({ [pushDay]: '2026-12-10' });
  });
});
