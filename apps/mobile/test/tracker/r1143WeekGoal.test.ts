/**
 * R-1143: one weekly goal. The Workout tab and the coach use the member's own goal, else the days a week that the
 * followed plan itself states, else no goal; both count the workouts since Monday (R-1346: before, the days).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GOAL_FROM_PLAN, weeklyGoalLine } from '@/components/settings/settingsLines';
import type { OnboardingInput } from '@/onboarding/form';
import { planDaysPerWeek, statedDaysPerWeek } from '@/tracker/services/planState';
import type { FolderSettings } from '@/tracker/db/folderRepo';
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

let db: RealDb;

/** A followed folder with this many routines of one exercise. */
async function follow(routines: number, settings: FolderSettings): Promise<string> {
  const { createFolderWithRoutines } = await import('@/tracker/db/folderRepo');
  const { todayISO } = await import('@/lib/date');
  const bench = db.all<{ id: string }>("SELECT id FROM exercises WHERE name = 'Barbell Bench Press'")[0]!.id;
  return createFolderWithRoutines(
    'My week',
    Array.from({ length: routines }, (_, i) => ({ name: `Day ${i + 1}`, dayType: 'full' as const, exercises: [{ exerciseId: bench, sets: 3, repMin: 6, repMax: 8 }] })),
    { settings, follow: true, todayISO: todayISO() },
  );
}

async function goalOfPlan(): Promise<number | null> {
  return (await import('@/tracker/services/planState')).readPlanGoal();
}

async function snapshot(): Promise<Record<string, unknown>> {
  const { COACH_TOOLS } = await import('@/ai/tools');
  const t = COACH_TOOLS.find((x) => x.name === 'get_dashboard_snapshot')!;
  return ((await t.execute({})) as { resultForModel: Record<string, unknown> }).resultForModel;
}

async function twoWorkoutsNow(): Promise<void> {
  const { todayISO } = await import('@/lib/date');
  const now = Date.now();
  for (const [id, at] of [['a', now - 4000], ['b', now - 2000]] as const) {
    db.raw.run("INSERT INTO workout_sessions(id, date_iso, started_at, ended_at, day_type, source) VALUES(?, ?, ?, ?, 'full', 'manual')", [id, todayISO(), at, at + 1000]);
  }
}

describe('the days a week of a plan', () => {
  it('statedDaysPerWeek: the setting, the ready program, the plan builder, else none', () => {
    expect(statedDaysPerWeek({ daysPerWeek: 3 })).toBe(3);
    expect(statedDaysPerWeek({ program: 'gym_full_body_beginner' })).toBe(3);
    expect(statedDaysPerWeek({ builder: { days: 4 } })).toBe(4);
    expect(statedDaysPerWeek({})).toBeNull();
    expect(statedDaysPerWeek({ daysPerWeek: 9 })).toBe(7);
  });

  it('planDaysPerWeek still falls back to the number of routines', () => {
    expect(planDaysPerWeek({}, 1)).toBe(1);
    expect(planDaysPerWeek({}, 9)).toBe(7);
    expect(planDaysPerWeek({}, 0)).toBeNull();
    expect(planDaysPerWeek({ daysPerWeek: 3 }, 2)).toBe(3);
  });

  it('the Workout tab passes the own goal, else the goal of the plan', () => {
    const src = readFileSync(path.resolve(__dirname, '../../src/app/(tabs)/workout.tsx'), 'utf8');
    expect(src).toContain('weeklyGoal: weeklyGoal ?? planGoal');
    expect(src).toContain('const planGoal = data.goal ?? null;');
    const reads = readFileSync(path.resolve(__dirname, '../../src/tracker/services/workoutFirstView.ts'), 'utf8');
    expect(reads).toContain("goal: tried('workout/plan-goal-read', readPlanGoal)");
    expect(reads).toContain('return await readWithRetry(read);');
  });
});

