/**
 * R-1143: the new bests that the phone sends for the trainer are the "Heaviest weight" records that the phone itself
 * shows, on a real SQLite: "Start records fresh", the first workout of an exercise, a new member, an easy week, and
 * nothing from before the member joined the gym.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });

const mem = vi.hoisted(() => new Map<string, string>());
// AsyncStorage and the phone's file package share one stub module (vitest.config.ts): both shapes here.
vi.mock('@react-native-async-storage/async-storage', () => ({
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  default: {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
  },
}));
vi.mock('@/store/chatStore', () => ({ useChat: { getState: () => ({ load: async () => undefined }) } }));
vi.mock('@/cloud/sync', () => ({ maybeSync: async () => undefined }));
// The gym's server is never asked here.
vi.mock('@/shop/gymApi', () => ({
  apiMemberJoinDay: async () => ({ ok: false, missing: true }),
  apiAutoReminders: async () => ({ ok: false, missing: true }),
  apiMembership: async () => ({ ok: false, missing: true }),
}));

const MEMBER: OnboardingInput = {
  name: 'Test Member',
  phoneE164: '+919876543210',
  goal: 'muscle',
  experience: 'intermediate',
  age: 30,
  heightCm: 175,
  gymName: 'Test Gym',
  bodyWeightKg: 80,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};
const PRESS = 'Barbell Bench Press';

let db: RealDb;
let press = '';
let n = 0;
let ago: (days: number) => string;
let build: (since: string) => Promise<{ records: { n: string; w: number; r: number; d: string }[]; last: string | null }>;

/** One finished workout with one set of 8, `days` days before now. */
function workout(days: number, kg: number, easy = false): void {
  n += 1;
  const day = ago(days);
  const at = Date.parse(`${day}T10:00:00Z`);
  db.raw.run("INSERT INTO workout_sessions(id, date_iso, started_at, ended_at, day_type, source, easy_week) VALUES(?, ?, ?, ?, 'push', 'manual', ?)", [
    `s${n}`,
    day,
    at,
    at + 3_600_000,
    easy ? 1 : null,
  ]);
  db.raw.run('INSERT INTO set_entries(id, session_id, exercise_id, set_number, weight_kg, reps, is_warmup) VALUES(?, ?, ?, 1, ?, 8, 0)', [`e${n}`, `s${n}`, press, kg]);
}

beforeEach(async () => {
  mem.clear();
  n = 0;
  db = await bootRealApp();
  const { completeOnboarding } = await import('@/onboarding/db/dataActions');
  await completeOnboarding(MEMBER);
  const { addDays, todayISO } = await import('@/lib/date');
  ago = (days) => addDays(todayISO(), -days);
  press = db.all<{ id: string }>('SELECT id FROM exercises WHERE name = ?', [PRESS])[0]!.id;
  build = (await import('@/shop/trainerSync')).buildSummary;
});

describe("the trainer's new bests are the phone's records", () => {
  it('Start records fresh: 45 kg after 40 kg is a new best, also with 60 kg from before', async () => {
    workout(60, 60);
    const { setRecordsFrom } = await import('@/tracker/db/recordStart');
    await setRecordsFrom(press, ago(20));
    workout(10, 40);
    workout(5, 45);
    expect((await build(ago(200))).records).toEqual([{ n: PRESS, w: 45, r: 8, d: ago(5) }]);
  });

  it('the first workout of an exercise is no new best', async () => {
    workout(5, 45);
    expect((await build(ago(200))).records).toEqual([]);
  });

  it("a new member's second, heavier workout is a new best", async () => {
    workout(14, 40);
    workout(7, 45);
    expect((await build(ago(200))).records).toEqual([{ n: PRESS, w: 45, r: 8, d: ago(7) }]);
  });

  it('the older, heavier lift still counts when the records were not started fresh', async () => {
    workout(60, 60);
    workout(10, 40);
    workout(5, 45);
    expect((await build(ago(200))).records).toEqual([]);
  });

  it('a new best from before the member joined this gym is not sent', async () => {
    workout(14, 40);
    workout(7, 45);
    workout(1, 45);
    const s = await build(ago(3));
    expect(s.records).toEqual([]);
    expect(s.last).toBe(ago(1));
  });

  it('a workout in an easy week makes no new best', async () => {
    workout(14, 40);
    workout(7, 45, true);
    expect((await build(ago(200))).records).toEqual([]);
  });
});
