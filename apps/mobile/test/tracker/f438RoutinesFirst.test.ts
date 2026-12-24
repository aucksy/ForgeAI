/**
 * F438 lab (owner direction 19 Dec 2026, R-1103 #13): "as soon as they have 2 routines, we can put routines on top,
 * and then the body part selector" collapsed. Preview proof (run 50461420375): with 1 routine the short card still
 * pushed the routine below the fold. Fails on the old code: routinesFirst did not exist and the tab always drew the
 * body-part card above "Routines".
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { ROUTINES_FIRST_CAP, routinesFirst } from '@/tracker/lib/bodyPartCard';

const read = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8');

describe('F438 lab: routines first with 2 saved routines or more', () => {
  it('his case: 2 routines or more and the short card -> routines first', () => {
    expect(routinesFirst('short', 2, false)).toBe(true);
    expect(routinesFirst('short', 5, false)).toBe(true);
  });

  it('still works: 1 routine keeps the short card on top; a new member and a routine starter keep theirs', () => {
    expect(routinesFirst('short', 1, false)).toBe(false);
    expect(routinesFirst('full', 0, false)).toBe(false);
    expect(routinesFirst('slim', 4, false)).toBe(false);
    expect(routinesFirst(null, 4, false)).toBe(false);
  });

  it('negative: an open workout never moves the routines', () => {
    expect(routinesFirst('short', 4, true)).toBe(false);
  });

  it('the tab shows at most 3 short rows, "See all", and the closed body-part row under them', () => {
    expect(ROUTINES_FIRST_CAP).toBe(3);
    const tab = read('tracker/components/WorkoutRoutines.tsx');
    expect(tab).toContain('routinesLayout(bodySize, allRoutines.length, active)');
    expect(tab).toContain('testID="workout-compact-open"');
    expect(tab).toContain('testID="workout-compact-start"');
    expect(tab).toContain('testID="workout-compact-see-all"');
    expect(tab).toContain('`See all ${allRoutines.length}`');
    expect(tab).toContain('<BodyPartCard size="closed"');
    const card = read('tracker/components/BodyPartCard.tsx');
    expect(card).toContain('testID="body-part-closed"');
  });
});
