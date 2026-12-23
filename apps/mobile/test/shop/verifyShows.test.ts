/**
 * join-one-journey B2: a join that uses a kept number never opens WhatsApp, so the verify page has no running WhatsApp
 * message (`started` = false) while it joins. Every step of the page must draw something, with and without a message.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { verifySaysWhatsApp, verifyShows, type VerifyStep } from '@/shop/verifyMembership';

const page = readFileSync(resolve(__dirname, '../../src/shop/VerifyMembership.tsx'), 'utf8');

describe('what the verify page draws', () => {
  // Record: a new step does not compile here until it has its view.
  const want: Record<VerifyStep, { started: string; none: string }> = {
    form: { started: 'form', none: 'form' },
    waiting: { started: 'whatsapp', none: 'checking' },
    saving: { started: 'whatsapp', none: 'checking' },
    checking: { started: 'whatsapp', none: 'checking' },
    notOnList: { started: 'notOnList', none: 'notOnList' },
    found: { started: 'opening', none: 'opening' },
    taken: { started: 'taken', none: 'taken' },
  };
  for (const step of Object.keys(want) as VerifyStep[]) {
    it(`${step}: one view with a WhatsApp message, one without, never an empty page`, () => {
      expect(verifyShows(step, true)).toBe(want[step].started);
      expect(verifyShows(step, false)).toBe(want[step].none);
    });
  }
  it('the page has a drawing for each view', () => {
    const views = new Set(Object.values(want).flatMap((w) => [w.started, w.none]));
    for (const v of views) {
      // The WhatsApp card also asks for `start`, which the type check needs; verifyShows says 'whatsapp' only with it.
      expect(page).toMatch(new RegExp(`(shows|step) === '${v}'( && start)?( \\?|\\) \\{)`));
    }
  });
  it('the join with a kept number says "Verifying your number…" with a spinner', () => {
    const card = page.slice(page.indexOf("{shows === 'checking' ?"), page.indexOf("{shows === 'notOnList' ?"));
    expect(card).toContain('testID="verify-membership-checking"');
    expect(card).toContain('<ActivityIndicator');
    expect(card).toContain('{GYM_FIRST_WORDS.checking}');
  });
});

describe('the line "It takes one WhatsApp message"', () => {
  it('shows on the form and while a message runs; never when the join needs no WhatsApp', () => {
    expect(verifySaysWhatsApp('form', false)).toBe(true);
    expect(verifySaysWhatsApp('checking', true)).toBe(true);
    expect(verifySaysWhatsApp('checking', false)).toBe(false);
    expect(verifySaysWhatsApp('saving', false)).toBe(false);
    expect(verifySaysWhatsApp('found', false)).toBe(false);
    expect(verifySaysWhatsApp('notOnList', true)).toBe(false);
    expect(page).toContain('{verifySaysWhatsApp(step, start != null) ? GYM_FIRST_WORDS.verifyBody(gymName) : gymName}');
  });
});
