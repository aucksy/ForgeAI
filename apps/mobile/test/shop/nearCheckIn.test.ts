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
  handReason,
  indiaDay,
  nearAnswer,
  nearLineText,
  nearSheet,
  scanOffer,
  scanOfferWords,
  shouldLook,
  spotsStillGood,
  type AskState,
  type LookState,
  type NearAsk,
  type OfferState,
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
const YES: NearAsk = { day: '2026-12-20', yesDay: '2026-12-27', again: false };
const OWNER = { memberId: 'm1', account: 'a1' };
const BASE: AskState = {
  spots: [SPOT],
  under18: false,
  demo: false,
  memberId: 'm1',
  account: 'a1',
  owner: OWNER,
  ask: YES,
  phone: 'exact',
  locationOn: true,
  workout: { startedAt: START, correcting: false },
  tried: null,
  newest: null,
  doneDay: null,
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
  const DAY = '2026-12-28';

  it('the first workout after the gym set its spot: the sheet, once, whatever the phone says after it', () => {
    expect(askState(NOT_ASKED)).toEqual({ sheet: true });
    for (const phone of ['exact', 'rough', 'no'] as const) {
      const ask = askAfterSheet(null, phone, DAY);
      expect(ask).toEqual({ day: DAY, yesDay: phone === 'no' ? null : DAY, again: false });
      expect(askState({ ...BASE, ask, phone })).toEqual({ sheet: false });
    }
  });

  it('the words of the sheet', () => {
    expect(nearSheet('Iron Temple')).toEqual({
      title: 'Check in without the QR scan',
      text: 'Allow location, and your gym visit is saved with your workout at Iron Temple. Your location stays on this phone. Your gym sees only that you came, and when.',
      button: 'Continue',
    });
  });

  it('no sheet with no workout, in a past workout or an edit', () => {
    expect(askState({ ...NOT_ASKED, workout: null }).sheet).toBe(false);
    expect(askState({ ...NOT_ASKED, workout: { startedAt: START, correcting: true } }).sheet).toBe(false);
  });

  it.each([
    ['no spot', { spots: [] }],
    ['under 18', { under18: true }],
    ['sample data', { demo: true }],
    ['signed out', { account: null }],
    ['another person signed in', { account: 'a2' }],
  ])('nobody to ask: %s = no sheet', (_name, change) => {
    expect(askState({ ...NOT_ASKED, ...change }).sheet).toBe(false);
  });

  it('a yes for one time, over: the sheet comes one more time, then never', () => {
    const once = askAfterSheet(null, 'exact', DAY);
    expect(askState({ ...BASE, ask: once, phone: 'no' }).sheet).toBe(true);
    const second = askAfterSheet({ ...once, nearOnce: true, farSaid: 2 }, 'exact', '2026-12-30');
    // What this phone knows about the gym stays.
    expect(second).toEqual({ day: '2026-12-30', yesDay: '2026-12-30', again: true, nearOnce: true, farSaid: 2 });
    expect(askState({ ...BASE, ask: second, phone: 'no' }).sheet).toBe(false);
  });

  it('a yes that was seen on a later day too: the member changed the settings, so no sheet', () => {
    const once = askAfterSheet(null, 'exact', '2026-12-27');
    expect(askSeen(once, 'no', DAY)).toBe(once);
    expect(askSeen(once, 'exact', '2026-12-27')).toBe(once);
    const later = askSeen(once, 'rough', DAY);
    expect(later?.yesDay).toBe(DAY);
    expect(askState({ ...BASE, ask: later, phone: 'no' }).sheet).toBe(false);
    expect(askSeen(null, 'exact', DAY)).toBeNull();
  });
});

