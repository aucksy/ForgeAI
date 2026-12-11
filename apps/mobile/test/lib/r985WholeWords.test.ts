/**
 * R-985: the pure rules behind WholeWordsText. A word split between two letters is found on the lines Android and
 * iPhone report; a normal wrap at a space never is; the text never shrinks below the normal-text size.
 */
import { describe, expect, it } from 'vitest';

import { drawnGrowth, nextWholeWordsFactor, plainTextOf, splitsAWord, wholeWordsFloor } from '@/lib/wholeWords';

const L = (...t: string[]) => t.map((text) => ({ text }));

describe('splitsAWord', () => {
  it('finds the two bugs the owner saw', () => {
    expect(splitsAWord(L('Exerci', 'ses'), 'Exercises')).toBe(true);
    expect(splitsAWord(L('Summar', 'y'), 'Summary')).toBe(true);
  });

  it('a normal wrap at a space is not a split, with the space kept (Android) or trimmed (iPhone)', () => {
    expect(splitsAWord(L('Barbell Bench ', 'Press'), 'Barbell Bench Press')).toBe(false);
    expect(splitsAWord(L('Barbell Bench', 'Press'), 'Barbell Bench Press')).toBe(false);
  });

  it('a split inside one word of a longer title is found', () => {
    expect(splitsAWord(L('Gym ', 'membershi', 'p check'), 'Gym membership check')).toBe(true);
  });

  it('a break after a hyphen, slash or dot is allowed', () => {
    expect(splitsAWord(L('Pull-', 'up'), 'Pull-up')).toBe(false);
    expect(splitsAWord(L('Push/', 'Pull'), 'Push/Pull')).toBe(false);
  });

  it('one line, an empty line or a newline in the words is never a split', () => {
    expect(splitsAWord(L('Exercises'), 'Exercises')).toBe(false);
    expect(splitsAWord([], 'Exercises')).toBe(false);
    expect(splitsAWord(L('Line one\n', 'Line two'), 'Line one\nLine two')).toBe(false);
  });

  it('works for words in other scripts (Hindi)', () => {
    expect(splitsAWord(L('व्याया', 'म'), 'व्यायाम')).toBe(true);
  });

  // Owner text 1.3, Android run 48817102159: the tabs shrank although "Summary" was drawn whole. Android reported
  // "Summar / y" for a label sized to its own words; the two pieces together fit the box, so it is not a split.
  it('a reported split whose pieces together fit the box is ignored (Android rounding)', () => {
    const W = (...p: [string, number][]) => p.map(([text, width]) => ({ text, width }));
    expect(splitsAWord(W(['Summar', 74.6], ['y', 10.2]), 'Summary', 84.5)).toBe(false);
    expect(splitsAWord(W(['Summar', 74.6], ['y', 10.2]), 'Summary', 83.5)).toBe(false); // within 1.5 dp rounding
    // A real split: the word needs more room than the box ("Exercise / s" beside the buttons).
    expect(splitsAWord(W(['Exercise', 128], ['s', 16]), 'Exercises', 132)).toBe(true);
    // No box or no widths yet: a reported split counts.
    expect(splitsAWord(W(['Summar', 74.6], ['y', 10.2]), 'Summary')).toBe(true);
    expect(splitsAWord(L('Summar', 'y'), 'Summary', 84.5)).toBe(true);
  });
});

describe('shrink steps', () => {
  it('never smaller than the normal-text size: floor = 1 / growth, and 1 at normal text', () => {
    expect(wholeWordsFloor(1)).toBe(1);
    expect(wholeWordsFloor(0.9)).toBe(1);
    expect(wholeWordsFloor(1.3)).toBeCloseTo(1 / 1.3);
  });

  it('steps 10 % at a time down to the floor, then stops', () => {
    expect(nextWholeWordsFactor(1, 1.6)).toBeCloseTo(0.9);
    expect(nextWholeWordsFactor(0.9, 1.6)).toBeCloseTo(0.81);
    const floor = 1 / 1.3;
    expect(nextWholeWordsFactor(0.8, 1.3)).toBeCloseTo(floor);
    expect(nextWholeWordsFactor(floor, 1.3)).toBeNull();
  });

  it('at normal text it never shrinks (a normal-size screen looks exactly the same)', () => {
    expect(nextWholeWordsFactor(1, 1)).toBeNull();
    expect(nextWholeWordsFactor(1, drawnGrowth(1, 1.3))).toBeNull();
  });

  it('growth is the phone text size held to the cap', () => {
    expect(drawnGrowth(2, 1.3)).toBe(1.3);
    expect(drawnGrowth(1.15, 1.6)).toBe(1.15);
    expect(drawnGrowth(2, undefined)).toBe(2);
    expect(drawnGrowth(0, 1.3)).toBe(1);
  });
});

describe('plainTextOf', () => {
  it('joins strings and numbers, as React passes a mixed title', () => {
    expect(plainTextOf('Exercises')).toBe('Exercises');
    expect(plainTextOf([3, ' routine', 's', ' in ', 'Push'])).toBe('3 routines in Push');
    expect(plainTextOf([null, false, 'Hi'])).toBe('Hi');
  });

  it('an element inside (an icon, a styled piece) is not plain: null', () => {
    expect(plainTextOf(['Hi ', { type: 'Text', props: {} }])).toBeNull();
  });
});
