/**
 * R-1208 (F221) task 3.2: the rules of check-in by location, design D5 to D9. Made-up gym, made-up places.
 */
import { describe, expect, it } from 'vitest';

import type { OfferConsent, OffersAnswer } from '@/shop/offer';
import {
  afterAnswer,
  askAfterSheet,
  askSeen,
  askState,
  deskOnlyLine,
  distanceM,
  indiaDay,
  nearAnswer,
  nearLineText,
  nearRowWords,
  nearSheet,
  shouldLook,
  spotsStillGood,
  type AskState,
  type LookState,
  type NearAsk,
  type NearSpot,
} from '@/shop/nearCheckIn';
import { noteQaNear, qaNearAnswer, qaNearLine, qaNearPhone, qaNearSpot, qaNearWaitMs, setQaNear, takeQaNearNewDay } from '@/shop/nearCheckInQa';

const SPOT: NearSpot = { code: 'AB23CD', gymName: 'Iron Temple', lat: 19.076, lng: 72.8777 };
/** Metres to the north of the spot, as degrees. */
const north = (m: number): number => SPOT.lat + m / 111_194.93;
const fix = (m: number, error: number | null, mocked = false) => ({ lat: north(m), lng: SPOT.lng, error, mocked });
const at = (iso: string): number => Date.parse(`${iso}+05:30`);
const MIN = 60_000;
const HOUR = 60 * MIN;

describe('how far', () => {
  it('counts metres, north and east', () => {
    expect(distanceM(SPOT, SPOT)).toBe(0);
    expect(Math.round(distanceM(SPOT, { lat: north(150), lng: SPOT.lng }))).toBe(150);
    // One degree east at 19.076 north is 111,195 m times cos(19.076).
    expect(Math.round(distanceM(SPOT, { lat: SPOT.lat, lng: SPOT.lng + 0.01 }))).toBe(1051);
  });
});

describe('how often the gym is asked for its spot (D6)', () => {
  it.each([
    ['never read', null, false],
    ['now', 0, true],
    ['1 ms before 12 hours', 12 * HOUR - 1, true],
    ['12 hours', 12 * HOUR, false],
    ['the clock was set back', -1, false],
  ] as const)('%s', (_name, age, good) => {
    const now = at('2026-12-28T18:00:00');
    expect(spotsStillGood(age === null ? null : now - age, now)).toBe(good);
  });
});

describe('near, far, cannot tell (D5)', () => {
  it.each([
    ['149 m, error 0', 149, 0, 'near'],
    ['151 m, error 0', 151, 0, 'far'],
    ['140 m, error 10', 140, 10, 'near'],
    ['240 m, error 100', 240, 100, 'near'],
    ['251 m, error 100', 251, 100, 'far'],
    ['300 m, error 160', 300, 160, 'unsure'],
    ['3 km, error 500', 3000, 500, 'far'],
    ['100 m, error 201', 100, 201, 'unsure'],
    ['100 m, error 200', 100, 200, 'near'],
  ] as const)('%s', (_name, metres, error, want) => {
    expect(nearAnswer(fix(metres, error), [SPOT], false).answer).toBe(want);
  });

  it('no position, no error in it, or a broken one: cannot tell', () => {
    expect(nearAnswer(null, [SPOT], false).answer).toBe('unsure');
    expect(nearAnswer(fix(10, null), [SPOT], false).answer).toBe('unsure');
    expect(nearAnswer(fix(10, -1), [SPOT], false).answer).toBe('unsure');
    expect(nearAnswer({ lat: Number.NaN, lng: SPOT.lng, error: 5, mocked: false }, [SPOT], false).answer).toBe('unsure');
    expect(nearAnswer(fix(10, 5), [], false).answer).toBe('unsure');
  });

  it('a pretended place counts only in a test build', () => {
    expect(nearAnswer(fix(10, 5, true), [SPOT], false).answer).toBe('unsure');
    expect(nearAnswer(fix(3000, 5, true), [SPOT], false).answer).toBe('unsure');
    expect(nearAnswer(fix(10, 5, true), [SPOT], true).answer).toBe('near');
  });

  it('with two spots the near one is named; far only when it is far from both', () => {
    const other: NearSpot = { ...SPOT, code: 'ZZ99ZZ', lat: north(5000) };
    expect(nearAnswer(fix(5000, 10), [SPOT, other], false)).toEqual({ answer: 'near', code: 'ZZ99ZZ' });
    expect(nearAnswer(fix(2500, 10), [SPOT, other], false)).toEqual({ answer: 'far' });
    expect(nearAnswer(fix(4700, 160), [SPOT, other], false)).toEqual({ answer: 'unsure' });
  });
});

