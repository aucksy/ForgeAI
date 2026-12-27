/**
 * R-1208 (F221) tasks 3.7 and 3.8, the rules with no drawing: when the "could not find" line shows in the workout, what
 * the line on the summary page says, and every state of the row in the Gym tab (design D8 and "Words"). Made-up gym.
 */
import { describe, expect, it } from 'vitest';

import type { AskState, NearAsk } from '@/shop/nearCheckIn';
import { findLine, nearRowView, savedLine, sheetMay, type FindLineState, type SheetNow } from '@/shop/nearWords';

const at = (iso: string): number => Date.parse(`${iso}+05:30`);
const MIN = 60_000;
const START = at('2026-12-28T18:00:00');
/** The end of the second look. */
const LOOKED = START + 11 * MIN;
const YES: NearAsk = { answer: 'yes', day: '2026-12-20', yesDay: '2026-12-27', again: false };
const DESK = 'For your workout offer, check in at the desk.';
const BASE: AskState = {
  spots: [{ code: 'AB23CD', gymName: 'Iron Temple', lat: 19.076, lng: 72.8777 }],
  under18: false,
  demo: false,
  memberId: 'm1',
  account: 'a1',
  owner: { memberId: 'm1', account: 'a1' },
  ask: YES,
  on: true,
  phone: 'exact',
  locationOn: true,
  workout: { startedAt: START, correcting: false },
  tried: { startedAt: START, looks: 2, nearAt: null, unsure: true },
  newest: { at: LOOKED, answer: 'unsure' },
  doneDay: null,
  planEnded: false,
};
const FIND: FindLineState = { ...BASE, saidDay: null, shown: false, over: false, recordShows: false, awaySince: null };
const find = (change: Partial<FindLineState> = {}, now = LOOKED) => findLine({ ...FIND, ...change }, now);
const tried = (change: object) => ({ tried: { startedAt: START, looks: 2, nearAt: null, unsure: true, ...change } });

describe('the "could not find" line in the workout (3.7)', () => {
  it('after the last look, when it could not tell', () => {
    expect(find()).toBe('show');
  });
  it('once "cannot tell" and once "far", in both orders', () => {
    expect(find({ newest: { at: LOOKED, answer: 'far' } })).toBe('show');
    expect(find({ newest: { at: LOOKED, answer: 'unsure' } })).toBe('show');
  });
  it.each([
    ['only the first look is done', tried({ looks: 1 })],
    ['no look is done', tried({ looks: 0, unsure: undefined })],
    ['both looks said "far"', { ...tried({ unsure: false }), newest: { at: LOOKED, answer: 'far' as const } }],
    ['a look was near', { ...tried({ nearAt: LOOKED }), newest: { at: LOOKED, answer: 'near' as const } }],
    ['the looks are of an older workout', tried({ startedAt: START - 5 * MIN })],
    ['the workout ended', { workout: null }],
    ['a past workout or an edit', { workout: { startedAt: START, correcting: true } }],
    ['a QR scan after the look', { doneDay: '2026-12-28' }],
    ['switched off', { on: false }],
    ['the gym has no spot any more', { spots: [] }],
    ['another person signed in', { account: 'a2' }],
    ['closed by the member', { over: true }],
  ])('nothing: %s', (_name, change) => {
    expect(find(change)).toBe('none');
  });
  it('at most once a day; on the next day again; a line that shows does not go because of its own note', () => {
    expect(find({ saidDay: '2026-12-28' })).toBe('none');
    expect(find({ saidDay: '2026-12-27' })).toBe('show');
    expect(find({ saidDay: '2026-12-28', shown: true }, LOOKED + 40 * MIN)).toBe('show');
  });
  it('a record or the "+2.5 kg" line hides it, and it comes after', () => {
    expect(find({ recordShows: true })).toBe('wait');
    expect(find({ recordShows: true, shown: true, saidDay: '2026-12-28' })).toBe('wait');
    expect(find({ recordShows: false, shown: true, saidDay: '2026-12-28' })).toBe('show');
  });
  it('on another screen it waits, and is dropped after 2 minutes', () => {
    expect(find({ awaySince: LOOKED }, LOOKED + 2 * MIN - 1)).toBe('wait');
    expect(find({ awaySince: LOOKED }, LOOKED + 2 * MIN)).toBe('dropped');
    // Away since long before the look: the 2 minutes count from the look, or nobody could read it.
    expect(find({ awaySince: START }, LOOKED)).toBe('wait');
    expect(find({ awaySince: START }, LOOKED + 2 * MIN)).toBe('dropped');
  });
  it('a look before midnight, a scan after it: the member is in', () => {
    const late = { newest: { at: at('2026-12-28T23:58:00'), answer: 'unsure' as const } };
    expect(find({ ...late, doneDay: '2026-12-29' }, at('2026-12-29T00:05:00'))).toBe('none');
    expect(find({ ...late, doneDay: '2026-12-27' }, at('2026-12-29T00:05:00'))).toBe('show');
  });
});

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

