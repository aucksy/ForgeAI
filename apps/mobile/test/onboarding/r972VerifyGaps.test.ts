/**
 * R-972 (10 Dec 2026): two gaps in R-917's "Verify with WhatsApp" (found by the R-967 goldfish critic).
 *  1. The phone refuses to save the running check: WhatsApp is NOT opened by itself, and the waiting card says to
 *     keep MettleUp open (its own field, so R-658's "Verifying your number…" step still runs after the member is back).
 *  2. A fast double tap starts ONE check (one server check, one WhatsApp open). A check that answers after the screen
 *     was reset (Start again, Erase, Leave gym) is dropped.
 * Design: docs/designs/R-972.md.
 */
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
vi.mock('@/shop/gymApi', () => ({ apiClaimPhone: async () => null, apiFindGyms: async () => null, apiMembership: async () => null }));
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
    qaFindAnswer: () => null,
    setQaFind: () => undefined,
  };
});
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

import { mem, resetFakes } from './eraseFakes';
import { GYM_FIRST_WORDS } from '@/onboarding/gymFirst';
import { forgetGymFirst, GYM_CHECK_KEY, noteJoined, restartVerify, setVerifyNumber, startVerify, useGymFirst } from '@/onboarding/gymFirstApi';
import { useGymShop } from '@/shop/gymStore';

const JOINED = { code: 'B4DFD5', gymName: 'QA Test Gym', firstName: 'Asha' };
const tick = () => new Promise((r) => setTimeout(r, 0));

function onVerifyForm(): void {
  noteJoined(JOINED);
  setVerifyNumber('98765 43210');
}

beforeEach(() => {
  resetFakes();
  forgetGymFirst();
  Object.assign(seen, { opened: 0, starts: 0, refuseSave: false, hold: null, holdNext: false, answer: null });
  useGymShop.setState({ link: { memberKey: 'mk-1', joinCode: 'B4DFD5', gymName: 'QA Test Gym' } as never });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  seen.refuseSave = false;
  restartVerify();
});

describe('gap 1: the phone refuses to save the running check', () => {
  it('does not open WhatsApp by itself and tells the member to keep MettleUp open', async () => {
    onVerifyForm();
    seen.refuseSave = true;
    await startVerify();
    const s = useGymFirst.getState();
    expect(seen.opened).toBe(0);
    expect(s.step).toBe('waiting');
    expect(s.start?.id).toBe('chk-1');
    expect(s.saveFailed).toBe(true);
    // Its own field: `error` stays empty so R-658's "Verifying your number…" step still runs after the member is back.
    expect(s.error).toBeNull();
    expect(GYM_FIRST_WORDS.saveFailed).toMatch(/Keep MettleUp open, then tap Open WhatsApp/);
  });

  it('the save works: WhatsApp opens once, no warning (as before)', async () => {
    onVerifyForm();
    await startVerify();
    expect(seen.opened).toBe(1);
    expect(useGymFirst.getState().saveFailed).toBe(false);
    expect(mem.has(GYM_CHECK_KEY)).toBe(true);
  });

  it('Start again clears the warning', async () => {
    onVerifyForm();
    seen.refuseSave = true;
    await startVerify();
    seen.refuseSave = false;
    restartVerify();
    expect(useGymFirst.getState().saveFailed).toBe(false);
  });
});

describe('gap 2: one check per tap, even a fast double tap', () => {
  it('two taps before the server answers start one check and open WhatsApp once', async () => {
    onVerifyForm();
    seen.holdNext = true;
    const first = startVerify();
    const second = startVerify();
    await tick();
    seen.hold?.release();
    await Promise.all([first, second]);
    expect(seen.starts).toBe(1);
    expect(seen.opened).toBe(1);
  });

  it('after the first ends, Start again and a new tap start a new check', async () => {
    onVerifyForm();
    await startVerify();
    restartVerify();
    setVerifyNumber('98765 43210');
    await startVerify();
    expect(seen.starts).toBe(2);
  });

  it('a wrong number does not lock the button', async () => {
    noteJoined(JOINED);
    setVerifyNumber('123');
    await startVerify();
    expect(useGymFirst.getState().error).not.toBeNull();
    setVerifyNumber('98765 43210');
    await startVerify();
    expect(seen.starts).toBe(1);
  });

  it('a server problem (no internet) does not lock the button', async () => {
    onVerifyForm();
    seen.answer = { ok: false, problem: 'OFFLINE' };
    await startVerify();
    expect(useGymFirst.getState().error).not.toBeNull();
    seen.answer = null;
    await startVerify();
    expect(seen.starts).toBe(2);
    expect(seen.opened).toBe(1);
  });

  it('a check that answers after Leave gym / Erase is dropped: no WhatsApp, no waiting card, nothing saved', async () => {
    onVerifyForm();
    seen.holdNext = true;
    const p = startVerify();
    await tick();
    forgetGymFirst();
    seen.hold?.release();
    await p;
    expect(seen.opened).toBe(0);
    expect(useGymFirst.getState().step).toBe('form');
    expect(mem.has(GYM_CHECK_KEY)).toBe(false);
  });

  it('after Start again while the first check is still starting, a new tap works at once', async () => {
    onVerifyForm();
    seen.holdNext = true;
    const p = startVerify();
    await tick();
    const stale = seen.hold;
    restartVerify();
    setVerifyNumber('98765 43210');
    await startVerify();
    stale?.release();
    await p;
    expect(seen.starts).toBe(2);
    expect(seen.opened).toBe(1);
    expect(useGymFirst.getState().step).toBe('waiting');
  });
});
