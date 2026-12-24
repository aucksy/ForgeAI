/**
 * G27 (join-one-journey 8.3): "Skip for now" on the older verify view (a join that is done already, not a held one).
 * Signed in, it opened the setup questions. Now it ends like every other way out of the welcome: the Workout tab, with
 * no setup questions and no ask to verify (owner, 19 Dec 2026, R-1103 #9).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { skipForNowAction } from '@/onboarding/welcomeSteps';

describe('G27: skipForNowAction', () => {
  it('signed in: the welcome ends', () => {
    expect(skipForNowAction({ configured: true, signedIn: true })).toBe('finish');
  });
  it('not signed in, and signing in is possible: "Skip backup?" as before', () => {
    expect(skipForNowAction({ configured: true, signedIn: false })).toBe('skipAsk');
  });
  it('a build with no sign-in has nothing to ask', () => {
    expect(skipForNowAction({ configured: false, signedIn: false })).toBe('finish');
    expect(skipForNowAction({ configured: false, signedIn: true })).toBe('finish');
  });
});

describe('G27: the welcome uses it', () => {
  const screen = readFileSync(join(__dirname, '../../src/onboarding/components/WelcomeScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');
  const at = screen.indexOf('const verifyLater = ');
  const verifyLater = at < 0 ? '' : screen.slice(at, screen.indexOf('\n  };', at));

  it('"signed in" is still an account, or a sign-in on the first screen (R-1054)', () => {
    expect(verifyLater).toContain('skipForNowAction({ configured: acc.configured, signedIn: acc.account != null || signFirstPassed })');
    expect(verifyLater).toContain("if (next === 'skipAsk') return setSkipAsk(true);");
  });

  it('it ends in the gym she joined, with the name she joined with, so no question is left', () => {
    expect(verifyLater).toContain('void finishOnGymTab(first, j?.gymName ?? \'\');');
    expect(verifyLater).toContain('j?.firstName.trim() || quietStartName({ google: googleName, draft: draft.name }).first.trim()');
    expect(verifyLater).not.toContain('stepsAfterJoin(');
  });

  it('negative: Skip for now shows no wrong note, and saves no pending gym (she is in the gym already)', () => {
    expect(verifyLater.length).toBeGreaterThan(0);
    expect(verifyLater).not.toContain('joinLater(');
    expect(verifyLater).not.toContain('savePendingGym(');
    expect(verifyLater).not.toContain('showLaterNote(');
  });
});
