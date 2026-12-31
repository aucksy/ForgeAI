/**
 * R-899 G6 (No Gaps v3, Full lane): the iPhone buy and restore path of src/plan/playBilling.ts, with a fake
 * ForgeBilling module that answers the way ForgeBillingModule.swift does.
 *
 * Why this file (iPhone run 47353585342, 4 Dec 2026): the cloud iPhone simulator cannot finish an Apple purchase.
 * The local StoreKit test file is only used when Xcode starts the app; Maestro starts it another way, so StoreKit
 * talks to Apple's sandbox, which needs a signed-in Apple ID. The Maestro flows (.maestro/ios/plus-*.yaml) prove
 * the page, Apple's prices, Apple's window and a safe cancel; this file proves what a "bought", "cancelled",
 * "failed" or restored answer does on the phone.
 */
import Module from 'node:module';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => {
  // The simulator test build: the test switch is in the bundle and the launch argument is set (ForgeBilling).
  process.env.EXPO_PUBLIC_IPHONE_STOREKIT_TEST = '1';
  return {
    buy: vi.fn<(...a: string[]) => Promise<string>>(),
    ownedTokens: vi.fn<(...a: string[]) => Promise<string>>(),
    finish: vi.fn<(id: string) => Promise<string>>(async () => 'finished'),
    restore: vi.fn<() => Promise<string>>(async () => 'restored'),
    storeKitTestLaunch: () => true,
    askPlusCheck: vi.fn<(tokens: unknown) => Promise<unknown>>(async () => null),
  };
});

vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('expo-modules-core', () => ({ requireOptionalNativeModule: () => fake }));
vi.mock('@/lib/onIphone', () => ({ onIphone: () => true }));
// The member's plan is saved on the phone (memberPlanStore persists it); an in-memory store stands in here.
vi.mock('@react-native-async-storage/async-storage', () => {
  const items = new Map<string, string>();
  return {
    default: {
      getItem: async (k: string) => items.get(k) ?? null,
      setItem: async (k: string, v: string) => void items.set(k, v),
      removeItem: async (k: string) => void items.delete(k),
    },
  };
});
// The server does not answer here, so the phone keeps StoreKit's own verified answer (design section 6).
vi.mock('@/plan/plusServer', () => ({ currentUserId: async () => null, askPlusCheck: fake.askPlusCheck }));

import { buy, checkOwned, restore, storeKind } from '@/plan/playBilling';
import { noteBought, useMemberPlan } from '@/plan/memberPlanStore';

// playBilling and memberPlan load the native module with require() inside a function, which vi.mock does not
// reach (CI run 47389097245: storeKind() was 'none'). Answer that require with the fake, for this file only.
const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const realLoad = loader._load;
loader._load = function (this: unknown, request: string, ...rest: unknown[]) {
  if (request === 'expo-modules-core') {
    return { requireOptionalNativeModule: (n: string) => (n === 'ForgeBilling' ? fake : null) };
  }
  return realLoad.call(this, request, ...rest);
};
afterAll(() => {
  loader._load = realLoad;
});

/** One verified StoreKit entitlement, as ownedTokens gives it. */
const token = (product: string, kind: 'subscription' | 'lifetime', transactionId: string): Record<string, unknown> => ({
  kind,
  product,
  token: 'header.payload.signature',
  state: 'purchased',
  transactionId,
  originalTransactionId: transactionId,
  expires: null,
  test: true,
});
const neverAsked = async (): Promise<boolean> => {
  throw new Error('the stand-in pop-up must never show when Apple is the store');
};

beforeEach(() => {
  fake.buy.mockReset();
  fake.ownedTokens.mockReset();
  fake.finish.mockClear();
  fake.restore.mockClear();
  fake.askPlusCheck.mockClear();
  noteBought(null);
});

describe('R-899 iPhone: buying with Apple (fake StoreKit)', () => {
  it('the simulator test build talks to Apple, never Google Play and never the stand-in', () => {
    expect(storeKind()).toBe('apple');
  });

  it('monthly bought: Apple is asked for the monthly product, Plus opens, the transaction is finished', async () => {
    fake.buy.mockResolvedValue('bought');
    fake.ownedTokens.mockResolvedValue(JSON.stringify([token('mettleup_plus_monthly', 'subscription', '2000001')]));
    expect(await buy('monthly', neverAsked)).toBe('bought');
    expect(fake.buy).toHaveBeenCalledWith('monthly', '', 'mettleup_plus_monthly', 'mettleup_plus_lifetime', ''); // R-870: no code of an account
    await checkOwned(true);
    expect(useMemberPlan.getState().bought?.option).toBe('monthly');
    expect(fake.finish).toHaveBeenCalledWith('2000001');
  });

  it('the server is sent the signed transaction, never the transaction number', async () => {
    fake.buy.mockResolvedValue('bought');
    fake.ownedTokens.mockResolvedValue(JSON.stringify([token('mettleup_plus_yearly', 'subscription', '2000002')]));
    await buy('yearly', neverAsked);
    await checkOwned(true);
    const sent = JSON.stringify(fake.askPlusCheck.mock.calls);
    expect(sent).toContain('mettleup_plus_yearly');
    expect(sent).not.toContain('2000002');
    expect(sent).not.toContain('transactionId');
  });

  it('cancelled in Apple\'s window: nothing opens, nothing is finished', async () => {
    fake.buy.mockResolvedValue('cancelled');
    fake.ownedTokens.mockResolvedValue('[]');
    expect(await buy('lifetime', neverAsked)).toBe('cancelled');
    expect(useMemberPlan.getState().bought).toBeNull();
    expect(fake.finish).not.toHaveBeenCalled();
  });

  it('Apple refused (no Apple ID signed in, as on the cloud simulator): "failed", nothing opens', async () => {
    fake.buy.mockResolvedValue('failed');
    fake.ownedTokens.mockResolvedValue('[]');
    expect(await buy('monthly', neverAsked)).toBe('failed');
    expect(useMemberPlan.getState().bought).toBeNull();
  });

  it('an unverified purchase is never counted as bought', async () => {
    fake.buy.mockResolvedValue('unverified');
    fake.ownedTokens.mockResolvedValue('[]');
    expect(await buy('monthly', neverAsked)).toBe('failed');
    expect(useMemberPlan.getState().bought).toBeNull();
  });
});

describe('R-899 iPhone: Restore purchases (fake StoreKit)', () => {
  it('a lifetime purchase on the Apple ID comes back: "found", Plus for life', async () => {
    fake.ownedTokens.mockResolvedValue(JSON.stringify([token('mettleup_plus_lifetime', 'lifetime', '2000003')]));
    expect(await restore()).toBe('found');
    expect(fake.restore).toHaveBeenCalledTimes(1);
    expect(useMemberPlan.getState().bought?.option).toBe('lifetime');
  });

  it('nothing on the Apple ID: "none", nothing opens', async () => {
    fake.ownedTokens.mockResolvedValue('[]');
    expect(await restore()).toBe('none');
    expect(useMemberPlan.getState().bought).toBeNull();
  });

  it('StoreKit could not be read and the server is away: "unavailable", never "none"', async () => {
    fake.ownedTokens.mockResolvedValue('');
    expect(await restore()).toBe('unavailable');
  });

  it('Apple\'s sync throwing (sign-in closed) still checks what the phone has', async () => {
    fake.restore.mockRejectedValueOnce(new Error('userCancelled'));
    fake.ownedTokens.mockResolvedValue('[]');
    expect(await restore()).toBe('none');
  });
});
