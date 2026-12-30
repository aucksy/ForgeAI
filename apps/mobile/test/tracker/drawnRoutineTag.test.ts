/**
 * R-1133: the body-part tag of a routine row, drawn for real (test/helpers/draw.ts) on the real test database, next to
 * the name that the same exercise has in the workout that this routine starts. All exercises of the library. Before,
 * the routine said "Quads" and the workout said "Cardio" for one treadmill.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bootRealApp, type RealDb } from '../helpers/realDb';
import { draw, phone, type Drawn } from '../helpers/draw';

vi.setConfig({ testTimeout: 60_000 });

const at = vi.hoisted(() => ({ id: '' }));
vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('@react-native-async-storage/async-storage', async () => (await import('../helpers/draw')).nativePart());
vi.mock('react-native-reanimated', async () => (await import('../helpers/draw')).motionPart());
vi.mock('react-native-svg', () => ({ default: 'View', Path: () => null }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '1.0.0', extra: {} } } }));
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  const router = { push: () => undefined, replace: () => undefined, back: () => undefined, canGoBack: () => true };
  return {
    router,
    useRouter: () => router,
    useNavigation: () => ({ addListener: () => () => undefined, setOptions: () => undefined }),
    useLocalSearchParams: () => ({ id: at.id }),
    useFocusEffect: (run: () => (() => void) | undefined) => useEffect(run, [run]),
  };
});
vi.mock('@/components/ui', async () => ({ ...(await import('../helpers/draw')).kitPart(), Chip: () => null, EmptyState: () => null, LoadError: () => null, Skeleton: () => null, askConfirm: async () => false }));
vi.mock('@/components/ui/useTypingRoom', async () => ({ PageInFront: (await import('react')).createContext(true), useTypingRoom: () => ({ room: 0, scrollProps: {}, onScroll: () => undefined, onLayout: () => undefined }) }));
vi.mock('@/components/BubbleRoom', () => ({ BubbleRoom: () => null }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, thud: () => undefined, tap: () => undefined, select: () => undefined }));
vi.mock('@/plan/routineLimitPrompt', () => ({ showIfRoutineLimit: () => false }));
vi.mock('@/tracker/components/FolderPickerSheet', () => ({ FolderPickerSheet: () => null }));
vi.mock('@/tracker/components/RestPickerSheet', () => ({ RestPickerSheet: () => null }));
vi.mock('@/tracker/components/ShareRoutineSheet', () => ({ ShareRoutineSheet: () => null }));
vi.mock('@/tracker/components/SwapSheet', () => ({ SwapSheet: () => null }));
vi.mock('@/tracker/components/TrackerGlyph', () => ({ Glyph: () => null }));
vi.mock('@/tracker/components/TrackerSheet', () => ({ TrackerSheet: () => null, SheetRow: () => null }));

let db: RealDb;
let page: Drawn | null = null;

beforeEach(async () => {
  phone.reset();
  db = await bootRealApp();
});
afterEach(() => {
  page?.unmount();
  page = null;
});

describe('the body-part tag of a routine row is the name that the workout shows', () => {
  it('a treadmill says Cardio in both, and so does every exercise of the library', async () => {
    const { syncExerciseCatalog } = await import('@/tracker/catalog/catalogSync');
    await syncExerciseCatalog();
    const { createRoutine, addExerciseToRoutine } = await import('@/tracker/db/routineRepo');
    const all = db.all('SELECT id, name, catalog_key FROM exercises WHERE catalog_key IS NOT NULL ORDER BY name') as { id: string; name: string; catalog_key: string }[];
    expect(all.length).toBe(402);
    at.id = await createRoutine({ name: 'All of them', dayType: 'full' });
    for (const e of all) await addExerciseToRoutine(at.id, e.id, { targetSets: 1, repRangeMin: 8, repRangeMax: 12 });

    const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
    await useActiveWorkout.getState().startFromPlanDay(at.id);
    const inWorkout = new Map(useActiveWorkout.getState().exercises.map((e) => [e.name, e.muscleLabel ?? '']));
    expect(inWorkout.size).toBe(402);

    const { default: RoutinePage } = await import('@/app/routines/[id]');
    page = draw(createElement(RoutinePage));
    await page.until(() => page!.words().includes(all[0].name));
    await page.settle();
    const words = page.words();
    const inRoutine = new Map(all.map((e) => [e.name, words[words.indexOf(e.name) + 1]]));

    const treadmill = all.find((e) => e.catalog_key === 'treadmill_run')!.name;
    const twoNames = all.filter((e) => inRoutine.get(e.name) !== inWorkout.get(e.name)).map((e) => `${e.name}: ${inRoutine.get(e.name)} / ${inWorkout.get(e.name)}`);
    expect({ routine: inRoutine.get(treadmill), workout: inWorkout.get(treadmill), withTwoNames: twoNames.length, first: twoNames.slice(0, 3) }).toEqual({
      routine: 'Cardio',
      workout: 'Cardio',
      withTwoNames: 0,
      first: [],
    });
  });

  it('looking at the routine changes nothing that is saved', async () => {
    const { syncExerciseCatalog } = await import('@/tracker/catalog/catalogSync');
    await syncExerciseCatalog();
    const { createRoutine, addExerciseToRoutine } = await import('@/tracker/db/routineRepo');
    const treadmill = (db.all("SELECT id, name FROM exercises WHERE catalog_key = 'treadmill_run'") as { id: string; name: string }[])[0]!;
    at.id = await createRoutine({ name: 'Run', dayType: 'full' });
    await addExerciseToRoutine(at.id, treadmill.id);
    const saved = (): unknown => ['exercises', 'plan_days', 'plan_exercises'].map((t) => db.all(`SELECT * FROM ${t} ORDER BY id`));
    const before = saved();
    const { default: RoutinePage } = await import('@/app/routines/[id]');
    page = draw(createElement(RoutinePage));
    await page.until(() => page!.words().includes('Cardio'));
    await page.settle();
    expect(saved()).toEqual(before);
  });
});
