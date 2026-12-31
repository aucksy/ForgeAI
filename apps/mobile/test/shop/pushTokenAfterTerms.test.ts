// 1b R-1097 (design E24, task 6.4): once the member ticks the new terms, the pause on gym sharing opens and the phone
// saves its push address for gym notes ("Messages from my gym") straight away, not at the next app open. Built before
// this change (src/shop/termsTickRun.ts resumeSharing(): the start-up check when no tick is needed, and the sheet's
// Agree); this test holds it. F444 (iphone-gym-alerts, R7): the iPhone saves too, once, as 'ios' (was: never).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  meta: new Map<string, string>(),
  sync: vi.fn(async () => undefined),
  saved: vi.fn(async () => ({ ok: true as const, data: null })),
  switchOn: true,
}));

vi.mock('@/db', () => ({
  getMeta: vi.fn(async (k: string) => h.meta.get(k) ?? null),
  setMeta: vi.fn(async (k: string, v: string) => void h.meta.set(k, v)),
}));
vi.mock('expo-router', () => ({ router: { push: () => undefined } }));
vi.mock('@/cloud/copySync', () => ({ profileUnder18: vi.fn(async () => false) }));
vi.mock('@/cloud/accountMeta', () => ({ getStoredAccount: vi.fn(async () => null) }));
// The push save as termsTickRun calls it (counted); the real one is loaded below for the iPhone case.
vi.mock('@/shop/pushToken', () => ({ syncPushToken: h.sync }));
vi.mock('@/shop/gymApi', () => ({
  apiTermsTick: vi.fn(async () => ({ ok: true })),
  apiSavePushToken: h.saved,
  apiClearPushToken: vi.fn(async () => ({ ok: true })),
}));
vi.mock('@/tracker/phone/phonePrefs', () => ({
  usePhonePrefs: {
    getState: () => ({
      gymMessagesOn: h.switchOn,
      setShareWithTrainers: () => undefined,
      setTrainerSharePending: () => undefined,
      setShareMachineUse: () => undefined,
      setGymMessagesOn: () => undefined,
    }),
  },
}));
vi.mock('@/shop/gymStore', () => ({
  useGymShop: {
    persist: { hasHydrated: () => true, onFinishHydration: () => () => undefined },
    getState: () => ({ link: { memberId: 'm1', memberKey: 'k1', gymName: 'Crispy Curves' } }),
  },
}));
// An iPhone (the real pushToken reads Platform.OS before anything else).
vi.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  AppState: { addEventListener: () => ({ remove: () => undefined }) },
}));

import { setIphoneGymAlertsForTests } from '@/shop/iphoneGymAlerts';
import { AGREED_KEY, agreementRecord } from '@/shop/joinTerms';
import { planPushToken } from '@/shop/pushPlan';
import { termsPaused } from '@/shop/termsReask';
import * as run from '@/shop/termsTickRun';

const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');
/** resumeSharing() loads pushToken with a dynamic import and does not wait for it: let it run. */
const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 30));

beforeAll(async () => {
  // Load the mocked modules once first (as termsSheetOnce.test.ts): a first dynamic import can race the mock.
  await import('@/cloud/copySync');
  await import('@/cloud/accountMeta');
  await import('expo-router');
  await import('@/shop/pushToken');
  await import('@/shop/gymApi');
  await import('@/shop/useTermsAgreement');
  // One check and one Agree first: their first dynamic imports from inside src can reach the real modules once (seen
  // locally in termsSheetOnce.test.ts). beforeEach then starts every test from a clean count.
  await run.startTermsCheck();
  await run.agreeFromReask(null);
  await settle();
});

