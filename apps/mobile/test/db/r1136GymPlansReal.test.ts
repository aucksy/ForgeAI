/**
 * R-1136 (D6): a new version of a gym plan against REAL SQLite (test/helpers/realDb.ts): the member's own changes stay,
 * the folder remembers in which routines ("Your own changes in Push 1 are kept."), a choice that the member makes during
 * the read stays, and every folder that is not the gym's is as before.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import type { GymPlan } from '@/shop/gymPlans';
import type { GymLink } from '@/shop/types';
import { bootRealApp, type RealDb } from '../helpers/realDb';

const h = vi.hoisted(() => ({ mem: new Map<string, string>(), answer: null as unknown, duringRead: null as null | (() => Promise<void>) }));
const store = vi.hoisted(() => ({
  // The sync reads its known list after it read the folders and before it saves: a test can act there.
  getItem: async (k: string) => {
    if (k === 'forgeai-gym-plans-known' && h.duringRead) {
      const act = h.duringRead;
      h.duringRead = null;
      await act();
    }
    return h.mem.get(k) ?? null;
  },
  setItem: async (k: string, v: string) => void h.mem.set(k, v),
  removeItem: async (k: string) => void h.mem.delete(k),
  multiRemove: async (ks: string[]) => ks.forEach((k) => h.mem.delete(k)),
}));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: store }));
// vitest aliases react-native and async-storage to ONE stub file: this stand-in carries both.
vi.mock('react-native', () => ({
  default: store,
  Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android ?? o.default },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
}));
vi.mock('@forgeai/theme', async (orig) => ({ ...((await orig()) as object), hasFeature: () => true }));
vi.mock('@/shop/gymApi', () => ({ apiGymPlans: async () => h.answer }));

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
const LINK = { memberKey: 'k1', memberId: 'm1', gymId: 'g1', gymName: 'QA UAT Gym', joinCode: 'ABC123', name: 'Asha', brand: null } as unknown as GymLink;
const BENCH = { name: 'Barbell Bench Press', catalogKey: 'barbell_bench_press', logType: 'weight_reps', primary: [] };
const SQUAT = { name: 'Barbell Back Squat', catalogKey: 'barbell_back_squat', logType: 'weight_reps', primary: [] };
const at = (e: object, sets: number) => ({ ...e, sets, repMin: 8, repMax: 8 });

let db: RealDb;
beforeEach(async () => {
  h.mem.clear();
  h.duringRead = null;
  db = await bootRealApp();
  const { completeOnboarding } = await import('@/onboarding/db/dataActions');
  await completeOnboarding(MEMBER);
});

const folders = () => import('@/tracker/db/folderRepo');
const repo = () => import('@/tracker/db/routineRepo');
/** The gym sends this version of "QA Plan", and the Workout tab asks for it. */
async function sync(version: number, ...routines: { name: string; exercises: object[] }[]): Promise<boolean> {
  const { gymPlanFromRow } = await import('@/shop/gymPlans');
  const plan = gymPlanFromRow({ id: 'p1', version, name: 'QA Plan', byName: 'Ravi', routines: routines.map((r) => ({ ...r, dayType: 'push' })) }) as GymPlan;
  h.answer = { ok: true, data: { ok: true, gymId: 'g1', gymName: 'QA UAT Gym', plans: [plan] } };
  const { syncGymPlans } = await import('@/tracker/services/gymPlansSync');
  return syncGymPlans(LINK, { force: true });
}
const gymFolder = async () => (await (await folders()).listFolders()).find((f) => f.settings.fromGym?.planId === 'p1')!;
/** The member changes the sets of the first exercise of this routine. */
async function edit(routine: string, targetSets: number): Promise<void> {
  const r = (await gymFolder()).routines.find((x) => x.name === routine)!;
  await (await repo()).updateRoutineExercise(r.exercises[0].id, { targetSets });
}

