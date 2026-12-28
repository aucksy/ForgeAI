/**
 * R-658 (F292): back from WhatsApp, the number check says "Verifying your number…" at once and the big
 * "Open WhatsApp" button goes away; only after 20 s with no message does it say so and offer "Open WhatsApp again".
 * Design: docs/designs/R-658.md. The rule is pure (waCheckPhase.ts); the 3 phone screens that run the check must all
 * draw it through the one shared view (WaCheckWaiting.tsx), so no screen keeps its own "before you send" copy.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { BANNED_MEMBER_WORDS } from '@/lib/words';
import { CHECK_MS, OPENING_MS, WA_CHECK_WORDS, awayAfter, codeInTwo, waCheckPhase } from '@/onboarding/waCheckPhase';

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

describe("R-1081 F422 (design D4): 'opening' while the app opens WhatsApp, never the send look", () => {
  const t0 = 3_000_000;

  it('opened at t0: "Opening WhatsApp…" at 0 ms and at 3,999 ms', () => {
    expect(OPENING_MS).toBe(4000);
    expect(waCheckPhase(null, t0, false, t0)).toBe('opening');
    expect(waCheckPhase(null, t0 + 3_999, false, t0)).toBe('opening');
  });

  it('still in front at 4,000 ms: WhatsApp did not open, the send look', () => {
    expect(waCheckPhase(null, t0 + 4_000, false, t0)).toBe('send');
  });

  it('iPhone open prompt: the app is inactive (away), so "Opening WhatsApp…" stays past 4 s', () => {
    expect(waCheckPhase(null, t0 + 6_000, false, t0, true)).toBe('opening');
  });

  it('back without sending: verifying, then the slow look', () => {
    expect(waCheckPhase(t0 + 2_000, t0 + 2_500, false, t0)).toBe('checking');
    expect(waCheckPhase(t0 + 2_000, t0 + 22_000, false, t0)).toBe('slow');
  });

  it('a problem from the server: the send look with its line', () => {
    expect(waCheckPhase(null, t0 + 100, true, t0)).toBe('send');
  });

  it('save failed (R-972): openedAt null, the send look at once', () => {
    expect(waCheckPhase(null, t0, false, null)).toBe('send');
  });

  it('the shared view draws it: spinner, "Opening WhatsApp…", the small Start again, no big button', () => {
    expect(WA_CHECK_WORDS.opening).toBe('Opening WhatsApp…');
    const view = read('onboarding/components/WaCheckWaiting.tsx');
    const opening = view.slice(view.indexOf("phase === 'opening' ?"), view.indexOf("phase === 'checking' ?"));
    expect(opening).toContain('testID="wa-check-opening"');
    expect(opening).toContain('WA_CHECK_WORDS.opening');
    expect(opening).toContain('onStartAgain');
    // R-874: the opening look's Start again has its own hidden test name.
    expect(opening).toContain('testID="wa-check-opening-start-again"');
    expect(opening).not.toContain('PrimaryButton');
  });

  it.each(['onboarding/components/WelcomePhone.tsx', 'app/find-gym.tsx', 'components/settings/PhoneBackup.tsx'])('%s notes when it opened WhatsApp and passes it on', (p) => {
    const src = read(p);
    expect(src).toContain('setOpenedAt(Date.now());');
    expect(src).toContain(', openedAt);');
    expect(src).not.toMatch(/[^n] openWhatsApp\((r\.)?start\)|onOpen=\{\(\) => openWhatsApp\(/);
  });

  it('the gym verify screen reads openedAt from the store, set when WhatsApp opens and cleared when the save failed', () => {
    expect(read('shop/VerifyMembership.tsx')).toContain("useWaCheck(step === 'waiting' ? start : null, error, openedAt)");
    const api = read('onboarding/gymFirstApi.ts');
    expect(api).toContain("useGymFirst.setState({ step: 'waiting', start: r.start, noAnswer: false, openedAt: Date.now() });");
    expect(api).toContain('useGymFirst.setState({ saveFailed: true, openedAt: null });');
    expect(api).toMatch(/export function openWhatsApp\(start: CheckStart\): void \{\s*useGymFirst\.setState\(\{ openedAt: Date\.now\(\) \}\);/);
  });
});

describe('awayAfter: the background, or inactive (review B2: the iPhone open prompt), counts as leaving', () => {
  const t0 = 2_000_000;
  const start = { away: false, backAt: null };

  it('background then active = came back now', () => {
    const away = awayAfter(start, 'background', t0);
    expect(away).toEqual({ away: true, backAt: null });
    expect(awayAfter(away, 'active', t0 + 7_000)).toEqual({ away: false, backAt: t0 + 7_000 });
  });

  it('R-1081 (B2): inactive (the iPhone "Open in WhatsApp?" prompt) counts as leaving', () => {
    const prompt = awayAfter(start, 'inactive', t0);
    expect(prompt).toEqual({ away: true, backAt: null });
    expect(awayAfter(prompt, 'active', t0 + 1_000)).toEqual({ away: false, backAt: t0 + 1_000 });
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
    expect(WA_CHECK_WORDS.checkingTitle).toBe('Verifying your number…');
    expect(WA_CHECK_WORDS.checkingBody).toBe('This takes a few seconds.');
    expect(`${WA_CHECK_WORDS.checkingTitle} ${WA_CHECK_WORDS.checkingBody}`.toLowerCase()).not.toContain('send');
  });

  it('slow: says what to check and offers the app again', () => {
    expect(WA_CHECK_WORDS.slowTitle).toBe('We have not got your message yet');
    expect(WA_CHECK_WORDS.slowBody).toContain('Open WhatsApp again');
    // Feel review (G5): the slow look says the app is still checking (not when there is no internet).
    expect(WA_CHECK_WORDS.stillChecking).toBe('Still waiting for your WhatsApp message…');
    expect(read('onboarding/components/WaCheckWaiting.tsx')).toContain("phase === 'slow' && !noAnswer ?");
    expect(WA_CHECK_WORDS.openAgain).toBe('Open WhatsApp again');
  });
});

describe('the family: all 3 phone screens draw the shared waiting view', () => {
  const screens = ['onboarding/components/WelcomePhone.tsx', 'app/find-gym.tsx', 'components/settings/PhoneBackup.tsx'];

  it.each(screens)('%s uses WaCheckWaiting and the return tracker', (p) => {
    const src = read(p);
    expect(src).toContain('<WaCheckWaiting');
    expect(src).toContain('useWaCheck(');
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
    // The return from WhatsApp is noted outside React, once for all pages; the shared view reads that record.
    expect(read('onboarding/waCheckTrack.ts')).toContain('awayAfter(t.away, state, now)');
    expect(view).toContain('useSyncExternalStore(subscribe, read, read)');
    // A way out stays while checking (G2: someone who came back without sending).
    const at = view.indexOf("phase === 'checking' ?");
    const checking = view.slice(at, view.indexOf(') : (', at));
    expect(checking).toContain('onStartAgain');
    expect(checking).not.toContain('PrimaryButton');
  });

  it('no answer from the server at 20 s: a calm internet line, not "check that it was sent"', () => {
    expect(WA_CHECK_WORDS.offlineBody).toBe('The app cannot connect right now. Check your internet. We will keep trying.');
    expect(read('onboarding/components/WaCheckWaiting.tsx')).toContain('noAnswer ? WA_CHECK_WORDS.offlineBody : WA_CHECK_WORDS.slowBody');
  });

  it('the new lines pass the banned-words list', () => {
    const all = Object.values(WA_CHECK_WORDS).map((w) => (typeof w === 'function' ? `${w('98765 00171')} | ${w(null)}` : w)).join(' | ');
    for (const b of BANNED_MEMBER_WORDS) expect(b.re.test(all), b.word).toBe(false);
  });
});

describe("R-1403: 'down' while no message can reach MettleUp", () => {
  const t0 = 5_000_000;
  /** Each moment of a check: before she leaves, WhatsApp opens, just back, long back, a problem from the server. */
  const MOMENTS: [string, Parameters<typeof waCheckPhase>][] = [
    ['before she leaves', [null, t0, false]],
    ['WhatsApp opens', [null, t0 + 100, false, t0]],
    ['the iPhone question', [null, t0 + 6_000, false, t0, true]],
    ['just back', [t0, t0 + 1_000, false, t0 - 5_000]],
    ['long back', [t0, t0 + 60_000, false, t0 - 5_000]],
    ['a problem', [t0, t0 + 1_000, true, t0 - 5_000]],
  ];
  const at = (m: Parameters<typeof waCheckPhase>, ...more: unknown[]) => {
    const [backAt, now, problem, openedAt = null, away = false] = m;
    return (waCheckPhase as (...a: unknown[]) => string)(backAt, now, problem, openedAt, away, ...more);
  };

  it.each(MOMENTS)('number, %s: down comes before every other phase', (_n, m) => {
    expect(at(m, 'number', false)).toBe('down');
  });
  it.each(MOMENTS)('number and no answer from the server, %s: offline comes before down', (_n, m) => {
    expect(at(m, 'number', true)).toBe('offline');
  });
  it.each(MOMENTS)('no word, and silent, %s: the phase of before, with an answer or without', (_n, m) => {
    const before = waCheckPhase(...m);
    expect(['down', 'offline']).not.toContain(before);
    for (const word of [null, 'silent']) for (const lost of [false, true]) expect(at(m, word, lost)).toBe(before);
  });

  it('the words of the design', () => {
    expect(WA_CHECK_WORDS.downTitle).toBe('WhatsApp is not working right now');
    expect(WA_CHECK_WORDS.downDesk).toBe('Show this code to the front desk. They verify your number, and you go on here.');
    expect(WA_CHECK_WORDS.downNotHere).toBe('Not at the gym? Tap “Verify later” and start training.');
    expect(WA_CHECK_WORDS.downClosed).toBe('Please try again later. You can tap “Verify later” and start training now.');
    expect(WA_CHECK_WORDS.downNoLater).toBe('Please try again later.');
    expect(WA_CHECK_WORDS.silentDesk).toBe('No answer from WhatsApp? Show this code to the front desk.');
    expect(WA_CHECK_WORDS.tryWhatsApp).toBe('Try WhatsApp');
  });
  it('the code in two groups, as the desk reads it', () => {
    expect(codeInTwo('123456')).toBe('123 456');
    expect(codeInTwo('12345')).toBe('12345');
  });
});
