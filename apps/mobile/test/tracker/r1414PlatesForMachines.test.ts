/**
 * R-1414 (owner, 29 Dec 2026): "Next workout is showing them 22.5 weight for a machine that has 5 kg plates. I go to
 * the settings, I disable 1.5 and 2.5, and I come back, discard the workout, start again. It's still showing 22.5."
 * The plates that are off count for machines and cables too: the next weight, the + and − buttons, the warm-up sets,
 * the watch, and the line on the page "Plates and bars" that says why. The page is drawn for real (test/helpers/draw.ts).
 * The reported case on the real test database: test/db/targetSettingsReal.test.ts.
 */
import { createElement } from 'react';
import 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { draw } from '../helpers/draw';

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('@react-native-async-storage/async-storage', async () => (await import('../helpers/draw')).nativePart());
vi.mock('@/lib/haptics', () => ({ tap: () => undefined, select: () => undefined, success: () => undefined, thud: () => undefined }));
vi.mock('@/components/ui', async () => {
  const { createElement: el } = await import('react');
  const kit = (await import('../helpers/draw')).kitPart();
  return { ...kit, SheetRow: (p: { label: string; onPress: () => void }) => el('Pressable', { onPress: p.onPress } as object, el('Text', null, p.label)) };
});
vi.mock('@/components/settings/SettingsPage', async () => {
  const { createElement: el } = await import('react');
  return { SettingsPage: (p: { children: unknown }) => el('View', null, p.children as never) };
});
vi.mock('@/components/settings/SettingRow', async () => {
  const { createElement: el } = await import('react');
  type P = { title: string; caption?: string; value?: boolean; onChange?: (on: boolean) => void };
  return {
    SettingRow: (p: P) => el('View', null, el('Text', null, p.title), p.caption ? el('Text', null, p.caption) : null),
    ToggleRow: (p: P) => el('Pressable', { testID: `plate-${p.title}`, onPress: () => p.onChange?.(!p.value) } as object, el('Text', null, `${p.title} ${p.value ? 'on' : 'off'}`)),
  };
});
vi.mock('@/tracker/components/PrefChoiceSheet', () => ({ PrefChoiceSheet: () => null }));
vi.mock('@/db', () => ({
  getDb: () => ({ runAsync: async () => undefined, getFirstAsync: async () => null, getAllAsync: async () => [], withTransactionAsync: async (fn: () => Promise<void>) => fn() }),
  getMeta: async () => null,
  setMeta: async () => undefined,
}));

const { default: PlatesPage } = await import('@/app/settings/plates');
const { setDisplayUnits } = await import('@/lib/units');
const { computeProgressionTarget } = await import('@/tracker/engine/progression');
const { buildLadder, jumpRungKg } = await import('@/tracker/engine/weightLadder');
const { memberStepKg } = await import('@/tracker/lib/memberStep');
const { watchEntry } = await import('@/tracker/services/liveCard');
const { EMPTY_SETUP, gymPlatesFor, plateMachineStepKg, togglePlate } = await import('@/tracker/services/plateMath');
const { entryBarModel } = await import('@/tracker/services/setEntry');
const { machineStepLine, MACHINE_STEP_FROM_PLATES } = await import('@/tracker/services/targetChoices');
const { computeWarmups } = await import('@/tracker/services/warmupMath');
const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
const { usePlateSetup } = await import('@/tracker/store/plateSetupStore');
const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
type PlateSetup = import('@/tracker/services/plateMath').PlateSetup;
type DraftExercise = import('@/tracker/store/activeWorkoutStore').DraftExercise;
type Exercise = import('@/types/models').Exercise;
type Units = import('@/lib/units').UnitSystem;

const without = (...plates: number[]): PlateSetup => plates.reduce((s, n) => togglePlate(s, n, false), EMPTY_SETUP);
const gym = (s: PlateSetup, u: Units = 'metric') => gymPlatesFor(s, u);
const NO_SMALL = without(1.25, 2.5);

const machine = (over: Partial<Exercise> = {}): Exercise => ({ id: 'x', name: 'Cable Chest Press', aliases: [], muscleGroup: 'chest', secondaryMuscles: [], equipment: 'cable', isCompound: true, incrementKg: 2.5, ...over });
/** The next weight after 3 sets of `kg` at the top of 8 to 12 reps. */
const next = (kg: number, s: PlateSetup, over: Partial<Exercise> = {}, more: { ladder?: number[]; machineStep?: 'learn' | 'kg2_5' | 'kg5' } = {}): number | null | undefined =>
  computeProgressionTarget({
    exercise: machine(over),
    target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 },
    history: [{ dateISO: '2026-12-27', sets: [1, 2, 3].map(() => ({ weightKg: kg, reps: 12, rpe: null, setType: 'normal' as const })) }],
    todayISO: '2026-12-29',
    gym: gym(s),
    ...more,
  }).targetWeightKg;

