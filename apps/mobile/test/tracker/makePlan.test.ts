/**
 * F649 (R-1406) "Make my plan": who sees the plan card, which questions come, and the words of the answers. One case
 * per scenario of the spec's requirements 2 and 3 (openspec/specs/make-my-plan), then the negatives. Fails on the code
 * before R-1406: the file did not exist.
 */
import { describe, expect, it } from 'vitest';

import { startsFromRoutines, withRoutines } from '@/tracker/lib/bodyPartCard';
import {
  dayRows,
  GOAL_ROWS,
  goalWasPickedForMember,
  LEVEL_ROWS,
  ANSWER_GUARD_MS,
  PLACE_ROWS,
  PLAN_CARD_UNTIL,
  PLAN_GUARD_MS,
  planCard,
  planCardLine,
  planLanding,
  planLineOf,
  planQuestions,
  questionCount,
  splitForPlace,
  tooSoon,
  type PlanCardInput,
} from '@/tracker/lib/makePlan';

/** A new member: no routine, nothing finished, every read answered. */
const NEW: PlanCardInput = { size: 'full', routines: 0, active: false, finished: 0, startKnown: true, landing: false };
const card = (over: Partial<PlanCardInput> = {}): ReturnType<typeof planCard> => planCard({ ...NEW, ...over });

describe('the plan card shows only to a member with nothing to start from', () => {
  it('a new member sees the card', () => {
    expect(card()).toBe('show');
    expect(planCardLine('muscle', false)).toBe('Goal: Build muscle. 2 quick questions.');
  });

  it('a member with a routine sees no card', () => {
    expect(card({ size: 'short', routines: 1 })).toBe('no');
    expect(card({ routines: 1 })).toBe('no');
    expect(card({ size: withRoutines('full', 3), routines: 3 })).toBe('no');
  });

  it('a member with a plan or a gym plan sees no card (the slim row)', () => {
    expect(card({ size: 'slim', routines: 3 })).toBe('no');
    // still works: a gym plan arrives. The gym's routines make the member a routine starter, so the size is slim.
    expect(startsFromRoutines({ following: false, recentRoutineIds: [], gymPlan: true })).toBe(true);
    expect(card({ size: 'slim', routines: 0 })).toBe('no');
  });

  it('the card goes after 3 finished workouts', () => {
    expect(PLAN_CARD_UNTIL).toBe(3);
    expect(card({ finished: 2 })).toBe('show');
    expect(card({ finished: 3 })).toBe('no');
    expect(card({ finished: 500 })).toBe('no');
  });

  it('an open workout hides the card, also while other reads still run', () => {
    expect(card({ active: true })).toBe('no');
    expect(card({ active: true, landing: true, finished: 'unknown', startKnown: false })).toBe('no');
  });

  it('after a save the tab waits until it has read the plan; only a read that failed after the save ends the wait', () => {
    const saved = { savedId: 'f1', savedAt: 5_000, landed: false, failedAt: 0 };
    expect(planLanding(saved)).toBe(true);
    expect(planLanding({ ...saved, landed: true })).toBe(false);
    expect(planLanding({ ...saved, savedId: null })).toBe(false);
    // A read that gave up before the save says nothing about the new plan (the old card came up for a moment).
    expect(planLanding({ ...saved, failedAt: 4_000 })).toBe(true);
    // A read that gave up after it: never an empty page.
    expect(planLanding({ ...saved, failedAt: 6_000 })).toBe(false);
  });

  it('a double tap on the last answer does nothing on the finished plan that takes its place', () => {
    expect(PLAN_GUARD_MS).toBeGreaterThan(ANSWER_GUARD_MS);
    expect(tooSoon(1_000, 1_000 + PLAN_GUARD_MS - 1, PLAN_GUARD_MS)).toBe(true);
    expect(tooSoon(1_000, 1_000 + PLAN_GUARD_MS, PLAN_GUARD_MS)).toBe(false);
    // The phone's clock went back: the buttons still work.
    expect(tooSoon(9_000, 1_000, PLAN_GUARD_MS)).toBe(false);
  });

  it('no old card right after a plan is saved: both cards wait until the tab has read the plan', () => {
    expect(card({ landing: true })).toBe('wait');
    expect(card({ landing: true, finished: 1 })).toBe('wait');
    expect(card({ landing: true, finished: 'unknown' })).toBe('wait');
    expect(card({ landing: true, finished: 'failed' })).toBe('wait');
    expect(card({ landing: true, size: 'slim', routines: 3 })).toBe('wait');
    // A member with 3 or more finished workouts is never held back.
    expect(card({ landing: true, finished: 3 })).toBe('no');
  });

  it('the card comes back when the plan is deleted', () => {
    expect(card({ size: 'slim', routines: 3, finished: 1 })).toBe('no');
    expect(card({ size: 'full', routines: 0, finished: 1 })).toBe('show');
  });

  it('a failed read never leaves an empty page', () => {
    expect(card({ finished: 'failed' })).toBe('no');
    expect(card({ finished: 'failed', startKnown: false })).toBe('no');
    // The routines could not be read: the full card shows, no plan card.
    expect(card({ routines: null })).toBe('no');
  });

  it('waits for the reads, so the page does not jump', () => {
    expect(card({ finished: 'unknown' })).toBe('wait');
    expect(card({ startKnown: false })).toBe('wait');
    expect(card({ size: null, routines: null, finished: 'unknown', startKnown: false })).toBe('no');
  });
});

