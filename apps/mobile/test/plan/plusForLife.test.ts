/**
 * R-1405 (F617): MettleUp Plus free for life for the first 200 members with 4 workouts. The rules on the phone: who has
 * Plus with the gift, which workouts count, when the phone asks, the quiet lines, and what is kept. The scenario titles of
 * openspec/changes/plus-for-life are named where a test proves one.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { memberAccess, planAddDays, type MemberPlanFacts } from '@forgeai/theme';

const h = vi.hoisted(() => ({ items: new Map<string, string>(), iphone: false }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => h.items.get(k) ?? null,
    setItem: async (k: string, v: string) => void h.items.set(k, v),
    removeItem: async (k: string) => void h.items.delete(k),
  },
}));
vi.mock('@/lib/onIphone', () => ({ onIphone: () => h.iphone }));

import {
  accessOf,
  cleanPlan,
  connectCardShown,
  EMPTY_PLAN,
  planCards,
  planLabelShown,
  QA_LIFE_BY,
  qaPlanFrom,
  type PlanBlob,
  type PlanGiftAsk,
} from '@/plan/memberPlan';
import {
  applyQaPlan,
  dropGiftUnless,
  forgetOnErase,
  lifeLineDrawn,
  lifePageDue,
  lifeShown,
  noteLifeAnswer,
  setQaPlanBuild,
  useMemberPlan,
} from '@/plan/memberPlanStore';
import {
  countsForLife,
  lifeAskAgain,
  lifeAskDue,
  lifeAskRows,
  lifeCounted,
  lifeLineFor,
  plusLifeMayShow,
  readLifeAnswer,
  type LifeRow,
} from '@/plan/plusForLife';
import { qaLifeAnswer, qaLifeSet, setQaLife } from '@/plan/plusForLifeQa';
import { accessLine, LIFE, LIFE_CARD, LIFE_TAKEN, lifeBest, lifeLine, lifeMore, planSubLine, plusPaidLines } from '@/plan/planWords';
import { plusWords } from '@/onboarding/plusWords';
import { verifyPromptShows } from '@/shop/verifyPrompt';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** A whole minute, so each case adds its own milliseconds. */
const T0 = Date.UTC(2026, 11, 24, 6, 0, 0);
const LIVE = 12_345; // 12.345 s after the minute: a live start

const facts = (p: Partial<MemberPlanFacts> = {}): MemberPlanFacts => ({
  today: '2026-12-28',
  gateOn: true,
  trialStartedOn: '2026-12-20',
  bought: null,
  staff: null,
  gym: null,
  ...p,
});
const gift = { givenOn: '2026-12-28' };

describe('who has Plus: the gift stands after bought and before the free month', () => {
  it('staff, gym and bought win over the gift', () => {
    expect(memberAccess(facts({ gift, staff: { gymName: 'Iron' } })).why).toBe('staff');
    expect(memberAccess(facts({ gift, gym: { gymName: 'Iron', endsOn: '2027-01-31', lockAfterEnd: null } })).why).toBe('gym');
    expect(memberAccess(facts({ gift, bought: { option: 'yearly', checkedOn: '2026-12-20' } })).why).toBe('bought');
    expect(memberAccess(facts({ gift, gateOn: false })).why).toBe('off');
  });
  it('the gift wins over the free month and Basic', () => {
    expect(memberAccess(facts({ gift }))).toEqual({ all: true, why: 'gift' });
    expect(memberAccess(facts({ gift, trialStartedOn: '2026-01-01' }))).toEqual({ all: true, why: 'gift' });
  });
  it('the member leaves the gym or the plan ends: a gym plan past its 7 extra days gives the gift', () => {
    expect(memberAccess(facts({ gift, gym: { gymName: 'Iron', endsOn: '2026-12-01', lockAfterEnd: true } })).why).toBe('gift');
  });
  it('a long time with no internet: day 400 is still the gift', () => {
    expect(memberAccess(facts({ gift, today: planAddDays('2026-12-28', 400) }))).toEqual({ all: true, why: 'gift' });
  });
  it('still works: every other plan: no gift answers as before', () => {
    expect(memberAccess(facts()).why).toBe('trial');
    expect(memberAccess(facts({ gift: null, trialStartedOn: '2026-01-01' })).why).toBe('free');
  });
});

