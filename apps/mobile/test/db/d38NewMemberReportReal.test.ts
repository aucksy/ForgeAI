/**
 * D-38 (R-1147), real SQL: the monthly report compares with the month before only when the member's log covers that
 * month from its 1st day (`fullPeriodBefore`, the rule of Statistics). A member who started on 25 December read
 * "11 more than December" on their full January.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp, type RealDb } from '../helpers/realDb';

const MEMBER: OnboardingInput = {
  name: 'New Member',
  phoneE164: '+919876543210',
  goal: 'fat_loss',
  experience: 'intermediate',
  age: 30,
  heightCm: 175,
  gymName: 'Test Gym',
  bodyWeightKg: null,
  targets: { calorieTarget: 2400, proteinTargetG: 140, carbsTargetG: 300, fatTargetG: 70 },
} as OnboardingInput;

let db: RealDb;

const at = (iso: string, h: number): number => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, h, 0, 0).getTime();
};
/** `n` workouts in a month, one a day from `from`. */
const days = (month: string, n: number, from = 1): string[] => Array.from({ length: n }, (_, i) => `${month}-${String(from + i).padStart(2, '0')}`);

async function log(list: string[]): Promise<void> {
  const { createSession, addSets } = await import('@/db/repos/workoutRepo');
  const bench = db.all<{ id: string }>('SELECT id FROM exercises WHERE name = ?', ['Barbell Bench Press'])[0].id;
  for (const d of list) {
    const s = await createSession({ dateISO: d, dayType: 'full', source: 'manual' as never, startedAt: at(d, 18), endedAt: at(d, 19) });
    await addSets(s.id, [{ exerciseId: bench, weightKg: 60, reps: 8 }]);
  }
}
const report = async (month: string, today: string) => (await (await import('@/tracker/services/reportsService')).getMonthReport(month, today)).report;

beforeEach(async () => {
  db = await bootRealApp();
  const { completeOnboarding } = await import('@/onboarding/db/dataActions');
  await completeOnboarding(MEMBER);
});

describe('the monthly report compares only with a full month', () => {
  it('a start on 25 December: January stands alone, February compares with January', async () => {
    await log([...days('2026-12', 3, 25), ...days('2027-01', 14), ...days('2027-02', 10)]);
    const jan = await report('2027-01', '2027-02-01');
    expect(jan.previous).toBeNull();
    expect(jan.note).toMatch(/^You trained 14 times in January\./);
    expect(jan.note).not.toContain('December');
    const feb = await report('2027-02', '2027-03-01');
    expect(feb.previous?.workouts).toBe(14);
    expect(feb.note).toContain('4 fewer than January');
  });
  it('a start on the 1st: the month counts', async () => {
    await log([...days('2026-12', 3), ...days('2027-01', 14)]);
    expect((await report('2027-01', '2027-02-01')).previous?.workouts).toBe(3);
  });
  it('a start on the 2nd: February has nothing to compare, March has', async () => {
    await log([...days('2027-01', 5, 2), ...days('2027-02', 6), ...days('2027-03', 7)]);
    expect((await report('2027-02', '2027-03-01')).previous).toBeNull();
    expect((await report('2027-03', '2027-04-01')).previous?.workouts).toBe(6);
  });
  it('an old log (or an imported one) with a quiet December: "12 more than December" stays', async () => {
    await log(['2025-06-10', ...days('2026-12', 2, 20), ...days('2027-01', 14)]);
    const jan = await report('2027-01', '2027-02-01');
    expect(jan.previous?.workouts).toBe(2);
    expect(jan.note).toContain('12 more than December');
  });
});
