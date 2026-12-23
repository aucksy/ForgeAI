/**
 * R-1136 (D1): "the gym said that this changed". A pop-up of a workout plan, a diet plan or measurements raises one
 * number; the page behind it reads the gym again until a good answer covered that number. A tap also keeps the gym it named.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { freshCovered, freshNumber, freshWanted, gymSaidChanged, planTapGym, resetGymFreshForTests, useGymFresh } from '@/shop/gymFresh';
import { gymIdFromTap } from '@/shop/pushPlan';

const plan = (over: Record<string, unknown> = {}) => ({ kind: 'gym-message', route: '/workout', push: 'workout_plan', gymId: 'g1', ...over });

beforeEach(() => resetGymFreshForTests());

describe('gymFresh: a tap and an arrival', () => {
  it('nothing said: no number, nothing wanted, no tap', () => {
    expect([freshNumber('workout_plan'), freshWanted('workout_plan'), planTapGym()]).toEqual([0, false, null]);
  });
  it('a tap raises the number and keeps the gym that it named', () => {
    gymSaidChanged(plan(), true);
    expect(freshNumber('workout_plan')).toBe(1);
    expect(useGymFresh.getState().workout_plan).toBe(1);
    expect(freshWanted('workout_plan')).toBe(true);
    expect(planTapGym()).toBe('g1');
  });
  it("a tap with no gymId keeps ''", () => {
    gymSaidChanged({ route: '/workout', push: 'workout_plan' }, true);
    expect(planTapGym()).toBe('');
  });
  it('an arrival raises the number and is no tap', () => {
    gymSaidChanged(plan(), false);
    expect(freshNumber('workout_plan')).toBe(1);
    expect(planTapGym()).toBeNull();
  });
  it('an arrival after a tap leaves the tap waiting', () => {
    gymSaidChanged(plan(), true);
    gymSaidChanged(plan({ gymId: 'g2' }), false);
    expect([freshNumber('workout_plan'), planTapGym()]).toEqual([2, 'g1']);
  });
  it('a diet plan and measurements have their own number and no plan tap', () => {
    gymSaidChanged({ push: 'diet_plan', gymId: 'g1' }, true);
    gymSaidChanged({ push: 'measurement', gymId: 'g1' }, true);
    expect([freshNumber('diet_plan'), freshNumber('measurement'), freshNumber('workout_plan')]).toEqual([1, 1, 0]);
    expect(planTapGym()).toBeNull();
  });
  it('"Time to train" (no push), another kind, and no data change nothing', () => {
    for (const d of [{ route: '/workout' }, { push: 'gym_reply', gymId: 'g1' }, { push: 'message', gymId: 'g1' }, undefined, null, 'x']) gymSaidChanged(d, true);
    expect(useGymFresh.getState()).toEqual({ workout_plan: 0, diet_plan: 0, measurement: 0 });
    expect(planTapGym()).toBeNull();
  });
  it('the data and the gymId inside a body text are read', () => {
    gymSaidChanged({ data: { body: JSON.stringify(plan({ gymId: 'g9' })) } }, true);
    expect([freshNumber('workout_plan'), planTapGym()]).toEqual([1, 'g9']);
  });
});

describe('gymFresh: covered by an answer', () => {
  it('the newest number: nothing wanted, the tap is done', () => {
    gymSaidChanged(plan(), true);
    freshCovered('workout_plan', 1);
    expect([freshWanted('workout_plan'), planTapGym()]).toEqual([false, null]);
  });
  it('an older number: it stays wanted, and the tap stays too', () => {
    gymSaidChanged(plan(), false);
    gymSaidChanged(plan(), true);
    freshCovered('workout_plan', 1);
    expect([freshWanted('workout_plan'), planTapGym()]).toEqual([true, 'g1']);
  });
  it('a late older answer never opens a covered number again', () => {
    gymSaidChanged(plan(), false);
    gymSaidChanged(plan(), false);
    freshCovered('workout_plan', 2);
    freshCovered('workout_plan', 1);
    expect(freshWanted('workout_plan')).toBe(false);
  });
  it('one kind covered leaves the others', () => {
    gymSaidChanged(plan(), true);
    gymSaidChanged({ push: 'diet_plan' }, true);
    freshCovered('diet_plan', 1);
    expect([freshWanted('diet_plan'), freshWanted('workout_plan'), planTapGym()]).toEqual([false, true, 'g1']);
  });
});

describe('gymIdFromTap', () => {
  it('is the gymId of the record that holds push', () => {
    expect(gymIdFromTap(plan())).toBe('g1');
    expect(gymIdFromTap({ gymId: 'outer', data: plan({ gymId: 'inner' }) })).toBe('inner');
    expect(gymIdFromTap({ push: 'workout_plan', gymId: 7 })).toBe('');
    expect(gymIdFromTap({ gymId: 'g1' })).toBe('');
    expect(gymIdFromTap(null)).toBe('');
  });
});
