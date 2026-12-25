/**
 * R-1143: a tip, a swap and Quick workout offer only what fits: never an exercise the member hid, and a tip follows
 * the equipment, the sore areas and the "never" list of the plan. On a real SQLite.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import { CATALOG, catalogEntry } from '@/tracker/catalog/exerciseCatalog';
import type { Muscle } from '@/tracker/catalog/muscles';
import type { FolderSettings } from '@/tracker/db/folderRepo';
import { JUDGED } from '@/tracker/engine/balanceBlock';
import { buildQuickWorkout } from '@/tracker/plans/quickWorkout';
import { fitsEquipment, soreAreasOf } from '@/tracker/plans/fit';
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
const CALF_RAISE = 'standing_calf_raise';

let db: RealDb;
const idOf = (key: string): string => db.all<{ id: string }>('SELECT id FROM exercises WHERE catalog_key = ?', [key])[0]!.id;
const keyOf = (id: string): string => db.all<{ k: string }>('SELECT catalog_key AS k FROM exercises WHERE id = ?', [id])[0]!.k;
const hide = async (key: string): Promise<void> => (await import('@/tracker/db/exerciseManage')).setExerciseHidden(idOf(key), true);

/** The member's own folder: one full-body routine that trains every judged muscle but these, done 20 days ago. */
async function routineWithout(skip: readonly Muscle[], settings: FolderSettings = {}): Promise<string> {
  const { createFolderWithRoutines } = await import('@/tracker/db/folderRepo');
  const { addDays, todayISO } = await import('@/lib/date');
  const keys = new Set<string>();
  for (const m of JUDGED) {
    if (skip.includes(m)) continue;
    const e = CATALOG.find((c) => c.type === 'weight_reps' && c.primary.includes(m) && ![...c.primary, ...c.secondary].some((x) => skip.includes(x)));
    if (e) keys.add(e.key);
  }
  const folder = await createFolderWithRoutines(
    'My week',
    [{ name: 'Full', dayType: 'full', exercises: [...keys].map((k) => ({ exerciseId: idOf(k), sets: 3, repMin: 8, repMax: 12 })) }],
    { settings, follow: true, todayISO: todayISO() },
  );
  const routine = db.all<{ id: string }>('SELECT id FROM plan_days WHERE plan_id = ?', [folder])[0]!.id;
  const day = addDays(todayISO(), -20);
  const at = Date.parse(`${day}T10:00:00Z`);
  db.raw.run("INSERT INTO workout_sessions(id, date_iso, started_at, ended_at, day_type, source, routine_id) VALUES('done', ?, ?, ?, 'full', 'manual', ?)", [day, at, at + 3_600_000, routine]);
  return routine;
}

const tipOf = async (routineId: string) => (await import('@/tracker/services/muscleTips')).muscleTipFor({ id: routineId });

beforeEach(async () => {
  mem.clear();
  db = await bootRealApp();
  const { completeOnboarding } = await import('@/onboarding/db/dataActions');
  await completeOnboarding(MEMBER);
});

describe('the muscle tip', () => {
  it('nothing hidden: Standing Calf Raise, as before', async () => {
    const tip = await tipOf(await routineWithout(['calves']));
    expect(tip).toMatchObject({ kind: 'add', group: 'calves', exerciseId: idOf(CALF_RAISE) });
  });

  it('a hidden exercise: another calf exercise', async () => {
    await hide(CALF_RAISE);
    const tip = await tipOf(await routineWithout(['calves']));
    expect(tip?.group).toBe('calves');
    const key = keyOf(tip!.exerciseId);
    expect(key).not.toBe(CALF_RAISE);
    expect(catalogEntry(key)!.primary).toContain('calves');
  });

  it('a plan with dumbbells only: a back exercise that needs no more than dumbbells', async () => {
    const tip = await tipOf(await routineWithout(['lats', 'upper_back'], { builder: { equipment: 'dumbbells' } }));
    expect(tip?.group).toBe('back');
    const e = catalogEntry(keyOf(tip!.exerciseId))!;
    expect(e.key).not.toBe('lat_pulldown');
    expect(fitsEquipment(e, 'dumbbells')).toBe(true);
    expect(e.primary.some((m) => m === 'lats' || m === 'upper_back')).toBe(true);
  });

  it('a sore ankle: no standing calf raise', async () => {
    const tip = await tipOf(await routineWithout(['calves'], { builder: { equipment: 'gym', sore: ['ankle'] } }));
    expect(tip?.group).toBe('calves');
    expect(soreAreasOf(keyOf(tip!.exerciseId))).not.toContain('ankle');
  });

  it('nothing fits: no tip', async () => {
    const avoid = CATALOG.filter((e) => [...e.primary, ...e.secondary].includes('calves')).map((e) => e.key);
    expect(await tipOf(await routineWithout(['calves'], { builder: { equipment: 'gym', avoid } }))).toBeNull();
  });

  it('a ready program gets no tip', async () => {
    expect(await tipOf(await routineWithout(['calves'], { program: 'gym_full_body_beginner' }))).toBeNull();
  });
});

describe('swaps and Quick workout', () => {
  it('swapContextFor: the same as before with nothing hidden, else the hidden key is left out too', async () => {
    const routine = await routineWithout(['calves'], { builder: { equipment: 'gym', sore: ['knee'], avoid: ['push_up'] } });
    const { swapContextFor } = await import('@/tracker/services/plansService');
    expect(await swapContextFor(routine)).toEqual({ level: 'intermediate', equipment: 'gym', sore: ['knee'], avoid: ['push_up'] });
    await hide(CALF_RAISE);
    expect(await swapContextFor(routine)).toEqual({ level: 'intermediate', equipment: 'gym', sore: ['knee'], avoid: ['push_up', CALF_RAISE] });
  });

  it('Quick workout for the legs never has a hidden exercise', async () => {
    const { getQuickSetup } = await import('@/tracker/services/quickWorkoutService');
    const make = async () => buildQuickWorkout({ ...(await getQuickSetup()), minutes: 60, parts: ['legs'], history: new Map() }).exercises.map((x) => x.key);
    const setup = await getQuickSetup();
    expect(setup).toEqual({ level: 'intermediate', equipment: 'gym', sore: [], avoid: [], goal: 'muscle' });
    const before = await make();
    expect(before.length).toBeGreaterThan(0);
    await hide(CALF_RAISE);
    if (before[0] !== CALF_RAISE) await hide(before[0]!);
    expect((await getQuickSetup()).avoid).toContain(CALF_RAISE);
    const after = await make();
    expect(after.length).toBeGreaterThan(0);
    expect(after).not.toContain(CALF_RAISE);
    expect(after).not.toContain(before[0]);
  });
});