const kept = (p: Partial<PlanBlob> = {}): PlanBlob => ({ ...EMPTY_PLAN, trialStartedOn: '2026-01-01', ...p });
const mine = { by: 'me', givenOn: '2026-12-28' };

describe('the kept record', () => {
  it('a record from before this version loads as before, with no gift', () => {
    const old = { trialStartedOn: '2026-12-01', bought: null, staff: null, gym: null, seenSoon: null, seenEnded: null, qaGateOn: false, qaToday: null, serverDay: '2026-12-27' };
    expect(cleanPlan(old)).toEqual({ ...EMPTY_PLAN, trialStartedOn: '2026-12-01', serverDay: '2026-12-27' });
  });
  it('damaged values load as nothing', () => {
    const bad = cleanPlan({ gift: { by: '', givenOn: '2026-12-28' }, giftShow: true, giftTold: true, giftAsk: { by: 'me', state: 'maybe', since: '2026-12-01', at: 5 }, lifePromise: 'yes', lifeFrom: 'now' });
    expect(bad).toEqual(EMPTY_PLAN);
    expect(cleanPlan({ gift: { by: 'me', givenOn: '2026-02-31' } }).gift).toBeNull();
    expect(cleanPlan({ giftAsk: { by: 'me', state: 'open', since: '2026-12-01', at: Number.NaN } }).giftAsk).toBeNull();
  });
  it('good values load the same', () => {
    const b = kept({ gift: mine, giftShow: true, giftAsk: { by: 'me', state: 'full', promise: false, since: '2026-12-01', at: 5 }, lifePromise: { by: 'me', told: true }, lifeFrom: 7 });
    expect(cleanPlan(JSON.parse(JSON.stringify(b)))).toEqual(b);
  });
  it('the PLUS pill shows, the connect card does not, and Plus is the active plan', () => {
    const a = accessOf(kept({ gift: mine }), '2026-12-28', false, true);
    expect(a).toEqual({ all: true, why: 'gift' });
    expect(planLabelShown(a, false)).toBe(true);
    expect(connectCardShown(a, false)).toBe(false);
    expect(planCards(a).active).toBe('plus');
  });
  it('the 4th workout on iPhone: no word while Plus is not on iPhone', () => {
    const a = accessOf(kept({ gift: mine }), '2026-12-28', false, true, true, false);
    expect(a.why).toBe('off');
    expect(planLabelShown(a, true, false)).toBe(false);
    expect(accessOf(kept({ gift: mine }), '2026-12-28', false, true, true, true).why).toBe('gift');
  });
});

const row = (p: Partial<LifeRow> = {}): LifeRow => ({
  id: 'w1',
  source: 'manual',
  dateISO: '2026-12-24',
  startedAt: T0 + LIVE,
  endedAt: T0 + LIVE + HOUR,
  workingSets: 3,
  ...p,
});
const many = (n: number): LifeRow[] => Array.from({ length: n }, (_, i) => row({ id: `w${i}`, startedAt: T0 + LIVE + i * DAY, endedAt: T0 + LIVE + i * DAY + HOUR }));

