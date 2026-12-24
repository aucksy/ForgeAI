/**
 * R-998 (F335, 12 Dec 2026): a returning member on iPhone signs back in to their own workouts with no dead end.
 * - The not-found card: only when the number's account came back with something (workouts or a saved profile) it says
 *   "Welcome back" (never for a fresh, empty account: a Google user on iPhone gets a new account, G2 A1).
 * - The backup-file link shows where Google cannot sign in (iPhone), never on Android (both sides run here).
 * - The QA link's acct=1 stands in for "the account came back" (QA builds only).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { driveRestoreHere } from '@/cloud/googleHere';
import { BANNED_MEMBER_WORDS } from '@/lib/words';
import { backupFileLinkShown, notFoundCard, qaSignInFromUrl, restoredFrom, SIGN_IN } from '@/onboarding/phoneSignIn';

describe('the not-found card', () => {
  it('says the old words when nothing came back (no account, a fresh account, a failed download)', () => {
    for (const restored of [null, { workouts: 0, profile: false }]) {
      const c = notFoundCard(restored);
      expect(c.title).toBe('We did not find your number at a gym on MettleUp');
      expect(c.body).toBe(SIGN_IN.notFoundBody);
      expect(c.button).toBe('Set up the app');
    }
  });

  it('welcomes back a member whose workouts came back, and opens the app when the profile came too', () => {
    const c = notFoundCard({ workouts: 412, profile: true });
    expect(c.title).toBe('Welcome back');
    expect(c.body).toBe('Your 412 workouts are back. No gym on MettleUp has your number yet, so the app opens without a gym. You can join your gym later on the "Gym" tab.');
    expect(c.button).toBe('Continue');
    expect(notFoundCard({ workouts: 3, profile: false }).button).toBe('Set up the app');
    expect(notFoundCard({ workouts: 1, profile: false }).body.startsWith('Your 1 workout is back. ')).toBe(true);
  });

  it('says only the profile is back when no workout came back', () => {
    const c = notFoundCard({ workouts: 0, profile: true });
    expect(c.title).toBe('Welcome back');
    expect(c.body.startsWith('Your profile is back. ')).toBe(true);
    expect(c.body).not.toMatch(/workouts are back/);
    expect(c.button).toBe('Continue');
  });

  it('never uses a banned word, and every sentence ends', () => {
    for (const r of [null, { workouts: 1, profile: true }, { workouts: 0, profile: true }]) {
      const c = notFoundCard(r);
      for (const w of BANNED_MEMBER_WORDS) expect(`${c.title} ${c.body}`, w.word).not.toMatch(w.re);
      expect(c.body).toMatch(/[.]$/);
    }
  });
});

describe('what the account sign-in answer counts as "came back"', () => {
  it('only a signed-in answer with workouts or a saved profile', () => {
    expect(restoredFrom({ kind: 'signed-in', broughtBack: 5 }, false)).toEqual({ workouts: 5, profile: false });
    expect(restoredFrom({ kind: 'signed-in', broughtBack: 0 }, true)).toEqual({ workouts: 0, profile: true });
    expect(restoredFrom({ kind: 'signed-in', broughtBack: 0 }, false)).toBeNull();
    expect(restoredFrom({ kind: 'error' }, true)).toBeNull();
    expect(restoredFrom(null, true)).toBeNull();
  });
});

describe('the backup-file link (iPhone side and Android side)', () => {
  it('shows on iPhone, where Google cannot sign in', () => {
    expect(backupFileLinkShown(driveRestoreHere(true))).toBe(true);
  });
  it('never shows on Android, where the Google way back is on the same screen', () => {
    expect(backupFileLinkShown(driveRestoreHere(false))).toBe(false);
  });
  it('has its words, a question and a next step', () => {
    expect(SIGN_IN.backupFile).toBe('Used Google on your old phone? Bring your workouts from a backup file');
  });
  it('is wired: the welcome passes it only where the link is shown, and Back from Bring returns to the phone screen', () => {
    const src = readFileSync(resolve(__dirname, '../../src/onboarding/components/WelcomeScreen.tsx'), 'utf8');
    expect(src).toMatch(/onBackupFile=\{backupFileLinkShown\(driveRestoreHere\(\)\) \?/);
    expect(src).toMatch(/goView\(bringBack\)/);
    const phone = readFileSync(resolve(__dirname, '../../src/onboarding/components/WelcomePhone.tsx'), 'utf8');
    // G2 A2: never while a WhatsApp check waits, saves, checks or opens the gym.
    // verify-tap-answers: it stays with the form for the moment that WhatsApp opens; never beside the waiting card.
    expect(phone).toContain("const formShown = step.kind === 'form' || here;");
    expect(phone).toContain("onBackupFile && (formShown || step.kind === 'none')");
  });
});

describe('the QA link stands in for "the account came back"', () => {
  it('reads acct=1, and nothing else turns it on', () => {
    expect(qaSignInFromUrl('mettleup://qa-signin?on=1&none=1&acct=1')).toEqual({ on: true, answer: [], wait: false, account: true });
    expect(qaSignInFromUrl('mettleup://qa-signin?on=1&none=1')?.account).toBe(false);
    expect(qaSignInFromUrl('mettleup://qa-signin?on=1&none=1&acct=yes')?.account).toBe(false);
  });
});

describe('feel review: no Google way back under "Welcome back"', () => {
  it('the phone screen tells the welcome, and the welcome hides its Google way back then', () => {
    const screen = readFileSync(resolve(__dirname, '../../src/onboarding/components/WelcomeScreen.tsx'), 'utf8');
    const phone = readFileSync(resolve(__dirname, '../../src/onboarding/components/WelcomePhone.tsx'), 'utf8');
    expect(screen).toContain('onCameBack={setPhoneCameBack}');
    expect(screen).toContain('{googleShown && !phoneCameBack ? (');
    expect(phone).toMatch(/cameBackRef\.current\?\.\(restored != null\)/);
  });
});
