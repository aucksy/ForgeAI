/**
 * R-1055 + night build (15 Dec 2026): in QA builds the made-up "not on the list" answer stands in for a fresh WhatsApp
 * proof, like the real path. Before this fix it set no proof time, so the card showed "Verify your number again"
 * instead of "Become a member", and the comeback picture run (uat-rel-night-d-comeback) could not reach the join page.
 * Real phones never take this path (qaFindAnswer is null outside QA builds).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Answer = { ok: true; start: Record<string, unknown> } | { ok: false; problem: string };

const seen = vi.hoisted(() => ({
  opened: 0,
  starts: 0,
  refuseSave: false,
  /** Set by a test to hold the server's answer until it calls release(). */
  hold: null as null | { release: (a?: Answer) => void },
  holdNext: false,
  answer: null as Answer | null,
  qa: null as null | { gyms: unknown[] },
  under18: false,
  /** The server's list was asked: never for the made-up answer. */
  lists: 0,
}));

vi.mock('@/lib/keys', () => ({
  setOpenAiKey: async () => undefined,
  setAnthropicKey: async () => undefined,
  setGroqKey: async () => undefined,
}));
vi.mock('@/shop/pendingLeave', () => ({
  LEAVE_PENDING_STORAGE_KEY: 'forgeai-gym-leave-pending',
  leaveOnServer: async () => true,
}));
vi.mock('@/shop/gymReminders', () => ({ forgetGymReminders: async () => undefined }));
vi.mock('@/tracker/services/trainerVideos', () => ({ forgetTrainerVideos: async () => undefined }));
vi.mock('@/shop/gymApi', () => ({
  apiClaimPhone: async () => null,
  apiFindGyms: async () => null,
  apiMembership: async () => null,
  apiNotOnList: async () => {
    seen.lists += 1;
    return null;
  },
}));
vi.mock('@/shop/findGymApi', async (orig) => {
  const START = { id: 'chk-1', code: '123456', waNumber: '919999999999', waText: 'MettleUp code 123456.', expiresAt: Date.now() + 10 * 60_000 };
  return {
    ...(await orig<Record<string, unknown>>()),
    startCheck: async () => {
      seen.starts += 1;
      const fixed: Answer = seen.answer ?? { ok: true, start: START };
      if (!seen.holdNext) return fixed;
      seen.holdNext = false;
      return new Promise<Answer>((resolve) => {
        seen.hold = { release: (a) => resolve(a ?? fixed) };
      });
    },
    checkStatus: async () => ({ state: 'waiting' }),
    noteQaFound: () => undefined,
    qaFindAnswer: () => seen.qa,
  };
});
// The real one takes the phone's front listener.
vi.mock('@/lib/outboxSenders', () => ({ startOutbox: () => undefined }));
vi.mock('@/cloud/copySync', () => ({ profileUnder18: async () => seen.under18 }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@/onboarding/phoneSignInApi', () => ({
  finishStraightIn: async () => 'in',
  useStraightIn: { getState: () => ({ gymName: null, needsSteps: null }), setState: () => undefined },
}));
// react-native AND AsyncStorage resolve to ONE stub file in this lane (vitest.config.ts; R-967), so the phone storage
// lives in this mock, with a switch that makes the phone refuse writes.
vi.mock('react-native', async () => {
  const { mem } = await import('./eraseFakes');
  const storage = {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      if (seen.refuseSave) throw new Error('disk full');
      mem.set(k, v);
    },
    removeItem: async (k: string) => {
      if (seen.refuseSave) throw new Error('disk full');
      mem.delete(k);
    },
  };
  const fixed: Record<string, unknown> = {
    ...storage,
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    Linking: {
      openURL: () => {
        seen.opened += 1;
        return Promise.resolve();
      },
      canOpenURL: async () => true,
    },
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


import { forgetGymFirst, noteJoined, readComeBack, restartVerify, setVerifyNumber, startVerify, useGymFirst } from '@/onboarding/gymFirstApi';
import { GYM_FIRST_WORDS } from '@/onboarding/gymFirst';
import { setQaJoinProofBuild } from '@/plan/memberPlanStore';
import { becomeButton } from '@/shop/comeBack';
import { setQaFind } from '@/shop/findGymApi';
import { notOnListButtons } from '@/shop/frontDesk';
import { forgetOwed, setQaLateClaim } from '@/shop/gymLinkOwed';
import { useGymShop } from '@/shop/gymStore';
import { resetFakes } from './eraseFakes';

const JOINED = { code: 'B4DFD5', gymName: 'QA Test Gym', firstName: 'Asha' };

beforeEach(() => {
  resetFakes();
  forgetGymFirst();
  Object.assign(seen, { opened: 0, starts: 0, refuseSave: false, hold: null, holdNext: false, answer: null, qa: { gyms: [] }, under18: false, lists: 0 });
  setQaFind({ find: 'off' });
  useGymShop.setState({ link: { memberKey: 'mk-1', joinCode: 'B4DFD5', gymName: 'QA Test Gym' } as never });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  seen.qa = null;
  restartVerify();
});

async function notOnListNow(): Promise<ReturnType<typeof useGymFirst.getState>> {
  noteJoined(JOINED);
  setVerifyNumber('98765 00003');
  await startVerify();
  return useGymFirst.getState();
}

describe('QA build: the made-up "not on the list" answer', () => {
  it('an adult gets a fresh proof time, so the card offers "Become a member"', async () => {
    const before = Date.now();
    const s = await notOnListNow();
    expect(s.step).toBe('notOnList');
    expect(typeof s.proofAt).toBe('number');
    expect(s.proofAt!).toBeGreaterThanOrEqual(before);
    const buttons = notOnListButtons(s.notOnList, false);
    expect(becomeButton({ buttons, proofAtMs: s.proofAt, nowMs: Date.now(), sent: false })).toBe('become');
    // No server check and no WhatsApp in a QA build.
    expect(seen.starts).toBe(0);
    expect(seen.opened).toBe(0);
  });

  it('under 18: no proof time and no "Become a member" (same as the real path)', async () => {
    seen.under18 = true;
    const s = await notOnListNow();
    expect(s.step).toBe('notOnList');
    expect(s.proofAt).toBeNull();
    expect(becomeButton({ buttons: notOnListButtons(s.notOnList, true), proofAtMs: s.proofAt, nowMs: Date.now(), sent: false })).toBeNull();
  });

  it('after 15 minutes the same card asks to verify again (the R-1055 rule still holds)', async () => {
    const s = await notOnListNow();
    const later = (s.proofAt as number) + 16 * 60_000;
    expect(becomeButton({ buttons: notOnListButtons(s.notOnList, false), proofAtMs: s.proofAt, nowMs: later, sent: false })).toBe('verifyAgain');
  });
});

describe('QA build: the link that comes late (claim=late, R-1140)', () => {
  afterEach(() => {
    setQaLateClaim(false);
    setQaJoinProofBuild(false);
    forgetOwed();
  });

  it('the form says "We will keep trying", also after her own tap, and WhatsApp never opens', async () => {
    setQaJoinProofBuild(true);
    setQaLateClaim(true);
    let s = await notOnListNow();
    expect([s.step, s.error]).toEqual(['form', GYM_FIRST_WORDS.keepTrying]);
    await startVerify();
    s = useGymFirst.getState();
    expect([s.step, s.error]).toEqual(['form', GYM_FIRST_WORDS.keepTrying]);
    expect([seen.starts, seen.opened]).toEqual([0, 0]);
  });

  it('her own tap with the stand-in off again: "not on the list", as before', async () => {
    setQaJoinProofBuild(true);
    setQaLateClaim(true);
    await notOnListNow();
    setQaLateClaim(false);
    await startVerify();
    expect(useGymFirst.getState().step).toBe('notOnList');
  });

  it('a store build: the switch does nothing', async () => {
    setQaLateClaim(true);
    expect((await notOnListNow()).step).toBe('notOnList');
  });
});

describe('QA build: the first list answer gets lost (list=lost, R-1341)', () => {
  const LINK = { find: 'none', list: 'lost' };

  it('one time: the reason and "Try again", then the made-up answer; the server is never asked', async () => {
    setQaFind(LINK);
    let s = await notOnListNow();
    expect(s).toMatchObject({ step: 'notOnList', notOnList: null, comeBack: 'noAnswer' });
    // The app reads the same link again: the answer is not lost a second time.
    setQaFind(LINK);
    await readComeBack();
    s = useGymFirst.getState();
    expect(s).toMatchObject({ step: 'notOnList', comeBack: null, reading: false });
    expect(notOnListButtons(s.notOnList, false)).toMatchObject({ become: true, ask: true });
    expect([seen.lists, seen.starts, seen.opened]).toEqual([0, 0, 0]);
  });
  it('a link without it: the answer comes at once, as before', async () => {
    setQaFind(LINK);
    setQaFind({ find: 'none' });
    expect(await notOnListNow()).toMatchObject({ comeBack: null, notOnList: { ok: true } });
  });
  it('a store build never reads the link: qa-plan asks for a test build before each setQaFind', () => {
    const page = readFileSync(resolve(__dirname, '../../src/app/qa-plan.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(page.split('setQaFind(p)')).toHaveLength(3);
    expect(page).toMatch(/if \(applyQaPlan\(p\)\) \{[\s\S]{0,400}if \(p\.find\) setQaFind\(p\);/);
    expect(page).toMatch(/else if \(p\.find && isQaJoinProofBuild\(\)\) \{[\s\S]{0,200}setQaFind\(p\);/);
  });
});