describe('which workouts count', () => {
  const counts = (p: Partial<LifeRow>, lifeFrom: number | null = null): boolean => countsForLife(row(p), '2026-12-24', lifeFrom);
  it('a live workout counts, also one that repeats an import and one with sets logged on the watch', () => expect(counts({})).toBe(true));
  it('imported workouts do not count: they start on a whole second', () => {
    expect(counts({ startedAt: T0 })).toBe(false);
    expect(counts({ startedAt: T0 + 17_000 })).toBe(false);
  });
  it('typed-in past workouts do not count: they start 1 ms after a whole minute', () => {
    expect(counts({ startedAt: T0 + 1 })).toBe(false);
    expect(counts({ startedAt: T0 + 60_001 })).toBe(false);
  });
  it('each other millisecond of a second is a live start', () => {
    for (let ms = 1; ms < 1000; ms++) expect(counts({ startedAt: T0 + 5_000 + ms })).toBe(true);
    expect(counts({ startedAt: T0 + 2 })).toBe(true);
  });
  it('not from before the first day, not still open, not with warm-ups only, not a chat or demo row', () => {
    // One day of room: the first day is a day in India, and a phone far to the west has the day before.
    expect(counts({ dateISO: '2026-12-23' })).toBe(true);
    expect(counts({ dateISO: '2026-12-22' })).toBe(false);
    expect(counts({ endedAt: null })).toBe(false);
    expect(counts({ workingSets: 0 })).toBe(false);
    expect(counts({ source: 'chat' })).toBe(false);
    expect(counts({ source: 'seed' })).toBe(false);
  });
  it('delete and sign in again: a workout from before the deletion does not count', () => {
    expect(counts({}, T0 + LIVE)).toBe(false);
    expect(counts({}, T0 + LIVE - 1)).toBe(true);
  });
  it('two workouts on one day count as two', () => {
    expect(lifeCounted([row(), row({ id: 'w2', startedAt: T0 + LIVE + 2 * HOUR, endedAt: T0 + LIVE + 3 * HOUR })], '2026-12-24', null)).toHaveLength(2);
  });
  it('one bad workout does not block the gift: a repeated start and an end before its start stay out', () => {
    const rows = [...many(4), row({ id: 'copy' }), row({ id: 'bad', startedAt: T0 + LIVE + 9 * DAY, endedAt: T0 })];
    const sent = lifeAskRows(rows);
    expect(sent).toHaveLength(4);
    expect(new Set(sent.map((r) => r.s)).size).toBe(4);
    expect(sent.every((r) => r.e >= r.s)).toBe(true);
  });
  it('sends the oldest 10, each as i, s and e', () => {
    const sent = lifeAskRows([...many(14)].reverse());
    expect(sent.map((r) => r.i)).toEqual(['w0', 'w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8', 'w9']);
    expect(sent[0]).toEqual({ i: 'w0', s: T0 + LIVE, e: T0 + LIVE + HOUR });
  });
});

describe('when the phone asks (design D10, the first row that fits)', () => {
  const now = T0;
  const base = { now, askedAt: now - 5_000, counted: 1, state: null, giftKept: false, giftShow: false, giftTold: false } as const;
  const REASONS = ['start', 'front', 'finish', 'signin', 'broughtBack'] as const;
  it('a kept, shown and told gift never asks', () => {
    for (const reason of REASONS) expect(lifeAskDue({ ...base, reason, giftKept: true, giftTold: true })).toBe(false);
  });
  it('a gift whose page was shown but not told to the server asks each time', () => {
    for (const reason of REASONS) expect(lifeAskDue({ ...base, reason, giftKept: true })).toBe(true);
  });
  it('a gift not shown yet asks nothing', () => {
    for (const reason of REASONS) expect(lifeAskDue({ ...base, reason, giftKept: true, giftShow: true })).toBe(false);
  });
  it('full: at most every 24 hours, both sides', () => {
    for (const reason of REASONS) {
      expect(lifeAskDue({ ...base, reason, state: 'full', askedAt: now - DAY + 1 })).toBe(false);
      expect(lifeAskDue({ ...base, reason, state: 'full', askedAt: now - DAY })).toBe(true);
    }
  });
  it('a finish, a sign-in, brought-back workouts and the start ask at once', () => {
    for (const reason of ['finish', 'signin', 'broughtBack', 'start'] as const) expect(lifeAskDue({ ...base, reason })).toBe(true);
  });
  it('app to the front: 60 seconds with 4 or more, else 1 hour', () => {
    expect(lifeAskDue({ ...base, reason: 'front', counted: 4, askedAt: now - 59_999 })).toBe(false);
    expect(lifeAskDue({ ...base, reason: 'front', counted: 4, askedAt: now - 60_000 })).toBe(true);
    expect(lifeAskDue({ ...base, reason: 'front', counted: 3, askedAt: now - HOUR + 1 })).toBe(false);
    expect(lifeAskDue({ ...base, reason: 'front', counted: 3, askedAt: now - HOUR })).toBe(true);
    expect(lifeAskDue({ ...base, reason: 'front', askedAt: null })).toBe(true);
  });
  it('a clock that was set back never makes the phone wait', () => {
    expect(lifeAskDue({ ...base, reason: 'front', askedAt: now + DAY })).toBe(true);
  });
  it('asks again at once when 4 count now and fewer were sent', () => {
    expect(lifeAskAgain({ sent: 0, countedNow: 4 })).toBe(true);
    expect(lifeAskAgain({ sent: 4, countedNow: 6 })).toBe(false);
    expect(lifeAskAgain({ sent: 0, countedNow: 3 })).toBe(false);
  });
});