const START = at('2026-12-28T18:00:00');
const YES: NearAsk = { answer: 'yes', day: '2026-12-20', yesDay: '2026-12-27', again: false };
const OWNER = { memberId: 'm1', account: 'a1' };
const BASE: AskState = {
  spots: [SPOT],
  under18: false,
  demo: false,
  memberId: 'm1',
  account: 'a1',
  owner: OWNER,
  ask: YES,
  on: true,
  phone: 'exact',
  locationOn: true,
  workout: { startedAt: START, correcting: false },
  tried: null,
  newest: null,
  doneDay: null,
  planEnded: false,
};
const LOOK: LookState = { ...BASE, inFront: true };

describe('when the app looks (D6)', () => {
  it('at once at the start', () => {
    expect(shouldLook(LOOK, START)).toBe(true);
  });

  it.each([
    ['the gym has no spot', { spots: [] }],
    ['under 18', { under18: true }],
    ['sample data', { demo: true }],
    ['signed out', { account: null }],
    ['another account is signed in', { account: 'a2' }],
    ['the owner of the gym link is not known yet', { owner: null }],
    ['the note is of an older gym link', { memberId: 'm2' }],
    ['never asked', { ask: null }],
    ['said not now', { ask: { ...YES, answer: 'no' as const } }],
    ['the switch is off', { on: false }],
    ['the phone says no', { phone: 'no' as const }],
    ['only a rough place', { phone: 'rough' as const }],
    ['location is off on the phone', { locationOn: false }],
    ['the app is not in front', { inFront: false }],
    ['no workout', { workout: null }],
    ['a past workout or an edit', { workout: { startedAt: START, correcting: true } }],
    ['the day is done already', { doneDay: '2026-12-28' }],
  ])('no look: %s', (_name, change) => {
    expect(shouldLook({ ...LOOK, ...change }, START)).toBe(false);
  });

  it('the second look comes 10 minutes after the first one, not at 9', () => {
    const s: LookState = { ...LOOK, tried: { startedAt: START, looks: 1, nearAt: null }, newest: { at: START + 5000, answer: 'far' } };
    expect(shouldLook(s, START + 5000 + 9 * MIN)).toBe(false);
    expect(shouldLook(s, START + 5000 + 10 * MIN)).toBe(true);
    expect(shouldLook({ ...s, newest: { at: START + 5000, answer: 'unsure' } }, START + 5000 + 10 * MIN)).toBe(true);
    // A test build may wait 5 seconds.
    expect(shouldLook({ ...s, secondWaitMs: 5000 }, START + 10_000)).toBe(true);
  });

  it('never a third look, and none after "near"', () => {
    const newest = { at: START + 10 * MIN, answer: 'far' as const };
    expect(shouldLook({ ...LOOK, tried: { startedAt: START, looks: 2, nearAt: null }, newest }, START + 2 * HOUR)).toBe(false);
    expect(shouldLook({ ...LOOK, tried: { startedAt: START, looks: 1, nearAt: START }, newest: { at: START, answer: 'near' } }, START + HOUR)).toBe(false);
  });

  it('a new workout starts at zero looks', () => {
    const s: LookState = { ...LOOK, tried: { startedAt: START - 2 * HOUR, looks: 2, nearAt: null }, newest: { at: START - HOUR, answer: 'far' } };
    expect(shouldLook(s, START)).toBe(true);
  });

  it('not 3 hours or more after the start, and not before it (the clock was changed)', () => {
    expect(shouldLook(LOOK, START + 3 * HOUR - 1)).toBe(true);
    expect(shouldLook(LOOK, START + 3 * HOUR)).toBe(false);
    expect(shouldLook(LOOK, START - MIN)).toBe(false);
  });

  it('a look at 11:50 pm that is answered at 0:20 leaves the new day free', () => {
    const look = at('2026-12-28T23:50:00');
    const doneDay = indiaDay(look);
    expect(doneDay).toBe('2026-12-28');
    const next = at('2026-12-29T00:20:00');
    expect(shouldLook({ ...LOOK, doneDay, workout: { startedAt: next, correcting: false } }, next)).toBe(true);
    expect(shouldLook({ ...LOOK, doneDay, workout: { startedAt: look, correcting: false } }, look + MIN)).toBe(false);
  });
});

