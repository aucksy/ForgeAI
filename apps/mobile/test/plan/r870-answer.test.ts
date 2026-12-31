/**
 * R-870 (openspec/changes/plus-buying-safe, design D4): what the server tells a phone. "It belongs to another account" is
 * said only when nothing else is owned and every store answered; it names nobody.
 */
import { describe, expect, it } from 'vitest';

import { plusAnswer, type Verdict } from '../../../../supabase/functions/plus-check/verdict';

const TAG = '3f0c1b52-8a4e-4a53-9d1f-2b7c6a5e4d10';
const TODAY = '2026-12-30';
const month: Verdict = { owned: 'monthly', known: true, until: '2027-01-29', state: 'active', needsAck: false, test: false, replaces: null };
const ended: Verdict = { ...month, owned: null, known: false, state: 'ended' };
const base = { verdicts: [] as (Verdict | null)[], trouble: false, others: null as string | null, tag: null as string | null, today: TODAY };

describe('R-870: the answer to a phone', () => {
  it('owns: the best plan and its end, with the own code when there is one', () => {
    expect(plusAnswer({ ...base, verdicts: [ended, month], tag: TAG })).toEqual({ ok: true, owned: 'monthly', known: true, until: '2027-01-29', today: TODAY, tag: TAG });
    expect(plusAnswer({ ...base, verdicts: [month] })).toEqual({ ok: true, owned: 'monthly', known: true, until: '2027-01-29', today: TODAY });
    // a store in trouble does not hide what another one said
    expect(plusAnswer({ ...base, verdicts: [month], trouble: true })).toEqual({ ok: true, owned: 'monthly', known: true, until: '2027-01-29', today: TODAY, trouble: true });
  });

  it('owns nothing, and nobody else does', () => {
    expect(plusAnswer({ ...base, verdicts: [null, ended] })).toEqual({ ok: true, owned: null, known: false, until: null, today: TODAY });
  });

  it('another account owns it: said, with a help code and no name', () => {
    expect(plusAnswer({ ...base, verdicts: [null], others: '9f8e7d6c', tag: TAG })).toEqual({
      ok: true, owned: null, known: false, until: null, today: TODAY, tag: TAG, other: true, help: '3f0c1b52-9f8e7d6c',
    });
    // no own code (the limit's table did not answer): still said, only without the help code
    expect(plusAnswer({ ...base, others: '9f8e7d6c' })).toEqual({ ok: true, owned: null, known: false, until: null, today: TODAY, other: true });
  });

  it('names the store that sold the best purchase', () => {
    const life: Verdict = { ...month, owned: 'lifetime', until: null, store: 'apple' };
    expect(plusAnswer({ ...base, verdicts: [{ ...month, store: 'google' }, life] })).toMatchObject({ owned: 'lifetime', store: 'apple' });
    expect(plusAnswer({ ...base, verdicts: [{ ...ended, store: 'google' }] })).not.toHaveProperty('store');
  });

  it('a payment waits: said only when nothing is owned and no other account owns the purchase', () => {
    expect(plusAnswer({ ...base, waiting: true })).toEqual({ ok: true, owned: null, known: false, until: null, today: TODAY, waiting: true });
    expect(plusAnswer({ ...base, waiting: true, verdicts: [month] })).not.toHaveProperty('waiting');
    expect(plusAnswer({ ...base, waiting: true, others: '9f8e7d6c' })).not.toHaveProperty('waiting');
    expect(plusAnswer({ ...base, waiting: true, trouble: true })).toEqual({ error: 'UNCLEAR' });
  });

  it('both have a purchase: the own one counts and the other one is not told', () => {
    expect(plusAnswer({ ...base, verdicts: [month, null], others: '9f8e7d6c', tag: TAG })).toEqual({ ok: true, owned: 'monthly', known: true, until: '2027-01-29', today: TODAY, tag: TAG });
  });

  it('NEGATIVE: no clear answer from a store is never "owns nothing" and never "another account"', () => {
    expect(plusAnswer({ ...base, trouble: true })).toEqual({ error: 'UNCLEAR' });
    expect(plusAnswer({ ...base, trouble: true, others: '9f8e7d6c', tag: TAG })).toEqual({ error: 'UNCLEAR' });
  });
});
