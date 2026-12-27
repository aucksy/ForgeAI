/**
 * R-1277 (D-68), against REAL SQLite: with the demo on the phone, the file "Save as a spreadsheet", the gym's report and
 * the text for an AI hold only the member's own workouts. The demo's workouts belong to nobody.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { addDays, todayISO } from '@/lib/date';
import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));

const MEMBER: OnboardingInput = {
  name: 'Test Member',
  phoneE164: '+919876543210',
  goal: 'muscle',
  experience: 'intermediate',
  age: 30,
  heightCm: 175,
  gymName: 'Test Gym',
  bodyWeightKg: 78,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};

let db: RealDb;
beforeEach(async () => {
  db = await bootRealApp();
});

/** One workout of the member's own: one set of 61 kg × 7, with this note. Returns its id. */
async function ownWorkout(dateISO: string, note: string): Promise<string> {
  const { createSession } = await import('@/db/repos/workoutRepo');
  const { addSetsWithMeta } = await import('@/tracker/db/trackerSets');
  const bench = db.all<{ id: string }>("SELECT id FROM exercises WHERE name = 'Barbell Bench Press'")[0]!.id;
  const start = new Date(`${dateISO}T07:00:00`).getTime();
  const s = await createSession({ dateISO, dayType: 'push', notes: note, source: 'manual', startedAt: start, endedAt: start + 3_600_000 });
  await addSetsWithMeta(s.id, [{ exerciseId: bench, weightKg: 61, reps: 7 }]);
  return s.id;
}

async function file(): Promise<{ text: string; workouts: number; sets: number }> {
  const { writeHistoryCsv } = await import('@/tracker/services/historyExport');
  let text = '';
  const n = await writeHistoryCsv('metric', async (chunk) => {
    text += chunk;
  });
  return { text, ...n };
}

describe('the demo is on the phone', () => {
  beforeEach(async () => {
    await (await import('@/onboarding/db/dataActions')).loadDemoData();
    // The demo has many workouts, also in the 4 weeks that the text for an AI reads.
    expect(db.count('workout_sessions', "source = 'seed'")).toBeGreaterThan(10);
    expect(db.count('workout_sessions', `source = 'seed' AND date_iso >= '${addDays(todayISO(), -27)}'`)).toBeGreaterThan(0);
  });

  it('the file holds only the own workout', async () => {
    await ownWorkout(todayISO(), 'my own workout');
    const f = await file();
    expect({ workouts: f.workouts, sets: f.sets }).toEqual({ workouts: 1, sets: 1 });
    expect(f.text).toContain('my own workout');
  });

  it('no own workout: no file', async () => {
    expect(await file()).toEqual({ text: '', workouts: 0, sets: 0 });
  });

  it("the gym's report holds only the own workout", async () => {
    await ownWorkout(todayISO(), 'my own workout');
    const { makeGymReport } = await import('@/shop/gymReportMake');
    const r = await makeGymReport('metric', addDays(todayISO(), -60));
    expect({ workouts: r.workouts, sets: r.sets }).toEqual({ workouts: 1, sets: 1 });
  });

  it('the text for an AI holds only the own workout, and begins on its day', async () => {
    const id = await ownWorkout(todayISO(), 'my own workout');
    const ai = await import('@/tracker/services/aiSummaryService');
    expect((await ai.getAiSummaryWorkouts()).map((w) => w.id)).toEqual([id]);
    const { aiSummaryText } = await import('@/tracker/engine/aiSummary');
    const s = await ai.getAiSummary();
    expect(s.workouts).toBe(1);
    expect(s.text).toBe(aiSummaryText(await ai.getAiSummaryWorkouts(), todayISO(), todayISO()));
  });
});

describe('no demo on the phone (green before and after)', () => {
  it('the file and the text hold every workout', async () => {
    await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
    const old = await ownWorkout(addDays(todayISO(), -10), 'ten days before');
    const now = await ownWorkout(todayISO(), 'my own workout');
    const f = await file();
    expect({ workouts: f.workouts, sets: f.sets }).toEqual({ workouts: 2, sets: 2 });
    expect(f.text).toContain('ten days before');
    const ai = await import('@/tracker/services/aiSummaryService');
    expect((await ai.getAiSummaryWorkouts()).map((w) => w.id)).toEqual([old, now]);
  });
});
