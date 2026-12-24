/** F438 part A, task 7.5 (owner pick A): the remembered workout's line names its day. */
import { describe, expect, it } from 'vitest';

import { prefillLine } from '@/tracker/services/emptyWorkoutMemory';

const at = (y: number, m: number, d: number, h = 18) => new Date(y, m - 1, d, h).getTime();

describe('prefillLine', () => {
  it('after a body-part workout: Monday, seen on Wednesday', () => {
    expect(prefillLine(at(2026, 12, 14), at(2026, 12, 16, 7))).toBe('We added the exercises you did on Monday.');
  });
  it('the same day reads the weekday too', () => {
    expect(prefillLine(at(2026, 12, 16, 6), at(2026, 12, 16, 20))).toBe('We added the exercises you did on Wednesday.');
  });
  it('older than 6 days: the short date', () => {
    expect(prefillLine(at(2026, 11, 3), at(2026, 12, 16))).toBe('We added the exercises you did on 3 Nov.');
  });
  it('another year: the short date with the year', () => {
    expect(prefillLine(at(2025, 12, 30), at(2026, 1, 20))).toBe('We added the exercises you did on 30 Dec 2025.');
  });
  it('negative: never the old words with "last"', () => {
    expect(prefillLine(at(2026, 12, 14), at(2026, 12, 16))).not.toMatch(/last/i);
  });
});
