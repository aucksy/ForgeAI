/**
 * R-658 (F292): back from WhatsApp, the number check says "Checking your number…" at once and the big
 * "Open WhatsApp" button goes away; only after 20 s with no message does it say so and offer "Open WhatsApp again".
 * Design: docs/designs/R-658.md. The rule is pure (waCheckPhase.ts); the 3 phone screens that run the check must all
 * draw it through the one shared view (WaCheckWaiting.tsx), so no screen keeps its own "before you send" copy.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { BANNED_MEMBER_WORDS } from '@/lib/words';
import { CHECK_MS, WA_CHECK_WORDS, awayAfter, waCheckPhase } from '@/onboarding/waCheckPhase';

const read = (p: string) => readFileSync(resolve(__dirname, '../../src', p), 'utf8');

describe('waCheckPhase: what the waiting screen shows', () => {
  const t0 = 1_000_000;

  it('before the person leaves for WhatsApp (or WhatsApp did not open): the send look', () => {
    expect(waCheckPhase(null, t0, false)).toBe('send');
  });

  it('back from WhatsApp: checking for 20 seconds, then the "not got it yet" look', () => {
    expect(CHECK_MS).toBe(20_000);
    expect(waCheckPhase(t0, t0, false)).toBe('checking');
    expect(waCheckPhase(t0, t0 + 19_999, false)).toBe('checking');
    expect(waCheckPhase(t0, t0 + 20_000, false)).toBe('slow');
    expect(waCheckPhase(t0, t0 + 120_000, false)).toBe('slow');
  });

  it('a problem from the server always wins (its line shows with the buttons)', () => {
    expect(waCheckPhase(t0, t0 + 1_000, true)).toBe('send');
    expect(waCheckPhase(t0, t0 + 30_000, true)).toBe('send');
  });

  it('a clock that jumps back never shows "slow" early', () => {
    expect(waCheckPhase(t0, t0 - 5_000, false)).toBe('checking');
  });
});

describe('awayAfter: only going to the background counts as leaving', () => {
  const t0 = 2_000_000;
  const start = { away: false, backAt: null };

  it('background then active = came back now', () => {
    const away = awayAfter(start, 'background', t0);
    expect(away).toEqual({ away: true, backAt: null });
    expect(awayAfter(away, 'active', t0 + 7_000)).toEqual({ away: false, backAt: t0 + 7_000 });
  });

  it('the notification shade (inactive) is not leaving', () => {
    const shade = awayAfter(start, 'inactive', t0);
    expect(awayAfter(shade, 'active', t0 + 1_000)).toEqual({ away: false, backAt: null });
  });

  it('each new return starts the 20 seconds again', () => {
    let s = awayAfter(awayAfter(start, 'background', t0), 'active', t0 + 1_000);
    s = awayAfter(awayAfter(s, 'background', t0 + 40_000), 'active', t0 + 45_000);
    expect(s.backAt).toBe(t0 + 45_000);
    expect(waCheckPhase(s.backAt, t0 + 50_000, false)).toBe('checking');
  });

  it('active while already in front changes nothing', () => {
    expect(awayAfter(start, 'active', t0)).toBe(start);
  });
});

describe('the words (member-words, R-658)', () => {
  it('checking: a spinner line and a short reason, never "send"', () => {
    expect(WA_CHECK_WORDS.checkingTitle).toBe('Checking your number…');
    expect(WA_CHECK_WORDS.checkingBody).toBe('This takes a few seconds.');
    expect(`${WA_CHECK_WORDS.checkingTitle} ${WA_CHECK_WORDS.checkingBody}`.toLowerCase()).not.toContain('send');
  });

  it('slow: says what to check and offers the app again', () => {
    expect(WA_CHECK_WORDS.slowTitle).toBe('We have not got your message yet');
    expect(WA_CHECK_WORDS.slowBody).toContain('Open WhatsApp again');
    // Feel review (G5): the slow look says the app is still checking (not when there is no internet).
    expect(WA_CHECK_WORDS.stillChecking).toBe('Still checking for your message…');
    expect(read('onboarding/components/WaCheckWaiting.tsx')).toContain("phase === 'slow' && !noAnswer ?");
    expect(WA_CHECK_WORDS.openAgain).toBe('Open WhatsApp again');
  });
});

describe('the family: all 3 phone screens draw the shared waiting view', () => {
  const screens = ['onboarding/components/WelcomePhone.tsx', 'app/find-gym.tsx', 'components/settings/PhoneBackup.tsx'];

  it.each(screens)('%s uses WaCheckWaiting and the return tracker', (p) => {
    const src = read(p);
    expect(src).toContain('<WaCheckWaiting');
    expect(src).toContain('useWaCheckPhase(');
  });

  it.each(screens)('%s no longer draws its own "Send the message" title or Open WhatsApp button', (p) => {
    const src = read(p);
    // The send title goes to the shared view as a prop; the screen never draws it in its own <Text>.
    expect(src).not.toMatch(/>\s*\{\w+\.waitingTitle\}\s*</);
    expect(src).not.toMatch(/label=\{(SIGN_IN|FIND_GYM)\.openWhatsApp\}/);
  });

  it('the shared view hides the big button while checking, and has a live spinner line', () => {
    const view = read('onboarding/components/WaCheckWaiting.tsx');
    expect(view).toContain("phase === 'checking'");
    expect(view).toContain('ActivityIndicator');
    expect(view).toContain('accessibilityLiveRegion="polite"');
    expect(view).toContain('testID="wa-check-checking"');
    expect(view).toContain('awayAfter(');
    // A way out stays while checking (G2: someone who came back without sending).
    const checking = view.slice(view.indexOf("phase === 'checking' ?"), view.indexOf(') : ('));
    expect(checking).toContain('onStartAgain');
    expect(checking).not.toContain('PrimaryButton');
  });

  it('no answer from the server at 20 s: a calm internet line, not "check that it was sent"', () => {
    expect(WA_CHECK_WORDS.offlineBody).toBe('The app cannot connect right now. Check your internet. We will keep trying.');
    expect(read('onboarding/components/WaCheckWaiting.tsx')).toContain('noAnswer ? WA_CHECK_WORDS.offlineBody : WA_CHECK_WORDS.slowBody');
  });

  it('the new lines pass the banned-words list', () => {
    const all = Object.values(WA_CHECK_WORDS).join(' | ');
    for (const b of BANNED_MEMBER_WORDS) expect(b.re.test(all), b.word).toBe(false);
  });
});