describe('the quiet lines (design D11)', () => {
  const now = T0;
  const ask = (p: Partial<PlanGiftAsk> = {}): PlanGiftAsk => ({ by: 'me', state: 'open', promise: true, since: '2026-12-01', at: now - HOUR, ...p });
  const base = {
    counted: 1,
    thisCounts: true,
    ask: ask(),
    promise: null as { by: string; told: boolean } | null,
    by: 'me' as string | null,
    now,
    access: { all: true, why: 'trial', daysLeft: 9, lastDay: '2027-01-09' } as const,
    giftKept: false,
    iphoneOff: false,
  };
  const line = (p: Partial<Parameters<typeof lifeLineFor>[0]> = {}): string | null => lifeLineFor({ ...base, ...p })?.text ?? null;
  it('after the first, second and third workout', () => {
    expect(line()).toBe('3 more workouts and MettleUp Plus is yours, free for life. 200 places.');
    expect(line({ counted: 2 })).toBe('2 more workouts and MettleUp Plus is yours, free for life. 200 places.');
    expect(line({ counted: 3 })).toBe('1 more workout and MettleUp Plus is yours, free for life. 200 places.');
  });
  it('no fresh answer: 24 hours old, off, 9 places left, another account, nobody signed in, iPhone', () => {
    expect(line({ ask: ask({ at: now - DAY + 1 }) })).not.toBeNull();
    expect(line({ ask: ask({ at: now - DAY }) })).toBeNull();
    expect(line({ ask: ask({ at: now + 1 }) })).toBeNull();
    expect(line({ ask: ask({ state: 'off', promise: false }) })).toBeNull();
    expect(line({ ask: ask({ promise: false }) })).toBeNull();
    expect(line({ by: 'other' })).toBeNull();
    expect(line({ by: null })).toBeNull();
    expect(line({ ask: null })).toBeNull();
    expect(line({ iphoneOff: true })).toBeNull();
  });
  it('not at workout 4, not for a workout that does not count, not with the gift, not for Plus bought for life', () => {
    expect(line({ counted: 4 })).toBeNull();
    expect(line({ counted: 0 })).toBeNull();
    expect(line({ thisCounts: false })).toBeNull();
    expect(line({ giftKept: true })).toBeNull();
    expect(line({ access: { all: true, why: 'bought', option: 'lifetime' } })).toBeNull();
    expect(line({ access: { all: true, why: 'bought', option: 'yearly' } })).not.toBeNull();
  });
  it('all places are taken: only to a member who saw the promise, once, any number of workouts', () => {
    const full = { ask: ask({ state: 'full', promise: false }) };
    expect(line({ ...full, promise: { by: 'me', told: false } })).toBe('All 200 places for MettleUp Plus for life are taken.');
    expect(line({ ...full, promise: { by: 'me', told: false }, counted: 5 })).toBe(LIFE_TAKEN);
    expect(line({ ...full, promise: { by: 'me', told: true } })).toBeNull();
    expect(line({ ...full, promise: null })).toBeNull();
    expect(line({ ...full, promise: { by: 'other', told: false } })).toBeNull();
    expect(line({ ...full, promise: { by: 'me', told: false }, iphoneOff: true })).toBeNull();
    expect(line({ ask: ask({ state: 'off', promise: false }), promise: { by: 'me', told: false } })).toBeNull();
  });
});

