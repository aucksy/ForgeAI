/** F150: "Pause my plan" / "Renew my plan" - reading the server, checking the dates, the words. */
import { describe, expect, it } from 'vitest';

import { BANNED_MEMBER_WORDS } from '@/lib/words';
import {
  answeredSince,
  askAnswerFromRow,
  decidedIds,
  isNoPlanYet,
  pauseDays,
  pauseLines,
  pauseMessageText,
  pauseNow,
  pauseProblem,
  planLength,
  planRequestButtons,
  planRequestFromRow,
  planRequestsFromRow,
  PLAN_REQUEST_WORDS,
  refusedWords,
  renewWords,
  requestLine,
  requestWhat,
  takeBackLine,
  takeBackQuestion,
  takeBackResult,
  tapPauseDay,
  type PlanPause,
  type PlanRequest,
} from '@/shop/planRequest';

const TODAY = '2026-10-30';

const freeze = (over: Partial<PlanRequest> = {}): PlanRequest => ({
  id: 'r1', kind: 'freeze', from: '2026-11-03', to: '2026-11-09', planName: null, status: 'pending', startsOn: null, endsOn: null, ...over,
});
const renew = (over: Partial<PlanRequest> = {}): PlanRequest => ({
  id: 'r2', kind: 'renew', from: null, to: null, planName: 'Gold 3 months', status: 'pending', startsOn: null, endsOn: null, ...over,
});

describe('reading the server', () => {
  const row = {
    ok: true,
    day: TODAY,
    plans: [
      { id: 'pl-gold', name: 'Gold 3 months', durationUnit: 'month', durationCount: 3 },
      { id: 'pl-year', name: 'Yearly', durationUnit: 'year', durationCount: 1 },
      { id: '', name: 'No id' },
      'junk',
    ],
    requests: [
      { id: 'a', kind: 'freeze', from: '2026-11-03', to: '2026-11-09', status: 'pending' },
      { id: 'b', kind: 'renew', planName: 'Gold 3 months', status: 'approved', startsOn: '2027-01-24', endsOn: '2027-04-23' },
      { id: 'c', kind: 'freeze', status: 'pending' },
      { id: 'd', kind: 'gift', status: 'pending' },
    ],
  };

  it('keeps the plans and requests it can read, drops the rest', () => {
    const a = planRequestsFromRow(row);
    expect(a?.ok).toBe(true);
    if (!a?.ok) return;
    expect(a.day).toBe(TODAY);
    expect(a.plans).toEqual([
      { id: 'pl-gold', name: 'Gold 3 months', length: '3 months', priceP: null },
      { id: 'pl-year', name: 'Yearly', length: '1 year', priceP: null },
    ]);
    expect(a.requests.map((r) => r.id)).toEqual(['a', 'b']);
    expect(a.requests[1]).toMatchObject({ kind: 'renew', from: null, endsOn: '2027-04-23' });
  });

  it('an identity problem comes back as such; a broken answer as null', () => {
    expect(planRequestsFromRow({ error: 'NO_PHONE', gymName: 'X' })).toEqual({ ok: false, problem: 'NO_PHONE' });
    expect(planRequestsFromRow({ ok: true })).toBeNull();
    expect(planRequestsFromRow(null)).toBeNull();
    expect(planRequestsFromRow([{ ok: true, day: TODAY }])).toEqual({ ok: true, day: TODAY, plans: [], requests: [], pause: null });
  });

  it('a request needs an id, a kind and a status; a pause needs both days', () => {
    expect(planRequestFromRow({ id: 'x', kind: 'renew', status: 'declined' })?.status).toBe('declined');
    expect(planRequestFromRow({ id: 'x', kind: 'freeze', from: '2026-11-03', status: 'pending' })).toBeNull();
    expect(planRequestFromRow({ kind: 'renew', status: 'pending' })).toBeNull();
    expect(planRequestFromRow({ id: 'x', kind: 'renew', status: 'maybe' })).toBeNull();
  });

  it('the answer to a new request: the request, or the refusal code', () => {
    expect(askAnswerFromRow({ ok: true, request: { id: 'n', kind: 'renew', status: 'pending' } })).toMatchObject({ ok: true, request: { id: 'n' } });
    expect(askAnswerFromRow({ error: 'ALREADY_ASKED' })).toEqual({ ok: false, refused: 'ALREADY_ASKED' });
    expect(askAnswerFromRow({ ok: true })).toBeNull();
  });

  it('plan lengths', () => {
    expect(planLength('month', 1)).toBe('1 month');
    expect(planLength('day', 15)).toBe('15 days');
    expect(planLength('week', 0)).toBe('');
    expect(planLength('fortnight', 2)).toBe('');
  });
});

