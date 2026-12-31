/**
 * R-1081 task 1.10 answer (planning chat, 17 Dec 2026): with the "Used MettleUp before?" link gone, the cloud flows reach
 * the welcome phone screen the way a real member with a phone-number account does: Google is refused on a phone with
 * that account's workouts, and "Sign in as the number ending in ..." opens the phone screen. The qa-google stand-in
 * gets answer=phone for that. A release build (no 'googleSignIn' stand-in) ignores the link.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { welcomeRefusal } from '@/cloud/accountWords';
import { keepQaGoogle, qaGoogleAnswer, qaGoogleFromUrl, qaPhoneRefusal } from '@/cloud/qaGoogle';
import { afterSignIn } from '@/onboarding/signFirst';

const QA_BUILD = { qaStandIns: ['googleSignIn'] };

describe('qa-google answer=phone', () => {
  it('reads the link, with the last 4 digits (default 4321)', () => {
    expect(qaGoogleFromUrl('mettleup://qa-google?answer=phone')).toEqual({ answer: 'phone', first: null, last: null, end: '4321' });
    expect(qaGoogleFromUrl('mettleup://qa-google?answer=phone&end=0043')).toEqual({ answer: 'phone', first: null, last: null, end: '0043' });
    // negative: a broken end falls back; other answers carry no end
    expect(qaGoogleFromUrl('mettleup://qa-google?answer=phone&end=12a4')?.end).toBe('4321');
    expect(qaGoogleFromUrl('mettleup://qa-google?answer=ok')).toEqual({ answer: 'ok', first: null, last: null });
    expect(qaGoogleFromUrl('mettleup://qa-google?answer=maybe')).toBeNull();
  });

  it('gives the real refused answer for a phone-number account', () => {
    const qa = qaGoogleFromUrl('mettleup://qa-google?answer=phone&end=4321');
    expect(qa).not.toBeNull();
    const r = qaPhoneRefusal(qa!, welcomeRefusal(false));
    expect(r).toEqual({ kind: 'error', words: welcomeRefusal(false), refused: true, other: 'the number ending in 4321', otherWay: 'phone' });
    // the first screen's own rule turns it into the S4 refused step with "Sign in as <other>"
    const step = afterSignIn(r, { gymCode: false, offlineNow: false, name: null, iphone: false });
    expect(step).toEqual({ kind: 'refused', other: 'the number ending in 4321', otherWay: 'phone', line: welcomeRefusal(false) });
  });

  it('a release build ignores it: nothing is kept without the stand-in', () => {
    const qa = qaGoogleFromUrl('mettleup://qa-google?answer=phone');
    expect(keepQaGoogle(qa, {})).toBe(false);
    expect(keepQaGoogle(qa, { qaStandIns: [] })).toBe(false);
    expect(keepQaGoogle(qa, undefined)).toBe(false);
    expect(qaGoogleAnswer()).toBeNull();
    expect(keepQaGoogle(qa, QA_BUILD)).toBe(true);
    expect(qaGoogleAnswer()?.answer).toBe('phone');
  });

  it('R-1340: then=back can bring a saved profile in pounds with a gym name; the words count only there', () => {
    expect(qaGoogleFromUrl('mettleup://qa-google?answer=ok&then=back&units=lb&gym=QA%20Old%20Gym')).toEqual({ answer: 'ok', first: null, last: null, then: 'back', units: 'lb', gym: 'QA Old Gym' });
    // negative: another answer, another unit, no then=back
    expect(qaGoogleFromUrl('mettleup://qa-google?answer=ok&then=new&units=lb&gym=X')).toEqual({ answer: 'ok', first: null, last: null, then: 'new' });
    expect(qaGoogleFromUrl('mettleup://qa-google?answer=ok&then=back&units=kg')).toEqual({ answer: 'ok', first: null, last: null, then: 'back' });
    expect(qaGoogleFromUrl('mettleup://qa-google?answer=phone&units=lb')).toEqual({ answer: 'phone', first: null, last: null, end: '4321' });
  });

  it('the first screen answers it only from the stand-in, and "Sign in as" opens the phone screen', () => {
    const src = readFileSync(resolve(__dirname, '../../src/onboarding/components/SignFirst.tsx'), 'utf8');
    expect(src).toContain("if (qa.answer === 'phone') return qaPhoneRefusal(qa, welcomeRefusal(false));");
    expect(src).toMatch(/const qa = qaGoogleAnswer\(\);[\s\S]{0,900}qa\.answer === 'phone'/);
    expect(src).toMatch(/if \(w === 'phone'\) \{\s*onPhone\(\);/);
  });
});
