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

import { CONNECT_GYM, connectGymLine, showConnectGym } from '@/onboarding/connectGym';
import { SIGN_IN } from '@/onboarding/phoneSignIn';
import { FIND_GYM } from '@/shop/findGym';

describe('R-782 connect-gym screen', () => {
  it('says "MettleUp Plus features", with a free-month variant', () => {
    // Approved design (2 Dec 2026, "Yes, build them"): a short title, one line, a hint under the button.
    expect(CONNECT_GYM.title).toBe('Connect your gym');
    expect(connectGymLine({ inFreeMonth: false })).toBe('Get every MettleUp Plus feature through your gym membership.');
    expect(connectGymLine({ inFreeMonth: true })).toBe('Keep every MettleUp Plus feature after your free month.');
    expect(CONNECT_GYM.hint).toBe('The QR code is at the front desk.');
    expect(CONNECT_GYM.scan).toBe('Scan the QR code at your gym');
    expect(CONNECT_GYM.typeCode).toBe('Type a gym code');
    expect(CONNECT_GYM.skip).toBe('Continue without gym membership');
  });
  it('never says "paid"', () => {
    const all = [
      connectGymLine({ inFreeMonth: false }),
      connectGymLine({ inFreeMonth: true }),
      ...Object.values(CONNECT_GYM as Record<string, unknown>).filter((v): v is string => typeof v === 'string'),
    ].join(' | ');
    expect(all).not.toMatch(/paid/i);
  });
  it('shows only on Android, with no gym and no kept gym code', () => {
    expect(showConnectGym({ platform: 'android', inGym: false, keptCode: null })).toBe(true);
    expect(showConnectGym({ platform: 'android', inGym: false, keptCode: 'RAMS01' })).toBe(false);
    expect(showConnectGym({ platform: 'android', inGym: true, keptCode: null })).toBe(false);
    expect(showConnectGym({ platform: 'ios', inGym: false, keptCode: null })).toBe(false);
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
  it('a typed gym code is cleaned, a wrong one refused', async () => {
    const { gymCodeFromTyped } = await import('@/onboarding/connectGym');
    expect(gymCodeFromTyped('rams 01')).toBe('RAMS01');
    expect(gymCodeFromTyped('RAMS-01')).toBe('RAMS01');
    expect(gymCodeFromTyped('RAMS0')).toBeNull();
    expect(gymCodeFromTyped('RAMS0!')).toBeNull();
  });
  it('the screen sends iPhone away and a typed code to the usual Join screen', () => {
    const t = readFileSync(join(__dirname, '../../src/app/connect-gym.tsx'), 'utf8');
    expect(t).toMatch(/Platform\.OS !== 'android'\) return <Redirect/);
    expect(t).toContain('router.replace(`/j/${c}`)');
    expect(t).toContain("router.push('/scan')");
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
