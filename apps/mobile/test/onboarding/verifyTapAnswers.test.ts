/**
 * R-1134 (verify-tap-answers): the button "Verify with WhatsApp" answers where she tapped.
 *
 * Task 2.1: the test-build link mettleup://qa-plan?slow=<ms> makes the real answer of the WhatsApp step come later, so the
 * phone tests can take pictures of the wait. A store build ignores it. The calls run for real; only the server is made up.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/shop/gymApi', () => ({
  apiClaimPhone: async () => ({ ok: true }),
  apiFindGyms: async () => ({ ok: true, gyms: [], nameCheck: false }),
  apiMembership: async () => ({ ok: false, error: { kind: 'offline' } }),
  apiNotOnList: async () => ({ ok: true, gymName: 'Iron Paradise', onList: false, joinOpen: true, desk: null }),
  apiPreview: async () => ({ ok: true, data: { gymName: 'Iron Paradise', joinCode: 'IRONPA', brand: null } }),
}));
vi.mock('@/shop/gymActions', () => ({ joinGym: async () => null, joinFromInvite: async () => null }));
vi.mock('@/shop/leaveFlow', () => ({ settleSwitchOrders: async () => true }));
vi.mock('@/shop/termsTickRun', () => ({ sendPendingTick: async () => undefined }));
vi.mock('@/shop/joinSharing', async (orig) => ({ ...(await orig<Record<string, unknown>>()), applyJoinSharing: () => undefined }));
vi.mock('@/onboarding/provenPhone', () => ({ keepProvenPhone: async () => undefined, deviceProvenDeps: () => ({}) }));
vi.mock('@/onboarding/numberTakenApi', () => ({ numberCheckNow: async () => 'free' }));
vi.mock('@/shop/verifiedNote', () => ({ showVerifiedNote: () => true }));
vi.mock('@/cloud/copySync', () => ({ profileUnder18: async () => false, stopWatchingCloudCopy: () => undefined }));
vi.mock('@/cloud/account', () => ({ signOutAccount: async () => undefined }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@/onboarding/phoneSignInApi', () => ({
  finishStraightIn: async () => 'in',
  dropHiddenMachines: async () => undefined,
  useStraightIn: { getState: () => ({ gymName: null, needsSteps: null }), setState: () => undefined },
}));
// AsyncStorage and react-native resolve to ONE stub file (vitest.config.ts): this mock carries the fake storage.
vi.mock('react-native', async () => {
  const { fakeNative } = await import('./eraseFakes');
  const fixed: Record<string, unknown> = {
    ...fakeNative,
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    Linking: { openURL: async () => undefined, canOpenURL: async () => true },
    Platform: { OS: 'test', select: (o: Record<string, unknown>) => o.default },
  };
  const stub: unknown = new Proxy({}, {
    has: () => true,
    get(_t, k) {
      if (k === 'default') return stub;
      if (k === '__esModule') return true;
      if (k === 'then' || typeof k === 'symbol') return undefined;
      if (k in fixed) return fixed[k as string];
      return async () => null;
    },
  });
  return stub as Record<string, unknown>;
});

import { applyQaFindLink } from '@/onboarding/gymFirstApi';
import { setQaJoinProofBuild, setQaPlanBuild } from '@/plan/memberPlanStore';
import { checkStatus, setQaSlow, setQaWa, startCheck } from '@/shop/findGymApi';

const ME = '9876543210';
const realFetch = globalThis.fetch;
let asked = 0;

/** How long startCheck took, in ms. The made-up server answers at once. */
async function took(): Promise<number> {
  const from = Date.now();
  await startCheck(ME);
  return Date.now() - from;
}

beforeEach(() => {
  asked = 0;
  globalThis.fetch = (async () => {
    asked += 1;
    return new Response(JSON.stringify({}), { status: 503 });
  }) as unknown as typeof fetch;
  setQaPlanBuild(false);
  setQaJoinProofBuild(true);
  setQaSlow('off');
});
afterEach(() => {
  setQaJoinProofBuild(true);
  setQaSlow('off');
  setQaJoinProofBuild(false);
  globalThis.fetch = realFetch;
});

