/**
 * R-1143: one answer about a muscle counts on Up next and on Charts. The pure rule, and on a real SQLite: "I skip
 * this on purpose", "Not now" on Charts, "Bring back", and a "Not now" from before the update.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import { CATALOG } from '@/tracker/catalog/exerciseCatalog';
import type { Muscle } from '@/tracker/catalog/muscles';
import { JUDGED } from '@/tracker/engine/balanceBlock';
import type { BalanceGroup } from '@/tracker/engine/muscleBalance';
import { groupOfMuscle, quietAdvice } from '@/tracker/lib/quietAdvice';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });

/** `never`: the phone's storage does not answer (the saved choices are not read yet). */
const store = vi.hoisted(() => ({ mem: new Map<string, string>(), never: false }));
// AsyncStorage and the phone's file package share one stub module (vitest.config.ts): both shapes here.
vi.mock('@react-native-async-storage/async-storage', () => ({
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  default: {
    getItem: (k: string) => (store.never ? new Promise<string | null>(() => undefined) : Promise.resolve(store.mem.get(k) ?? null)),
    setItem: async (k: string, v: string) => void store.mem.set(k, v),
    removeItem: async (k: string) => void store.mem.delete(k),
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
const ROW = 'balance_check';

const sorted = <T extends string>(s: ReadonlySet<T>): T[] => [...s].sort();
const advice = (...g: BalanceGroup[]) => {
  const q = quietAdvice(new Set(g));
  return { groups: sorted(q.groups), muscles: sorted(q.muscles) };
};

describe('the pure rule', () => {
  it('each judged muscle has its smallest tip group', () => {
    const want: Partial<Record<Muscle, BalanceGroup>> = {
      chest: 'chest',
      side_delts: 'side_shoulders',
      rear_delts: 'rear_shoulders',
      lats: 'back',
      upper_back: 'back',
      biceps: 'biceps',
      triceps: 'triceps',
      abs: 'core',
      glutes: 'glutes',
      quads: 'quads',
      hamstrings: 'hamstrings',
      calves: 'calves',
    };
    expect(Object.fromEntries(JUDGED.map((m) => [m, groupOfMuscle(m)]))).toEqual(want);
    expect(groupOfMuscle('front_delts')).toBe('shoulders');
    expect(groupOfMuscle('forearms')).toBeNull();
  });

  it('a part quiets its bigger group, and only its own muscle', () => {
    expect(advice('quads')).toEqual({ groups: ['legs', 'quads'], muscles: ['quads'] });
  });

  it('a bigger group quiets its parts', () => {
    expect(advice('legs')).toEqual({ groups: ['glutes', 'hamstrings', 'legs', 'quads'], muscles: ['glutes', 'hamstrings', 'quads'] });
    expect(advice('shoulders').groups).toEqual(['rear_shoulders', 'shoulders', 'side_shoulders']);
    expect(advice('quads', 'hamstrings', 'glutes').groups).toEqual(['glutes', 'hamstrings', 'legs', 'quads']);
    expect(advice()).toEqual({ groups: [], muscles: [] });
  });
});

describe('Settings', () => {
  it('names the muscles that were put away also when the switch is off', () => {
    const src = readFileSync(path.resolve(__dirname, '../../src/tracker/components/WorkoutPrefsCard.tsx'), 'utf8');
    expect(src).toContain('{skipped.length > 0 ? (');
    expect(src).not.toContain('tipsOn && skipped.length');
  });

  it('says under the switch that Charts goes quiet too', () => {
    const src = readFileSync(path.resolve(__dirname, '../../src/tracker/components/WorkoutPrefsCard.tsx'), 'utf8');
    expect(src).toContain('train one much less than the others. When this is off, Charts does not show the Balance check."');
  });
});

describe('on the phone: 5 weeks of workouts with no calves', () => {
  let db: RealDb;
  let today = '';
  let addDays: (iso: string, n: number) => string;

  beforeEach(async () => {
    store.mem.clear();
    store.never = false;
    db = await bootRealApp();
    const { completeOnboarding } = await import('@/onboarding/db/dataActions');
    await completeOnboarding(MEMBER);
    const date = await import('@/lib/date');
    addDays = date.addDays;
    today = date.todayISO();
    // One exercise for each judged muscle but the calves; none of them works the calves, not even a little.
    const keys = JUDGED.filter((m) => m !== 'calves').map(
      (m) => CATALOG.find((e) => e.type === 'weight_reps' && e.primary.includes(m) && ![...e.primary, ...e.secondary].includes('calves'))!.key,
    );
    const ids = keys.map((k) => db.all<{ id: string }>('SELECT id FROM exercises WHERE catalog_key = ?', [k])[0]!.id);
    let n = 0;
    for (let back = 35; back >= 1; back -= 2) {
      const day = addDays(today, -back);
      const at = Date.parse(`${day}T10:00:00Z`);
      db.raw.run("INSERT INTO workout_sessions(id, date_iso, started_at, ended_at, day_type, source) VALUES(?, ?, ?, ?, 'full', 'manual')", [`s${back}`, day, at, at + 3_600_000]);
      for (const id of ids) {
        for (let i = 1; i <= 2; i++) {
          n += 1;
          db.raw.run('INSERT INTO set_entries(id, session_id, exercise_id, set_number, weight_kg, reps, is_warmup) VALUES(?, ?, ?, ?, 20, 10, 0)', [`e${n}`, `s${back}`, id, n]);
        }
      }
    }
  });

  const services = async () => ({
    check: await import('@/tracker/services/balanceCheck'),
    tips: await import('@/tracker/store/muscleTipsStore'),
    meta: await import('@/db'),
  });
  const calves = { kind: 'weak', spot: { muscle: 'calves' } };

  it('"I skip this on purpose" on Up next: Charts does not name the calves', async () => {
    const { check, tips } = await services();
    expect(await check.getBalanceCard(today)).toMatchObject(calves);
    tips.useMuscleTips.getState().mute('calves');
    expect(await check.getBalanceCard(today)).not.toMatchObject(calves);
  });

  it('"Not now" on Charts: 4 weeks on both pages, not counted, and "Bring back" frees it', async () => {
    const { check, tips } = await services();
    await check.snoozeMuscle('calves', today);
    const s = tips.useMuscleTips.getState();
    expect(tips.quietGroups(s, today).has('calves')).toBe(true);
    expect(tips.quietGroups(s, addDays(today, 27)).has('calves')).toBe(true);
    expect(tips.quietGroups(s, addDays(today, 28)).has('calves')).toBe(false);
    expect(s.notNow).toEqual({});
    expect(tips.putAwayGroups(s, today)).toEqual(['calves']);
    expect(await check.getBalanceCard(today)).not.toMatchObject(calves);
    // A second "Not now" on Charts, 4 weeks later: 4 weeks again, never for good.
    await check.snoozeMuscle('calves', addDays(today, 28));
    expect(tips.useMuscleTips.getState().muted).toEqual([]);
    expect(tips.quietGroups(tips.useMuscleTips.getState(), addDays(today, 56)).has('calves')).toBe(false);
    tips.useMuscleTips.getState().unmuteAll();
    expect(await check.getBalanceCard(today)).toMatchObject(calves);
  });

  it('a second "Not now" on a tip stays until "Bring back"', async () => {
    const { check, tips } = await services();
    await tips.muscleTipsLoaded();
    tips.useMuscleTips.getState().snooze('calves', addDays(today, -28));
    tips.useMuscleTips.getState().snooze('calves', today);
    expect(tips.quietGroups(tips.useMuscleTips.getState(), addDays(today, 400)).has('calves')).toBe(true);
    expect(await check.getBalanceCard(today)).not.toMatchObject(calves);
  });

  it('"Not now" from before the update moves into the one list, once', async () => {
    const { check, tips, meta } = await services();
    const until = addDays(today, 10);
    await meta.setMeta(ROW, JSON.stringify({ block: null, snoozed: { calves: until } }));
    await check.moveOldQuiet();
    const s = tips.useMuscleTips.getState();
    expect(tips.putAwayGroups(s, today)).toEqual(['calves']);
    expect(s.snoozedUntil).toEqual({ calves: until });
    const row = await meta.getMeta(ROW);
    expect(JSON.parse(row!)).toEqual({ block: null, snoozed: {} });
    await check.moveOldQuiet();
    expect(await meta.getMeta(ROW)).toBe(row);
    expect(tips.useMuscleTips.getState().snoozedUntil).toEqual({ calves: until });
    expect(await check.getBalanceCard(today)).not.toMatchObject(calves);
    tips.useMuscleTips.getState().unmuteAll();
    expect(await check.getBalanceCard(today)).toMatchObject(calves);
  });

  it('nothing moves and nothing is written while the saved choices are not read', async () => {
    store.never = true;
    const { check, tips, meta } = await services();
    const row = JSON.stringify({ block: null, snoozed: { calves: addDays(today, 10) } });
    await meta.setMeta(ROW, row);
    await check.moveOldQuiet();
    expect(await meta.getMeta(ROW)).toBe(row);
    expect(tips.useMuscleTips.getState().snoozedUntil).toEqual({});
    // The old list still counts until it can move, and "Not now" says that it could not save.
    expect(await check.getBalanceCard(today)).not.toMatchObject(calves);
    await expect(check.snoozeMuscle('calves', today)).rejects.toThrow();
  });

  it('the switch "Muscle tips" off: no Balance check on Charts; on again: it is back', async () => {
    const { check, tips } = await services();
    expect(await check.getBalanceCard(today)).toMatchObject(calves);
    tips.useMuscleTips.getState().setOn(false);
    expect(await check.getBalanceCard(today)).toEqual({ kind: 'none' });
    // "Bring back" with the switch off empties the list; the advice waits for the switch.
    tips.useMuscleTips.getState().mute('calves');
    tips.useMuscleTips.getState().unmuteAll();
    expect(await check.getBalanceCard(today)).toEqual({ kind: 'none' });
    tips.useMuscleTips.getState().setOn(true);
    expect(await check.getBalanceCard(today)).toMatchObject(calves);
  });

  it('an 8-week swap from before shows in each case', async () => {
    const { check, tips, meta } = await services();
    const { createFolderWithRoutines } = await import('@/tracker/db/folderRepo');
    const some = db.all<{ id: string; name: string }>('SELECT id, name FROM exercises ORDER BY name LIMIT 2');
    const folder = await createFolderWithRoutines('Mine', [{ name: 'Legs', dayType: 'legs', exercises: [{ exerciseId: some[0]!.id, sets: 3, repMin: 8, repMax: 12 }] }]);
    const routine = db.all<{ id: string }>('SELECT id FROM plan_days WHERE plan_id = ?', [folder])[0]!.id;
    const block = {
      muscle: 'calves',
      routineId: routine,
      routineName: 'Legs',
      peId: 'pe',
      oldExerciseId: some[1]!.id,
      oldName: some[1]!.name,
      oldIndex: 0,
      oldSets: 3,
      oldRepMin: 8,
      oldRepMax: 12,
      oldList: [some[1]!.id],
      newExerciseId: some[0]!.id,
      newName: some[0]!.name,
      startISO: addDays(today, -7),
      endISO: addDays(today, 49),
      before: 1,
    };
    await meta.setMeta(ROW, JSON.stringify({ block, snoozed: { calves: addDays(today, 10) } }));
    expect(await check.getBalanceCard(today)).toMatchObject({ kind: 'running', block: { routineId: routine } });
    // The block itself is as before after the move.
    expect(JSON.parse((await meta.getMeta(ROW))!)).toEqual({ block, snoozed: {} });
    tips.useMuscleTips.getState().mute('calves');
    expect(await check.getBalanceCard(today)).toMatchObject({ kind: 'running' });
    tips.useMuscleTips.getState().setOn(false);
    expect(await check.getBalanceCard(today)).toMatchObject({ kind: 'running' });
    // "Go back": the muscle is quiet for 8 weeks in both places.
    await check.undoBlock(today);
    expect(tips.useMuscleTips.getState().snoozedUntil).toEqual({ calves: addDays(today, 56) });
  });
});
