/**
 * R-1188 (23 Dec 2026): known devices. The pure half of "Your new PIN is waiting" and of the question on the panel:
 * the server's answers read into shapes, the time in India, the mark this browser keeps, when the panel calls again,
 * and the words.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import { deviceLabel, OTHER_WAYS, SignInError, authErrorCode, authErrorWords } from '../../src/crm/auth/signin';
import { CHANGE_NUMBER_WORDS } from '../../src/crm/auth/changeNumber';
import {
  askFrom,
  asksFrom,
  answerFrom,
  answerLines,
  isMark,
  keepBrowserKnown,
  keepMark,
  MARK_KEY,
  markFrom,
  NEW_PIN_WORDS,
  readMark,
  rememberDue,
  stateFrom,
  waitSteps,
  waitWhen,
} from '../../src/crm/auth/newPin';
import { HINGLISH } from '../../src/crm/lang/hinglish';

const W = NEW_PIN_WORDS;
const START = '2026-12-24T12:40:00Z';
const END = '2026-12-26T12:40:00Z';
const S = Date.parse(START);
const E = Date.parse(END);
const MIN = 60_000;
const DAY = 86_400_000;
const MARK = 'ab'.repeat(32);

describe('the server answers, read', () => {
  it('a new PIN asked: it works now, or it waits', () => {
    expect(askFrom({ ok: true, now: true, people: 2 })).toEqual({ now: true });
    expect(askFrom({ ok: true, now: false, waitKey: MARK, startsAt: START, endsAt: END, hasOldPin: true, role: 'owner' })).toEqual({
      now: false,
      waitKey: MARK,
      startsAt: S,
      endsAt: E,
      hasOldPin: true,
      role: 'owner',
    });
    // Without a role or an old PIN in the answer the page never promises one.
    expect(askFrom({ ok: true, now: false, waitKey: MARK, startsAt: START, endsAt: END })).toMatchObject({ hasOldPin: false, role: 'staff' });
    for (const odd of [null, undefined, 'x', [], {}, { ok: true }, { ok: false, now: true }, { ok: true, now: false }, { ok: true, now: false, waitKey: 'short', startsAt: START, endsAt: END }, { ok: true, now: false, waitKey: MARK, startsAt: 'soon', endsAt: END }]) {
      expect(askFrom(odd), JSON.stringify(odd)).toBeNull();
    }
  });

  it('the state of a waiting PIN', () => {
    for (const state of ['waiting', 'ready', 'started', 'stopped', 'over'] as const) {
      expect(stateFrom({ state, startsAt: START, endsAt: END, hasOldPin: true, role: 'owner' })).toEqual({ state, startsAt: S, endsAt: E, hasOldPin: true, role: 'owner' });
    }
    // An unknown key: only the state.
    expect(stateFrom({ state: 'over' })).toEqual({ state: 'over', startsAt: null, endsAt: null, hasOldPin: null, role: null });
    for (const odd of [null, 'over', {}, { state: 'x' }]) expect(stateFrom(odd)).toBeNull();
  });

  it('the open questions: only whole ones, never a whole number', () => {
    const row = { waitId: 'w1', name: 'Asha', me: true, device: 'iPhone', askedAt: START, startsAt: START, endsAt: END, ready: true, newNumberEnds: '21', role: 'staff', hasOldPin: true };
    expect(asksFrom([row])).toEqual([{ waitId: 'w1', name: 'Asha', me: true, device: 'iPhone', askedAt: S, startsAt: S, endsAt: E, ready: true, newNumberEnds: '21', role: 'staff' }]);
    expect(asksFrom([{ ...row, me: 'yes', device: 'something else', newNumberEnds: '9829012321', ready: undefined }])[0]).toMatchObject({ me: false, device: 'Browser', newNumberEnds: null, ready: false });
    expect(asksFrom([null, 'x', { ...row, waitId: '' }, { ...row, startsAt: null }, { ...row, name: ' ' }])).toEqual([]);
    expect(asksFrom(null)).toEqual([]);
  });

  it('the words after an answer', () => {
    expect(answerLines({ done: true, state: 'started' }, false, false)).toEqual([W.saidYes]);
    expect(answerLines({ done: true, state: 'started' }, false, true)).toEqual([W.saidYesMe]);
    expect(answerLines({ done: true, state: 'stopped' }, false, true)).toEqual([W.saidNo, W.saidNoNext]);
    expect(answerLines({ done: true, state: 'stopped' }, true, false)).toEqual([W.saidNoNumber, W.saidNoNext]);
    expect(answerLines({ done: false, state: 'stopped' }, false, true)).toEqual([W.already, W.saidNo]);
    expect(answerLines({ done: false, state: 'over' }, false, true)).toEqual([W.already]);
    // The login changed: one line of its own, with the next step.
    for (const newNumber of [false, true]) expect(answerLines({ done: false, state: 'changed' }, newNumber, true)).toEqual([W.changed]);
    expect(W.changed).toContain('“Forgot your PIN?”');
    expect(HINGLISH[W.changed]).toContain('“PIN bhool gaye?”');
  });

  it('an answer: done, or already answered', () => {
    expect(answerFrom({ ok: true, state: 'started' })).toEqual({ done: true, state: 'started' });
    expect(answerFrom({ ok: true, state: 'stopped' })).toEqual({ done: true, state: 'stopped' });
    expect(answerFrom({ ok: false, state: 'stopped' })).toEqual({ done: false, state: 'stopped' });
    expect(answerFrom({ ok: false, state: 'over' })).toEqual({ done: false, state: 'over' });
    expect(answerFrom({ error: 'GONE' })).toEqual({ done: false, state: 'over' });
    // The login changed after the question was made: its own answer, never "already answered".
    expect(answerFrom({ error: 'NO_PERSON' })).toEqual({ done: false, state: 'changed' });
    for (const odd of [null, {}, { ok: true }, { ok: true, state: 'over' }, { error: 'X' }]) expect(answerFrom(odd), JSON.stringify(odd)).toBeNull();
  });
});

it('the time is India time, also at midnight', () => {
  expect(waitWhen(S)).toBe('24 Dec, 6:10 pm');
  expect(waitWhen(Date.parse('2026-12-24T18:30:00Z'))).toBe('25 Dec, 12:00 am');
  expect(waitWhen(Date.parse('2026-12-24T18:29:00Z'))).toBe('24 Dec, 11:59 pm');
  expect(waitWhen(Date.parse('2026-12-25T06:30:00Z'))).toBe('25 Dec, 12:00 pm');
  expect(waitWhen(Date.parse('2026-12-31T19:05:00Z'))).toBe('1 Jan, 12:35 am');
});

describe('the mark of this browser', () => {
  const box = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };
  it('is kept and read again; anything odd is no mark', () => {
    const s = box();
    expect(readMark(s)).toBeNull();
    keepMark(MARK, s);
    expect(s.getItem(MARK_KEY)).toBe(MARK);
    expect(readMark(s)).toBe(MARK);
    s.setItem(MARK_KEY, 'zz');
    expect(readMark(s)).toBeNull();
    expect([isMark(MARK), isMark(MARK.slice(1)), isMark(null)]).toEqual([true, false, false]);
    expect([markFrom({ mark: MARK }), markFrom({ mark: null }), markFrom({}), markFrom(null)]).toEqual([MARK, null, null, null]);
  });

  it('a browser that blocks storage: no mark, no error', () => {
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const blocked = {
      getItem: (): string | null => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readMark(blocked)).toBeNull();
    expect(() => keepMark(MARK, blocked)).not.toThrow();
    expect(readMark(null)).toBeNull();
    quiet.mockRestore();
  });

  it('a page opened before the update: a failed call tries again after 1 minute, a good one after 24 hours', () => {
    expect(rememberDue({ lastTry: null, lastGood: null }, 0)).toBe(true);
    expect(rememberDue({ lastTry: S, lastGood: null }, S + MIN - 1)).toBe(false);
    expect(rememberDue({ lastTry: S, lastGood: null }, S + MIN)).toBe(true);
    expect(rememberDue({ lastTry: S, lastGood: S }, S + DAY)).toBe(false);
    expect(rememberDue({ lastTry: S, lastGood: S }, S + DAY + 1)).toBe(true);
    // The call after a day failed: again after a minute.
    expect(rememberDue({ lastTry: S + 2 * DAY, lastGood: S }, S + 2 * DAY + 1000)).toBe(false);
    expect(rememberDue({ lastTry: S + 2 * DAY, lastGood: S }, S + 2 * DAY + MIN)).toBe(true);
  });

  it('calls at load, then when the page comes to the front, until it works; the stop ends it', async () => {
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let now = S;
    let visible = true;
    const back: (() => void)[] = [];
    const host = {
      visible: () => visible,
      onVisibility: (fn: () => void) => (back.push(fn), () => void back.splice(back.indexOf(fn), 1)),
      onFocus: (fn: () => void) => (back.push(fn), () => void back.splice(back.indexOf(fn), 1)),
      now: () => now,
      setTimer: () => 0,
      clearTimer: () => {},
    };
    let fails = true;
    let calls = 0;
    const remember = async () => {
      calls += 1;
      if (fails) throw new Error('Could not find the function');
    };
    const front = async () => {
      for (const f of [...back]) f();
      await new Promise((r) => setTimeout(r, 0));
    };
    const stop = keepBrowserKnown('k'.repeat(32), remember, host);
    await front();
    expect(calls).toBe(1);
    now += MIN;
    visible = false;
    await front();
    expect(calls, 'a hidden page asks nothing').toBe(1);
    visible = true;
    fails = false;
    await front();
    expect(calls).toBe(2);
    now += 5 * 60 * MIN;
    await front();
    expect(calls, 'it worked: not again the same day').toBe(2);
    now += DAY;
    await front();
    expect(calls).toBe(3);
    stop();
    now += 3 * DAY;
    await front();
    expect(calls).toBe(3);
    expect(back).toEqual([]);
    quiet.mockRestore();
  });
});

describe('the words', () => {
  const lines = Object.values(W) as string[];
  const both = (en: string) => `${en} ${HINGLISH[en] ?? ''}`;

  it('every line has its Hinglish, and none says "check"', () => {
    expect(lines.filter((l) => !(l in HINGLISH))).toEqual([]);
    expect(lines.filter((l) => /\bcheck\b/i.test(both(l)))).toEqual([]);
    expect(both(OTHER_WAYS.email)).not.toMatch(/\bcheck\b/i);
  });

  it('a person with no old PIN never reads about one, and the code from an owner comes first', () => {
    for (const l of [W.noPin, W.stoppedNoPin, W.stoppedStaffNoPin, W.signInWaitsNoPin, W.signInWaitsStaffNoPin]) expect(both(l)).not.toMatch(/old PIN|purana PIN/i);
    expect(waitSteps('owner', false)).toEqual([W.anotherOwnerFirst, W.openElsewhere, W.callUs]);
    expect(waitSteps('staff', false)).toEqual([W.yourOwnerFirst, W.openElsewhere]);
  });

  it('the question asks for a Yes only from the person who asked, or after a call; nobody taps Yes on "I know him"', () => {
    for (const l of lines) expect(both(l)).not.toMatch(/know who asked|pata ho ki kisne/i);
    expect(W.sureMe).toContain('yourself');
    expect(W.sureOther).toContain('on a call');
    for (const l of [W.askMeNumber, W.askOtherNumber]) expect(both(l)).toMatch(/new mobile number.*naya mobile number/);
    for (const l of [W.askMeReady, W.askOtherReady]) expect(both(l)).toMatch(/works now.*ab chalega/);
  });

  it('words for the front desk and trainers name only the gym owner', () => {
    for (const l of [W.yourOwner, W.stoppedStaff, W.stoppedStaffNoPin, W.signInWaitsStaff, W.signInWaitsStaffNoPin, W.signInOverStaff, ...waitSteps('staff', true), ...waitSteps('staff', false)]) {
      expect(both(l)).not.toMatch(/email|contact@|another owner|doosr[ae] owner/i);
    }
    expect(waitSteps('staff', true)).toEqual([W.openElsewhere, W.yourOwner]);
    expect(waitSteps('owner', true)).toEqual([W.openElsewhere, W.anotherOwner, W.callUs]);
  });

  it('an owner reads how to make his new number active: on this same phone or computer', () => {
    for (const l of [CHANGE_NUMBER_WORDS.lineMe, CHANGE_NUMBER_WORDS.doneMe, CHANGE_NUMBER_WORDS.waiting]) {
      expect(l).toContain('this same phone or computer');
      expect(HINGLISH[l]).toContain('isi phone ya computer');
    }
    for (const l of [CHANGE_NUMBER_WORDS.lineOther, CHANGE_NUMBER_WORDS.doneOther]) {
      expect(l).toContain('“Make sign-in code”');
      expect(l).not.toContain('Forgot your PIN');
      expect(HINGLISH[l]).toContain('“Make sign-in code”');
    }
  });

  it('sign-in says when the new PIN starts, that it ended, or when to come back', () => {
    const at = '24 Dec, 6:10 pm';
    const waits = (role: 'owner' | 'staff', hasOldPin: boolean) => authErrorWords(new SignInError('PIN_WAITS', null, S, { role, hasOldPin }));
    expect(waits('owner', true)).toBe(W.signInWaits.replace('{when}', at));
    expect(waits('staff', true)).toBe(W.signInWaitsStaff.replace('{when}', at));
    expect(waits('owner', false)).toBe(W.signInWaitsNoPin.replace('{when}', at));
    expect(waits('staff', false)).toBe(W.signInWaitsStaffNoPin.replace('{when}', at));
    expect(authErrorWords(new SignInError('PIN_OVER', null, null, { role: 'owner', hasOldPin: false }))).toBe(W.signInOver);
    expect(authErrorWords(new SignInError('PIN_OVER', null, null, { role: 'staff', hasOldPin: false }))).toBe(W.signInOverStaff);
    expect(authErrorWords(new SignInError('TOO_MANY_TRIES', null, S))).toBe(W.tooManyTries.replace('{when}', at));
    expect(authErrorWords(new SignInError('TOO_MANY_TRIES'))).toMatch(/Wait 15 minutes/);
    expect(authErrorCode('PIN_WAITS')).toBe('PIN_WAITS');
    expect(authErrorCode('PIN_OVER')).toBe('PIN_OVER');
  });
});

it('the device words are the ones the gym server takes', () => {
  const sql = readFileSync(join(__dirname, '../../../../supabase/migrations/0193_known_devices.sql'), 'utf8');
  for (const ua of ['Android', 'iPhone', 'iPad', 'Windows NT', 'Mac OS X', 'Linux', 'other']) expect(sql).toContain(`'${deviceLabel(ua)}'`);
});