describe('Settings says where the number comes from', () => {
  const read = (rel: string): string => readFileSync(path.resolve(__dirname, '../../src', rel), 'utf8').replace(/\r\n/g, '\n');

  it('the Settings row reads the goal of the plan at each visit and hands it to its line', () => {
    const page = read('app/settings/index.tsx');
    const state = page.slice(page.indexOf('const readState = useCallback('), page.indexOf('useFocusEffect(\n'));
    expect(state).toMatch(/readPlanGoal\(\)\s*\.then\(setPlanGoal\)\s*\.catch\(/);
    expect(page).toContain('weeklyGoal: weeklyGoalLine(weeklyGoal, planGoal),');
  });

  it('the goal page shows the number of the plan, and one line about it only while there is no own goal', () => {
    expect(GOAL_FROM_PLAN).toBe('This number comes from your plan. Pick your own number to replace it.');
    const card = read('tracker/components/WorkoutPrefsCard.tsx');
    expect(card).toContain('const goal = own ?? planGoal;');
    // − and + start from the number that shows (stepWeeklyGoal itself: phase9Goals.test.ts).
    expect(card).toContain('const next = stepWeeklyGoal(goal, by);');
    expect(card).toContain('{weeklyGoal == null && planGoal != null ? <Text style={SECTION_LINE()}>{GOAL_FROM_PLAN}</Text> : null}');
    expect(card).toContain('const lowest = own == null && (goal == null || goal === 1);');
  });
});

describe('on the phone', () => {
  beforeEach(async () => {
    mem.clear();
    db = await bootRealApp();
    const { completeOnboarding } = await import('@/onboarding/db/dataActions');
    await completeOnboarding(MEMBER);
  });

  it('3 stated days and 2 routines: 3', async () => {
    await follow(2, { daysPerWeek: 3 });
    expect(await goalOfPlan()).toBe(3);
  });

  it('the Settings row: the plan, the own goal, the plan again, and "Off" with no plan', async () => {
    const id = await follow(2, { daysPerWeek: 3 });
    expect(weeklyGoalLine(null, await goalOfPlan())).toBe('From your plan: 3 a week');
    expect(weeklyGoalLine(4, await goalOfPlan())).toBe('4 a week');
    expect(weeklyGoalLine(null, await goalOfPlan())).toBe('From your plan: 3 a week');
    const { unfollowFolder } = await import('@/tracker/db/folderRepo');
    await unfollowFolder(id);
    expect(weeklyGoalLine(null, await goalOfPlan())).toBe('Off');
    // An own folder states no days: the Workout tab shows no goal, so "Off" is true.
    await follow(2, {});
    expect(weeklyGoalLine(null, await goalOfPlan())).toBe('Off');
  });

  it('a plan that states no days: no goal, with one routine or with seven', async () => {
    await follow(1, {});
    expect(await goalOfPlan()).toBeNull();
    await follow(7, {});
    expect(await goalOfPlan()).toBeNull();
  });

  it('a plan from the gym with no days, and no plan: no goal', async () => {
    const id = await follow(3, { fromGym: { gymId: 'g', planId: 'p', version: 1, gymName: 'Test Gym', byName: null } });
    expect(await goalOfPlan()).toBeNull();
    const { unfollowFolder } = await import('@/tracker/db/folderRepo');
    await unfollowFolder(id);
    expect(await goalOfPlan()).toBeNull();
  });

  it('the coach and the Workout tab count workouts: two on one day are 2', async () => {
    const id = await follow(2, { daysPerWeek: 3 });
    await twoWorkoutsNow();
    const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
    const first = await snapshot();
    expect(first.weekGoal).toEqual({ goal: 3, workoutsDone: 2 });
    expect(first.workoutsThisWeek).toBe(2);
    const { getWorkoutCounts } = await import('@/tracker/services/upNextService');
    const { todayISO } = await import('@/lib/date');
    expect(await getWorkoutCounts(todayISO())).toEqual({ total: 2, thisWeek: 2 });
    // The other facts are still there.
    for (const k of ['streakDays', 'calories', 'protein', 'recovery', 'strength', 'weeklyVolumeKg', 'bodyWeightKg', 'lastWorkout']) expect(first, k).toHaveProperty(k);
    // The own goal wins; off again, the plan's days count again.
    useTrackerPrefs.getState().setWeeklyGoal(4);
    expect((await snapshot()).weekGoal).toEqual({ goal: 4, workoutsDone: 2 });
    useTrackerPrefs.getState().setWeeklyGoal(null);
    expect((await snapshot()).weekGoal).toEqual({ goal: 3, workoutsDone: 2 });
    // Neither: no goal.
    const { unfollowFolder } = await import('@/tracker/db/folderRepo');
    await unfollowFolder(id);
    expect((await snapshot()).weekGoal).toBeNull();
  });
});
