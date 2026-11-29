// R-653 (A-02, Q2 = A; supabase 0123): "Number not checked" on a web form's enquiry.
import { describe, expect, it } from 'vitest';

import { NUMBER_NOT_CHECKED_WORDS, numberNotChecked, numberNotCheckedLine, numberNotCheckedWords } from '../../src/crm/logic/numberNotChecked';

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
    for (const line of [NUMBER_NOT_CHECKED_WORDS.lineFriend, NUMBER_NOT_CHECKED_WORDS.lineWeb]) {
      expect(NUMBER_NOT_CHECKED_WORDS.label + line).not.toMatch(/check/i);
      expect(line).toMatch(/call/);
    }
  });

  it('the line names where this number came from (feel review 29 Nov)', () => {
    expect(numberNotCheckedLine(true)).toContain('“Bring a friend” invite');
    expect(numberNotCheckedLine(true)).not.toContain('web page');
    expect(numberNotCheckedLine(false)).toContain('your web page');
    expect(numberNotCheckedLine(false)).not.toContain('Bring a friend');
  });

  // Desk feel review 29 Nov: "The person typed this number" left readers asking WHICH person. In "Bring a friend"
  // the friend types their own number, so the line names the enquiry's own person; no name keeps the old words.
  it('the line names the person who typed the number', () => {
    expect(numberNotCheckedLine(true, 'Ravi Kumar')).toBe(
      'Ravi Kumar typed this number on a “Bring a friend” invite, so it may be wrong. When you call, first make sure you are talking to Ravi Kumar.',
    );
    expect(numberNotCheckedLine(false, '  Sunil Rao ')).toBe(
      'Sunil Rao typed this number on your web page, so it may be wrong. When you call, first make sure you are talking to Sunil Rao.',
    );
    for (const blank of [undefined, null, '', '   ']) {
      expect(numberNotCheckedLine(true, blank)).toBe(
        'The person typed this number on a “Bring a friend” invite, so it may be wrong. When you call, first make sure you are talking to the right person.',
      );
    }
    // Never a raw {who} or {them} on screen.
    for (const f of [true, false]) for (const nm of ['Ravi', '', null]) expect(numberNotCheckedLine(f, nm)).not.toMatch(/[{}]/);
    // The screen looks up the template (so a Hinglish line can be added later) and fills the name.
    expect(numberNotCheckedWords(true, 'Ravi').line).toBe(NUMBER_NOT_CHECKED_WORDS.lineFriend);
    expect(numberNotCheckedWords(true, 'Ravi').vars).toEqual({ who: 'Ravi', them: 'Ravi' });
  });
});