describe('the words', () => {
  it('are the words of the plan', () => {
    expect(LIFE).toMatchObject({
      title1: 'MettleUp Plus is yours.',
      title2: 'Free for life.',
      body: 'You finished 4 workouts.',
      gym: 'It stays yours when your gym plan ends.',
      less: 'See less',
      done: 'Done',
      boxTitle: 'You have a gift',
      open: 'Open your gift',
      worth: 'One-time price',
      youPay: 'You pay',
    });
    expect([LIFE.zero('₹2,499'), LIFE.zero('$29.99')]).toEqual(['₹0', 'Nothing']);
    expect(LIFE.worthSpoken('₹2,499')).toBe('One-time price, 2,499 rupees. You pay 0 rupees.');
    expect(LIFE.worthSpoken('$29.99')).toBe('One-time price, $29.99. You pay nothing.');
    expect(plusPaidLines(false)).toEqual([
      'Everything in Basic',
      'As many routines of your own as you like',
      'MettleUp on your watch',
      'Charts older than 3 months',
      'Suggested weight and reps, from your own past workouts',
      'The 1-rep max and plate calculators',
      'As many exercises of your own as you like',
    ]);
    expect(lifeLine(1)).toBe('1 more workout and MettleUp Plus is yours, free for life. 200 places.');
    expect(accessLine({ all: true, why: 'gift' }, '2026-12-28')).toBe('MettleUp Plus is yours, free for life. Every feature is open.');
    expect(planSubLine({ all: true, why: 'gift' }, '2026-12-28')).toBe('MettleUp Plus, free for life');
  });
  it('"See 2 more" opens only what the 4 tiles do not say, and counts it from the list', () => {
    expect(lifeBest(false).map((b) => b.text)).toEqual(['Suggested weights', 'MettleUp on your watch', 'Unlimited routines', 'Full chart history']);
    expect(lifeMore(false)).toEqual(['The 1-rep max and plate calculators', 'As many exercises of your own as you like']);
    expect(LIFE.more(lifeMore(false).length)).toBe('See 2 more');
  });
  it('iPhone: no watch on the page; the calculators are a tile there, so 1 thing is left and it needs no button', () => {
    expect(lifeBest(true).map((b) => b.text)).toEqual(['Suggested weights', '1-rep max and plate calculators', 'Unlimited routines', 'Full chart history']);
    expect(lifeMore(true)).toEqual(['As many exercises of your own as you like']);
  });
  it('each phone: the tiles and the opened lines are the whole Plus list, each line one time', () => {
    for (const iphone of [false, true]) {
      const said = [...lifeBest(iphone).map((b) => b.line), ...lifeMore(iphone)];
      expect([...said].sort()).toEqual([...plusPaidLines(iphone).slice(1)].sort());
    }
  });
  it('the member card names no number of members: a place of a paused gift goes to a second member', () => {
    expect(LIFE_CARD).toMatchObject({ line: 'One of our first members', spoken: 'Your MettleUp Plus card' });
    // A day alone on a bank card reads as the day it ends.
    expect(LIFE_CARD.since('30 Dec 2026')).toBe('Since 30 Dec 2026');
    for (const n of [1, 2, 3]) expect(lifeLine(n)).not.toMatch(/first \d/i);
  });
  it('joining a gym with the gift: no word that joining unlocks Plus', () => {
    const w = plusWords(false, false, true);
    expect([w.lead, w.verified, w.verifyTitle, w.verifyLeadPre('Iron'), w.verifyAccent, w.verifyLeadPost].join(' ')).not.toMatch(/Plus/);
    expect(plusWords(false).verifyTitle).toBe('Verify your gym membership to unlock MettleUp Plus');
  });
  it('still works: verify after a join, also with the gift', () => {
    const p = { platform: 'android', findGymOpen: true, proofWaiting: false } as const;
    expect(verifyPromptShows({ ...p, why: 'gift' })).toBe(true);
    expect(verifyPromptShows({ ...p, why: 'gym' })).toBe(false);
    expect(verifyPromptShows({ ...p, why: 'trial' })).toBe(true);
  });
});

