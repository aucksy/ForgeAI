/**
 * F438 (owner yes 19 Dec 2026, R-1103 #13: "yes to the short card"; board H53MTK8VaJbFKM5rvsyGa6): a member with 1 saved
 * routine or more who trains by body part saw the tall card and no routines without scrolling. Now they get the
 * short card. Fails on the old code: withRoutines did not exist and the Workout tab passed the full size through.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { withRoutines } from '@/tracker/lib/bodyPartCard';

const read = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8');

describe('F438: the short body-part card', () => {
  it('a member with saved routines gets the short card (his case)', () => {
    expect(withRoutines('full', 1)).toBe('short');
    expect(withRoutines('full', 2)).toBe('short');
  });

  it('still works: a new member keeps the full card', () => {
    expect(withRoutines('full', 0)).toBe('full');
  });

  it('still works: a routine starter keeps the slim row; nothing yet stays nothing', () => {
    expect(withRoutines('slim', 3)).toBe('slim');
    expect(withRoutines(null, 3)).toBeNull();
  });

  it('negative: routines still loading draw nothing (no tall-card flash); a failed read shows the full card', () => {
    expect(withRoutines('full', null)).toBeNull();
    expect(withRoutines('full', null, true)).toBe('full');
  });

  it('the Workout tab draws the size from withRoutines, and the card has the short look', () => {
    const tab = read('tracker/components/WorkoutRoutines.tsx');
    expect(tab).toContain('withRoutines(cardSize, folders ? countRoutines(folders) : null, folders == null && loadFailed)');
    expect(tab).toContain('<BodyPartCard size={bodySize}');
    const card = read('tracker/components/BodyPartCard.tsx');
    expect(card).toContain("const SHORT_HEADING = 'Train by body part';");
    expect(card).toContain("const SHORT_HINT = 'Tick one or more body parts, then tap Next.';");
    expect(card).toContain('testID="body-part-short"');
  });
});
