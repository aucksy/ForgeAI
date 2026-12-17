/**
 * R-1081 F397 (change onboarding-signup-fixes, design D1, D1b; task 1.1). The real Google sign-in marks the account
 * signed in before its name read finishes, so the join screen draws with empty name boxes and the name arrives later.
 * The join screen takes that late name into a box that is still empty and never typed in; a typed box is never
 * overwritten; a held join's name wins. The test lane has no React Native render (vitest.config.ts), so the rule is
 * the PURE lateNameFill, and the screen's use of it is read from its source; uat-1a-signup proves it on a phone.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { qaGoogleFromUrl } from '@/cloud/qaGoogle';
import { lateNameFill } from '@/onboarding/joinQuiet';
import { QA_LATE_NAME_MS } from '@/onboarding/signFirst';

const SRC = path.resolve(__dirname, '../../src');
const read = (rel: string): string => readFileSync(path.join(SRC, rel), 'utf8');

/** The screen's two boxes as the effect drives them: draw with `start`, then each new `start`. */
function boxes(starts: { first: string; last: string }[], typed: { first?: string; last?: string } = {}, held = false) {
  let first = held ? 'Held' : starts[0].first;
  let last = held ? 'Name' : starts[0].last;
  let typedFirst = false;
  let typedLast = false;
  starts.forEach((s, i) => {
    if (i === 1 && typed.first != null) {
      first = typed.first;
      typedFirst = true;
    }
    if (i === 1 && typed.last != null) {
      last = typed.last;
      typedLast = true;
    }
    first = lateNameFill({ current: first, incoming: s.first, typed: typedFirst, held });
    last = lateNameFill({ current: last, incoming: s.last, typed: typedLast, held });
  });
  return { first, last };
}

describe('the name arrives after the join screen draws (owner case F397)', () => {
  it('draws with an empty name, then "Sita Sharma" arrives: both boxes show it', () => {
    expect(boxes([{ first: '', last: '' }, { first: 'Sita', last: 'Sharma' }])).toEqual({ first: 'Sita', last: 'Sharma' });
  });

  it('the member typed "Anu" first: First keeps "Anu", Last takes the Google last name', () => {
    expect(boxes([{ first: '', last: '' }, { first: 'Sita', last: 'Sharma' }], { first: 'Anu' })).toEqual({ first: 'Anu', last: 'Sharma' });
  });

  it('a box the member typed in and cleared stays empty', () => {
    expect(boxes([{ first: '', last: '' }, { first: 'Sita', last: 'Sharma' }], { first: '' })).toEqual({ first: '', last: 'Sharma' });
  });

  it("a held join's name wins over the late name", () => {
    expect(boxes([{ first: '', last: '' }, { first: 'Sita', last: 'Sharma' }], {}, true)).toEqual({ first: 'Held', last: 'Name' });
  });

  it('Apple hides the name: the boxes stay empty', () => {
    expect(boxes([{ first: '', last: '' }, { first: '', last: '' }])).toEqual({ first: '', last: '' });
  });

  it('a name already in a box is never replaced', () => {
    expect(lateNameFill({ current: 'Ravi', incoming: 'Sita', typed: false, held: false })).toBe('Ravi');
  });
});

describe('the join screen uses the rule on every new sign-in name', () => {
  const src = read('onboarding/components/JoinQuiet.tsx');

  it('an effect on [start.first, start.last] feeds both boxes through lateNameFill', () => {
    expect(src).toMatch(/useEffect\(\(\) => \{[\s\S]{0,400}lateNameFill\(\{ current: f, incoming: start\.first, typed: typedFirst\.current, held \}\)[\s\S]{0,200}lateNameFill\(\{ current: l, incoming: start\.last, typed: typedLast\.current, held \}\)[\s\S]{0,300}\}, \[start\.first, start\.last\]\);/);
  });

  it('typing in a box marks it typed', () => {
    expect(src).toMatch(/typedFirst\.current = true;\s*setFirst\(/);
    expect(src).toMatch(/typedLast\.current = true;\s*setLast\(/);
  });
});

describe('QA late-name mode (D1b): the stand-in in the real Google order', () => {
  it('late=1 on the qa-google link asks for it; without it the answer is as before', () => {
    expect(qaGoogleFromUrl('mettleup://qa-google?answer=ok&first=Sita&last=Sharma&late=1')).toEqual({ answer: 'ok', first: 'Sita', last: 'Sharma', late: true });
    expect(qaGoogleFromUrl('mettleup://qa-google?answer=ok&first=Sita&last=Sharma')).toEqual({ answer: 'ok', first: 'Sita', last: 'Sharma' });
  });

  it('the name comes 1,500 ms after the account counts as signed in, only for the stand-in', () => {
    expect(QA_LATE_NAME_MS).toBe(1500);
    const src = read('onboarding/components/SignFirst.tsx');
    expect(src).toContain("qaLate.current = qa != null && (qa.late === true || process.env.EXPO_PUBLIC_QA_LATE_NAME === '1');");
    expect(src).toMatch(/if \(usedQa\.current && qaLate\.current\) \{\s*const name = lastName\.current;\s*onDone\(\{ kind: 'join', name: \{ first: null, last: null, full: null \} \}\);\s*setTimeout\(\(\) => onDone\(\{ kind: 'join', name \}\), QA_LATE_NAME_MS\);/);
  });
});