describe('the question (D7)', () => {
  const NOT_ASKED: AskState = { ...BASE, ask: null, phone: 'no' };

  it('the first workout after the gym set its spot: the sheet, with one button on an iPhone', () => {
    expect(askState(NOT_ASKED, START, 'android')).toEqual({ sheet: true, mustAnswer: false, row: 'set-up' });
    expect(askState(NOT_ASKED, START, 'ios')).toEqual({ sheet: true, mustAnswer: true, row: 'set-up' });
    expect(nearSheet('Iron Temple', 'android').buttons).toEqual(['Continue', 'Not now']);
    expect(nearSheet('Iron Temple', 'ios').buttons).toEqual(['Continue']);
    expect(nearSheet('Iron Temple', 'ios').text).toBe('When you work out at Iron Temple and save the workout, your gym visit is saved too.');
  });

  it('no sheet with no workout, in a past workout or an edit; the row stays', () => {
    expect(askState({ ...NOT_ASKED, workout: null }, START, 'android')).toMatchObject({ sheet: false, row: 'set-up' });
    expect(askState({ ...NOT_ASKED, workout: { startedAt: START, correcting: true } }, START, 'ios')).toMatchObject({ sheet: false, row: 'set-up' });
  });

  it.each([
    ['no spot', { spots: [] }],
    ['under 18', { under18: true }],
    ['sample data', { demo: true }],
    ['signed out', { account: null }],
    ['another person signed in', { account: 'a2' }],
  ])('nobody to ask: %s = no sheet and no row, asked before or not', (_name, change) => {
    expect(askState({ ...NOT_ASKED, ...change }, START, 'android')).toMatchObject({ sheet: false, row: null });
    expect(askState({ ...BASE, ...change }, START, 'ios')).toMatchObject({ sheet: false, row: null });
  });

  it('"Not now", or a no to the phone: never by itself again, and the row asks again', () => {
    const notNow = askAfterSheet(null, { go: false, phone: 'no', fromRow: false }, '2026-12-28');
    const phoneNo = askAfterSheet(null, { go: true, phone: 'no', fromRow: false }, '2026-12-28');
    for (const ask of [notNow, phoneNo]) {
      expect(ask.answer).toBe('no');
      expect(askState({ ...BASE, ask, phone: 'no' }, START, 'android')).toMatchObject({ sheet: false, row: 'set-up' });
    }
  });

  it('"Set up" in the row, and the phone still says no: "Open settings"; allowed there, it is on', () => {
    const ask = askAfterSheet({ answer: 'no', day: '2026-12-20', yesDay: null, again: false }, { go: true, phone: 'no', fromRow: true }, '2026-12-28');
    expect(askState({ ...BASE, ask, phone: 'no' }, START, 'ios')).toMatchObject({ sheet: false, row: 'blocked' });
    expect(askState({ ...BASE, ask, phone: 'exact' }, START, 'ios')).toMatchObject({ sheet: false, row: 'on' });
  });

  it('a yes for one time, over on the same day: the row says it and the sheet comes one more time, then never', () => {
    const once = askAfterSheet(null, { go: true, phone: 'exact', fromRow: false }, '2026-12-28');
    expect(once).toEqual({ answer: 'yes', day: '2026-12-28', yesDay: '2026-12-28', again: false });
    expect(askState({ ...BASE, ask: once, phone: 'exact' }, START, 'android')).toMatchObject({ sheet: false, row: 'on' });
    expect(askState({ ...BASE, ask: once, phone: 'no' }, START, 'android')).toMatchObject({ sheet: true, row: 'one-time' });
    // Also a day later, when the phone was never seen to say yes on that later day.
    expect(askState({ ...BASE, ask: once, phone: 'no' }, START + 24 * HOUR, 'ios')).toMatchObject({ sheet: true, row: 'one-time' });
    // The sheet that comes by itself over a kept answer is the second one; nobody has to say so.
    const second = askAfterSheet(once, { go: true, phone: 'exact', fromRow: false }, '2026-12-30');
    expect(second.again).toBe(true);
    expect(askState({ ...BASE, ask: second, phone: 'no' }, START, 'android')).toMatchObject({ sheet: false, row: 'one-time' });
    // "Set up" in the row is the member's own tap: it does not use up the second sheet, and does not give a third.
    expect(askAfterSheet(once, { go: true, phone: 'exact', fromRow: true }, '2026-12-30').again).toBe(false);
    expect(askAfterSheet(second, { go: true, phone: 'exact', fromRow: true }, '2026-12-31').again).toBe(true);
  });

  it('a yes that was seen on a later day too: the member changed the settings, so no sheet', () => {
    const once = askAfterSheet(null, { go: true, phone: 'exact', fromRow: false }, '2026-12-27');
    expect(askSeen(once, 'no', '2026-12-28')).toBe(once);
    expect(askSeen(once, 'exact', '2026-12-27')).toBe(once);
    const later = askSeen(once, 'rough', '2026-12-28');
    expect(later?.yesDay).toBe('2026-12-28');
    expect(askState({ ...BASE, ask: later, phone: 'no' }, START, 'android')).toMatchObject({ sheet: false, row: 'blocked' });
    expect(askSeen(null, 'exact', '2026-12-28')).toBeNull();
  });

  it('switched off by the member: no sheet, whatever the phone says', () => {
    const once: NearAsk = { answer: 'yes', day: '2026-12-28', yesDay: '2026-12-28', again: false };
    expect(askState({ ...BASE, on: false }, START, 'android')).toMatchObject({ sheet: false, row: 'off' });
    expect(askState({ ...BASE, ask: once, on: false, phone: 'no' }, START, 'android')).toMatchObject({ sheet: false, row: 'off' });
  });

  it('location off on the phone, and a rough place', () => {
    expect(askState({ ...BASE, locationOn: false }, START, 'android').row).toBe('location-off');
    expect(askState({ ...BASE, phone: 'rough' }, START, 'ios').row).toBe('rough');
  });
});

