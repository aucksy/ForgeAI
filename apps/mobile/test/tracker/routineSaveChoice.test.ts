/**
 * F438 part B, tasks 1.1 and 1.2 (design D1, D2): who gets "Save as routine and finish" at Finish, and the
 * routine's name from the body parts, with the real library.
 */
import { describe, expect, it } from 'vitest';

import { CATALOG } from '@/tracker/catalog/exerciseCatalog';
import { routineNameFor, routineSaveChoice, type RoutineSaveChoiceInput } from '@/tracker/lib/routineSaveChoice';

const ex = (n: string) => {
  const e = CATALOG.find((c) => c.name === n);
  if (!e) throw new Error(`no ${n} in the library`);
  return { muscles: { primary: [...e.primary] } };
};

const CHEST_ARMS = ['bench', 'incline', 'pushdown'];
const input = (over: Partial<RoutineSaveChoiceInput> = {}): RoutineSaveChoiceInput => ({
  routineId: null,
  routineExists: false,
  planDayId: null,
  editing: false,
  doneExerciseIds: CHEST_ARMS,
  ownRoutineExerciseSets: [],
  ownCount: 0,
  ...over,
});

describe('routineSaveChoice (task 1.1)', () => {
  it("a new member's first workout: 0 routines, Chest and Arms gives the choice", () => {
    expect(routineSaveChoice(input())).toBe(true);
  });
  it('same exercises as a routine: the same ids in another order give no choice', () => {
    expect(routineSaveChoice(input({ ownCount: 1, ownRoutineExerciseSets: [['pushdown', 'bench', 'incline']] }))).toBe(false);
    // A routine with other exercises does not block it.
    expect(routineSaveChoice(input({ ownCount: 1, ownRoutineExerciseSets: [['bench', 'incline']] }))).toBe(true);
  });
  it('Basic member at the routine limit, Plus member with 4 routines: 4 own routines give no choice', () => {
    expect(routineSaveChoice(input({ ownCount: 4 }))).toBe(false);
    expect(routineSaveChoice(input({ ownCount: 5 }))).toBe(false);
    expect(routineSaveChoice(input({ ownCount: 3 }))).toBe(true);
  });
  it('gym plan routines do not count: ownCount 0 (gym routines left out of the sets and the count) gives the choice', () => {
    expect(routineSaveChoice(input({ ownCount: 0, ownRoutineExerciseSets: [] }))).toBe(true);
  });
  it("an empty routine id, and a repeat of a deleted routine, give the choice", () => {
    expect(routineSaveChoice(input({ routineId: '' }))).toBe(true);
    expect(routineSaveChoice(input({ routineId: 'gone', routineExists: false }))).toBe(true);
  });
  it('negative: still works: finish a routine workout, a plan day, or an edit: no choice', () => {
    expect(routineSaveChoice(input({ routineId: 'r1', routineExists: true }))).toBe(false);
    expect(routineSaveChoice(input({ planDayId: 'day1' }))).toBe(false);
    expect(routineSaveChoice(input({ editing: true }))).toBe(false);
  });
  it('negative: no ticked exercise gives no choice', () => {
    expect(routineSaveChoice(input({ doneExerciseIds: [] }))).toBe(false);
  });
});

describe('routineNameFor (task 1.2)', () => {
  it('two body parts: Bench, Incline Dumbbell Press and Triceps Pushdown give "Chest & Arms"', () => {
    const list = [ex('Barbell Bench Press'), ex('Incline Dumbbell Press'), ex('Triceps Pushdown')];
    expect(routineNameFor(list, [], 'Evening workout')).toBe('Chest & Arms');
  });
  it('four body parts: Chest, Back, Legs and Core give "Full body"', () => {
    const list = [ex('Barbell Bench Press'), ex('Lat Pulldown'), ex('Barbell Squat'), ex('Crunch')];
    expect(routineNameFor(list, [], 'Evening workout')).toBe('Full body');
  });
  it('three body parts, in body order: "Chest, Arms & Core"', () => {
    const list = [ex('Crunch'), ex('Triceps Pushdown'), ex('Barbell Bench Press')];
    expect(routineNameFor(list, [], 'Evening workout')).toBe('Chest, Arms & Core');
  });
  it('name already used: " 2", then " 3" (case-blind)', () => {
    const list = [ex('Barbell Bench Press'), ex('Triceps Pushdown')];
    expect(routineNameFor(list, ['chest & arms'], 'Evening workout')).toBe('Chest & Arms 2');
    expect(routineNameFor(list, ['Chest & Arms', 'Chest & Arms 2'], 'Evening workout')).toBe('Chest & Arms 3');
  });
  it('cardio only gives the time-of-day name', () => {
    expect(routineNameFor([ex('Treadmill Run')], [], 'Evening workout')).toBe('Evening workout');
  });
  it('a repeated workout keeps its name', () => {
    expect(routineNameFor([ex('Barbell Bench Press')], [], 'Evening workout', 'Morning pump')).toBe('Morning pump');
    // A blank own name does not count.
    expect(routineNameFor([ex('Barbell Bench Press')], [], 'Evening workout', '  ')).toBe('Chest');
  });
});
