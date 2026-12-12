/** R-1022 (ADM-2): the owner's Join online switch, read from the gym server (supabase 0162). */
import { describe, expect, it } from 'vitest';

import { joinOnlineErrorWords, joinOnlineFrom, joinOnlineLine } from '../../src/crm/gymdetails/joinOnline';

describe('Join online answer (R-1022)', () => {
  it('reads a full answer', () => {
    expect(joinOnlineFrom({ joinOnline: false, canEdit: true, blocked: false, hasOnlinePlan: true })).toEqual({
      joinOnline: false,
      canEdit: true,
      blocked: false,
      hasOnlinePlan: true,
    });
  });

  it('an odd answer reads as nothing (the switch stays hidden)', () => {
    expect(joinOnlineFrom(null)).toBeNull();
    expect(joinOnlineFrom({ joinOnline: 'yes' })).toBeNull();
  });

  it('says plainly when the switch is on but nobody can join', () => {
    expect(joinOnlineLine({ joinOnline: true, canEdit: true, blocked: false, hasOnlinePlan: true })).toMatch(/can ask to join/);
    expect(joinOnlineLine({ joinOnline: true, canEdit: true, blocked: false, hasOnlinePlan: false })).toMatch(/no plan can be picked online/);
    expect(joinOnlineLine({ joinOnline: true, canEdit: true, blocked: true, hasOnlinePlan: true })).toMatch(/closed for this gym/);
    expect(joinOnlineLine({ joinOnline: false, canEdit: true, blocked: false, hasOnlinePlan: true })).toMatch(/cannot ask to join/);
  });

  it('plain words for a refused change', () => {
    expect(joinOnlineErrorWords({ message: 'OWNER_ONLY' })).toMatch(/Only the owner/);
    expect(joinOnlineErrorWords({ message: 'BAD_KEY' })).toMatch(/Sign in again/);
    expect(joinOnlineErrorWords(new Error('timed out'))).toMatch(/Could not change/);
  });
});
