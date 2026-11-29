/**
 * R-691 G2 (critic 4, promises 6): Add measures saves the day's weight and measures in ONE go.
 *
 * Before: the weight was written, then the measures in a second write. When the second write failed,
 * the weight was already kept, yet the page said nothing was saved, and the next Save asked "That day
 * already has a weigh-in. Replace?" about the member's own number. `saveDayEntries` writes both in one
 * transaction through the one write queue (DS-04): all of it is kept, or none of it.
 *
 * Real SQL (sql.js through test/helpers/realDb.ts), the app's own start-up.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp, type RealDb } from '../helpers/realDb';

const MEMBER: OnboardingInput = {
  name: 'Test Member',
  phoneE164: null,
  gymName: 'Test Gym',
  goal: 'muscle',
  experience: 'beginner',
  age: 30,
  heightCm: 175,
  bodyWeightKg: 78,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};

describe('R-691: one Save keeps the whole day, or none of it (real SQL)', () => {
  let db: RealDb;
  beforeEach(async () => {
    db = await bootRealApp();
    const { completeOnboarding } = await import('@/onboarding/db/dataActions');
    await completeOnboarding(MEMBER);
    db.raw.run('DELETE FROM body_weight');
    db.raw.run('DELETE FROM body_measurements');
  });

  it('saves the weight and every measure of the day together', async () => {
    const body = await import('@/tracker/db/bodyEntries');
    await body.saveDayEntries('2026-11-20', 80.5, { waist: 84, chest: 101 });
    expect(db.all('SELECT date_iso, weight_kg FROM body_weight')).toEqual([{ date_iso: '2026-11-20', weight_kg: 80.5 }]);
    expect(db.count('body_measurements', "date_iso = '2026-11-20'")).toBe(2);
  });

  it('saving the same day again replaces its values (one entry per day, as before)', async () => {
    const body = await import('@/tracker/db/bodyEntries');
    await body.saveDayEntries('2026-11-20', 80.5, { waist: 84 });
    await body.saveDayEntries('2026-11-20', 80, { waist: 83 });
    expect(db.all('SELECT weight_kg FROM body_weight')).toEqual([{ weight_kg: 80 }]);
    expect(db.all('SELECT value FROM body_measurements')).toEqual([{ value: 83 }]);
  });

  it('a weight alone, or measures alone, are saved too', async () => {
    const body = await import('@/tracker/db/bodyEntries');
    await body.saveDayEntries('2026-11-20', 80.5, {});
    await body.saveDayEntries('2026-11-21', null, { hips: 95 });
    expect(db.count('body_weight')).toBe(1);
    expect(db.count('body_measurements')).toBe(1);
  });

  it('when the measures cannot be written, the weight is NOT kept either (before: it was)', async () => {
    const body = await import('@/tracker/db/bodyEntries');
    db.raw.run('DROP TABLE body_measurements');
    await expect(body.saveDayEntries('2026-11-20', 80.5, { waist: 84 })).rejects.toThrow();
    expect(db.count('body_weight')).toBe(0);
  });

  it('a day in the future is refused before anything is written', async () => {
    const body = await import('@/tracker/db/bodyEntries');
    await expect(body.saveDayEntries('2999-01-01', 80.5, { waist: 84 })).rejects.toThrow();
    expect(db.count('body_weight')).toBe(0);
    expect(db.count('body_measurements')).toBe(0);
  });
});