describe('picking the pause days', () => {
  it('first tap starts, second ends, a tap before the start starts again, a third tap starts over', () => {
    let s = tapPauseDay(null, null, '2026-11-03');
    expect(s).toEqual({ from: '2026-11-03', to: null });
    s = tapPauseDay(s.from, s.to, '2026-11-01');
    expect(s).toEqual({ from: '2026-11-01', to: null });
    s = tapPauseDay(s.from, s.to, '2026-11-09');
    expect(s).toEqual({ from: '2026-11-01', to: '2026-11-09' });
    expect(tapPauseDay(s.from, s.to, '2026-12-01')).toEqual({ from: '2026-12-01', to: null });
    // One day is a pause too.
    expect(tapPauseDay('2026-11-03', null, '2026-11-03')).toEqual({ from: '2026-11-03', to: '2026-11-03' });
  });

  it('counts both the first and the last day', () => {
    expect(pauseDays('2026-11-03', '2026-11-09')).toBe(7);
    expect(pauseDays('2026-11-03', '2026-11-03')).toBe(1);
  });

  it('the same limits as the server', () => {
    expect(pauseProblem(null, null, TODAY)).toBe(PLAN_REQUEST_WORDS.pickStart);
    expect(pauseProblem('2026-11-03', null, TODAY)).toBe(PLAN_REQUEST_WORDS.pickEnd);
    expect(pauseProblem('2026-10-29', '2026-11-03', TODAY)).toBe(PLAN_REQUEST_WORDS.startPast);
    expect(pauseProblem('2027-01-29', '2027-02-03', TODAY)).toBe(PLAN_REQUEST_WORDS.startFar);
    expect(pauseProblem('2027-01-28', '2027-02-03', TODAY)).toBeNull();
    expect(pauseProblem('2026-11-09', '2026-11-03', TODAY)).toBe(PLAN_REQUEST_WORDS.endBeforeStart);
    expect(pauseProblem(TODAY, '2027-10-29', TODAY)).toBeNull();
    expect(pauseProblem(TODAY, '2027-10-30', TODAY)).toBe(PLAN_REQUEST_WORDS.tooLong);
  });
});

