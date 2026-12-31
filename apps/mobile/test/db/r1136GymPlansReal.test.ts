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
// vitest aliases react-native, async-storage and the file system to ONE stub file: this one stand-in carries them all.
vi.mock('@react-native-async-storage/async-storage', () => ({
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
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
  // R-1132: the sync keeps an answer only while the phone is still in the gym it asked.
  (await import('@/shop/gymStore')).useGymShop.setState({ link: LINK });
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
/** The line under the plan, as the Workout tab makes it from the folder it reads now. */
const line = async (): Promise<string | null> => {
  const f = await gymFolder();
  return (await import('@/shop/gymPlans')).keptLine(f.settings.fromGym?.keptIn, f.routines);
};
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
    expect(f.settings.fromGym).toEqual({ gymId: 'g1', planId: 'p1', version: 2, gymName: 'QA UAT Gym', byName: 'Ravi', keptIn: [f.routines[0].id], planName: 'QA Plan' });
    expect(await line()).toBe('Your own changes in Push 1 are kept.');
    // No second folder of the same plan.
    expect((await (await folders()).listFolders()).filter((x) => x.settings.fromGym).length).toBe(1);
  });
  it('a version that keeps nothing takes the line away', async () => {
    await sync(1, { name: 'Push 1', exercises: [at(BENCH, 3)] });
    await edit('Push 1', 5);
    await sync(2, { name: 'Push 1', exercises: [at(BENCH, 4)] });
    expect(await line()).toBe('Your own changes in Push 1 are kept.');
    // The trainer's plan holds other exercises now; the member takes the changed exercise out.
    const own = (await gymFolder()).routines[0].exercises[0];
    await (await repo()).removeRoutineExercise(own.id);
    await sync(3, { name: 'Push 1', exercises: [at(SQUAT, 3)] });
    const f = await gymFolder();
    expect(f.settings.fromGym?.version).toBe(3);
    expect('keptIn' in f.settings.fromGym!).toBe(false);
    expect(await line()).toBeNull();
  });
  it('a routine that the member renamed is named as the member sees it', async () => {
    await sync(1, { name: 'Push 1', exercises: [at(BENCH, 3)] });
    await edit('Push 1', 5);
    await (await repo()).updateRoutine((await gymFolder()).routines[0].id, { name: 'Chest day' });
    await sync(2, { name: 'Push 1', exercises: [at(BENCH, 4)] });
    const f = await gymFolder();
    expect([f.routines.map((r) => r.name), await line()]).toEqual([['Chest day'], 'Your own changes in Chest day are kept.']);
  });
  it('a routine renamed or deleted after the line came: the line follows, and goes with the last one', async () => {
    await sync(1, { name: 'Push 1', exercises: [at(BENCH, 3)] }, { name: 'Legs', exercises: [at(SQUAT, 3)] });
    await edit('Push 1', 5);
    await edit('Legs', 5);
    await sync(2, { name: 'Push 1', exercises: [at(BENCH, 4)] }, { name: 'Legs', exercises: [at(SQUAT, 4)] });
    expect(await line()).toBe('Your own changes in Push 1 and Legs are kept.');
    const [push, legs] = (await gymFolder()).routines;
    const { deleteRoutine, updateRoutine } = await repo();
    await updateRoutine(push.id, { name: 'My push' });
    expect(await line()).toBe('Your own changes in My push and Legs are kept.');
    await deleteRoutine(legs.id);
    expect(await line()).toBe('Your own changes in My push are kept.');
    await deleteRoutine(push.id);
    expect(await line()).toBeNull();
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
    expect([now.following, now.settings.startISO, now.settings.fromGym?.version, await line()]).toEqual([true, '2026-12-24', 2, 'Your own changes in Push 1 are kept.']);
  });
});