const card = (patch: Partial<DraftExercise> = {}): DraftExercise => ({
  key: 'c',
  exerciseId: 'row',
  name: 'Seated Cable Row',
  muscleGroup: 'back',
  equipment: 'cable',
  incrementKg: 2.5,
  previousSets: [],
  sets: [{ key: 'r', weightKg: 50, reps: 10, isWarmup: false, done: false }],
  ...patch,
});

beforeEach(() => {
  setDisplayUnits('metric');
  usePlateSetup.setState({ metric: EMPTY_SETUP, imperial: EMPTY_SETUP, loadError: false });
  useTrackerPrefs.getState().setMachineStep('learn');
});

describe('the next weight', () => {
  it('20 kg on a cable or a machine: 22.5 with every plate on, 25 with 1.25 and 2.5 off', () => {
    for (const equipment of ['cable', 'machine'] as const) {
      expect(next(20, EMPTY_SETUP, { equipment })).toBe(22.5);
      expect(next(20, NO_SMALL, { equipment })).toBe(25);
    }
  });

  it('a machine of the library with 5 kg steps: 17.5 logged once gave 22.5; now 20', () => {
    const press = { equipment: 'machine' as const, name: 'Machine Chest Press', incrementKg: 5 };
    expect(next(17.5, EMPTY_SETUP, press)).toBe(22.5);
    expect(next(17.5, NO_SMALL, press)).toBe(20);
    expect(next(22.5, NO_SMALL, press)).toBe(25);
  });

  it('every weight from 5 to 150 kg goes up to a weight that 5 kg plates make', () => {
    for (let kg = 5; kg <= 150; kg += 2.5) {
      const up = next(kg, NO_SMALL)!;
      expect(up).toBeGreaterThan(kg);
      expect(up % 5).toBe(0);
      expect(up - kg).toBeLessThanOrEqual(kg >= 100 ? 10 : 5);
    }
  });

  it('only the 1.25 kg plates are off, another bar, or no plate at all: machines stay as they were', () => {
    for (const s of [without(1.25), { ...EMPTY_SETUP, bar: 15 }, without(25), without(25, 20, 15, 10, 5, 2.5, 1.25)]) expect(next(20, s)).toBe(22.5);
  });

  it('the pick on "Machine and cable steps" wins', () => {
    expect(next(20, NO_SMALL, {}, { machineStep: 'kg2_5' })).toBe(22.5);
    expect(next(20, EMPTY_SETUP, {}, { machineStep: 'kg5' })).toBe(25);
  });

  it('odd weights with no steps of their own (18 once; 12 and 19; 18, 20.5, 23) go to a weight of 5 kg plates', () => {
    expect(next(18, EMPTY_SETUP)).toBe(20.5);
    expect(next(18, NO_SMALL)).toBe(20);
    expect(next(19, NO_SMALL, {}, { ladder: [12, 19] })).toBe(20);
    expect(next(23, NO_SMALL, {}, { ladder: [18, 20.5, 23] })).toBe(25);
  });

  it('an added 0.5 kg plate is for the bar: machines stay on 5 kg', () => {
    const s = { ...NO_SMALL, extra: [0.5] };
    expect(next(20, s)).toBe(25);
    expect(memberStepKg(machine(), 'learn', gym(s))).toBe(5);
  });

  it('a stack with steps of its own (12, 19, 26 kg) keeps them', () => {
    expect(next(26, NO_SMALL, {}, { ladder: [12, 19, 26] })).toBe(next(26, EMPTY_SETUP, {}, { ladder: [12, 19, 26] }));
  });

  it('a Smith machine is a bar with plates on both sides', () => {
    const smith = { equipment: 'machine' as const, name: 'Smith Machine Squat' };
    expect(next(40, EMPTY_SETUP, smith)).toBe(42.5);
    expect(next(40, without(1.25), smith)).toBe(45);
    expect(next(40, NO_SMALL, smith)).toBe(50);
    // The name that a Hevy file brings.
    expect(next(40, NO_SMALL, { equipment: 'machine', name: 'Squat (Smith Machine)' })).toBe(50);
  });

  it('dumbbells and a bar are not touched by this rule', () => {
    expect(next(20, NO_SMALL, { equipment: 'dumbbell', name: 'Dumbbell Curl' })).toBe(next(20, EMPTY_SETUP, { equipment: 'dumbbell', name: 'Dumbbell Curl' }));
    expect(next(60, NO_SMALL, { equipment: 'barbell', name: 'Barbell Row' })).toBe(70);
  });

  it('in pounds the ladder of a machine stays as it was (R-1145)', () => {
    const l = (plateStepKg: number | null) => jumpRungKg(45.359, 0.05, buildLadder([45.359], 'own', { units: 'imperial', catalogStepKg: 2.5, plateStepKg }));
    expect(l(5)).toBe(l(null));
  });
});

