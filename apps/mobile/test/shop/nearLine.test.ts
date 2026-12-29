/**
 * R-1208 (F221), the rules with no drawing: may the small sheet come now (design D7), and what the line of the visit on
 * the summary page says (design D8 and "Words"). Made-up gym.
 */
import { describe, expect, it } from 'vitest';

import { savedLine, sheetMay, type SheetNow } from '@/shop/nearWords';

const at = (iso: string): number => Date.parse(`${iso}+05:30`);
const MIN = 60_000;
const START = at('2026-12-28T18:00:00');
const DESK = 'For your workout offer, check in at the desk.';

describe('may our small sheet come now? (3.15, design D7)', () => {
  const NOW = START + 2_000;
  const FREE: SheetNow = {
    startedAt: START,
    sheetOpen: false,
    sheetWait: 0,
    question: false,
    verify: false,
    opening: false,
    activeSince: START - MIN,
    onWorkout: true,
    keyboard: false,
  };
  const may = (change: Partial<SheetNow> = {}, now = NOW) => sheetMay({ ...FREE, ...change }, now);

  it('the workout page is free: it opens', () => {
    expect(may()).toBe('open');
  });
  it.each([
    ['another sheet is open', { sheetOpen: true }],
    ['a sheet is sliding away', { sheetWait: 260 }],
    ['a question of the app is open', { question: true }],
    ['"Verify your gym membership" is open', { verify: true }],
    ['the logo of the gym is on the screen', { opening: true }],
  ])('not in this workout: %s', (_name, change) => {
    expect(may(change)).toBe('skip');
    // Also when something else would only make it wait.
    expect(may({ ...change, activeSince: null, keyboard: true })).toBe('skip');
  });
  it.each([
    ["the phone's own question, another app or a locked screen", { activeSince: null }],
    ['the app is back for less than 1 second', { activeSince: NOW - 999 }],
    ['another page is in front: the exercise list', { onWorkout: false }],
    ['the keyboard is open', { keyboard: true }],
  ])('it waits: %s', (_name, change) => {
    expect(may(change)).toBe('wait');
  });
  it('1 second after the app is back it opens', () => {
    expect(may({ activeSince: NOW - 1_000 })).toBe('open');
  });
  it('never in the middle of a workout: 60 seconds after its start is the end, also for one that waited', () => {
    expect(may({}, START + MIN)).toBe('open');
    expect(may({}, START + MIN + 1)).toBe('skip');
    expect(may({ keyboard: true }, START + MIN + 1)).toBe('skip');
  });
  it('a clock that was set back since the start: it opens', () => {
    expect(may({ activeSince: START - 2 * MIN }, START - MIN)).toBe('open');
  });
});

describe('the line on the summary page (3.7)', () => {
  const TODAY = '2026-12-28';
  type Line = NonNullable<Parameters<typeof savedLine>[0]['line']>;
  const page = (line: Line['line'] | null, more: { had?: boolean; day?: string; of?: number; desk?: string | null } = {}) =>
    savedLine({
      startedAt: START,
      line: line && { startedAt: more.of ?? START, line, gym: 'Iron Temple', day: more.day ?? TODAY },
      had: more.had ?? false,
      today: TODAY,
      desk: more.desk ?? null,
    });

  it.each([
    ['a kept "near" look, or a look that still runs', 'saving', TODAY, 'Saving your gym visit…'],
    ['saved', 'saved', TODAY, "You're checked in at Iron Temple."],
    ['the look was on an earlier day', 'saved', '2026-12-27', 'Your visit on 27 Dec is saved.'],
    ['plan ended', 'plan-ended', TODAY, 'Your visit is saved. Your gym membership is not active today. Please see the desk.'],
    ['no internet, or no answer', 'waiting', TODAY, 'Your visit at Iron Temple is saved when the internet is back.'],
  ] as const)('%s', (_name, line, day, text) => {
    expect(page(line, { day })).toEqual({ text, desk: null });
  });
  it('already in, a refusal, or the running look was not near: the words go, the place stays', () => {
    expect(page(null, { had: true, desk: DESK })).toEqual({ text: null, desk: null });
  });
  it('no "near" look: no line and no place for it, also in a desk-only offer', () => {
    expect(page(null, { desk: DESK })).toBeNull();
  });
  it('an old workout opened again: nothing', () => {
    expect(page('saved', { of: START + MIN, desk: DESK })).toBeNull();
  });
  it('an offer that counts only the desk: its line stands under every line', () => {
    for (const l of ['saving', 'saved', 'plan-ended', 'waiting'] as const) expect(page(l, { desk: DESK })?.desk).toBe(DESK);
  });
});