describe("a new version of a gym plan and the member's own changes", () => {
  it("the member's sets stay, the rest is the trainer's, and the folder says where", async () => {
    expect(await sync(1, { name: 'Push 1', exercises: [at(BENCH, 3)] })).toBe(true);
    expect((await gymFolder()).settings.fromGym?.keptIn).toBeUndefined();
    await edit('Push 1', 5);
    expect(await sync(2, { name: 'Push 1', exercises: [at(BENCH, 4), at(SQUAT, 3)] })).toBe(true);
    const f = await gymFolder();
    expect(f.routines[0].exercises.map((e) => [e.exercise.name, e.targetSets])).toEqual([['Barbell Bench Press', 5], ['Barbell Squat', 3]]);
    expect(f.settings.fromGym).toEqual({ gymId: 'g1', planId: 'p1', version: 2, gymName: 'QA UAT Gym', byName: 'Ravi', keptIn: ['Push 1'] });
    // No second folder of the same plan.
    expect((await (await folders()).listFolders()).filter((x) => x.settings.fromGym).length).toBe(1);
  });
  it('a version that keeps nothing takes the line away', async () => {
    await sync(1, { name: 'Push 1', exercises: [at(BENCH, 3)] });
    await edit('Push 1', 5);
    await sync(2, { name: 'Push 1', exercises: [at(BENCH, 4)] });
    expect((await gymFolder()).settings.fromGym?.keptIn).toEqual(['Push 1']);
    // The trainer's plan holds other exercises now; the member takes the changed exercise out.
    const own = (await gymFolder()).routines[0].exercises[0];
    await (await repo()).removeRoutineExercise(own.id);
    await sync(3, { name: 'Push 1', exercises: [at(SQUAT, 3)] });
    const f = await gymFolder();
    expect(f.settings.fromGym?.version).toBe(3);
    expect('keptIn' in f.settings.fromGym!).toBe(false);
  });
  it('a routine that the member renamed is named as the member sees it', async () => {
    await sync(1, { name: 'Push 1', exercises: [at(BENCH, 3)] });
    await edit('Push 1', 5);
    await (await repo()).updateRoutine((await gymFolder()).routines[0].id, { name: 'Chest day' });
    await sync(2, { name: 'Push 1', exercises: [at(BENCH, 4)] });
    const f = await gymFolder();
    expect([f.routines.map((r) => r.name), f.settings.fromGym?.keptIn]).toEqual([['Chest day'], ['Chest day']]);
  });
  it('Follow during the read: the plan is followed from that day, and the line shows too', async () => {
    const f = await folders();
    await sync(1, { name: 'Push 1', exercises: [at(BENCH, 3)] });
    await edit('Push 1', 5);
    const { id } = await gymFolder();
    // Followed before and left again: the folder still holds the old start day.
    await f.followFolder(id, '2026-11-02');
    await f.unfollowFolder(id);
    h.duringRead = () => f.followFolder(id, '2026-12-24');
    await sync(2, { name: 'Push 1', exercises: [at(BENCH, 4)] });
    const now = await gymFolder();
    expect([now.following, now.settings.startISO, now.settings.fromGym?.version, now.settings.fromGym?.keptIn]).toEqual([true, '2026-12-24', 2, ['Push 1']]);
  });
});

describe('every other folder stays as it was', () => {
  it("the member's own folder, a shared link's and one copied from Hevy are the same before and after a gym sync", async () => {
    const f = await folders();
    await f.createFolder('Mine');
    await f.createFolder('From Sam', { source: 'import', settings: { fromFile: 'abc123' } });
    await f.createFolder('Hevy copy', { source: 'import', settings: { fromLink: 'https://hevy.com/routine_folder/abc' } });
    const others = () => db.all("SELECT * FROM workout_plans WHERE settings IS NULL OR settings NOT LIKE '%fromGym%' ORDER BY id");
    const before = others();
    expect(before.length).toBeGreaterThanOrEqual(3);
    await sync(1, { name: 'Push 1', exercises: [at(BENCH, 3)] });
    await edit('Push 1', 5);
    await sync(2, { name: 'Push 1', exercises: [at(BENCH, 4)] });
    expect(others()).toEqual(before);
  });
  it('saving a copy without noteKept writes no kept names', async () => {
    const { saveImportedFolder } = await import('@/tracker/services/routineMerge');
    await sync(1, { name: 'Push 1', exercises: [at(BENCH, 3)] });
    await edit('Push 1', 5);
    const f = await gymFolder();
    const ex = f.routines[0].exercises[0].exercise.id;
    const res = await saveImportedFolder(f, f.name, [{ name: 'Push 1', dayType: 'push', exercises: [{ exerciseId: ex, sets: 4, repMin: 8, repMax: 8 }] }], {}, { follow: false, todayISO: '2026-12-24' });
    expect(res.keptEdits).toEqual(['Push 1']);
    expect((await gymFolder()).settings.fromGym?.keptIn).toBeUndefined();
  });
});
