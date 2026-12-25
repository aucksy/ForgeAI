/**
 * R-1207 (openspec desk-small-2, part B), line 20: Diet plans and Workout plans say how many members have joined in the
 * app, and nothing about who sees a plan. The real pages: e2e/desk-small-2c.spec.mjs.
 */
import { describe, expect, it } from 'vitest';

import { appReachWords } from '../../src/crm/logic/appReachWords';

describe('R-1207, line 20: how many are in the app, on the pages for plans', () => {
  it('says the count and nothing more', () => {
    expect(appReachWords(5, false, true, true)).toBe('5 members have joined your gym in the MettleUp app.');
    expect(appReachWords(1, false, true, true)).toBe('1 member has joined your gym in the MettleUp app.');
  });
  it('says when nobody has joined, and nothing while the list is not known', () => {
    expect(appReachWords(0, false, true, true)).toBe(
      'Nobody has joined your gym in the MettleUp app yet, so nobody sees this now. To bring members in, open “Invite members” (on a phone, it is under More).',
    );
    expect(appReachWords(null, false, true, true)).toBeNull();
  });
  it('the other pages keep their words', () => {
    expect(appReachWords(5)).toBe('5 members have joined your gym in the MettleUp app. They can see this.');
  });
});