describe('the QR offer after a save (D8)', () => {
  const NOW = START + HOUR;
  const { workout: _none, ...REST } = BASE;
  const S: OfferState = { ...REST, saidDay: null };
  const tried = (looks: number, more: object = {}) => ({ startedAt: START, looks, nearAt: null, unsure: false, ...more });
  const offer = (change: Partial<OfferState> = {}, t: Parameters<typeof scanOffer>[1] = tried(2, { unsure: true })) => scanOffer({ ...S, ...change }, t, NOW);

  it.each([
    ['the gym has no spot', { spots: [] }],
    ['under 18', { under18: true }],
    ['sample data', { demo: true }],
    ['signed out', { account: null }],
    ['another person signed in', { account: 'a2' }],
    ['the day has its visit', { doneDay: '2026-12-28' }],
    ['the offer was on the screen on this day', { saidDay: '2026-12-28' }],
  ])('no offer: %s, asked before or not', (_name, change) => {
    expect(offer(change)).toBeNull();
    expect(offer({ ...change, ask: null })).toBeNull();
    expect(offer({ ...change, phone: 'no' })).toBeNull();
  });

  it('the visit or the offer of the day before takes nothing away', () => {
    expect(offer({ doneDay: '2026-12-27', saidDay: '2026-12-27' })).toBe('not-found');
  });

  it('the first row that is true wins', () => {
    expect(offer({ ask: null, locationOn: false, phone: 'no' })).toBe('not-asked');
    expect(offer({ locationOn: false, phone: 'no' })).toBe('location-off');
    expect(offer({ locationOn: false })).toBe('location-off');
    expect(offer({ phone: 'no' })).toBe('refused');
    expect(offer({ phone: 'rough' })).toBe('rough');
  });

  it('a look could not tell, or no look was finished', () => {
    expect(offer({}, tried(2, { unsure: true }))).toBe('not-found');
    expect(offer({}, tried(1, { unsure: true }))).toBe('not-found');
    expect(offer({}, tried(0))).toBe('not-found');
    expect(offer({}, null)).toBe('not-found');
  });

  it('every look was far: at most 3 times, and never after this phone was near', () => {
    expect(offer({}, tried(1))).toBe('far');
    expect(offer({ ask: { ...YES, farSaid: 2 } }, tried(2))).toBe('far');
    expect(offer({ ask: { ...YES, farSaid: 3 } }, tried(2))).toBeNull();
    expect(offer({ ask: { ...YES, nearOnce: true } }, tried(2))).toBeNull();
  });

  it('a look was near: never an offer, also when the other look could not tell or the phone says no by now', () => {
    expect(offer({}, tried(2, { nearAt: START, unsure: true }))).toBeNull();
    expect(offer({ phone: 'no' }, tried(1, { nearAt: START }))).toBeNull();
  });

  it('the words and the buttons of each kind', () => {
    const w = (...a: [Parameters<typeof scanOfferWords>[0], Parameters<typeof scanOfferWords>[2]?]) => scanOfferWords(a[0], 'Iron Temple', a[1]);
    expect(w('not-asked')).toEqual({ text: 'At the gym? Scan the QR to check in.', buttons: ['Scan QR'] });
    expect(w('far')).toEqual({ text: 'At the gym? Scan the QR to check in.', buttons: ['Scan QR'] });
    expect(w('refused')).toEqual({ text: 'At the gym? Scan the QR, so your visit counts. Or allow location, and your visit is saved with your workout.', buttons: ['Scan QR', 'Allow location'] });
    expect(w('location-off')).toEqual({ text: 'Location is off on this phone. At the gym? Scan the QR, so your visit counts.', buttons: ['Scan QR'] });
    expect(w('rough')).toEqual({ text: 'Your phone shares only a rough location, so we cannot see that you are at the gym. Scan the QR to check in, or turn on precise location in the phone settings.', buttons: ['Scan QR', 'Open settings'] });
    expect(w('not-found')).toEqual({ text: 'We could not find your location. At the gym? Scan the QR to check in.', buttons: ['Scan QR'] });
    expect(w('allowed')).toEqual({ text: 'Location is on. Your next workout at Iron Temple counts when you save it. At the gym now? Scan the QR to check in.', buttons: ['Scan QR'] });
  });

  it('why to check in by hand: only "refused" and "location off" say it', () => {
    const challenge = "To take part in your gym's challenge, check in by hand: scan the QR at your gym.";
    const own = "For your gym's workout offer, check in by hand: scan the QR at your gym.";
    const text = (k: Parameters<typeof scanOfferWords>[0], why: Parameters<typeof scanOfferWords>[2]) => scanOfferWords(k, 'Iron Temple', why).text;
    expect(text('refused', 'challenge')).toBe(`MettleUp cannot see your location. ${challenge}`);
    expect(text('refused', 'offer')).toBe(`MettleUp cannot see your location. ${own}`);
    expect(text('location-off', 'challenge')).toBe(`Location is off on this phone. ${challenge}`);
    expect(text('location-off', 'offer')).toBe(`Location is off on this phone. ${own}`);
    for (const k of ['not-asked', 'rough', 'not-found', 'far', 'allowed'] as const) expect(text(k, 'challenge')).toBe(text(k, 'plain'));
  });

  it('an offer that counts only the desk: its own words in every kind, and no "Scan QR"', () => {
    const buttons = { refused: ['Allow location'], rough: ['Open settings'] } as Record<string, string[]>;
    for (const k of ['not-asked', 'refused', 'far', 'location-off', 'rough', 'not-found', 'allowed'] as const) {
      expect(scanOfferWords(k, 'Iron Temple', 'desk')).toEqual({ text: `${k === 'allowed' ? 'Location is on. ' : ''}At the gym? For your workout offer, check in at the desk.`, buttons: buttons[k] ?? [] });
    }
  });
});

