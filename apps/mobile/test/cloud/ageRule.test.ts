/**
 * R-630 (No Gaps, gate G3): the age grows from the day it was typed, never early, in India's time zone.
 * Design note: docs/designs/R-630.md section 3c.
 */
import { describe, expect, it } from 'vitest';

import { ACCOUNT_WORDS } from '@/cloud/accountWords';
import { ageNow, isUnder18, under18DeleteWords, under18SheetBody } from '@/cloud/ageRule';
import { eraseWaitsForUnder18 } from '@/cloud/under18Job';

// Midday India time on a given calendar day, as ms.
const ist = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d, 6, 30);

describe('ageNow', () => {
  it('unknown or zero age stays unknown', () => {
    expect(ageNow(null, ist(2026, 11, 27), ist(2027, 1, 1))).toBeNull();
    expect(ageNow(0, ist(2026, 11, 27), ist(2027, 1, 1))).toBeNull();
  });

  it('17 typed today is still 17 tomorrow and on 1 January', () => {
    expect(ageNow(17, ist(2026, 11, 27), ist(2026, 11, 28))).toBe(17);
    expect(ageNow(17, ist(2026, 12, 31), ist(2027, 1, 1))).toBe(17);
  });

  it('turns 18 on the first anniversary of the day typed, not a day before', () => {
    expect(ageNow(17, ist(2026, 11, 27), ist(2027, 11, 26))).toBe(17);
    expect(ageNow(17, ist(2026, 11, 27), ist(2027, 11, 27))).toBe(18);
  });

  it('counts the day in India, not UTC (23:30 IST on 26 Nov is still 26 Nov)', () => {
    const typed = Date.UTC(2026, 10, 27, 0, 0); // 05:30 IST, 27 Nov
    const justBefore = Date.UTC(2027, 10, 26, 18, 0); // 23:30 IST, 26 Nov 2027
    const justAfter = Date.UTC(2027, 10, 26, 18, 31); // 00:01 IST, 27 Nov 2027
    expect(ageNow(17, typed, justBefore)).toBe(17);
    expect(ageNow(17, typed, justAfter)).toBe(18);
  });

  it('no day typed (an old phone) counts from now, the safe side', () => {
    expect(ageNow(17, null, ist(2027, 6, 1))).toBe(17);
  });
});

describe('isUnder18', () => {
  it('blocks only a known age under 18', () => {
    expect(isUnder18(16, ist(2026, 1, 1), ist(2026, 6, 1))).toBe(true);
    expect(isUnder18(18, ist(2026, 1, 1), ist(2026, 6, 1))).toBe(false);
    expect(isUnder18(null, null, ist(2026, 6, 1))).toBe(false);
    expect(isUnder18(17, ist(2025, 1, 1), ist(2026, 6, 1))).toBe(false);
  });
});

describe('under18DeleteWords', () => {
  it('never says "saved automatically" and says "Deleted" only after the server confirmed', () => {
    for (const s of ['pending', 'offline', 'signInNeeded', 'deleted', 'failed'] as const) {
      expect(under18DeleteWords(s).toLowerCase()).not.toContain('saved automatically');
    }
    expect(under18DeleteWords('deleted')).toContain('Deleted');
    expect(under18DeleteWords('pending')).not.toContain('Deleted');
    expect(under18DeleteWords('offline')).not.toContain('Deleted');
    expect(under18DeleteWords('deleted')).toContain('Your gym still keeps its own member record');
  });

  // R-630 + R-631 D5 A (owner yes 27 Nov 2026): Android's own backup may copy the phone's records to the member's
  // Google account, so no under-18 line may say the workouts are "only" on this phone.
  it('never says the workouts are only on this phone; names the phone backup per platform', () => {
    for (const os of ['android', 'ios'] as const) {
      for (const line of [under18DeleteWords('deleted', os), under18SheetBody(os)]) {
        expect(line.toLowerCase()).not.toMatch(/only on this phone|stay only/);
      }
    }
    expect(under18DeleteWords('deleted', 'android')).toContain('Google backup');
    expect(under18SheetBody('android')).toContain('Google backup');
    expect(under18SheetBody('ios')).toContain('iCloud backup');
    expect(under18SheetBody('ios')).not.toContain('Google');
  });
});

describe('ios-store-review: the under-18 lines', () => {
  it('signed out: one line on both phones', () => {
    for (const os of ['android', 'ios'] as const) {
      expect(under18DeleteWords('signInNeeded', os)).toBe('We cannot delete your saved copy while you are signed out. Sign in so we can delete it, or write to us in Settings > Help and feedback.');
    }
  });
  it('deleted, with the link at Apple still there: how to remove it on this phone; every other state has no Apple line', () => {
    for (const [os, line] of [['ios', ACCOUNT_WORDS.appleLeftIphone], ['android', ACCOUNT_WORDS.appleLeftAndroid]] as const) {
      expect(under18DeleteWords('deleted', os, true)).toBe(`${under18DeleteWords('deleted', os)} ${line}`);
      for (const s of ['pending', 'offline', 'signInNeeded', 'failed'] as const) expect(under18DeleteWords(s, os, true)).toBe(under18DeleteWords(s, os));
    }
    expect(under18DeleteWords('deleted', 'ios')).not.toContain('Apple');
  });
});

describe('eraseWaitsForUnder18 (R-630: erase must not drop an unfinished delete)', () => {
  it('lets the erase go on when there is no job or every part is done', () => {
    expect(eraseWaitsForUnder18(null)).toBeNull();
    expect(eraseWaitsForUnder18({ gym: 'done', account: 'done', last: null })).toBeNull();
    expect(eraseWaitsForUnder18({ gym: 'none', account: 'staff', last: null })).toBeNull();
  });
  it('stops the erase while a part is still to do, and says what is still to do', () => {
    const w = eraseWaitsForUnder18({ gym: 'todo', account: 'done', last: 'offline' });
    expect(w).toContain('Waiting for internet');
    expect(w).toContain('Try again after that');
    expect(eraseWaitsForUnder18({ gym: 'none', account: 'todo', last: 'signInNeeded' })).toContain('Sign in so we can delete it');
  });
});
