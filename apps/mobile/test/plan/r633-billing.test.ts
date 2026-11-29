/**
 * R-633 (No Gaps, Full lane): buying and checking MettleUp Plus on the phone. The pure answers of
 * src/plan/playBilling.ts. Design: docs/designs/R-633.md (FN-L5-phone-lib-core-01, -native-01, -native-02,
 * -screens-1-02; G2 fixes A1, A2, A4, A5, A10, A13).
 * G3: written before the build as test.failing; the G4 billing part flips them back to `it`.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('expo-modules-core', () => ({ requireOptionalNativeModule: () => null }));

import * as PB from '@/plan/playBilling';

// Functions this change adds are reached by name, so the file type-checks before they exist (G3).
const B = PB as unknown as Record<string, (...a: unknown[]) => unknown>;

describe('R-633 what a purchase answer becomes', () => {
  it.failing('"already owned" keeps what is really owned, never the option tapped', () => {
    expect(B.buyOutcome('owned', true)).toBe('owned');
    expect(B.buyOutcome('owned', false)).toBe('checking');
  });

  it.failing('an unclear answer (connection dropped) is never "failed, nothing charged"', () => {
    expect(B.buyOutcome('unclear', true)).toBe('bought');
    expect(B.buyOutcome('unclear', false)).toBe('checking');
  });

  it.failing('the other answers stay as they were', () => {
    expect(B.buyOutcome('bought', false)).toBe('bought');
    expect(B.buyOutcome('cancelled', false)).toBe('cancelled');
    expect(B.buyOutcome('pending', false)).toBe('pending');
    expect(B.buyOutcome('unavailable', false)).toBe('unavailable');
    expect(B.buyOutcome('nonsense', false)).toBe('failed');
  });
});

describe('R-633 what Google Play on the phone says (ownedTokens)', () => {
  it.failing('reads purchases and waiting payments, and never keeps an odd row', () => {
    const raw = JSON.stringify([
      { kind: 'subscription', product: 'mettleup_plus', token: 'tok-a', state: 'purchased' },
      { kind: 'lifetime', product: 'mettleup_plus_lifetime', token: 'tok-b', state: 'pending' },
      { kind: 'odd', token: 5 },
    ]);
    expect(B.playOwned(raw)).toEqual({
      tokens: [
        { kind: 'subscription', product: 'mettleup_plus', token: 'tok-a', state: 'purchased' },
        { kind: 'lifetime', product: 'mettleup_plus_lifetime', token: 'tok-b', state: 'pending' },
      ],
      purchased: ['subscription'],
      pending: true,
    });
  });

  it.failing('"" (Google Play not reachable) is no answer, not "owns nothing"', () => {
    expect(B.playOwned('')).toBeNull();
    expect(B.playOwned('not json')).toBeNull();
    expect(B.playOwned('[]')).toEqual({ tokens: [], purchased: [], pending: false });
  });
});

describe('R-633 what our server says (plus-check)', () => {
  it.failing('an owned answer gives the plan, whether its type is known, and the paid-up end', () => {
    expect(B.serverOwned({ ok: true, owned: 'yearly', known: true, until: '2027-11-01', today: '2026-11-29' })).toEqual({
      option: 'yearly',
      known: true,
      until: '2027-11-01',
      today: '2026-11-29',
    });
  });

  it.failing('"owns nothing" is an answer; NOT_READY, errors and odd answers are not', () => {
    expect(B.serverOwned({ ok: true, owned: null, today: '2026-11-29' })).toBe('none');
    expect(B.serverOwned({ error: 'NOT_READY' })).toBeNull();
    expect(B.serverOwned({ ok: true, owned: 'weekly', today: '2026-11-29' })).toBeNull();
    expect(B.serverOwned(null)).toBeNull();
  });
});

describe('R-633 the bought record belongs to one account (A2)', () => {
  it.failing('a record the server checked for another account (or nobody signed in) no longer counts', () => {
    const b = { option: 'yearly', known: true, until: '2027-11-01', checkedOn: '2026-11-29', by: 'user-1' };
    expect(B.boughtBelongsTo(b, 'user-1')).toBe(true);
    expect(B.boughtBelongsTo(b, 'user-2')).toBe(false);
    expect(B.boughtBelongsTo(b, null)).toBe(false);
    // A record from Google Play on this phone (no account) belongs to this phone's Google account.
    expect(B.boughtBelongsTo({ ...b, by: null }, 'user-2')).toBe(true);
  });
});

describe('R-633 the "already owned" check never hangs (A5)', () => {
  it.failing('a check that does not answer in time gives the fallback', async () => {
    const never = new Promise<string>(() => undefined);
    await expect(B.withTimeout(never, 20, 'late')).resolves.toBe('late');
    await expect(B.withTimeout(Promise.resolve('now'), 20, 'late')).resolves.toBe('now');
  });
});