describe('only the questions that nobody asked', () => {
  const picked = { mark: 'due', goal: 'muscle', level: 'beginner' } as const;

  it('2 questions for a member who answered the first screens', () => {
    expect(goalWasPickedForMember({ ...picked, mark: null })).toBe(false);
    expect(planQuestions(false)).toEqual(['days', 'place']);
    expect([questionCount(0, false), questionCount(1, false)]).toEqual(['1 of 2', '2 of 2']);
  });

  it('4 questions for a member whose gym knew them', () => {
    expect(goalWasPickedForMember(picked)).toBe(true);
    expect(goalWasPickedForMember({ ...picked, mark: 'done' })).toBe(true);
    expect(planCardLine('muscle', true)).toBe('4 quick questions.');
    expect(planQuestions(true)).toEqual(['goal', 'level', 'days', 'place']);
    expect([0, 1, 2, 3].map((i) => questionCount(i, true))).toEqual(['1 of 4', '2 of 4', '3 of 4', '4 of 4']);
  });

  it('the member changed the goal or the experience in Profile: 2 questions, and the card names the goal', () => {
    expect(goalWasPickedForMember({ ...picked, goal: 'fat_loss' })).toBe(false);
    expect(goalWasPickedForMember({ ...picked, mark: 'done', level: 'advanced' })).toBe(false);
    expect(planCardLine('fat_loss', false)).toBe('Goal: Lose fat. 2 quick questions.');
    expect(planCardLine('general', false)).toBe('Goal: General fitness. 2 quick questions.');
  });

  it('asked once: the mark "asked" never asks again', () => {
    expect(goalWasPickedForMember({ ...picked, mark: 'asked' })).toBe(false);
  });

  it('a Profile that cannot be read: 4 questions, no goal on the card', () => {
    expect(planCardLine(null, true)).toBe('4 quick questions.');
    expect(planCardLine(null, false)).toBe('4 quick questions.');
  });

  it('Basic sees the days that fit', () => {
    expect(dayRows(null)).toEqual([2, 3, 4, 5, 6]);
    expect(dayRows(4)).toEqual([2, 3, 4]);
    expect(dayRows(3)).toEqual([2, 3]);
    // Never an empty question; the check at the save still has the last say.
    expect(dayRows(0)).toEqual([2]);
    expect(dayRows(9)).toEqual([2, 3, 4, 5, 6]);
  });

  it('the words of the answers, in their order', () => {
    expect(GOAL_ROWS.map((r) => [r.id, r.label])).toEqual([['muscle', 'Build muscle'], ['fat_loss', 'Lose fat'], ['strength', 'Get stronger'], ['general', 'General fitness']]);
    expect(LEVEL_ROWS.map((r) => [r.id, r.label])).toEqual([['beginner', 'New to lifting'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']]);
    expect(PLACE_ROWS.map((r) => [r.id, r.label])).toEqual([['gym', 'Gym'], ['dumbbells', 'Home, with dumbbells'], ['none', 'Home, no equipment']]);
  });
});

describe('the plan that the answers give', () => {
  it('the line under "Your plan is ready"', () => {
    expect(planLineOf('muscle', 3, 'gym')).toBe('Build muscle · 3 days a week · Gym');
    expect(planLineOf('general', 6, 'none')).toBe('General fitness · 6 days a week · Home, no equipment');
  });

  it('no equipment and 5 or 6 days: full body; every other answer keeps the best split', () => {
    expect([2, 3, 4, 5, 6].map((d) => splitForPlace('none', d))).toEqual(['auto', 'auto', 'auto', 'full', 'full']);
    for (const p of ['gym', 'dumbbells'] as const) for (const d of [2, 3, 4, 5, 6]) expect(splitForPlace(p, d)).toBe('auto');
  });
});