describe('the row after a look', () => {
  const tried = { startedAt: START, looks: 1, nearAt: START + 3000 };

  it('"near" shows only while that workout runs', () => {
    const s: AskState = { ...BASE, tried, newest: { at: START + 3000, answer: 'near' } };
    expect(askState(s, START + MIN, 'android').row).toBe('here');
    expect(askState({ ...s, workout: null }, START + MIN, 'android').row).toBe('on');
    expect(askState({ ...s, workout: { startedAt: START + HOUR, correcting: false } }, START + HOUR, 'android').row).toBe('on');
  });

  it('"near" promises no visit when the day has its visit already (a QR scan during the workout)', () => {
    const s: AskState = { ...BASE, tried, newest: { at: START + 3000, answer: 'near' }, doneDay: '2026-12-28' };
    expect(askState(s, START + MIN, 'android').row).toBe('on');
    // The visit of the day before says nothing about this look.
    expect(askState({ ...s, doneDay: '2026-12-27' }, START + MIN, 'android').row).toBe('here');
  });

  it('"far" and "cannot tell" show on that day only, and not after a visit', () => {
    const far: AskState = { ...BASE, workout: null, newest: { at: START, answer: 'far' } };
    expect(askState(far, START + HOUR, 'ios').row).toBe('far');
    expect(askState({ ...far, newest: { at: START, answer: 'unsure' } }, START + HOUR, 'ios').row).toBe('not-found');
    expect(askState(far, START + 24 * HOUR, 'ios').row).toBe('on');
    expect(askState({ ...far, doneDay: '2026-12-28' }, START + HOUR, 'ios').row).toBe('on');
  });

  it('"plan ended" stands until the next visit', () => {
    expect(askState({ ...BASE, workout: null, planEnded: true, newest: { at: START, answer: 'far' } }, START + 48 * HOUR, 'ios').row).toBe('plan-ended');
  });

  it('every state has its words and its button', () => {
    const words = (s: Parameters<typeof nearRowWords>[0]) => nearRowWords(s, 'Iron Temple', new Date(2026, 11, 28, 18, 42).getTime());
    expect(words('on')).toEqual({ text: 'Your visit is saved when you work out at Iron Temple and save the workout.', button: null });
    expect(words('here')).toEqual({ text: "You're at Iron Temple. Your visit is saved when you save this workout.", button: null });
    expect(words('far')).toEqual({ text: 'At 6:42 pm you were not near Iron Temple. Are you there? Scan the QR.', button: 'Scan QR' });
    expect(words('not-found')).toEqual({ text: 'At 6:42 pm we could not find your location. Scan the QR to check in.', button: 'Scan QR' });
    expect(words('off')).toEqual({ text: 'Off. Scan the QR to check in.', button: null });
    expect(words('set-up')).toEqual({ text: 'Let your gym visits be saved by themselves.', button: 'Set up' });
    expect(words('one-time')).toEqual({ text: 'Your phone allowed this one time only.', button: 'Set up' });
    expect(words('blocked')).toEqual({ text: 'Your phone does not let MettleUp see your location.', button: 'Open settings' });
    expect(words('rough')).toEqual({
      text: 'Your phone shares only a rough location, so we cannot tell if you are at the gym. Turn on precise location for MettleUp.',
      button: 'Open settings',
    });
    expect(words('location-off')).toEqual({ text: 'Location is off on this phone. Turn it on, or scan the QR.', button: 'Scan QR' });
    expect(words('plan-ended')).toEqual({
      text: 'Your visit is saved. Your gym membership is not active today. Please see the desk.',
      button: null,
    });
  });
});