describe("the server's answer", () => {
  it('reads the four good answers', () => {
    expect(readLifeAnswer({ ok: true, state: 'given', givenOn: '2027-01-06', show: true })).toEqual({ state: 'given', givenOn: '2027-01-06', show: true });
    for (const state of ['open', 'full', 'off']) {
      expect(readLifeAnswer({ ok: true, state, since: '2026-12-24', promise: state === 'open' })).toEqual({ state, since: '2026-12-24', promise: state === 'open' });
    }
  });
  it('anything else is no answer', () => {
    for (const raw of [null, undefined, 'given', {}, { ok: false, error: 'SIGN_IN' }, { ok: true, state: 'given' }, { ok: true, state: 'open' }, { ok: true, state: 'maybe', since: '2026-12-24' }]) {
      expect(readLifeAnswer(raw)).toBeNull();
    }
  });
});

describe('what the phone keeps of it', () => {
  beforeEach(() => {
    h.iphone = false;
    setQaPlanBuild(false);
    setQaLife(undefined);
    useMemberPlan.setState({ ...EMPTY_PLAN });
  });
  const now = (): PlanBlob => useMemberPlan.getState();
  const given = { state: 'given', givenOn: '2026-12-28', show: true } as const;

  it('a gift is kept with its page still to show, and the old answer goes', () => {
    noteLifeAnswer({ state: 'open', since: '2026-12-01', promise: true }, 'me');
    expect(now().giftAsk).toMatchObject({ by: 'me', state: 'open', promise: true, since: '2026-12-01' });
    noteLifeAnswer(given, 'me');
    expect(now()).toMatchObject({ gift: mine, giftShow: true, giftTold: false, giftAsk: null });
    expect(lifePageDue()).toBe(true);
  });
  it('the app is closed during the celebration: it does not show again, also after a second answer', () => {
    noteLifeAnswer(given, 'me');
    lifeShown();
    expect(now()).toMatchObject({ giftShow: false, giftTold: false });
    noteLifeAnswer(given, 'me');
    expect(now()).toMatchObject({ giftShow: false, giftTold: false });
    noteLifeAnswer({ ...given, show: false }, 'me');
    expect(now()).toMatchObject({ giftShow: false, giftTold: true });
    expect(lifePageDue()).toBe(false);
  });
  it('a second phone: the page does not show there', () => {
    noteLifeAnswer({ ...given, show: false }, 'me');
    expect(now()).toMatchObject({ gift: mine, giftShow: false, giftTold: true });
  });
  it('no answer keeps the gift; "could not tell" keeps it; another account or nobody drops it', () => {
    noteLifeAnswer(given, 'me');
    noteLifeAnswer(null, 'me');
    expect(now().gift).toEqual(mine);
    dropGiftUnless(undefined);
    dropGiftUnless('me');
    expect(now()).toMatchObject({ gift: mine, giftShow: true });
    dropGiftUnless('other');
    expect(now()).toMatchObject({ gift: null, giftShow: false, giftTold: false });
    noteLifeAnswer(given, 'me');
    dropGiftUnless(null);
    expect(now().gift).toBeNull();
  });
  it('sign-out keeps the promise that was seen', () => {
    lifeLineDrawn('promise', 'me');
    dropGiftUnless(null);
    expect(now().lifePromise).toEqual({ by: 'me', told: false });
  });
  it('the promise is kept once; "taken" is told once', () => {
    lifeLineDrawn('promise', 'me');
    lifeLineDrawn('taken', 'me');
    expect(now().lifePromise).toEqual({ by: 'me', told: true });
    lifeLineDrawn('promise', 'me');
    expect(now().lifePromise).toEqual({ by: 'me', told: true });
    lifeLineDrawn('promise', 'other');
    expect(now().lifePromise).toEqual({ by: 'other', told: false });
  });
  it('erase all data clears the gift and keeps the free month and lifeFrom', () => {
    useMemberPlan.setState({ trialStartedOn: '2026-12-01', gift: mine, giftShow: true, giftTold: true, giftAsk: { by: 'me', state: 'open', promise: true, since: '2026-12-01', at: 5 }, lifePromise: { by: 'me', told: true }, lifeFrom: 99 });
    forgetOnErase();
    expect(now()).toMatchObject({ trialStartedOn: '2026-12-01', gift: null, giftShow: false, giftTold: false, giftAsk: null, lifePromise: null, lifeFrom: 99 });
  });
  it('the page is not due on iPhone while Plus is not there; the gift is kept', () => {
    h.iphone = true;
    noteLifeAnswer(given, 'me');
    expect(lifePageDue()).toBe(false);
    expect(now()).toMatchObject({ gift: mine, giftShow: true });
  });
});

