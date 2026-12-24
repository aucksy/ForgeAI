/**
 * R-891 (owner, 4 Dec 2026: "Yes, build it", Claude Design board E2anxCCi6PSEDqVoHzd4Yo): "Connect your gym" gets a
 * second, outlined button "Connect with my phone number" with the hint "Use the number you gave your gym.", for a
 * member the gym invited by a WhatsApp link who installed the app away from the gym (no QR in front of them).
 * It opens the existing Find my gym page (from=connect). Not on the gym's list: the same "Not on your gym's list yet"
 * card as the verify pop-up, and Skip / Back return to Connect your gym. A match joined from there lands on the
 * Workout tab with neither Connect your gym nor Find my gym left under it.
 * R-1060 (D16, D24): the Connect your gym page is gone (its route redirects to the Gym tab door), so its phone button
 * went with it; the pure Find my gym rules below stay for links that still carry from=connect.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import * as connect from '@/onboarding/connectGym';
import { VERIFY_PROMPT } from '@/shop/verifyPrompt';

// Read loosely: the helpers are new in R-891 (tests first, before they exist).
const cg = connect as unknown as Record<string, unknown>;
const fn = <T extends (...a: never[]) => unknown>(name: string): T => cg[name] as T;

const src = (p: string) => readFileSync(join(__dirname, '../../src', p), 'utf8');

describe('R-891 Connect with my phone number', () => {
  it('not on the list: from connect and from verify get the list card, a plain Find my gym the Tell-my-gym card', () => {
    const card = fn<(from: string | undefined) => string>('findNoneCard');
    expect(card('connect')).toBe('list');
    expect(card('verify')).toBe('list');
    expect(card(undefined)).toBe('tell');
    expect(card('anything')).toBe('tell');
  });

  it('a match joined from the connect screen clears connect and Find my gym only after the join', () => {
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

  it('Find my gym uses the list card for connect and joins through joinPathFromFind', () => {
    const s = src('app/find-gym.tsx');
    expect(s).toContain('findNoneCard(from)');
    expect(s).toContain('joinPathFromFind(');
  });

  it('the Join screen clears the stack only for a join that came from the connect screen', () => {
    const s = src('shop/InviteScreen.tsx');
    expect(s).toContain('joinClearsConnect(params.after)');
    expect(s).toMatch(/joinClearsConnect\(params\.after\)\s*&&\s*router\.canDismiss\(\)/);
    // Only after the join: join-one-journey B3, in toVerified, which runs once the number is linked. Every other join
    // still lands where it did.
    const done = s.slice(s.indexOf('const toVerified = '), s.indexOf('const later = '));
    expect(done).toMatch(/joinClearsConnect\(params\.after\) && router\.canDismiss\(\)\) router\.dismissAll\(\);\s*router\.replace\(to as never\);/);
    expect(done).toContain('const to = code ? afterJoinPath(code, params.then)');
    expect(s.match(/dismissAll\(/g)).toHaveLength(1);
  });

  it('keeps the verify pop-up words exactly (owner likes them)', () => {
    expect(VERIFY_PROMPT.notOnListTitle).toBe("Not on your gym's list yet");
    expect(VERIFY_PROMPT.notOnList).toBe('Your gym does not have this number yet. Ask the front desk to add it, then tap Try again.');
    expect(VERIFY_PROMPT.tryAgain).toBe('Try again');
    expect(VERIFY_PROMPT.title).toBe('Verify your gym membership');
  });
});
