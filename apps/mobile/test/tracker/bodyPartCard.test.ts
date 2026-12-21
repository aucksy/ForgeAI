/** F438 part A, task 1.4 and 3.3: the body-part card's size and what Up next shows above it. */
import { describe, expect, it } from 'vitest';

import { startsFromRoutines, topCard } from '@/tracker/lib/bodyPartCard';
import { upNextCard, type UpNextCard } from '@/tracker/lib/upNext';

const card = (kind: UpNextCard['kind']): UpNextCard => ({
  kind,
  title: 'Up next: Push 1',
  line: '',
  goalLine: null,
  done: false,
  primary: { label: 'Start', action: 'start' } as UpNextCard['primary'],
  secondary: null,
  discard: null,
  label: 'Up next: Push 1',
});

describe('startsFromRoutines', () => {
  it('member moves to routines: 2 of the previous 3 from a routine', () => {
    expect(startsFromRoutines({ following: false, recentRoutineIds: ['r1', '', 'r2'] })).toBe(true);
  });
  it('one routine workout does not move the card: 1 of 3', () => {
    expect(startsFromRoutines({ following: false, recentRoutineIds: ['r1', null, ''] })).toBe(false);
  });
  it('member who follows a plan: true with no workouts at all', () => {
    expect(startsFromRoutines({ following: true, recentRoutineIds: [] })).toBe(true);
  });
  it('member with a trainer plan, not followed: the gym plan counts', () => {
    expect(startsFromRoutines({ following: false, recentRoutineIds: [], gymPlan: true })).toBe(true);
  });
  it('negative: an empty-string routine id does not count', () => {
    expect(startsFromRoutines({ following: false, recentRoutineIds: ['', '', 'r1'] })).toBe(false);
    expect(startsFromRoutines({ following: false, recentRoutineIds: ['  ', null, null] })).toBe(false);
  });
  it('second phone or restored backup: it reads only the rows given (the restored workouts)', () => {
    expect(startsFromRoutines({ following: false, recentRoutineIds: ['r1', 'r2'] })).toBe(true);
    expect(startsFromRoutines({ following: false, recentRoutineIds: [] })).toBe(false);
  });
  it('member goes back to body parts: 2 body-part workouts in a row bring the full card back', () => {
    expect(startsFromRoutines({ following: false, recentRoutineIds: ['', '', 'r1'] })).toBe(false);
  });
});

describe('topCard', () => {
  it('no routine suggestion above the full card: next, doneToday and emptyPlan hide', () => {
    for (const k of ['next', 'doneToday', 'emptyPlan'] as const) {
      const c = topCard(card(k), true);
      expect(c.kind).toBe('none');
      expect(c.primary).toBeNull();
    }
  });
  it('still works: open workout on top: continue and editing stay', () => {
    expect(topCard(card('continue'), true).kind).toBe('continue');
    expect(topCard(card('editing'), true).kind).toBe('editing');
  });
  it('member moves to routines: with the slim card Up next is unchanged', () => {
    const c = card('next');
    expect(topCard(c, false)).toBe(c);
  });
  it('a real open workout card passes through', () => {
    const open = upNextCard({ today: null, open: { name: null, countsLine: '' }, editing: false, weeklyGoal: null, doneThisWeek: null, hasWorkouts: true, demo: false });
    expect(topCard(open, true).kind).toBe(open.kind);
  });
});