describe('what each server answer does (D9)', () => {
  const NONE = { datesAgain: false, reminders: false, letGo: false, featureOff: false, retryMs: null };
  const ok = (alreadyIn: boolean, planOk: boolean | null) => ({ ok: true as const, data: { ok: true as const, alreadyIn, planOk, gymName: 'Iron Temple', day: '2026-12-28' } });
  const said = (problem: 'TOO_MANY' | 'TOO_OLD' | 'OTHER_GYM' | 'SPOT_OFF' | 'NOT_SURE') => ({ ok: true as const, data: { ok: false as const, problem } });
  const failed = (kind: 'offline' | 'timeout' | 'other' | 'SUSPENDED' | 'BAD_KEY' | 'TOO_MANY' | 'BUSY') => ({ ok: false as const, error: { kind } });

  it('a new visit: the line, the day is done, the offer dates and the reminders go again', () => {
    expect(afterAnswer(ok(false, true))).toEqual({ ...NONE, keep: false, dayDone: true, line: 'saved', datesAgain: true, reminders: true });
    expect(afterAnswer(ok(false, null)).line).toBe('saved');
    expect(afterAnswer(ok(false, false))).toEqual({ ...NONE, keep: false, dayDone: true, line: 'plan-ended', datesAgain: true, reminders: true });
  });

  it('already in: says nothing, also with no plan; the day is done', () => {
    expect(afterAnswer(ok(true, true))).toEqual({ ...NONE, keep: false, dayDone: true, line: 'gone' });
    expect(afterAnswer(ok(true, false)).line).toBe('gone');
  });

  it.each([
    ['too many tries', said('TOO_MANY')],
    ['too many tries, raised', failed('TOO_MANY')],
    ['no internet', failed('offline')],
    ['no answer in time', failed('timeout')],
    ['an unknown error', failed('other')],
    ['a busy server', failed('BUSY')],
  ])('kept and sent again after 60 seconds: %s', (_name, answer) => {
    expect(afterAnswer(answer)).toEqual({ ...NONE, keep: true, dayDone: false, line: 'waiting', retryMs: 60_000 });
  });

  it.each([
    ['SPOT_OFF', said('SPOT_OFF')],
    ['NOT_SURE', said('NOT_SURE')],
    ['OTHER_GYM', said('OTHER_GYM')],
    ['TOO_OLD', said('TOO_OLD')],
    ['a paused gym', failed('SUSPENDED')],
  ])('dropped, and the day is done: %s', (_name, answer) => {
    expect(afterAnswer(answer)).toEqual({ ...NONE, keep: false, dayDone: true, line: 'gone' });
  });

  it('the gym key is not good any more: the gym of that key is let go', () => {
    expect(afterAnswer(failed('BAD_KEY'))).toEqual({ ...NONE, keep: false, dayDone: false, line: 'gone', letGo: true });
  });

  it('a server without the function: the feature rests, the visit waits, and no false words', () => {
    expect(afterAnswer({ ok: false, missing: true })).toEqual({ ...NONE, keep: true, dayDone: false, line: 'gone', featureOff: true });
  });

  it('the line of the summary page', () => {
    const t = (line: Parameters<typeof nearLineText>[0], day = '2026-12-28') => nearLineText(line, 'Iron Temple', day, '2026-12-28');
    expect(t('saving')).toBe('Saving your gym visit…');
    expect(t('saved')).toBe("You're checked in at Iron Temple.");
    expect(t('saved', '2026-12-27')).toBe('Your visit on 27 Dec is saved.');
    expect(t('plan-ended', '2026-12-27')).toBe('Your visit is saved. Your gym membership is not active today. Please see the desk.');
    expect(t('waiting')).toBe('Your visit at Iron Temple is saved when the internet is back.');
    expect(t('gone')).toBeNull();
  });
});

