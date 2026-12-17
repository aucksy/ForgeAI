/**
 * R-1063 (J14, D3): the Plus words. iPhone while Apple payments are not live (IPHONE_PAYMENTS_LIVE false, Apple 3.1.1):
 * "every MettleUp feature free", never "Plus". Android, and iPhone once payments are live: the prototype's Plus words.
 * One helper feeds the join screen (JoinQuiet), the Gym tab card (MembershipCard) and the Gym tab door (builder G).
 */
import { describe, expect, it } from 'vitest';

import { JOIN_QUIET_WORDS } from '@/onboarding/joinQuiet';
import { plusWords, type PlusWords } from '@/onboarding/plusWords';
import { membershipView, type MembershipAnswer } from '@/shop/membership';

// Flipped to true by the build commit (tests first: before it, each check is expected to fail).
const BUILT = true;
const itBuilt = BUILT ? it : it.fails;
// The Gym tab card words (membershipView NO_PHONE) flip with their test and flow updates (next build step).
const CARD_BUILT = false;
const itCard = CARD_BUILT ? it : it.fails;

/** The Gym tab and lead words (the verify words of R-1081 hold a function and are tested on their own). */
function tabWords(w: PlusWords): Pick<PlusWords, 'lead' | 'verified' | 'unlock' | 'door' | 'stays'> {
  return { lead: w.lead, verified: w.verified, unlock: w.unlock, door: w.door, stays: w.stays };
}

const NO_PHONE: MembershipAnswer = { ok: false, problem: 'NO_PHONE', gymName: 'Crispy Curves' };

describe('plusWords on each phone', () => {
  itBuilt('Android: the prototype Plus words', () => {
    // R-1081 (D3): the join screen's verify words are checked in plusWords.test.ts; the Gym tab words here.
    expect(tabWords(plusWords(false, false))).toEqual({
      lead: 'MettleUp Plus free',
      verified: 'MettleUp Plus is free',
      unlock: 'Unlock MettleUp Plus free',
      door: 'You get every MettleUp Plus feature free while your gym plan is active.',
      stays: 'Plus stays free',
    });
  });

  itBuilt('iPhone with payments not live: every MettleUp feature free, never the word Plus', () => {
    const w = tabWords(plusWords(true, false));
    expect(w).toEqual({
      lead: 'every MettleUp feature free',
      verified: 'every MettleUp feature is free',
      unlock: 'Unlock every MettleUp feature free',
      door: 'You get every MettleUp feature free while your gym plan is active.',
      stays: 'every feature stays free',
    });
    for (const line of Object.values(w)) expect(line).not.toMatch(/\bPlus\b/);
  });

  itBuilt('iPhone once payments are live: the same words as Android', () => {
    expect(tabWords(plusWords(true, true))).toEqual(tabWords(plusWords(false, false)));
    expect(plusWords(true, true).verifyTitle).toBe(plusWords(false, false).verifyTitle);
  });

  itBuilt('Android never reads the iPhone switch', () => {
    expect(tabWords(plusWords(false, true))).toEqual(tabWords(plusWords(false, false)));
    expect(plusWords(false, true).verifyTitle).toBe(plusWords(false, false).verifyTitle);
  });
});

describe('the Gym tab card for a member who has not verified (D3: screen words win)', () => {
  itCard('Android: "Unlock MettleUp Plus free" and the verify line', () => {
    const v = membershipView(NO_PHONE, false);
    expect(v.title).toBe('Unlock MettleUp Plus free');
    expect(v.lines).toEqual([
      'Verify with the phone number you gave Crispy Curves. Then your plan and visits show here, and Plus stays free while your plan is active.',
    ]);
    expect(v.action).toBe('verify');
  });

  itCard('iPhone: no Plus word on the card', () => {
    const v = membershipView(NO_PHONE, true);
    expect(v.title).toBe('Unlock every MettleUp feature free');
    expect(v.lines.join(' ')).not.toMatch(/\bPlus\b/);
    expect(v.lines[0]).toContain('every feature stays free while your plan is active.');
  });
});

describe('negative: what must not change', () => {
  it("Android join screen keeps the prototype's Plus words", () => {
    expect(JOIN_QUIET_WORDS.leadPlus).toBe('MettleUp Plus free');
    expect(JOIN_QUIET_WORDS.verifiedPlus).toBe('MettleUp Plus is free');
  });

  it('other Gym tab cards keep their words', () => {
    const v = membershipView({ ok: false, problem: 'NOT_ON_ROSTER', gymName: 'Crispy Curves' }, true);
    expect(v.title).toBe('Your gym has a different number');
  });
});
