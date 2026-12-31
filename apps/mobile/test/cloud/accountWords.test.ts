/**
 * The member's words about their ForgeAI account (tracker #50/#43, src/cloud/accountWords.ts): the
 * status line says the truth in each state, every failure has calm words, and no line uses a word
 * members never see.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));

import { ACCOUNT_WORDS, appleLeftLine, bringBackFailureWords, copyFailureWords, copyStatusLine, deleteAccountBody } from '@/cloud/accountWords';
import { parseStoredAccount, parseTooLong } from '@/cloud/accountMeta';
import { onboardingFromProfile } from '@/store/accountStore';
import { BANNED_MEMBER_WORDS } from '@/lib/words';

const when = (ms: number): string => `at ${ms}`;
const S = { waiting: 0, lastAt: null as number | null, needsSignIn: false, full: false };

describe('the status line', () => {
  it('says what is true now, most urgent first', () => {
    expect(copyStatusLine(null, when)).toBe(ACCOUNT_WORDS.notCopiedYet);
    expect(copyStatusLine({ ...S, lastAt: 5 }, when)).toBe('Your workouts are saved to your MettleUp account automatically. Last saved: at 5.');
    expect(copyStatusLine({ ...S, waiting: 1, lastAt: 5, reason: 'offline' }, when)).toBe('1 change is waiting for the internet. They are saved by themselves when you are online. Last saved: at 5.');
    expect(copyStatusLine({ ...S, waiting: 3, reason: 'offline' }, when)).toMatch(/^3 changes are waiting/);
    expect(copyStatusLine({ ...S, waiting: 3, full: true }, when)).toBe(ACCOUNT_WORDS.full);
    expect(copyStatusLine({ ...S, waiting: 3, full: true, needsSignIn: true }, when)).toBe(ACCOUNT_WORDS.needsSignIn);
  });

  // R-1132 D2 (R-947): a workout longer than the server takes stays on this phone; the line says so.
  it('a too-long workout is named, with what to do; never "are saved" alone', () => {
    const keep = ' To keep a copy, use "Save my history" in Settings, "Save as a spreadsheet".';
    const one = 'It stays on this phone only.';
    const two = 'They stay on this phone only.';
    expect(copyStatusLine({ ...S, lastAt: 5, tooLong: { n: 1, w: 1 } }, when)).toBe(`1 workout is too long to save to your account. ${one}${keep} Last saved: at 5.`);
    expect(copyStatusLine({ ...S, lastAt: 5, tooLong: { n: 2, w: 2 } }, when)).toBe(`2 workouts are too long to save to your account. ${two}${keep} Last saved: at 5.`);
    // A folder of routines is not in the spreadsheet: "item", and no advice that does not help.
    expect(copyStatusLine({ ...S, lastAt: 5, tooLong: { n: 1, w: 0 } }, when)).toBe(`1 item is too long to save to your account. ${one} Last saved: at 5.`);
    expect(copyStatusLine({ ...S, lastAt: 5, tooLong: { n: 2, w: 1 } }, when)).toBe(`2 items are too long to save to your account. ${two} Last saved: at 5.`);
    // Nothing saved yet: no time.
    expect(copyStatusLine({ ...S, tooLong: { n: 1, w: 1 } }, when)).toBe(`1 workout is too long to save to your account. ${one}${keep}`);
  });

  it('a too-long workout comes after the more urgent lines, and none keeps the normal line', () => {
    const tooLong = { n: 1, w: 1 };
    expect(copyStatusLine({ ...S, waiting: 1, reason: 'refused', tooLong }, when)).toBe(ACCOUNT_WORDS.refusedWaiting(1));
    expect(copyStatusLine({ ...S, needsSignIn: true, tooLong }, when)).toBe(ACCOUNT_WORDS.needsSignIn);
    expect(copyStatusLine({ ...S, full: true, tooLong }, when)).toBe(ACCOUNT_WORDS.full);
    expect(copyStatusLine({ ...S, lastAt: 5, tooLong: null }, when)).toBe(ACCOUNT_WORDS.allCopied('at 5'));
    // R-1132: a full bring-back still to come: never "saved", also with a too-long workout; what waits is named first.
    expect(copyStatusLine({ ...S, lastAt: 5, mergePending: 'offline', tooLong }, when)).toBe(`${bringBackFailureWords('offline')} Last saved: at 5.`);
    expect(copyStatusLine({ ...S, mergePending: 'soon' }, when)).toBe(ACCOUNT_WORDS.notCopiedYet);
    expect(copyStatusLine({ ...S, waiting: 2, mergePending: 'offline' }, when)).toBe(ACCOUNT_WORDS.notSavedYet(2));
    expect(copyStatusLine({ ...S, lastAt: 5, mergePending: null }, when)).toBe(ACCOUNT_WORDS.allCopied('at 5'));
  });
  it('R-1132 (D-14): a phone that could not look at what changed never says "saved"', () => {
    const FULL = "Your phone's storage is full, so your newest changes are not saved to your account yet. Free some space on this phone, and MettleUp tries again by itself.";
    expect(copyStatusLine({ ...S, scanFailed: 'full' }, when)).toBe(FULL);
    expect(copyStatusLine({ ...S, lastAt: 5, scanFailed: 'full' }, when)).toBe(`${FULL} Last saved: at 5.`);
    // The full phone goes before what waits; "sign in again" goes before the full phone.
    expect(copyStatusLine({ ...S, waiting: 2, lastAt: 5, scanFailed: 'full' }, when)).toBe(`${FULL} Last saved: at 5.`);
    expect(copyStatusLine({ ...S, needsSignIn: true, scanFailed: 'full' }, when)).toBe(ACCOUNT_WORDS.needsSignIn);
    expect(copyStatusLine({ ...S, scanFailed: 'other' }, when)).toBe(ACCOUNT_WORDS.notCopiedYet);
    expect(copyStatusLine({ ...S, lastAt: 5, scanFailed: 'other' }, when)).toBe(`${ACCOUNT_WORDS.notCopiedYet} Last saved: at 5.`);
    // A scan that worked: "saved", as before.
    expect(copyStatusLine({ ...S, lastAt: 5, scanFailed: null }, when)).toBe(ACCOUNT_WORDS.allCopied('at 5'));
  });

  it('the kept count: a value that cannot be read means none', () => {
    expect(parseTooLong('{"n":2,"w":1}')).toEqual({ n: 2, w: 1 });
    for (const bad of [null, '', '{bad', 'null', '{"n":0,"w":0}', '{"n":"x","w":1}', '[1]']) expect(parseTooLong(bad), String(bad)).toBeNull();
  });

  it('every failure has calm words that say the workouts are safe or what to do', () => {
    for (const f of ['offline', 'signed-out', 'not-ready', 'full', 'refused', 'demo'] as const) {
      expect(copyFailureWords(f).length).toBeGreaterThan(10);
    }
    expect(copyFailureWords('offline')).toBe('Could not reach MettleUp. Your workouts are safe on this phone. Check your internet, or try again in a few minutes.');
  });

  it('R-1145: a bring-back with no answer never says that the workouts are on this phone; other failures keep their line', () => {
    expect(bringBackFailureWords('offline')).toBe('Could not reach MettleUp to bring your workouts back. Check your internet, or try again in a few minutes.');
    expect(ACCOUNT_WORDS.bringBackFailed).toBe('Could not bring your workouts back. Try again in a few minutes.');
    for (const line of [bringBackFailureWords('offline'), ACCOUNT_WORDS.bringBackFailed]) expect(line).not.toMatch(/on this phone/);
    for (const f of ['signed-out', 'not-ready', 'full', 'refused', 'demo'] as const) expect(bringBackFailureWords(f)).toBe(copyFailureWords(f));
  });

  it('never a banned word', () => {
    const lines = [
      ...Object.values(ACCOUNT_WORDS).map((v) => (typeof v === 'function' ? String((v as (n: never) => string)(2 as never)) : v)),
      ...(['offline', 'signed-out', 'not-ready', 'full', 'refused', 'demo'] as const).map(copyFailureWords),
      bringBackFailureWords('offline'),
    ].join(' ');
    for (const b of BANNED_MEMBER_WORDS) expect(b.re.test(lines), b.word).toBe(false);
    expect(lines).not.toMatch(/\bsync|\bcloud\b/i);
  });
});

describe('ios-store-review: deleting an account with Sign in with Apple', () => {
  it('the question: Apple’s line for an Apple account, before the subscription line; a Google member sees neither', () => {
    const apple = 'When you tap "Delete account", Apple asks you to confirm, so we can also remove MettleUp from "Sign in with Apple".';
    expect(deleteAccountBody(null)).toBe(ACCOUNT_WORDS.deleteBody);
    expect(deleteAccountBody(null, false, true)).toBe(`${ACCOUNT_WORDS.deleteBody} ${apple}`);
    expect(deleteAccountBody('apple', false, true)).toBe(`${ACCOUNT_WORDS.deleteBody} ${apple} ${ACCOUNT_WORDS.deleteAppleLine}`);
    expect(deleteAccountBody('apple', true, true)).toBe(`${ACCOUNT_WORDS.deleteBody} ${apple} ${ACCOUNT_WORDS.deleteAppleLine} ${ACCOUNT_WORDS.deleteLife}`);
    expect(deleteAccountBody('apple')).toBe(`${ACCOUNT_WORDS.deleteBody} ${ACCOUNT_WORDS.deleteAppleLine}`);
  });
  it('each question names its own button', () => {
    expect(ACCOUNT_WORDS.deleteAppleConfirm).toContain(`"${ACCOUNT_WORDS.deleteConfirm}"`);
    expect(ACCOUNT_WORDS.deleteAppleConfirmErase).toContain('"Delete my account"');
    expect(ACCOUNT_WORDS.deleteAppleConfirmUnder18).toContain('"Delete and continue"');
  });
  it('the way to remove the link ends at the last tap, on each phone', () => {
    expect(appleLeftLine(true)).toBe('We could not remove MettleUp from "Sign in with Apple". To remove it yourself, open iPhone Settings, tap your name, then "Sign-In & Security", then "Sign in with Apple", then MettleUp, and stop using it.');
    expect(appleLeftLine(false)).toBe('Your account also uses "Sign in with Apple". To remove MettleUp from it, sign in at account.apple.com, open "Sign-In and Security", then "Sign in with Apple", then MettleUp, and stop using it.');
  });
  it('the kept words name no company', () => {
    expect(ACCOUNT_WORDS.deletedKeptSignIn).toContain('Your sign-in stays because your gym uses it.');
    expect(ACCOUNT_WORDS.deletedKeptSignIn).not.toMatch(/Google|Apple/);
  });
});

describe('the kept account and profile', () => {
  it('a damaged account mark reads as signed out', () => {
    expect(parseStoredAccount('')).toBeNull();
    expect(parseStoredAccount('{bad')).toBeNull();
    expect(parseStoredAccount('{"userId":""}')).toBeNull();
    expect(parseStoredAccount('{"userId":"u1","email":"a@b.c"}')).toEqual({ userId: 'u1', email: 'a@b.c', name: null, since: 0 });
  });

  it('a kept profile becomes the welcome answers, with no phone number and no body weight', () => {
    const input = onboardingFromProfile({
      name: 'Rahul', age: 31, height_cm: 176, goal: 'strength', experience: 'advanced', gym_name: '', member_since_iso: '2026-01-01',
      calorie_target: 2600, protein_target_g: 140, carbs_target_g: 320, fat_target_g: 80, unit_system: 'metric', language: 'en', bio: null, link: null,
    });
    expect(input).toMatchObject({ name: 'Rahul', goal: 'strength', experience: 'advanced', phoneE164: null, bodyWeightKg: null });
    expect(onboardingFromProfile({ name: 'X', goal: 'weird', experience: 'odd' } as unknown as Parameters<typeof onboardingFromProfile>[0])).toMatchObject({ goal: 'general', experience: 'beginner' });
  });
});