describe('the desk-only line (D8)', () => {
  const TODAY = '2026-12-28';
  const consent: OfferConsent = { memberId: 'm1', offerId: 'o1', noticeVersion: '1', at: 1 };
  const offer = (o: object = {}, me: object = {}): OffersAnswer => ({
    gymName: 'Iron Temple',
    canJoin: 'JOINED',
    offer: { id: 'o1', title: 'x', workouts: 12, windowDays: 30, rewardDays: 7, minMinutes: 20, minSets: 6, joinUntil: '2026-12-31', countAppCheckins: false, open: true, ...o },
    me: { joinedOn: '2026-12-01', windowEndsOn: TODAY, counted: 3, days: [], left: false, earned: false, given: false, givenDays: null, newEnd: null, undone: false, ...me },
  });

  it('shows for a running offer that counts only the desk, also on its last day', () => {
    expect(deskOnlyLine(offer(), consent, TODAY, 'm1')).toBe('For your workout offer, check in at the desk.');
  });

  it.each([
    ['no offer', null, consent],
    ['not joined on this phone', offer(), null],
    ['an offer that counts the QR', offer({ countAppCheckins: true }), consent],
    ['earned', offer({}, { earned: true }), consent],
    ['given', offer({}, { given: true }), consent],
    ['the window is over', offer({}, { windowEndsOn: '2026-12-27' }), consent],
    ['the consent of another member', offer(), { ...consent, memberId: 'm2' }],
  ])('nothing: %s', (_name, o, c) => {
    expect(deskOnlyLine(o, c, TODAY, 'm1')).toBeNull();
  });
});