describe('the + and − buttons, the warm-up sets and the watch', () => {
  it('one step is 5 kg, never less than the exercise has of its own', () => {
    expect(memberStepKg(machine(), 'learn', gym(NO_SMALL))).toBe(5);
    expect(memberStepKg(machine({ incrementKg: 10 }), 'learn', gym(NO_SMALL))).toBe(10);
    expect(memberStepKg(machine(), 'kg2_5', gym(NO_SMALL))).toBe(2.5);
    expect(memberStepKg(machine(), 'learn', gym(EMPTY_SETUP))).toBe(2.5);
    expect(memberStepKg(machine({ equipment: 'dumbbell' }), 'learn', gym(NO_SMALL))).toBe(2.5);
    expect(plateMachineStepKg(null)).toBeNull();
    // A barbell: one plate on each side, as its next weight.
    const bar = machine({ equipment: 'barbell', name: 'Barbell Row' });
    expect(memberStepKg(bar, 'learn', gym(NO_SMALL))).toBe(10);
    expect(memberStepKg(bar, 'learn', gym(without(1.25)))).toBe(5);
    expect(memberStepKg(bar, 'learn', gym({ ...EMPTY_SETUP, bar: 15 }))).toBe(2.5);
    expect(memberStepKg(bar, 'learn')).toBe(2.5);
  });

  it('the keyboard says + 5, in pounds + 10; plus in the workout gives 55', () => {
    expect(entryBarModel(card(), 'r', 'weight', null, 'metric', 'learn', gym(NO_SMALL))?.steps).toMatchObject({ plus: '+ 5', minus: '− 5' });
    expect(entryBarModel(card(), 'r', 'weight', null, 'imperial', 'learn', gym(without(2.5, 5), 'imperial'))?.steps).toMatchObject({ plus: '+ 10' });
    usePlateSetup.getState().setSetup('metric', NO_SMALL);
    useActiveWorkout.setState({ active: true, hydrated: true, committing: false, editingSessionId: null, pastLog: false, startedAt: Date.now(), lastCopy: null, exercises: [card()] });
    expect(useActiveWorkout.getState().stepSetValue('c', 'r', 'weight', 1, null)).toBe(true);
    expect(useActiveWorkout.getState().exercises[0]!.sets[0]!.weightKg).toBe(55);
  });

  it('the warm-up sets for 55 kg stand on 5 kg steps, and the dial of the watch too', () => {
    const step = memberStepKg(machine(), 'learn', gym(NO_SMALL));
    expect(computeWarmups(55, step).every((w) => w.weightKg % 5 === 0)).toBe(true);
    const c = card();
    expect(watchEntry(c, c.sets[0]!, null, 'metric', { machineStep: 'learn', gym: gym(NO_SMALL) }).step).toBe(5);
    expect(watchEntry(c, c.sets[0]!, null, 'metric', { machineStep: 'learn' }).step).toBe(2.5);
  });
});

describe('the page "Plates and bars"', () => {
  const LEARNS = "The app learns each machine's steps from the weights you log.";

  it('both small plates off: the line of the machines says 5 kg and why; on again: as before', async () => {
    const page = draw(createElement(PlatesPage));
    expect(page.text()).toContain(LEARNS);
    expect(page.text()).toContain('for bars, machines and cables use only the ones that are on.');
    await page.tap('plate-1.25 kg');
    expect(page.text()).toContain(LEARNS);
    await page.tap('plate-2.5 kg');
    expect(page.text()).toContain(MACHINE_STEP_FROM_PLATES);
    expect(page.text()).not.toContain(LEARNS);
    await page.tap('plate-2.5 kg');
    expect(page.text()).toContain(LEARNS);
  });

  it('a pick on "Machine and cable steps": the line over the plates names bars only', () => {
    useTrackerPrefs.getState().setMachineStep('kg2_5');
    const page = draw(createElement(PlatesPage));
    expect(page.text()).toContain('your next weights for bars use only the ones that are on.');
    expect(page.text()).not.toContain('machines and cables use only');
  });

  it('a pick of the member keeps its own line; in pounds the line names 10 lb', () => {
    expect(machineStepLine('kg2_5', 'metric', 5)).toBe("Your gym's machines and cables go up 2.5 kg at a time.");
    expect(machineStepLine('learn', 'imperial', 5)).toContain('steps of 10 lb');
  });
});