describe('the card', () => {
  const answer = (requests: PlanRequest[], plans = [{ id: 'pl', name: 'Gold', length: '3 months' }], pause: PlanPause | null = null) => ({ ok: true as const, day: TODAY, plans, requests, pause });

  it('both buttons when nothing waits; each hides while its own kind waits', () => {
    expect(planRequestButtons(answer([]), true)).toEqual({ pause: true, renew: true });
    expect(planRequestButtons(answer([freeze()]), true)).toEqual({ pause: false, renew: true });
    expect(planRequestButtons(answer([renew()]), true)).toEqual({ pause: true, renew: false });
    // R-1206 (F401): an approved pause that is not over takes no second one (it would add the days twice).
    expect(planRequestButtons(answer([freeze({ status: 'approved' })]), true)).toEqual({ pause: false, renew: true });
    expect(planRequestButtons(answer([freeze({ status: 'approved', from: '2026-10-20', to: TODAY })]), true).pause).toBe(false);
    expect(planRequestButtons(answer([freeze({ status: 'approved', from: '2026-10-20', to: '2026-10-29' })]), true).pause).toBe(true);
    expect(planRequestButtons(answer([freeze({ status: 'declined' })]), true).pause).toBe(true);
    expect(planRequestButtons(answer([], undefined, { from: '2026-11-03', to: '2026-11-09' }), true)).toEqual({ pause: false, renew: true });
  });

  it('no pause without a running plan; no renew without a plan to pick; nothing on a missing or problem answer', () => {
    expect(planRequestButtons(answer([]), false)).toEqual({ pause: false, renew: true });
    expect(planRequestButtons(answer([], []), true)).toEqual({ pause: true, renew: false });
    expect(planRequestButtons(null, true)).toEqual({ pause: false, renew: false });
    expect(planRequestButtons({ ok: false, problem: 'NO_PHONE' }, true)).toEqual({ pause: false, renew: false });
  });

  it('R-917: "Choose a plan" on "No plan yet"; "Renew my plan" once a plan ran, runs or waits', () => {
    const none = { current: null, next: null, lastEndedOn: null, pass: null };
    expect(isNoPlanYet(none)).toBe(true);
    expect(isNoPlanYet({ ...none, lastEndedOn: '2026-09-01' })).toBe(false);
    expect(isNoPlanYet({ ...none, next: { planName: 'Gold', startsOn: '2026-11-05', endsOn: '2027-02-04' } })).toBe(false);
    expect(isNoPlanYet({ ...none, current: { planName: 'Gold' } })).toBe(false);
    expect(isNoPlanYet({ ...none, pass: 'FITPASS' })).toBe(false);
    expect(renewWords(true)).toEqual({ button: 'Become a member', title: 'Choose a plan' }); // R-1014: prototype noplan
    expect(renewWords(false)).toEqual({ button: 'Renew my plan', title: 'Renew my plan' });
    // The button still shows only when the gym has plans to pick (the no-plan member has no running plan).
    expect(planRequestButtons(answer([]), false).renew).toBe(true);
    expect(planRequestButtons(answer([], []), false).renew).toBe(false);
  });

  it('the lines: waiting, done, not done', () => {
    expect(requestWhat(freeze(), TODAY)).toBe('Pause 3 Nov to 9 Nov (7 days)');
    expect(requestLine(freeze(), TODAY)).toBe('Pause 3 Nov to 9 Nov (7 days). Request sent. The desk will confirm.');
    expect(requestLine(renew(), TODAY)).toBe('Renew: Gold 3 months. Request sent. The desk will confirm.');
    expect(requestLine(freeze({ status: 'approved', endsOn: '2027-01-25' }), TODAY)).toBe('The desk approved your pause. Your plan now ends 25 Jan 2027.');
    expect(requestLine(freeze({ status: 'approved' }), TODAY)).toBe('The desk approved your pause and added the days to your plan.');
    expect(requestLine(renew({ status: 'approved', startsOn: '2027-01-26', endsOn: '2027-04-25' }), TODAY)).toBe(
      'Renewed: Gold 3 months, 26 Jan 2027 to 25 Apr 2027. Pay at the desk if you have not yet.',
    );
    expect(requestLine(renew({ status: 'declined' }), TODAY)).toBe('Renew: Gold 3 months. The desk could not do this request. Please ask them.');
  });

  it('"Got it" marks only the answered ones as read', () => {
    expect(decidedIds(answer([freeze(), renew({ status: 'approved' }), freeze({ id: 'r3', status: 'declined' })]))).toEqual(['r2', 'r3']);
    expect(decidedIds(null)).toEqual([]);
  });

  it('every refusal has its own words, and an unknown one falls back', () => {
    for (const code of ['ALREADY_ASKED', 'TOO_MANY', 'NO_PLAN', 'BAD_PLAN', 'BAD_DATES', 'SUSPENDED']) {
      expect(refusedWords(code)).not.toBe(PLAN_REQUEST_WORDS.failed);
    }
    expect(refusedWords('SOMETHING_NEW')).toBe(PLAN_REQUEST_WORDS.failed);
  });

  it('the words never use a banned member word', () => {
    const all = [
      ...Object.values(PLAN_REQUEST_WORDS),
      ...['ALREADY_ASKED', 'TOO_MANY', 'NO_PLAN', 'BAD_PLAN', 'BAD_DATES', 'SUSPENDED'].map(refusedWords),
      requestLine(freeze({ status: 'approved' }), TODAY),
      requestLine(renew({ status: 'approved' }), TODAY),
      requestLine(renew({ status: 'declined' }), TODAY),
    ].join(' ');
    for (const banned of BANNED_MEMBER_WORDS) expect(all, banned.word).not.toMatch(banned.re);
  });
});

