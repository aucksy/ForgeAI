/**
 * R-808 slice 1 (No Gaps, Full lane; docs/designs/R-808.md "Slice 1 server plan"): the phone-account Edge Function's
 * decisions (supabase/functions/phone-account/steps.ts, PURE, no Deno APIs, so it runs here too).
 * - An app that asks (sends ask: true) gets the first-name question (NAME_CHECK with tries left) and TOO_MANY.
 * - The app in stores today sends neither choice nor ask: it keeps 0099's behaviour (a new backup when the name does
 *   not match an unused number) and its own reader (phoneAccountAnswerFrom) still understands every answer.
 * Before this card steps.ts did not exist and the function called phone_account_pick: every test here failed.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { phoneAccountAnswerFrom } from '../../src/cloud/phoneAccount';
import * as S from '../../../../supabase/functions/phone-account/steps';

const oldApp = S.readRequest({ proof: 'p', name: 'Ravi' })!;
const newApp = S.readRequest({ proof: 'p', name: 'Ravi', ask: true })!;

describe('R-808 phone-account request', () => {
  it('reads the old app body as open, not asking', () => {
    expect(oldApp).toEqual({ proof: 'p', name: 'Ravi', choice: 'open', ask: false });
  });
  it('reads choice and ask from a new app; anything else is open', () => {
    expect(S.readRequest({ proof: 'p', name: 'R', choice: 'new', ask: true })).toMatchObject({ choice: 'new', ask: true });
    expect(S.readRequest({ proof: 'p', name: 'R', choice: 'old' })).toMatchObject({ choice: 'old', ask: false });
    expect(S.readRequest({ proof: 'p', name: 'R', choice: 'drop', ask: 'yes' })).toMatchObject({ choice: 'open', ask: false });
  });
  it('cuts proof and name to size and refuses a body that is not an object', () => {
    const r = S.readRequest({ proof: 'x'.repeat(900), name: 'n'.repeat(200) })!;
    expect(r.proof.length).toBe(400);
    expect(r.name.length).toBe(60);
    expect(S.readRequest(null)).toBeNull();
    expect(S.readRequest([1])).toBeNull();
    expect(S.readRequest('proof')).toBeNull();
    expect(S.readRequest({ name: 'R' })!.proof).toBe('');
  });
});

describe('R-808 phone-account next step', () => {
  const opened = { ok: true, email: 'g@example.test', create: false, name_key: 'k', fresh: false, linked: true };
  it('signs in to the backup the number opens (a linked Google backup too)', () => {
    expect(S.nextStep(newApp, opened)).toEqual({
      kind: 'sign-in', email: 'g@example.test', create: false, nameKey: 'k', fresh: false, linked: true,
    });
    expect(S.nextStep(oldApp, { ok: true, email: 'm-x@phone.mettleup.fit', create: true, name_key: 'k', fresh: true }))
      .toMatchObject({ kind: 'sign-in', create: true, fresh: true, linked: false });
  });
  it('asks the first name used then, with tries left, only when the app can ask', () => {
    expect(S.nextStep(newApp, { error: 'NAME_CHECK', tries_left: 2 })).toEqual({ kind: 'reply', body: { error: 'NAME_CHECK', tries_left: 2 } });
    expect(S.nextStep(newApp, { error: 'NAME_CHECK', tries_left: -1 })).toEqual({ kind: 'reply', body: { error: 'NAME_CHECK', tries_left: 0 } });
    expect(S.nextStep(newApp, { error: 'TOO_MANY' })).toEqual({ kind: 'reply', body: { error: 'TOO_MANY' } });
  });
  it('gives the app in stores 0099 behaviour: one retry as a new backup, never the question', () => {
    expect(S.nextStep(oldApp, { error: 'NAME_CHECK', tries_left: 2 })).toEqual({ kind: 'again-new' });
    expect(S.nextStep(oldApp, { error: 'TOO_MANY' })).toEqual({ kind: 'again-new' });
    // The retry itself refused again: a server fault, never a loop.
    expect(S.nextStep(oldApp, { error: 'NAME_CHECK' }, true)).toEqual({ kind: 'reply', body: { error: 'SERVER' } });
  });
  it('passes the server refusals through', () => {
    for (const error of ['BAD_PROOF', 'NO_NAME', 'NO_SECRET', 'BAD_CHOICE']) {
      expect(S.nextStep(newApp, { error })).toEqual({ kind: 'reply', body: { error } });
    }
    expect(S.nextStep(newApp, {})).toEqual({ kind: 'reply', body: { error: 'BAD_PROOF' } });
    expect(S.nextStep(newApp, { ok: true })).toEqual({ kind: 'reply', body: { error: 'BAD_PROOF' } });
  });
});

describe('R-808 the app in stores still reads every answer', () => {
  it('signed in: the old shape plus linked', () => {
    expect(phoneAccountAnswerFrom(S.signedInBody('th', true, false))).toEqual({ ok: true, tokenHash: 'th', fresh: true });
    expect(phoneAccountAnswerFrom(S.signedInBody('th', false, true))).toEqual({ ok: true, tokenHash: 'th', fresh: false });
  });
  it('refusals it already knows keep their meaning', () => {
    expect(phoneAccountAnswerFrom({ error: 'BAD_PROOF' })).toEqual({ ok: false, problem: 'bad-proof' });
    expect(phoneAccountAnswerFrom({ error: 'NO_NAME' })).toEqual({ ok: false, problem: 'no-name' });
  });
});

describe('R-808 the Edge Function uses the new call', () => {
  const src = readFileSync(join(__dirname, '../../../../supabase/functions/phone-account/index.ts'), 'utf8');
  it('calls phone_account_open with the choice, never phone_account_pick', () => {
    expect(src).toContain("admin.rpc('phone_account_open'");
    expect(src).toContain('p_choice: choice');
    expect(src).not.toContain("rpc('phone_account_pick'");
  });
  it('retries as a new backup only through nextStep, and answers with signedInBody', () => {
    expect(src).toContain("open('new')");
    expect(src).toContain('nextStep(want, got, true)');
    expect(src).toContain('signedInBody(tokenHash, p.fresh, p.linked)');
  });
});
