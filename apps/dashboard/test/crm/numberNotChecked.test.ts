// R-653 (A-02, Q2 = A; supabase 0123): "Number not checked" on a web form's enquiry.
import { describe, expect, it } from 'vitest';

import { NUMBER_NOT_CHECKED_WORDS, numberNotChecked } from '../../src/crm/logic/numberNotChecked';

describe('Number not checked', () => {
  it('shows only when the server marked the enquiry ("Number not confirmed")', () => {
    expect(numberNotChecked({ numberNotChecked: true })).toBe(true);
    expect(numberNotChecked({ numberNotChecked: false })).toBe(false);
    expect(numberNotChecked({})).toBe(false);
    expect(numberNotChecked(null)).toBe(false);
    // Only a real true: an odd value from an old server is not a mark.
    expect(numberNotChecked({ numberNotChecked: 'true' as unknown as boolean })).toBe(false);
  });

  it('never on a Join online enquiry (WhatsApp checked that number)', () => {
    expect(numberNotChecked({ numberNotChecked: true, selfJoin: { v: 1 } as never })).toBe(false);
  });

  it('the label is short and the line says what to do', () => {
    expect(NUMBER_NOT_CHECKED_WORDS.label).toBe('Number not confirmed');
    // Fresh-reader check: "checked" clashes with "check in" at a gym.
    expect(NUMBER_NOT_CHECKED_WORDS.label + NUMBER_NOT_CHECKED_WORDS.line).not.toMatch(/check/i);
    expect(NUMBER_NOT_CHECKED_WORDS.line).toMatch(/call/);
  });
});
