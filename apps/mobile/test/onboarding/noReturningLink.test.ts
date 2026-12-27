/**
 * onboarding-signup-fixes task 1.10 (design D11, L9; owner yes "Yes, remove it", 17 Dec 2026): the welcome shows no
 * returning-member link (its words began with Used MettleUp before). Google and Apple sign-in bring workouts back; on the phone
 * sign-in view the Google restore shows directly (no link in front of it). The restore screen's phone button (old
 * phone-number accounts) stays.
 * Pure rule (welcomeStart.startButtons) plus source reads (the phone test lane has no React Native render).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { SIGN_IN } from '@/onboarding/phoneSignIn';
import { startButtons } from '@/onboarding/welcomeStart';

const read = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');

describe('scenario "no returning link"', () => {
  it('the start view lists never hold the returning link, in any state', () => {
    for (const others of [false, true]) {
      for (const googleShown of [false, true]) {
        for (const phoneOn of [false, true]) {
          expect(startButtons({ phoneOn, others, googleShown, ownData: false }) as string[]).not.toContain('returning');
        }
      }
    }
    expect(startButtons({ phoneOn: true, others: false, googleShown: true, ownData: false })).toEqual(['joinGymMain', 'otherWays']);
  });
  it('the words and the link are gone from the welcome and the sign-in words', () => {
    const screen = read('onboarding/components/WelcomeScreen.tsx');
    const words = read('onboarding/phoneSignIn.ts');
    const lists = read('onboarding/welcomeStart.ts');
    for (const src of [screen, words, lists]) {
      expect(src).not.toContain('Used MettleUp before');
      expect(src).not.toContain('SIGN_IN.returning');
    }
    expect(screen).not.toContain('welcome-returning');
    expect(screen).not.toContain('returningOpen');
    expect(lists).not.toContain("'returning'");
    expect((SIGN_IN as Record<string, unknown>).returning).toBeUndefined();
  });
});

describe('still works: Google sign-in brings workouts back; old phone-number accounts', () => {
  it('the phone view shows the Google restore directly while the phone check has not brought the account back', () => {
    const screen = read('onboarding/components/WelcomeScreen.tsx');
    expect(screen).toMatch(/\{googleShown && !phoneCameBack \? \(\s*<WelcomeGoogle/);
  });
  it('the restore screen keeps its phone button', () => {
    expect(read('onboarding/components/SignFirst.tsx')).toContain('<OutlinePill label={SIGN_IN.button} onPress={onPhone} testID="sign-first-phone" />');
  });
});