describe('what each server answer does (D9)', () => {
  const NONE = { datesAgain: false, reminders: false, letGo: false, featureOff: false, spotAgain: false, retryMs: null };
  const ok = (alreadyIn: boolean, planOk: boolean | null) => ({ ok: true as const, data: { ok: true as const, alreadyIn, planOk, gymName: 'Iron Temple', day: '2026-12-28' } });
  const said = (problem: 'TOO_MANY' | 'TOO_OLD' | 'OTHER_GYM' | 'SPOT_OFF' | 'NOT_SURE') => ({ ok: true as const, data: { ok: false as const, problem } });
  const failed = (kind: 'offline' | 'timeout' | 'other' | 'SUSPENDED' | 'BAD_KEY' | 'TOO_MANY' | 'BUSY') => ({ ok: false as const, error: { kind } });

  it('a new visit: the line, the day is done, the offer dates and the reminders go again', () => {
    expect(afterAnswer(ok(false, true))).toEqual({ ...NONE, keep: false, dayDone: true, line: 'saved', datesAgain: true, reminders: true });
    expect(afterAnswer(ok(false, null)).line).toBe('saved');
    expect(afterAnswer(ok(false, false))).toEqual({ ...NONE, keep: false, dayDone: true, line: 'plan-ended', datesAgain: true, reminders: true });
  });

  it('already in: "checked in", also with no plan; the day is done, and nothing is sent again', () => {
    expect(afterAnswer(ok(true, true))).toEqual({ ...NONE, keep: false, dayDone: true, line: 'saved' });
    expect(afterAnswer(ok(true, false)).line).toBe('saved');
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
    ['SPOT_OFF', said('SPOT_OFF'), true],
    ['NOT_SURE', said('NOT_SURE'), true],
    ['OTHER_GYM', said('OTHER_GYM'), true],
    ['TOO_OLD', said('TOO_OLD'), false],
    ['a paused gym', failed('SUSPENDED'), false],
  ])('dropped, and the day is done: %s; the spot is read again: %s', (_name, answer, spotAgain) => {
    expect(afterAnswer(answer)).toEqual({ ...NONE, keep: false, dayDone: true, line: 'gone', spotAgain });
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

  describe('why to check in by hand (his words of 27 Dec)', () => {
    const NOW = at(`${TODAY}T19:00:00`);
    const board = (challenge: object | null, more: object = {}) => ({ memberKey: 'key-1', at: NOW - HOUR, challenge: challenge && { measure: 'checkins' as const, endsOn: TODAY, ...challenge }, ...more });
    const kept = (o: OffersAnswer, age = HOUR) => ({ answer: o, at: NOW - age });
    const why = (b: Parameters<typeof handReason>[0]['board'], o: Parameters<typeof handReason>[0]['offer'] = null) =>
      handReason({ board: b, offer: o, consent, memberKey: 'key-1', memberId: 'm1', today: TODAY, now: NOW });
    const counts = offer({ countAppCheckins: true });

    it.each([
      ['a visits challenge that runs, on its last day', board({ endsOn: TODAY }), null, 'challenge'],
      ['a visits challenge that comes', board({ startsOn: '2027-01-01', endsOn: '2027-01-31' }), null, 'challenge'],
      ['a visits challenge that has ended', board({ endsOn: '2026-12-27' }), null, 'plain'],
      ['a workouts challenge', board({ measure: 'workouts' as const }), null, 'plain'],
      ['no challenge', board(null), null, 'plain'],
      ['nothing is kept', null, null, 'plain'],
      ['the kept board is 48 hours old', board({ endsOn: '2027-01-31' }, { at: NOW - 48 * HOUR }), null, 'challenge'],
      ['the kept board is 49 hours old', board({ endsOn: '2027-01-31' }, { at: NOW - 49 * HOUR }), null, 'plain'],
      ['the board of another gym', board({}, { memberKey: 'key-0' }), null, 'plain'],
      ['an offer that counts the QR', null, kept(counts), 'offer'],
      ['a challenge and an offer: the challenge', board({}), kept(counts), 'challenge'],
      ['the kept offer is 49 hours old', null, kept(counts, 49 * HOUR), 'plain'],
      ['the window of the offer is over', null, kept(offer({ countAppCheckins: true }, { windowEndsOn: '2026-12-27' })), 'plain'],
      ['the free days are earned already', null, kept(offer({ countAppCheckins: true }, { earned: true })), 'plain'],
      ['an offer that counts only the desk: its own words win', board({}), kept(offer()), 'desk'],
      ['such an offer that is over', board({}), kept(offer({}, { windowEndsOn: '2026-12-27' })), 'challenge'],
    ] as const)('%s', (_name, b, o, want) => {
      expect(why(b, o)).toBe(want);
    });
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
