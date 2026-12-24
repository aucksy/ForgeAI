/** F438 part A, task 5.1: "Do your set, then tap this box." only in the very first workout. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { showsFirstSetHint } from '@/tracker/lib/firstSetHint';

describe('showsFirstSetHint', () => {
  it('first workout shows the hint', () => {
    expect(showsFirstSetHint({ finishedTotal: 0, correcting: false, anyTicked: false })).toBe(true);
  });
  it('the hint goes after a tick', () => {
    expect(showsFirstSetHint({ finishedTotal: 0, correcting: false, anyTicked: true })).toBe(false);
  });
  it('no hint later: one finished workout', () => {
    expect(showsFirstSetHint({ finishedTotal: 1, correcting: false, anyTicked: false })).toBe(false);
  });
  it('negative: an edit or a past log never shows it; nor before the count is read', () => {
    expect(showsFirstSetHint({ finishedTotal: 0, correcting: true, anyTicked: false })).toBe(false);
    expect(showsFirstSetHint({ finishedTotal: null, correcting: false, anyTicked: false })).toBe(false);
  });
  it('the words members read are in the card', () => {
    const src = readFileSync(resolve(__dirname, '../../src/tracker/components/ExerciseLogCard.tsx'), 'utf8');
    expect(src).toContain('Do your set, then tap this box.');
  });
});