describe('the switches of a test build (3.11, D10)', () => {
  const LINK = { near: '19.0760, 72.8777', nearanswer: 'planended', nearwait: '5' };
  const all = () => [qaNearSpot('AB23CD', 'Iron Temple'), qaNearAnswer('Iron Temple', '2026-12-28'), qaNearWaitMs(), qaNearLine()];

  it('not a test build: nothing changes, an older value goes, and a pretended place is refused', async () => {
    expect(await setQaNear(LINK, true)).toBe(true);
    noteQaNear(fix(84, 23), [SPOT], 'near', true);
    expect(all()).toEqual([
      SPOT,
      { ok: true, data: { ok: true, alreadyIn: false, gymName: 'Iron Temple', day: '2026-12-28', planOk: false } },
      5000,
      'Test build: 84 m away, error 23 m, near',
    ]);
    expect(await setQaNear(LINK, false)).toBe(false);
    expect(all()).toEqual([null, null, null, null]);
    noteQaNear(fix(84, 23), [SPOT], 'near', false);
    expect(qaNearLine()).toBeNull();
    expect(nearAnswer(fix(10, 5, true), [SPOT], false).answer).toBe('unsure');
  });

  it.each([
    ['one number', { near: '19.0760' }],
    ['a word', { near: 'gym' }],
    ['not on the earth', { near: '119.0760,72.8777' }],
    ['an unknown answer', { nearanswer: 'yes' }],
    ['an unknown phone', { nearphone: 'maybe' }],
    ['a word that every object has', { nearphone: 'toString' }],
    ['another day', { nearday: 'old' }],
    ['no wait', { nearwait: '0' }],
    ['a wait that is no number', { nearwait: 'soon' }],
  ])('a word that it does not know changes nothing: %s', async (_name, p) => {
    await setQaNear({}, false);
    expect(await setQaNear(p, true)).toBe(false);
    expect(all()).toEqual([null, null, null, null]);
  });

  it('near=lost: every look ends with "cannot tell", also right at the gym, and the row names no metres', async () => {
    await setQaNear({ near: 'lost' }, true);
    const lost = qaNearSpot('AB23CD', 'Iron Temple');
    expect(nearAnswer(fix(0, 5), lost ? [lost] : [], true).answer).toBe('unsure');
    noteQaNear(fix(0, 5), lost ? [lost] : [], 'unsure', true);
    expect(qaNearLine()).toBe('Test build: no position, cannot tell');
    await setQaNear({}, false);
  });

  it('nearphone and nearday: a made-up phone until "real"; the new day counts once; any other build has none', async () => {
    await setQaNear({ nearphone: 'off', nearday: 'new' }, true);
    expect(qaNearPhone()).toEqual({ phone: 'exact', locationOn: false });
    expect([takeQaNearNewDay(), takeQaNearNewDay()]).toEqual([true, false]);
    await setQaNear({ nearphone: 'real' }, true);
    expect(qaNearPhone()).toBeNull();
    await setQaNear({ nearphone: 'no', nearday: 'new' }, true);
    await setQaNear({}, false);
    expect(qaNearPhone()).toBeNull();
    expect(takeQaNearNewDay()).toBe(false);
  });

  it('the line of the row: the nearest spot, no error, no position', async () => {
    await setQaNear(LINK, true);
    const other: NearSpot = { ...SPOT, code: 'ZZ99ZZ', lat: north(5000) };
    noteQaNear(fix(4000, null), [SPOT, other], 'unsure', true);
    expect(qaNearLine()).toBe('Test build: 1000 m away, error unknown, cannot tell');
    noteQaNear(null, [SPOT], 'unsure', true);
    expect(qaNearLine()).toBe('Test build: no position, cannot tell');
    await setQaNear({}, false);
  });
});
