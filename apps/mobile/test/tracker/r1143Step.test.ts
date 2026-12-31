/**
 * R-1143: the member's step for machines and cables ("Machine and cable steps") counts at the keyboard bar, in its
 * words, in the warm-up sets and on the watch. "Automatic" and free weights work as before.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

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
vi.mock('@/db', () => ({
  getDb: () => ({
    runAsync: async () => undefined,
    getFirstAsync: async () => null,
    getAllAsync: async () => [],
    withTransactionAsync: async (fn: () => Promise<void>) => fn(),
  }),
  getMeta: async () => null,
  setMeta: async () => undefined,
}));

const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
const { entryBarModel } = await import('@/tracker/services/setEntry');
const { watchEntry } = await import('@/tracker/services/liveCard');
const { memberStepKg } = await import('@/tracker/lib/memberStep');
const { setDisplayUnits } = await import('@/lib/units');
type DraftExercise = import('@/tracker/store/activeWorkoutStore').DraftExercise;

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
const source = (file: string): string => readFileSync(path.resolve(__dirname, '../../src/tracker', file), 'utf8');

describe('the step of an exercise', () => {
  it("machines and cables take the member's step; Automatic and free weights keep their own", () => {
    expect(memberStepKg({ equipment: 'machine', logType: 'weight_reps', incrementKg: 2.5 }, 'kg5')).toBe(5);
    expect(memberStepKg({ equipment: 'cable', incrementKg: 2.5 }, 'kg5')).toBe(5);
    expect(memberStepKg({ equipment: 'cable', incrementKg: 5 }, 'kg2_5')).toBe(2.5);
    expect(memberStepKg({ equipment: 'cable', incrementKg: 2.5 }, 'learn')).toBe(2.5);
    expect(memberStepKg({ equipment: 'machine' }, 'learn')).toBe(2.5);
    expect(memberStepKg({ equipment: 'barbell', incrementKg: 1.25 }, 'kg5')).toBe(1.25);
    expect(memberStepKg({ equipment: 'dumbbell', incrementKg: 2 }, 'kg5')).toBe(2);
    expect(memberStepKg({ equipment: 'machine', logType: 'assisted', incrementKg: 2.5 }, 'kg5')).toBe(2.5);
  });
});

describe('the keyboard bar', () => {
  it('the buttons say the step that they add', () => {
    expect(entryBarModel(card(), 'r', 'weight', null, 'metric', 'kg5')?.steps).toMatchObject({ plus: '+ 5', minus: '− 5', amount: '5 kilograms' });
    expect(entryBarModel(card(), 'r', 'weight', null, 'imperial', 'kg5')?.steps).toMatchObject({ plus: '+ 10', minus: '− 10', amount: '10 pounds' });
  });

  it('Automatic, a barbell and the old call say the text as before', () => {
    const was = { plus: '+ 2.5', minus: '− 2.5', amount: '2.5 kilograms' };
    expect(entryBarModel(card(), 'r', 'weight', null, 'metric')?.steps).toMatchObject(was);
    expect(entryBarModel(card(), 'r', 'weight', null, 'metric', 'learn')?.steps).toMatchObject(was);
    expect(entryBarModel(card({ equipment: 'barbell' }), 'r', 'weight', null, 'metric', 'kg5')?.steps).toMatchObject(was);
    expect(entryBarModel(card(), 'r', 'reps', null, 'metric', 'kg5')?.steps).toMatchObject({ plus: '+ 1' });
  });

  it('EntryBar hands the setting on', () => {
    expect(source('components/EntryBar.tsx')).toContain('entryBarModel(ex, focus.setKey, focus.field, fill, units, machineStep, gymPlatesFor(plates, units))');
  });
});

describe('plus and minus in the workout', () => {
  const start = (e: DraftExercise): void => {
    setDisplayUnits('metric');
    useActiveWorkout.setState({ active: true, hydrated: true, committing: false, editingSessionId: null, pastLog: false, startedAt: Date.now(), lastCopy: null, exercises: [e] });
  };
  const kg = (): number | null => useActiveWorkout.getState().exercises[0]!.sets[0]!.weightKg;
  beforeEach(() => useTrackerPrefs.getState().setMachineStep('learn'));

  it('5 kg steps: plus at 50 kg on a machine gives 55, minus gives 50 again', () => {
    useTrackerPrefs.getState().setMachineStep('kg5');
    start(card({ equipment: 'machine' }));
    expect(useActiveWorkout.getState().stepSetValue('c', 'r', 'weight', 1, null)).toBe(true);
    expect(kg()).toBe(55);
    useActiveWorkout.getState().stepSetValue('c', 'r', 'weight', -1, null);
    expect(kg()).toBe(50);
  });

  it('Automatic: 52.5; a barbell with 5 kg chosen: 52.5', () => {
    start(card({ equipment: 'machine' }));
    useActiveWorkout.getState().stepSetValue('c', 'r', 'weight', 1, null);
    expect(kg()).toBe(52.5);
    useTrackerPrefs.getState().setMachineStep('kg5');
    start(card({ equipment: 'barbell' }));
    useActiveWorkout.getState().stepSetValue('c', 'r', 'weight', 1, null);
    expect(kg()).toBe(52.5);
  });

  it('the warm-up sets use the same step', () => {
    expect(source('components/ExerciseLogCard.tsx')).toContain('memberStepKg(exercise, useTrackerPrefs.getState().machineStep, gymPlatesNow(units))');
  });
});

describe('the watch', () => {
  it('one step of the dial is the step of the phone', () => {
    const cable = card();
    const s = cable.sets[0]!;
    expect(watchEntry(cable, s, null, 'metric', { machineStep: 'kg5' }).step).toBe(5);
    expect(watchEntry(cable, s, null, 'metric', { machineStep: 'learn' }).step).toBe(2.5);
    expect(watchEntry(cable, s, null, 'metric').step).toBe(2.5);
    const bar = card({ equipment: 'barbell', incrementKg: 1.25 });
    expect(watchEntry(bar, bar.sets[0]!, null, 'metric', { machineStep: 'kg5' }).step).toBe(1.25);
  });

  it('the phone sends the setting, and a change of it at once', () => {
    const src = source('services/workoutPresence.ts');
    expect(src).toMatch(/watchOpts = \{[^}]*machineStep/);
    expect(src).toContain('p.machineStep !== prev.machineStep');
  });
});