describe('R-1206 (F401): the pause stays on the card until its last day', () => {
  const PAUSE: PlanPause = { from: '2026-11-03', to: '2026-11-09' };
  const read = (pause: unknown) => {
    const a = planRequestsFromRow({ ok: true, day: TODAY, plans: [], requests: [], pause });
    return a?.ok ? a.pause : 'not read';
  };

  it('reads the pause of the server; an old server or one that cannot be read is no pause', () => {
    expect(read(PAUSE)).toEqual(PAUSE);
    expect(read({ from: TODAY, to: TODAY })).toEqual({ from: TODAY, to: TODAY });
    for (const bad of [undefined, null, 'x', {}, { from: '2026-11-03' }, { from: '3 Nov', to: '9 Nov' }, { from: '2026-11-09', to: '2026-11-03' }]) expect(read(bad)).toBeNull();
  });

  it('starts later, runs, its last day, the day after', () => {
    const ask = 'To change this pause, ask the front desk.';
    expect(pauseLines(PAUSE, TODAY)).toEqual(['Your plan will be paused from 3 Nov to 9 Nov.', ask]);
    expect(pauseLines({ from: '2026-11-03', to: '2026-11-03' }, TODAY)).toEqual(['Your plan will be paused on 3 Nov.', ask]);
    expect(pauseLines(PAUSE, '2026-11-03')).toEqual(['Your plan is paused until 9 Nov.', ask]);
    expect(pauseLines(PAUSE, '2026-11-09')).toEqual(['Your plan is paused until 9 Nov.', ask]);
    expect(pauseLines(PAUSE, '2026-11-10')).toEqual([]);
    expect(pauseLines(null, TODAY)).toEqual([]);
    expect(pauseLines({ from: '2026-12-28', to: '2027-01-05' }, '2026-12-30')[0]).toBe('Your plan is paused until 5 Jan 2027.');
  });

  it('R-1206: which pause gets "Message your gym", and its ready text', () => {
    const ok = (over: object) => ({ ok: true, day: TODAY, plans: [], requests: [], pause: null, ...over }) as unknown as Parameters<typeof pauseNow>[0];
    const asked = { id: 'r', kind: 'freeze', from: PAUSE.from, to: PAUSE.to, planName: null, status: 'approved', startsOn: null, endsOn: null };
    expect(pauseNow(ok({ pause: PAUSE }), true)).toEqual(PAUSE);
    // An old server sends no pause: the approved request has the two days. A waiting or a declined one is no pause.
    expect(pauseNow(ok({ requests: [asked] }), true)).toEqual(PAUSE);
    expect(pauseNow(ok({ requests: [{ ...asked, status: 'pending' }] }), true)).toBeNull();
    expect(pauseNow(ok({ requests: [{ ...asked, status: 'declined' }] }), true)).toBeNull();
    // The day after the last day, no plan, no answer: nothing.
    expect(pauseNow(ok({ pause: PAUSE, day: PAUSE.to }), true)).toEqual(PAUSE);
    expect(pauseNow(ok({ pause: PAUSE, day: '2026-11-10' }), true)).toBeNull();
    expect(pauseNow(ok({ pause: PAUSE }), false)).toBeNull();
    expect(pauseNow(null, true)).toBeNull();
    expect(pauseMessageText(PAUSE, TODAY)).toBe('My plan will be paused from 3 Nov to 9 Nov. I want to change this pause. Is that possible?');
    expect(pauseMessageText({ from: '2026-11-03', to: '2026-11-03' }, TODAY)).toBe('My plan will be paused on 3 Nov. I want to change this pause. Is that possible?');
    expect(pauseMessageText(PAUSE, '2026-11-05')).toBe('My plan is paused until 9 Nov. I want to start again earlier. Is that possible?');
  });
});

describe('R-1206 (F403): take back my request', () => {
  it('asks first; a paid request says where the money is', () => {
    expect(takeBackQuestion(false)).toEqual({
      title: 'Take back your request?',
      body: 'The desk will not see it any more. You can ask again later.',
      confirmLabel: 'Yes, take it back',
      cancelLabel: 'Keep my request',
    });
    expect(takeBackQuestion(true).body).toBe('You already paid for this request. The desk still sees your payment. Ask the front desk about your money.');
  });

  it.each([
    // the request in the fresh list, what the call said, the result
    ['waits still', [freeze()], true, 'failed'],
    ['waits still, no answer', [freeze()], null, 'failed'],
    ['approved', [freeze({ status: 'approved' })], false, 'answered'],
    ['declined, no answer', [freeze({ status: 'declined' })], null, 'answered'],
    ['gone, the call took it', [renew()], true, 'taken'],
    ['gone, the answer was lost', [], null, 'taken'],
    ['gone, but not by the call', [], false, 'answered'],
    ['no fresh list, the call took it', null, true, 'taken'],
    ['no fresh list, not taken', null, false, 'failed'],
    ['no fresh list, no answer', null, null, 'failed'],
  ] as const)('%s', (_name, fresh, cancelled, want) => {
    expect(takeBackResult('r1', fresh, cancelled)).toBe(want);
  });

  it('a line for each result; "check your internet" only when the internet failed', () => {
    expect(takeBackLine('taken', true)).toBe('Your request is taken back.');
    expect(takeBackLine('answered', false)).toBe('The desk already answered this request.');
    expect(takeBackLine('failed', true)).toBe('We could not take it back. Check your internet and try again.');
    expect(takeBackLine('failed', false)).toBe('We could not take it back. Please ask the front desk.');
  });

  it('finds the requests that the desk answered since the read before', () => {
    expect(answeredSince([freeze(), renew()], [freeze({ status: 'approved' }), renew()])).toEqual(['answer:r1:approved']);
    expect(answeredSince([freeze()], [])).toEqual([]);
    expect(answeredSince([], [freeze({ status: 'approved' })])).toEqual([]);
    expect(answeredSince([freeze({ status: 'approved' })], [freeze({ status: 'approved' })])).toEqual([]);
  });
});