beforeEach(() => {
  h.meta.clear();
  h.sync.mockClear();
  h.saved.mockClear();
  h.switchOn = true;
  run.resetTermsCheckForTests();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('6.4 E24: the push save right after the terms tick', () => {
  it('Agree on the terms sheet: the pause opens and the push save runs once', async () => {
    const ok = await run.agreeFromReask({ trainers: true, machines: false, messages: true });
    expect(ok).toBe(true);
    expect(termsPaused()).toBe(false);
    await vi.waitFor(() => expect(h.sync).toHaveBeenCalledTimes(1));
    await settle();
    expect(h.sync).toHaveBeenCalledTimes(1);
  });

  it('the start-up check with a kept tick: not paused, the push save runs once', async () => {
    h.meta.set(AGREED_KEY, agreementRecord(Date.now()));
    await run.startTermsCheck();
    expect(termsPaused()).toBe(false);
    await vi.waitFor(() => expect(h.sync).toHaveBeenCalledTimes(1));
    await settle();
    expect(h.sync).toHaveBeenCalledTimes(1);
  });

  it('NEGATIVE: no tick yet (in a gym): the pause stays on and nothing is saved', async () => {
    await run.startTermsCheck();
    await settle();
    expect(termsPaused()).toBe(true);
    expect(h.sync).not.toHaveBeenCalled();
  });

  it('NEGATIVE: the tick could not be kept: the pause stays on and nothing is saved', async () => {
    const { setMeta } = await import('@/db');
    vi.mocked(setMeta).mockRejectedValueOnce(new Error('disk full'));
    expect(await run.agreeFromReask(null)).toBe(false);
    await settle();
    expect(termsPaused()).toBe(true);
    expect(h.sync).not.toHaveBeenCalled();
  });

  it('the save itself: allowed and the switch on -> save; not allowed or switch off -> no save', () => {
    const base = { linkKey: 'k1', token: 'fcm-1', saved: null, now: 1_000 };
    expect(planPushToken({ ...base, switchOn: true, allowed: true })).toEqual({ kind: 'save', key: 'k1', token: 'fcm-1' });
    expect(planPushToken({ ...base, switchOn: true, allowed: false }).kind).not.toBe('save');
    expect(planPushToken({ ...base, switchOn: false, allowed: true }).kind).not.toBe('save');
  });

  it('iPhone, gym pop-ups switched off (every normal build): the real push save saves nothing after a tick', async () => {
    const real = await vi.importActual<typeof import('@/shop/pushToken')>('@/shop/pushToken');
    const read = vi.fn(async () => ({ type: 'ios', data: 'ab'.repeat(32) }));
    real.setPushNotificationsForTests({ getPermissionsAsync: async () => ({ granted: true }), getDevicePushTokenAsync: read });
    expect(await run.agreeFromReask({ trainers: true, machines: false, messages: true })).toBe(true);
    await real.syncPushToken();
    expect(read).not.toHaveBeenCalled();
    expect(h.saved).not.toHaveBeenCalled();
  });

  it("F444 R7, switched on: iPhone: the real push save saves Apple's address once after a tick, as 'ios'", async () => {
    setIphoneGymAlertsForTests(true);
    const real = await vi.importActual<typeof import('@/shop/pushToken')>('@/shop/pushToken');
    const apple = 'ab'.repeat(32);
    real.setPushNotificationsForTests({
      getPermissionsAsync: async () => ({ granted: true, status: 'granted', canAskAgain: true }),
      getDevicePushTokenAsync: async () => ({ type: 'ios', data: apple }),
    });
    expect(await run.agreeFromReask({ trainers: true, machines: false, messages: true })).toBe(true);
    await real.syncPushToken();
    expect(h.saved).toHaveBeenCalledTimes(1);
    expect(h.saved).toHaveBeenCalledWith('k1', apple, 'ios');
    setIphoneGymAlertsForTests(null);
  });

  it('source: both unpause paths call resumeSharing; the push save loads notifications on Android and iPhone', () => {
    const t = src('shop/termsTickRun.ts');
    expect(t).toMatch(/setTermsPaused\(ask && link != null\);\s*\n\s*if \(!\(ask && link != null\)\) resumeSharing\(\);/);
    expect(t).toMatch(/saveTermsAgreed\(true, 'reask'\)\)\) return false;\s*\n\s*resumeSharing\(\);/);
    expect(t).toMatch(/function resumeSharing\(\): void \{[\s\S]{0,120}syncPushToken\(\)/);
    const p = src('shop/pushToken.ts');
    expect(p).toMatch(/if \(Platform\.OS !== 'android' && Platform\.OS !== 'ios'\) return mod;/);
    expect(p).toContain("if (Platform.OS === 'ios' && !iphoneGymAlertsOn()) return null;");
    expect(p).toMatch(/if \(link && switchOn && termsPaused\(\)\) return;/);
  });
});