describe('a routine is open in the editor while a new version of the gym plan is saved', () => {
  const ROW = { name: 'Barbell Row', catalogKey: 'barbell_row', logType: 'weight_reps', primary: [] };
  /** The ids and sets of the rows of the plan's first routine, as an editor that opens now reads them. */
  const open = async () => (await (await repo()).getRoutine((await gymFolder()).routines[0].id))!;
  const rowIds = async () => (await db.getAllAsync<{ id: string }>('SELECT id FROM plan_exercises')).map((r) => r.id);

  it('a change made with the rows that the editor read is saved, and the next version keeps it', async () => {
    await sync(1, { name: 'Push 1', exercises: [at(BENCH, 3)] });
    const page = await open();
    await sync(2, { name: 'Push 1', exercises: [at(BENCH, 4), at(SQUAT, 3)] });
    await (await repo()).updateRoutineExercise(page.exercises[0].id, { targetSets: 5 });
    const now = await open();
    expect(now.id).toBe(page.id);
    expect(now.exercises.map((e) => e.targetSets)).toEqual([5, 3]);
    await sync(3, { name: 'Push 1', exercises: [at(BENCH, 2), at(SQUAT, 3)] });
    expect((await open()).exercises.map((e) => e.targetSets)).toEqual([5, 3]);
  });
  it('a row that the member changed before keeps its id too, in the member\'s own order', async () => {
    await sync(1, { name: 'Push 1', exercises: [at(BENCH, 3), at(SQUAT, 3)] });
    const page = await open();
    const { reorderRoutineExercises, updateRoutineExercise } = await repo();
    await reorderRoutineExercises(page.id, [page.exercises[1].id, page.exercises[0].id]);
    await updateRoutineExercise(page.exercises[0].id, { note: 'slow' });
    await sync(2, { name: 'Push 1', exercises: [at(BENCH, 4), at(SQUAT, 4)] });
    expect((await open()).exercises.map((e) => [e.id, e.targetSets, e.note ?? null])).toEqual([[page.exercises[1].id, 4, null], [page.exercises[0].id, 3, 'slow']]);
  });
  it('one exercise two times and a superset: each row keeps its own id, and no two rows share one', async () => {
    const pair = (e: object, sets: number) => ({ ...at(e, sets), supersetGroup: 1 });
    await sync(1, { name: 'Push 1', exercises: [pair(BENCH, 4), pair(SQUAT, 3), at(BENCH, 2)] });
    const was = (await open()).exercises.map((e) => e.id);
    await sync(2, { name: 'Push 1', exercises: [pair(BENCH, 5), pair(SQUAT, 3), at(BENCH, 1), at(BENCH, 6)] });
    const now = await open();
    expect(now.exercises.map((e) => e.targetSets)).toEqual([5, 3, 1, 6]);
    expect(now.exercises.slice(0, 3).map((e) => e.id)).toEqual(was);
    const all = await rowIds();
    expect(new Set(all).size).toBe(all.length);
  });
  it('the exercise is not in the new version: the change is refused as "gone", never saved in silence', async () => {
    const { RoutineGoneError } = await import('@/tracker/lib/routineGone');
    await sync(1, { name: 'Push 1', exercises: [at(BENCH, 3), at(SQUAT, 3)] });
    const page = await open();
    await sync(2, { name: 'Push 1', exercises: [at(BENCH, 3), at(ROW, 3)] });
    const { replaceRoutineExercise, updateRoutineExercise } = await repo();
    const why = async (job: Promise<unknown>) => job.then(() => 'saved', (e: unknown) => (e instanceof RoutineGoneError ? [e.what, e.id] : e));
    const squat = page.exercises[1];
    expect(await why(updateRoutineExercise(squat.id, { targetSets: 5 }))).toEqual(['exercise', squat.id]);
    expect(await why(replaceRoutineExercise(squat.id, page.exercises[0].exerciseId))).toEqual(['exercise', squat.id]);
    // The same value again on a row that is there is a normal save.
    expect(await why(updateRoutineExercise(page.exercises[0].id, { targetSets: 3 }))).toBe('saved');
  });
  it('the routine itself is not in the new version: a rename is refused as "gone"', async () => {
    const { RoutineGoneError } = await import('@/tracker/lib/routineGone');
    await sync(1, { name: 'Push 1', exercises: [at(BENCH, 3)] }, { name: 'Legs', exercises: [at(SQUAT, 3)] });
    const legs = (await gymFolder()).routines[1];
    await sync(2, { name: 'Push 1', exercises: [at(BENCH, 3)] });
    const e: unknown = await (await repo()).updateRoutine(legs.id, { name: 'Leg day' }).catch((x: unknown) => x);
    expect(e instanceof RoutineGoneError ? e.what : e).toBe('routine');
  });
  it('"Update routine?" after a workout: the answer lands in the new version, on the same rows', async () => {
    await sync(1, { name: 'Push 1', exercises: [at(BENCH, 3)] });
    const page = await open();
    const items = [{ exerciseId: page.exercises[0].exerciseId, workingSets: 5 }];
    await sync(2, { name: 'Push 1', exercises: [at(BENCH, 4)] });
    await (await repo()).syncRoutineToWorkout(page.id, items);
    expect((await open()).exercises.map((e) => [e.id, e.targetSets])).toEqual([[page.exercises[0].id, 5]]);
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
