/**
 * R-782 (owner, 2 Dec 2026): after the welcome, an Android member with no gym sees one screen that asks them to
 * connect their gym membership, one button "Scan the QR code at your gym", a small "Type a gym code" link, and a
 * link at the bottom "Continue without gym membership". A kept gym code (Play install, invite link) skips it.
 * Owner, 2 Dec: "Say Plus features" - never "paid features". During the free month the title says "Keep";
 * after it, "Unlock". iPhone never sees this screen (everything is open there; Apple 3.1.1).
 * WhatsApp words say "verify", never "check" (owner, 2 Dec 2026).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { CONNECT_GYM } from '@/onboarding/connectGym';
import { SIGN_IN } from '@/onboarding/phoneSignIn';
import { FIND_GYM } from '@/shop/findGym';

describe('R-782 words kept by the Gym tab door (the connect-gym page left with R-1060)', () => {
  it('the scan button and the code link keep their words', () => {
    expect(CONNECT_GYM.scan).toBe('Scan the QR code at your gym');
    expect(CONNECT_GYM.typeCode).toBe('Type a gym code');
  });
  it('never says "paid"', () => {
    expect(Object.values(CONNECT_GYM).join(' | ')).not.toMatch(/paid/i);
  });
  it('the old page route only sends her to the Gym tab door (no page, no dead end)', () => {
    const t = readFileSync(join(__dirname, '../../src/app/connect-gym.tsx'), 'utf8');
    expect(t).toMatch(/<Redirect href="\/shop" \/>/);
    expect(t).not.toContain('Continue without gym membership');
  });
});

describe('R-782 "verify", never "check", with WhatsApp', () => {
  const words = (o: Record<string, unknown>): string =>
    Object.values(o)
      .map((v) => (typeof v === 'string' ? v : ''))
      .join('\n');
  it('the phone sign-in and Find my gym words', () => {
    for (const w of [words(SIGN_IN as Record<string, unknown>), words(FIND_GYM as Record<string, unknown>)]) {
      expect(w).not.toMatch(/\bcheck(ed|s)?\b[^.]*WhatsApp|WhatsApp[^.]*\bcheck(ed|s)?\b/i);
      expect(w).not.toMatch(/number is checked|been checked/i);
    }
    expect(SIGN_IN.go).toBe('Verify with WhatsApp');
    expect(FIND_GYM.go).toBe('Verify with WhatsApp');
  });
  it('the waiting screen words', () => {
    const t = readFileSync(join(__dirname, '../../src/onboarding/waCheckPhase.ts'), 'utf8');
    const strings = t.match(/'[^'\n]*'|"[^"\n]*"/g) ?? [];
    for (const s of strings) expect(s).not.toMatch(/\bcheck(ed)?\b.*WhatsApp|WhatsApp.*\bcheck(ed)?\b/i);
  });
});

describe('R-782 when the connect-gym screen opens', () => {
  // R-1060 (G46, G49, D16): the page left the journey; "Start training" lands on the Gym tab door instead.
  it('never opens any more (R-1060), for anyone', async () => {
    const { connectGymAfterWelcome } = await import('@/onboarding/connectGym');
    const base = { justWelcomed: true, platform: 'android', inGym: false, keptCode: null, why: 'trial' };
    expect(connectGymAfterWelcome(base)).toBe(false);
    expect(connectGymAfterWelcome({ ...base, why: 'free' })).toBe(false);
    expect(connectGymAfterWelcome({ ...base, justWelcomed: false })).toBe(false);
    expect(connectGymAfterWelcome({ ...base, platform: 'ios' })).toBe(false);
    expect(connectGymAfterWelcome({ ...base, inGym: true })).toBe(false);
    expect(connectGymAfterWelcome({ ...base, keptCode: 'RAMS01' })).toBe(false);
    for (const why of ['off', 'gym', 'staff', 'bought']) expect(connectGymAfterWelcome({ ...base, why })).toBe(false);
  });
  it('the welcome mark is taken once', async () => {
    const { markWelcomeDone, takeWelcomeDone } = await import('@/onboarding/connectGym');
    expect(takeWelcomeDone()).toBe(false);
    markWelcomeDone();
    expect(takeWelcomeDone()).toBe(true);
    expect(takeWelcomeDone()).toBe(false);
  });
});

describe('R-782 a member who is not new never sees the connect-gym screen', () => {
  it('a copy brought back by sign-in and a gym member found by phone clear the welcome mark', () => {
    const acc = readFileSync(join(__dirname, '../../src/store/accountStore.ts'), 'utf8');
    const completes = acc.split('.complete(onboardingFromProfile(profile));').length - 1;
    expect(completes).toBe(2);
    expect(acc.split("(await import('@/onboarding/connectGym')).takeWelcomeDone();").length - 1).toBe(completes);
    const phone = readFileSync(join(__dirname, '../../src/onboarding/phoneSignInApi.ts'), 'utf8');
    expect(phone).toMatch(/complete\(input\);\s*\/\/[^\n]*\n\s*takeWelcomeDone\(\);/);
  });
});
