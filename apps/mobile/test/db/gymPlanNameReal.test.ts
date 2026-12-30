/**
 * R-1277 (C-59), against REAL SQLite: the trainer gives a plan a new name, and the folder on the phone takes it. A name
 * that the member gave the folder stays, whatever the trainer does.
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
const BENCH = { name: 'Barbell Bench Press', catalogKey: 'barbell_bench_press', logType: 'weight_reps', primary: [], sets: 3, repMin: 8, repMax: 8 };

let db: RealDb;
beforeEach(async () => {
  h.mem.clear();
  h.duringRead = null;
  db = await bootRealApp();
  await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
  (await import('@/shop/gymStore')).useGymShop.setState({ link: LINK });
});

const folders = () => import('@/tracker/db/folderRepo');
/** The gym sends this version of the plan, with this name, and the Workout tab asks for it. */
async function sync(version: number, name: string): Promise<void> {
  const { gymPlanFromRow } = await import('@/shop/gymPlans');
  const plan = gymPlanFromRow({ id: 'p1', version, name, byName: 'Ravi', routines: [{ name: 'Push 1', dayType: 'push', exercises: [BENCH] }] }) as GymPlan;
  h.answer = { ok: true, data: { ok: true, gymId: 'g1', gymName: 'QA UAT Gym', plans: [plan] } };
  await (await import('@/tracker/services/gymPlansSync')).syncGymPlans(LINK, { force: true });
}
const folder = async () => (await (await folders()).listFolders()).find((f) => f.settings.fromGym?.planId === 'p1')!;
/** The folder as an app of before this change left it: with no name from the gym. */
async function fromBefore(): Promise<void> {
  const f = await folder();
  const fromGym = { ...f.settings.fromGym! } as Record<string, unknown>;
  delete fromGym.planName;
  await db.runAsync('UPDATE workout_plans SET settings = ? WHERE id = ?', [JSON.stringify({ ...f.settings, fromGym }), f.id]);
}

describe('the trainer renames the plan', () => {
  it('the folder has the new name, and the next one', async () => {
    await sync(1, 'Beginner plan');
    await sync(2, 'Strength plan');
    expect((await folder()).name).toBe('Strength plan');
    await sync(3, 'Winter plan');
    expect((await folder()).name).toBe('Winter plan');
  });

  it("the member's own name stays, also when the trainer renames the plan", async () => {
    await sync(1, 'Beginner plan');
    await (await folders()).renameFolder((await folder()).id, 'My days');
    await sync(2, 'Beginner plan');
    await sync(3, 'Strength plan');
    expect((await folder()).name).toBe('My days');
  });

  it('the member renames the folder while the phone saves the new version: the own name wins', async () => {
    await sync(1, 'Beginner plan');
    const { id } = await folder();
    h.duringRead = async () => (await folders()).renameFolder(id, 'My days');
    await sync(2, 'Strength plan');
    expect((await folder()).name).toBe('My days');
    expect((await folder()).settings.fromGym?.version).toBe(2);
  });
});

describe('a folder that is on the phone from before this change', () => {
  it('the same version comes again: the name is remembered, so the next rename arrives', async () => {
    await sync(1, 'Beginner plan');
    await fromBefore();
    await sync(1, 'Beginner plan');
    await sync(2, 'Strength plan');
    expect((await folder()).name).toBe('Strength plan');
  });

  it('it has another name than the plan (nobody knows who gave it): it stays', async () => {
    await sync(1, 'Beginner plan');
    await (await folders()).renameFolder((await folder()).id, 'My days');
    await fromBefore();
    await sync(1, 'Beginner plan');
    await sync(2, 'Strength plan');
    expect((await folder()).name).toBe('My days');
  });

  it('a choice made while the name is remembered stays (Follow)', async () => {
    await sync(1, 'Beginner plan');
    await fromBefore();
    const { id } = await folder();
    h.duringRead = async () => (await folders()).followFolder(id, '2026-12-24');
    await sync(1, 'Beginner plan');
    const f = await folder();
    expect([f.following, f.settings.startISO, f.settings.fromGym?.version]).toEqual([true, '2026-12-24', 1]);
  });
});
