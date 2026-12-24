// R-653 (A-02 part 2, supabase 0122): "Change number" on Staff & sign-in.
import { describe, expect, it } from 'vitest';

import {
  CHANGE_NUMBER_WORDS,
  canChangeNumber,
  fill,
  numberProblem,
  phoneChangeFrom,
  waitDay,
  waitEnds,
} from '../../src/crm/auth/changeNumber';
import { authErrorWords, peopleFromRows, SignInError } from '../../src/crm/auth/signin';

const suresh = { staffId: 's1', name: 'Suresh', phone: '9829011111', me: false };
const priya = { staffId: 's2', name: 'Priya', phone: '9829022222', me: false };
const me = { staffId: 's0', name: 'Aakash', phone: '9829000000', me: true };

describe('Change number', () => {
  it('a desk row always has it; my own row only while WhatsApp "Forgot your PIN?" works; another owner never', () => {
    expect(canChangeNumber({ role: 'staff', me: false }, false)).toBe(true);
    expect(canChangeNumber({ role: 'owner', me: true }, true)).toBe(true);
    expect(canChangeNumber({ role: 'owner', me: true }, false)).toBe(false);
    expect(canChangeNumber({ role: 'owner', me: false }, true)).toBe(false);
    // Feel review 29 Nov: not while my own new number waits (the row offers "Cancel new number").
    expect(canChangeNumber({ role: 'owner', me: true, phoneWaiting: '9829044444' }, true)).toBe(false);
    expect(canChangeNumber({ role: 'owner', me: true, phoneWaiting: null }, true)).toBe(true);
  });

  it('names who already has the number, and refuses the same number', () => {
    expect(numberProblem(priya.phone, suresh, [me, suresh, priya])).toBe('Priya already uses this number.');
    expect(numberProblem(suresh.phone, suresh, [me, suresh, priya])).toBe('This is already Suresh’s number.');
    expect(numberProblem(me.phone, me, [me, suresh])).toBe('This is already your number.');
    expect(numberProblem('9829033333', suresh, [me, suresh, priya])).toBeNull();
  });

  it('reads the server answer: waiting with a date, or changed now', () => {
    expect(phoneChangeFrom({ ok: true, waiting: true, until: '2026-12-06T10:00:00Z' })).toEqual({
      waiting: true,
      until: Date.parse('2026-12-06T10:00:00Z'),
    });
    expect(phoneChangeFrom({ ok: true, waiting: false })).toEqual({ waiting: false, until: null });
    expect(phoneChangeFrom(null)).toEqual({ waiting: false, until: null });
  });

  it('the wait ends on an India date (19:00 UTC on 5 Dec is 6 Dec in India)', () => {
    expect(waitDay(Date.parse('2026-12-05T19:00:00Z'))).toBe('6 Dec');
    // The toast says the same day as the row: the server's day, else 7 days on.
    expect(waitEnds({ waiting: true, until: Date.parse('2026-12-05T19:00:00Z') }, 0)).toBe('6 Dec');
    expect(waitEnds({ waiting: true, until: null }, Date.parse('2026-11-29T06:00:00Z'))).toBe('6 Dec');
  });

  it('the list row carries the waiting number only when the server sends a real one', () => {
    const rows = peopleFromRows([
      { staffId: 's0', name: 'Aakash', phone: '9829000000', role: 'owner', me: true, phoneWaiting: '9829044444', phoneWaitingUntil: '2026-12-06T10:00:00Z' },
      { staffId: 's1', name: 'Suresh', phone: '9829011111', role: 'staff', phoneWaiting: null },
      { staffId: 's2', name: 'Priya', phone: '9829022222', role: 'staff', phoneWaiting: '12' },
    ]);
    expect(rows[0]).toMatchObject({ phoneWaiting: '9829044444', phoneWaitingUntil: Date.parse('2026-12-06T10:00:00Z') });
    expect(rows[1]!.phoneWaiting).toBeUndefined();
    expect(rows[2]!.phoneWaiting).toBeUndefined();
  });

  it('fills the words, and the server refusals have words', () => {
    expect(fill(CHANGE_NUMBER_WORDS.doneOther, { name: 'Suresh' })).toBe('Suresh’s number is changed. Suresh is now signed out. Tap “Make sign-in code” to let them in again.');
    expect(fill(CHANGE_NUMBER_WORDS.waiting, { phone: '98290 44444', day: '6 Dec' })).toBe(
      'Your new number +91 98290 44444 is not active yet. To make it active, sign out on this same phone or computer, tap “Forgot your PIN?” on the sign-in page and type the new number by 6 Dec. Until then, sign in with your current number.',
    );
    expect(authErrorWords(new SignInError('OTHER_OWNER'))).toBe('Only that owner can change their own number.');
    expect(authErrorWords(new SignInError('SAME_PHONE'))).toBe('That is already their number.');
  });

  it('the save button is not a second "Change number" (fresh-reader check)', () => {
    expect(CHANGE_NUMBER_WORDS.save).not.toBe(CHANGE_NUMBER_WORDS.button);
  });
});