describe('R-1403, test builds only: mettleup://qa-plan?wa=... shows the waiting page while WhatsApp is down', () => {
  afterEach(() => {
    setQaJoinProofBuild(true);
    setQaWa('off');
  });
  const link = (wa: string): void => void expect(applyQaFindLink(`mettleup://qa-plan?wa=${wa}`)).toBe(true);

  it.each([
    ['down', { down: 'number' }],
    ['down-desk', { down: 'number', desk: true }],
    ['silent', { down: 'silent' }],
    ['silent-desk', { down: 'silent', desk: true }],
    ['well', {}],
  ])('wa=%s: a made-up code and these words on both answers; the server is not asked', async (wa, words) => {
    link(wa);
    const r = await startCheck(ME, 'join');
    if (!r.ok) throw new Error('no start');
    expect(r.start).toMatchObject({ code: '123456', ...words });
    expect(await checkStatus(r.start.id)).toStrictEqual({ state: 'waiting', ...words });
    expect('down' in r.start).toBe('down' in words);
    expect(asked).toBe(0);
  });
  it('as the server: `desk` only on the page that joins a gym', async () => {
    link('down-desk');
    for (const page of ['signin', 'backup', 'find'] as const) expect(await startCheck(ME, page)).toMatchObject({ ok: true, start: { down: 'number' } });
    const r = await startCheck(ME, 'find');
    expect(r.ok && 'desk' in r.start).toBe(false);
  });
  it('wa=lost: no answer comes; wa=off: the server is asked again', async () => {
    link('down-desk');
    link('lost');
    expect(await checkStatus('any')).toBeNull();
    expect(asked).toBe(0);
    link('off');
    await startCheck(ME);
    expect(asked).toBe(1);
  });
  it('a store build ignores it', async () => {
    setQaJoinProofBuild(false);
    expect(applyQaFindLink('mettleup://qa-plan?wa=down')).toBe(false);
    setQaWa('down');
    await startCheck(ME);
    expect(asked).toBe(1);
  });
});

describe('task 2.1, test builds only: mettleup://qa-plan?slow=<ms> makes the answer come later', () => {
  it('the link on the welcome: the server is asked only after the wait, one time; slow=off ends it', async () => {
    expect(applyQaFindLink('mettleup://qa-plan?slow=400')).toBe(true);
    const running = took();
    await new Promise<void>((done) => setTimeout(done, 100));
    expect(asked).toBe(0);
    expect(await running).toBeGreaterThanOrEqual(390);
    expect(asked).toBe(1);
    expect(applyQaFindLink('mettleup://qa-plan?slow=off')).toBe(true);
    expect(await took()).toBeLessThan(300);
    expect(asked).toBe(2);
  });
  it('0 to 15000 ms; any other word changes nothing', () => {
    expect(setQaSlow('6000')).toBe(6000);
    expect(setQaSlow('99999')).toBe(15000);
    expect(setQaSlow('soon')).toBe(15000);
    expect(setQaSlow('-5')).toBe(15000);
    expect(setQaSlow(undefined)).toBe(15000);
    expect(setQaSlow('0')).toBe(0);
  });
  it('NEGATIVE, a store build: the link does nothing, also when a time was set some other way', async () => {
    setQaSlow('400');
    setQaJoinProofBuild(false);
    expect(applyQaFindLink('mettleup://qa-plan?slow=400')).toBe(false);
    expect(setQaSlow('400')).toBe(0);
    expect(await took()).toBeLessThan(300);
    expect(asked).toBe(1);
  });
  it('the set-up app takes the same link', () => {
    const page = readFileSync(resolve(__dirname, '../../src/app/qa-plan.tsx'), 'utf8');
    expect(page).toMatch(/if \(p\.slow\) .*setQaSlow\(p\.slow\)/);
  });
});