describe('the row in the Gym tab (3.8)', () => {
  const NOW = LOOKED + 5 * MIN;
  const time = (ms: number): string => {
    const d = new Date(ms);
    return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'am' : 'pm'}`;
  };
  const quiet: Partial<AskState> = { tried: null, newest: null };
  const row = (change: Partial<AskState>, desk: string | null = null) => nearRowView({ ...BASE, ...quiet, ...change }, NOW, desk);

  it.each([
    ['on', {}, 'Your visit is saved when you work out at Iron Temple and save the workout.', null, null, true],
    [
      'here',
      { tried: { startedAt: START, looks: 1, nearAt: START }, newest: { at: START, answer: 'near' as const } },
      "You're at Iron Temple. Your visit is saved when you save this workout.",
      null,
      null,
      true,
    ],
    ['far', { newest: { at: LOOKED, answer: 'far' as const } }, `At ${time(LOOKED)} you were not near Iron Temple. Are you there? Scan the QR.`, 'Scan QR', 'scan', true],
    ['not-found', { newest: { at: LOOKED, answer: 'unsure' as const } }, `At ${time(LOOKED)} we could not find your location. Scan the QR to check in.`, 'Scan QR', 'scan', true],
    ['off', { on: false }, 'Off. Scan the QR to check in.', null, null, false],
    ['set-up', { ask: null }, 'Save your gym visits automatically.', 'Set up', 'set-up', null],
    ['one-time', { phone: 'no' as const, ask: { ...YES, day: '2026-12-27' } }, 'Your phone allowed this one time only.', 'Set up', 'set-up', true],
    ['blocked', { phone: 'no' as const }, 'Your phone does not let MettleUp see your location.', 'Open settings', 'settings', true],
    [
      'rough',
      { phone: 'rough' as const },
      'Your phone shares only a rough location, so we cannot tell if you are at the gym. Turn on precise location for MettleUp.',
      'Open settings',
      'settings',
      true,
    ],
    ['location-off', { locationOn: false }, 'Location is off on this phone. Turn it on, or scan the QR.', 'Scan QR', 'scan', true],
    ['plan-ended', { planEnded: true }, 'Your visit is saved. Your gym membership is not active today. Please see the desk.', null, null, true],
  ] as const)('%s', (state, change, text, button, does, switchOn) => {
    expect(row(change)).toEqual({ state, title: 'Check-in by location', text, button, does, switchOn, desk: null });
  });
  it('"Not now" reads as not set up', () => {
    expect(row({ ask: { ...YES, answer: 'no' } })?.state).toBe('set-up');
  });
  it('a phone that says yes again is on at once: the row goes by the newest answer', () => {
    expect(row({ phone: 'no' })?.state).toBe('blocked');
    expect(row({ phone: 'exact' })?.state).toBe('on');
  });
  it('the desk-only line stands under every state', () => {
    for (const c of [{}, { on: false }, { ask: null }, { phone: 'no' as const }]) expect(row(c, DESK)?.desk).toBe(DESK);
  });
  it.each([
    ['the gym has no spot', { spots: [] }],
    ['under 18', { under18: true }],
    ['sample data', { demo: true }],
    ['another person signed in', { account: 'a2' }],
  ])('no row: %s', (_name, change) => {
    expect(row(change, DESK)).toBeNull();
  });
});