describe('made-up answers of a test build', () => {
  beforeEach(() => {
    setQaPlanBuild(false);
    setQaLife(undefined);
    useMemberPlan.setState({ ...EMPTY_PLAN });
  });
  it('a normal build ignores the link', () => {
    expect(applyQaPlan({ life: 'given' })).toBe(false);
    expect(useMemberPlan.getState().gift).toBeNull();
    expect(qaLifeSet()).toBe(false);
  });
  it('life=given writes the gift with its page still to show; reset takes all away', () => {
    setQaPlanBuild(true);
    applyQaPlan({ life: 'given' });
    expect(useMemberPlan.getState()).toMatchObject({ giftShow: true });
    expect(useMemberPlan.getState().gift?.by).toBe(QA_LIFE_BY);
    applyQaPlan({ reset: '1' });
    expect(useMemberPlan.getState().gift).toBeNull();
    expect(qaLifeSet()).toBe(false);
  });
  it('life=full with seen=1 is a member who saw the promise', () => {
    const b = qaPlanFrom(EMPTY_PLAN, { life: 'full', seen: '1' }, '2026-12-28');
    expect(b.giftAsk).toMatchObject({ by: QA_LIFE_BY, state: 'full', promise: false });
    expect(b.lifePromise).toEqual({ by: QA_LIFE_BY, told: false });
    expect(qaPlanFrom(EMPTY_PLAN, { life: 'offline' }, '2026-12-28')).toEqual(EMPTY_PLAN);
  });
  it('open answers like the server: 4 workouts give the gift; offline and no link give no answer', () => {
    expect(qaLifeAnswer(4, false, '2026-12-28')).toBeNull();
    setQaLife('open');
    expect(qaLifeAnswer(3, false, '2026-12-28')).toMatchObject({ state: 'open', promise: true });
    expect(qaLifeAnswer(4, false, '2026-12-28')).toEqual({ state: 'given', givenOn: '2026-12-28', show: true });
    expect(qaLifeAnswer(4, true, '2026-12-28')).toMatchObject({ show: false });
    setQaLife('offline');
    expect(qaLifeAnswer(4, false, '2026-12-28')).toBeNull();
    setQaLife('full');
    expect(qaLifeAnswer(9, false, '2026-12-28')).toMatchObject({ state: 'full', promise: false });
  });
});

describe('when the page may open over the tabs (design D13)', () => {
  const free: Parameters<typeof plusLifeMayShow>[0] = {
    due: true,
    setUp: true,
    started: true,
    tabInFront: true,
    workout: false,
    termsPage: false,
    gymOpening: false,
    confirmBox: false,
    verifyAsk: false,
    restoreChoice: false,
    gymLogoOffer: false,
    update: false,
    watchUpdate: false,
  };
  it('opens when nothing is up', () => expect(plusLifeMayShow(free)).toBe(true));
  it.each(['due', 'setUp', 'started', 'tabInFront'] as const)('waits without %s', (k) => {
    expect(plusLifeMayShow({ ...free, [k]: false })).toBe(false);
  });
  it.each(['workout', 'termsPage', 'gymOpening', 'confirmBox', 'verifyAsk', 'restoreChoice', 'gymLogoOffer', 'update', 'watchUpdate'] as const)(
    'a late answer meets another pop-up: waits while %s is open',
    (k) => expect(plusLifeMayShow({ ...free, [k]: true })).toBe(false),
  );
});

describe('[source-text check] the finish page', () => {
  const src = readFileSync(join(__dirname, '..', '..', 'src/app/session/finish.tsx'), 'utf8');
  it('still works: finishing a workout: each way out is the same one door', () => {
    expect(src.match(/router\.dismissTo\(/g)).toHaveLength(1);
    expect(src).toContain('else router.dismissTo(next);');
    expect(src.match(/leave\('\/workout'\)/g)).toHaveLength(3);
    expect(src.match(/leave\('\/profile'\)/g)).toHaveLength(1);
  });
});
