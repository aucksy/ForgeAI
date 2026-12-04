/**
 * R-891 (owner, 4 Dec 2026: "Yes, build it", Claude Design board E2anxCCi6PSEDqVoHzd4Yo): "Connect your gym" gets a
 * second, outlined button "Connect with my phone number" with the hint "Use the number you gave your gym.", for a
 * member the gym invited by a WhatsApp link who installed the app away from the gym (no QR in front of them).
 * It opens the existing Find my gym page (from=connect). Not on the gym's list: the same "Not on your gym's list yet"
 * card as the verify pop-up, and Skip / Back return to Connect your gym. A match joined from there lands on the
 * Workout tab with neither Connect your gym nor Find my gym left under it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import * as connect from '@/onboarding/connectGym';
import { VERIFY_PROMPT } from '@/shop/verifyPrompt';
import { setTokenScheme } from '@/theme/brandTokens';

// Read loosely: the helpers are new in R-891 (tests first, before they exist).
const cg = connect as unknown as Record<string, unknown>;
const words = connect.CONNECT_GYM as unknown as Record<string, string | undefined>;
const fn = <T extends (...a: never[]) => unknown>(name: string): T => cg[name] as T;

const src = (p: string) => readFileSync(join(__dirname, '../../src', p), 'utf8');

describe('R-891 Connect with my phone number', () => {
  // R-891 tests first: expected to fail until the build commit turns each back into a plain test.
  it.fails('words match the approved board', () => {
    expect(words.phone).toBe('Connect with my phone number');
    expect(words.phoneHint).toBe('Use the number you gave your gym.');
    expect(`${words.phone} ${words.phoneHint}`).not.toMatch(/paid|check/i);
  });

  // R-891 tests first: expected to fail until the build commit turns each back into a plain test.
  it.fails('opens Find my gym marked as from the connect screen', () => {
    expect(fn<() => string>('phoneConnectPath')()).toBe('/find-gym?from=connect');
  });

  // R-891 tests first: expected to fail until the build commit turns each back into a plain test.
  it.fails('outline is the accent at 55% (dark) and 45% (light), from the live token', () => {
    const border = fn<(light: boolean) => string>('phoneButtonBorder');
    expect(border(false)).toBe('rgba(255, 122, 59, 0.55)');
    setTokenScheme?.('light');
    try {
      expect(border(true)).toBe('rgba(173, 66, 13, 0.45)');
    } finally {
      setTokenScheme?.('dark');
    }
  });

  // R-891 tests first: expected to fail until the build commit turns each back into a plain test.
  it.fails('not on the list: from connect and from verify get the list card, a plain Find my gym the Tell-my-gym card', () => {
    const card = fn<(from: string | undefined) => string>('findNoneCard');
    expect(card('connect')).toBe('list');
    expect(card('verify')).toBe('list');
    expect(card(undefined)).toBe('tell');
    expect(card('anything')).toBe('tell');
  });

  // R-891 tests first: expected to fail until the build commit turns each back into a plain test.
  it.fails('a match joined from the connect screen clears connect and Find my gym only after the join', () => {
    const path = fn<(code: string, from: string | undefined) => string>('joinPathFromFind');
    expect(path('RAMS01', 'connect')).toBe('/j/RAMS01?from=find&after=connect');
    expect(path('RAMS01', 'verify')).toBe('/j/RAMS01?from=find');
    expect(path('RAMS01', undefined)).toBe('/j/RAMS01?from=find');
    const clears = fn<(after: unknown) => boolean>('joinClearsConnect');
    expect(clears('connect')).toBe(true);
    expect(clears(['connect'])).toBe(true);
    expect(clears(undefined)).toBe(false);
    expect(clears('find')).toBe(false);
  });

  // R-891 tests first: expected to fail until the build commit turns each back into a plain test.
  it.fails('connect screen: the outlined phone button sits between the QR hint and "Type a gym code"', () => {
    const s = src('app/connect-gym.tsx');
    const hint = s.indexOf('{CONNECT_GYM.hint}');
    const phone = s.indexOf('{CONNECT_GYM.phone}');
    const phoneHint = s.indexOf('{CONNECT_GYM.phoneHint}');
    const type = s.indexOf('{CONNECT_GYM.typeCode}');
    expect(hint).toBeGreaterThan(0);
    expect(phone).toBeGreaterThan(hint);
    expect(phoneHint).toBeGreaterThan(phone);
    expect(type).toBeGreaterThan(phoneHint);
    expect(s).toContain('testID="connect-gym-phone"');
    expect(s).toContain('phoneConnectPath()');
    expect(s).toContain('phoneButtonBorder(');
    // Largest text: the button grows (never a fixed height that clips the label).
    expect(s).toMatch(/minHeight: 56/);
    expect(s).not.toMatch(/[^n]height: 56/i);
  });

  // R-891 tests first: expected to fail until the build commit turns each back into a plain test.
  it.fails('Find my gym uses the list card for connect and joins through joinPathFromFind', () => {
    const s = src('app/find-gym.tsx');
    expect(s).toContain('findNoneCard(from)');
    expect(s).toContain('joinPathFromFind(');
  });

  // R-891 tests first: expected to fail until the build commit turns each back into a plain test.
  it.fails('the Join screen clears the stack only for a join that came from the connect screen', () => {
    const s = src('shop/InviteScreen.tsx');
    expect(s).toContain('joinClearsConnect(params.after)');
    expect(s).toMatch(/joinClearsConnect\(params\.after\)\s*&&\s*router\.canDismiss\(\)/);
    // Every other join still lands where it did.
    expect(s).toContain('router.replace(afterJoinPath(code, params.then))');
  });

  it('keeps the verify pop-up words exactly (owner likes them)', () => {
    expect(VERIFY_PROMPT.notOnListTitle).toBe("Not on your gym's list yet");
    expect(VERIFY_PROMPT.notOnList).toBe('Your gym does not have this number yet. Ask the front desk to add it, then tap Try again.');
    expect(VERIFY_PROMPT.tryAgain).toBe('Try again');
    expect(VERIFY_PROMPT.title).toBe('Verify your gym membership');
  });
});
