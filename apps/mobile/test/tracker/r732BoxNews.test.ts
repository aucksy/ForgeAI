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
  change?: 'up' | 'down' | null;
};
type News = (t: NewsIn, line: string, planStart: boolean, rowsHint: boolean) => string | null;
type Head = (news: string | null, notes: readonly string[]) => { head: string | null; notes: string[]; note: boolean };
const pick = <T>(name: string): T => (kg as unknown as Record<string, T>)[name];
const boxNews: News = (...a) => pick<News>('boxNews')(...a);
const boxHead: Head = (...a) => pick<Head>('boxHead')(...a);

describe('R-732 the box top line is only what the rows cannot show (F286)', () => {
  it('a plain plan is no news: weight, reps, a hold, added weight, a range', () => {
    expect(boxNews({ action: 'progress' }, '40 kg each · aim for 8', false, true)).toBeNull();
    expect(boxNews({ action: 'progress', logType: 'weighted' }, '+20 kg · aim for 8', false, true)).toBeNull();
    expect(boxNews({ action: 'progress', logType: 'time' }, 'Hold 45 s', false, true)).toBeNull();
    expect(boxNews({ action: 'hold' }, '42.5 kg × 8–12', false, true)).toBeNull();
    expect(boxNews({ action: 'progress', logType: 'reps' }, 'Bodyweight × 8–12', false, true)).toBeNull();
  });

  it("a routine's starting weight is no news (the rows hint it)", () => {
    expect(boxNews({ action: 'start' }, 'First time · start at 20 kg × 10', true, true)).toBeNull();
  });

  it('a first time with no starting weight keeps its words', () => {
    expect(boxNews({ action: 'start' }, 'First time · find a weight for 8–12 reps', false, true)).toBe('First time · find a weight for 8–12 reps');
    expect(boxNews({ action: 'start', logType: 'time' }, 'First time · find a time you can hold', false, true)).toBe('First time · find a time you can hold');
  });

  it('an easy week and another version are news, said short', () => {
    expect(boxNews({ action: 'progress', easy: true }, 'Easy week · 40 kg · 2 sets', false, true)).toBe('This is an easy week.');
    expect(boxNews({ action: 'progress', version: { kind: 'harder' } }, 'Bodyweight · try a harder version', false, true)).toBe('Try a harder version');
    expect(boxNews({ action: 'progress', version: { kind: 'easier' } }, '40 kg · try an easier version', false, true)).toBe('Try an easier version');
    expect(boxNews({ action: 'progress', logType: 'time', version: { kind: 'harder' } }, 'Hold 60 s · try a harder version', false, true)).toBe('Try a harder version');
    expect(boxNews({ action: 'progress', logType: 'assisted', version: { kind: 'harder' } }, 'Try it without help', false, true)).toBe('Try it without help');
  });

  // Code review (G5): a pyramid planned for its top set and a pick-the-weight machine leave the rows without the
  // plan, and a weight change carries the "Up" / "Lighter" badge: the plan line is the only place that says so.
  it('the plan line stays when the rows cannot show it, or the weight changes', () => {
    expect(boxNews({ action: 'progress' }, '100 kg · aim for 6', false, false)).toBe('100 kg · aim for 6');
    expect(boxNews({ action: 'progress' }, 'Pick a weight · aim for 10', false, false)).toBe('Pick a weight · aim for 10');
    expect(boxNews({ action: 'progress', logType: 'weighted', change: 'up' }, '+22.5 kg · aim for 8', false, true)).toBe('+22.5 kg · aim for 8');
    expect(boxNews({ action: 'progress', change: 'down' }, '35 kg · aim for 8', false, true)).toBe('35 kg · aim for 8');
  });

  it('a free target and another Counting have no top line of their own', () => {
    expect(boxNews({ action: 'progress', free: true }, 'Time', false, true)).toBeNull();
    expect(boxNews({ action: 'progress', countingChanged: true }, '40 kg × 8', false, true)).toBeNull();
  });
});

describe('R-732 each line once', () => {
  it('a reason note says the news in full, so the note leads and the short news goes', () => {
    expect(boxHead('This is an easy week.', ['Easy week: half the sets, the same weights.'])).toEqual({
      head: 'Easy week: half the sets, the same weights.',
      notes: [],
      note: true,
    });
    // Device part u439 (run 43809754655, rel-r439-b0-air-squat-before): the box said "Bodyweight · try a harder
    // version" over this very note; the note never says "harder version", it names the exercise.
    expect(boxHead('Try a harder version', ["You did 65, 40. That's plenty: try Pistol Squat next, or add a little weight."])).toEqual({
      head: "You did 65, 40. That's plenty: try Pistol Squat next, or add a little weight.",
      notes: [],
      note: true,
    });
  });

  it('news with no note leads on its own', () => {
    expect(boxHead('Try a harder version', [])).toEqual({ head: 'Try a harder version', notes: [], note: false });
    expect(boxHead('First time · find a weight for 8–12 reps', [])).toEqual({
      head: 'First time · find a weight for 8–12 reps',
      notes: [],
      note: false,
    });
  });

  it('no news: the first note is the top line; nothing at all: no top line', () => {
    expect(boxHead(null, ['Back after 7 weeks, so a lighter start.', 'Last time was logged another way.'])).toEqual({
      head: 'Back after 7 weeks, so a lighter start.',
      notes: ['Last time was logged another way.'],
      note: true,
    });
    expect(boxHead(null, [])).toEqual({ head: null, notes: [], note: false });
  });
});

describe('R-732 the card draws the box only with something to say', () => {
  const card = read('tracker/components/ExerciseLogCard.tsx');

  it('the card works the top line out with boxNews and boxHead', () => {
    expect(card).toMatch(/boxNews\(/);
    expect(card).toMatch(/fillTarget != null && !fillTarget\.pickWeight/);
    expect(card).toMatch(/boxHead\(/);
  });

  it('with no live total box the plan line is never drawn as the top line', () => {
    // The old fallback drew `line` (the plan written out) when there was no kgLine.
    expect(card).not.toMatch(/\) : kgLine \? \(\s*kgLine\.text\s*\) : \(\s*line\s*\)\}/);
  });

  it('a note on top is drawn as a note: ink, never cut', () => {
    expect(card).toMatch(/headIsNote \? color\.ink : color\.accentBright/);
    // R-951 (F349): the live box head is one line (`oneLineHead`, never with a note on top); a note stays uncut.
    expect(card).toMatch(/numberOfLines=\{oneLineHead \? 1 : kgLine\?\.box \|\| headIsNote \? undefined/);
    expect(card).toMatch(/const oneLineHead = kgLine\?\.box != null && !headIsNote;/)
  });

  it('the live total box stays (owner, R-516): its head and bar are still drawn', () => {
    expect(card).toMatch(/kgLine\.box\.head/);
    expect(card).toMatch(/target-bar-/);
  });
});
