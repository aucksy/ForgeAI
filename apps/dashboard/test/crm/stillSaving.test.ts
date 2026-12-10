// R-946: when the gym server says the first try of this same once-only id is still running (supabase 0139
// STILL_SAVING), every admin-app screen that saves with a once id shows the owner-approved line (9 Dec 2026), never
// its general error: new product and Add 10 (shop errorWords), Messages send and the assistant's message step
// (messageErrorWords), and a reply in Member messages (talkErrorWords).
import { describe, expect, it } from 'vitest';

import { isStillSaving, ONCE_STILL_SAVING_WORDS } from '../../src/lib/onceId';
import { talkErrorWords, talkSendErrorWords } from '../../src/crm/logic/memberMessages';
import { errorCode, errorWords } from '../../src/crm/shop/logic';
import { messageErrorWords } from '../../src/crm/shop/messages';

const WORDS = 'Still saving. Wait a moment, then check before sending again.';
const BUSY = [{ message: 'STILL_SAVING', code: 'P0001' }, new Error('STILL_SAVING'), { message: 'x', details: 'STILL_SAVING' }];

describe('STILL_SAVING shows the approved words', () => {
  it('the words are the approved ones', () => {
    expect(ONCE_STILL_SAVING_WORDS).toBe(WORDS);
  });

  it('new product and Add 10', () => {
    for (const e of BUSY) {
      expect(errorCode(e)).toBe('STILL_SAVING');
      expect(errorWords(e)).toBe(WORDS);
    }
    expect(errorWords({ message: 'something odd' })).toBe('Something went wrong. Please try again.');
  });

  it('Messages send and the assistant message step', () => {
    for (const e of BUSY) expect(messageErrorWords(e)).toBe(WORDS);
    expect(messageErrorWords({ message: 'boom' })).toMatch(/Check the Sent list/);
  });

  it('a reply in Member messages', () => {
    for (const e of BUSY) expect(talkErrorWords(e)).toBe(WORDS);
    expect(talkErrorWords(new Error('boom'))).toBeNull();
  });

  // G5 feel review (10 Dec 2026): no answer at all = the save may have gone, so the approved "could not confirm" line,
  // never "Can't reach the internet ... try again" (before: the reply showed the offline line, Messages its offline
  // line plus "Check the Sent list").
  it('a lost answer on a reply or a Messages send says it could not be confirmed', () => {
    const lost = new TypeError('Failed to fetch');
    expect(talkSendErrorWords(lost)).toBe('We could not confirm this was sent. Try again.');
    expect(messageErrorWords(lost)).toBe('We could not confirm this was sent. Check the Sent list below before sending it again.');
    expect(talkSendErrorWords(new Error('STILL_SAVING'))).toBe(WORDS);
    expect(talkSendErrorWords({ message: 'something odd' })).toBe('Something went wrong. Please try again.');
  });

  it('only the whole code counts', () => {
    expect(isStillSaving({ message: 'NOT_STILL_SAVINGS' })).toBe(false);
    expect(isStillSaving(null)).toBe(false);
    expect(errorCode({ message: 'NOT_STILL_SAVINGS' })).toBe('UNKNOWN');
  });
});
