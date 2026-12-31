/** What is left of R-164 for the Gym feed (F153): the best set, the kg that gym mates see, the initials. */
import { describe, expect, it } from 'vitest';

import { bestSet, initialsOf, sharedKg } from '@/shop/mateProfile';

const set = (weightKg: number, reps: number, isWarmup = false) => ({ weightKg, reps, isWarmup });

describe('bestSet', () => {
  it('takes the heaviest working set, most reps on a tie, and skips warm-ups', () => {
    expect(bestSet([set(100, 3, true), set(60, 8), set(70, 5), set(70, 6)])).toEqual({ w: 70, r: 6 });
  });
  it('with no weight on any set: the most reps', () => {
    expect(bestSet([set(0, 10), set(0, 12)])).toEqual({ w: 0, r: 12 });
  });
  it('nothing to show for a plank or a run', () => {
    expect(bestSet([set(0, 0)])).toBeNull();
  });
});

describe('sharedKg', () => {
  it('R-1143: the counted kg, never below 0 and never above the total of the app', () => {
    const kg = (barKg: number, volumeKg: number) => sharedKg({ barKg }, { volumeKg });
    expect([kg(600, 600), kg(900, 600), kg(-5, 600), kg(600, 0)]).toEqual([600, 600, 0, 600]);
  });
  it('only pull-ups: 0 kg, so nobody can work out the body weight', () => {
    expect(sharedKg({ barKg: 0 }, { volumeKg: 1440 })).toBe(0);
  });
});

describe('initialsOf', () => {
  it('initials', () => {
    expect(initialsOf('Asha R.')).toBe('AR');
    expect(initialsOf('Asha')).toBe('A');
    expect(initialsOf('')).toBe('?');
  });
});
