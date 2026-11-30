/**
 * R-732 (F286, owner's gym note 28 Nov 2026, Bodyweight squat): "The box above the sets no longer gives
 * next-weight or next-rep advice: the set rows already show those numbers. It shows only when there is
 * something new to say (for example "try a harder version"), each line once."
 *
 * Family (G0): with no live total box, the Target box's top line was the plan written out ('+20 kg · aim for 8',
 * 'Bodyweight × 8–12', 'Hold 45 s', 'First time · start at 20 kg × 10') while the set rows hint the same numbers.
 * The live total box (Previous total · Today's target, the bar) is a total, not set advice, and stays.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import * as kg from '../../src/tracker/lib/kgTarget';

const SRC = join(__dirname, '../../src');
const read = (f: string): string => readFileSync(join(SRC, f), 'utf8');

type NewsIn = {
  action: string;
  free?: boolean;
  easy?: boolean;
  countingChanged?: boolean;
  logType?: string | null;
  version?: { kind: 'harder' | 'easier' } | null;
};
type News = (t: NewsIn, line: string, planStart: boolean) => string | null;
type Head = (news: string | null, notes: readonly string[]) => { head: string | null; notes: string[] };
const pick = <T>(name: string): T => (kg as unknown as Record<string, T>)[name];
const boxNews: News = (...a) => pick<News>('boxNews')(...a);
const boxHead: Head = (...a) => pick<Head>('boxHead')(...a);

describe('R-732 the box top line is only what the rows cannot show (F286)', () => {
  it.fails('a plain plan is no news: weight, reps, a hold, added weight, a range', () => {
    expect(boxNews({ action: 'progress' }, '40 kg each · aim for 8', false)).toBeNull();
    expect(boxNews({ action: 'progress', logType: 'weighted' }, '+20 kg · aim for 8', false)).toBeNull();
    expect(boxNews({ action: 'progress', logType: 'time' }, 'Hold 45 s', false)).toBeNull();
    expect(boxNews({ action: 'hold' }, '42.5 kg × 8–12', false)).toBeNull();
    expect(boxNews({ action: 'progress', logType: 'reps' }, 'Bodyweight × 8–12', false)).toBeNull();
  });

  it.fails("a routine's starting weight is no news (the rows hint it)", () => {
    expect(boxNews({ action: 'start' }, 'First time · start at 20 kg × 10', true)).toBeNull();
  });

  it.fails('a first time with no starting weight keeps its words', () => {
    expect(boxNews({ action: 'start' }, 'First time · find a weight for 8–12 reps', false)).toBe('First time · find a weight for 8–12 reps');
    expect(boxNews({ action: 'start', logType: 'time' }, 'First time · find a time you can hold', false)).toBe('First time · find a time you can hold');
  });

  it.fails('an easy week and another version are news, said short', () => {
    expect(boxNews({ action: 'progress', easy: true }, 'Easy week · 40 kg · 2 sets', false)).toBe('Easy week');
    expect(boxNews({ action: 'progress', version: { kind: 'harder' } }, 'Bodyweight · try a harder version', false)).toBe('Try a harder version');
    expect(boxNews({ action: 'progress', version: { kind: 'easier' } }, '40 kg · try an easier version', false)).toBe('Try an easier version');
    expect(boxNews({ action: 'progress', logType: 'time', version: { kind: 'harder' } }, 'Hold 60 s · try a harder version', false)).toBe('Try a harder version');
    expect(boxNews({ action: 'progress', logType: 'assisted', version: { kind: 'harder' } }, 'Try it without help', false)).toBe('Try it without help');
  });

  it.fails('a free target and another Counting have no top line of their own', () => {
    expect(boxNews({ action: 'progress', free: true }, 'Time', false)).toBeNull();
    expect(boxNews({ action: 'progress', countingChanged: true }, '40 kg × 8', false)).toBeNull();
  });
});

describe('R-732 each line once', () => {
  it.fails('news a reason note already says is dropped; the note leads', () => {
    expect(boxHead('Easy week', ['Easy week: half the sets, the same weights.'])).toEqual({
      head: 'Easy week: half the sets, the same weights.',
      notes: [],
    });
    expect(boxHead('Try a harder version', ['20 reps three times in a row: try a harder version.'])).toEqual({
      head: '20 reps three times in a row: try a harder version.',
      notes: [],
    });
  });

  it.fails('news that no note says leads, notes follow', () => {
    expect(boxHead('Try a harder version', ['Back after 7 weeks, so an easier start.'])).toEqual({
      head: 'Try a harder version',
      notes: ['Back after 7 weeks, so an easier start.'],
    });
  });

  it.fails('no news: the first note is the top line; nothing at all: no top line', () => {
    expect(boxHead(null, ['Back after 7 weeks, so a lighter start.', 'Last time was logged another way.'])).toEqual({
      head: 'Back after 7 weeks, so a lighter start.',
      notes: ['Last time was logged another way.'],
    });
    expect(boxHead(null, [])).toEqual({ head: null, notes: [] });
  });
});

describe('R-732 the card draws the box only with something to say', () => {
  const card = read('tracker/components/ExerciseLogCard.tsx');

  it.fails('the card works the top line out with boxNews and boxHead', () => {
    expect(card).toMatch(/boxNews\(/);
    expect(card).toMatch(/boxHead\(/);
  });

  it.fails('with no live total box the plan line is never drawn as the top line', () => {
    // The old fallback drew `line` (the plan written out) when there was no kgLine.
    expect(card).not.toMatch(/\) : kgLine \? \(\s*kgLine\.text\s*\) : \(\s*line\s*\)\}/);
  });

  it('the live total box stays (owner, R-516): its head and bar are still drawn', () => {
    expect(card).toMatch(/kgLine\.box\.head/);
    expect(card).toMatch(/target-bar-/);
  });
});
