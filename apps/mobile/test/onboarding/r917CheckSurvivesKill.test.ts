/**
 * R-917 addendum (10 Dec 2026, iPhone run 48426537054): a member taps "Verify with WhatsApp", sends the message, and
 * the phone closes MettleUp while WhatsApp is open. Before: the app came back on the EMPTY verify form (number gone,
 * the sent message wasted). Now the running check is saved before WhatsApp opens and comes back as the waiting card.
 * Design: docs/designs/R-917-check-survives-kill.md (G2 findings A1-A5, B6, C7).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const seen = vi.hoisted(() => ({
  savedWhenWhatsAppOpened: [] as boolean[],
  status: { state: 'waiting' } as { state: string; proof?: string },
  store: null as Map<string, string> | null,
}));

// AsyncStorage, expo-notifications, expo-file-system AND react-native all resolve to ONE stub file (vitest.config.ts),
// so one vi.mock serves them all: the react-native mock below carries the fake storage too. (Before: a separate
// AsyncStorage mock was silently replaced by the react-native one, and every save went nowhere.)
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
vi.mock('@/shop/findGymApi', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  startCheck: async () => ({ ok: true, start: { id: 'chk-1', code: '123456', waNumber: '919999999999', waText: 'MettleUp code 123456.', expiresAt: Date.now() + 10 * 60_000 } }),
  checkStatus: async () => seen.status,
  noteQaFound: () => undefined,
  qaFindAnswer: () => null,
  setQaFind: () => undefined,
}));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@/onboarding/phoneSignInApi', () => ({
  finishStraightIn: async () => 'in',
  useStraightIn: { getState: () => ({ gymName: null, needsSteps: null }), setState: () => undefined },
}));
vi.mock('react-native', async () => {
  const { fakeNative } = await import('./eraseFakes');
  const fixed: Record<string, unknown> = {
    ...fakeNative,
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    Linking: {
      // Synchronous: openWhatsApp does not wait for openURL, so the record must be taken at the call itself.
      openURL: (_url: string) => {
        seen.savedWhenWhatsAppOpened.push(seen.store?.has('forgeai-gym-first-check') ?? false);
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
import { CHECK_GRACE_MS, parseCheck } from '@/onboarding/gymFirst';
import { eraseDeviceData } from '@/onboarding/eraseDevice';
import {
  appCheckWaiting,
  forgetGymFirst,
  GYM_CHECK_KEY,
  noteJoined,
  openVerify,
  restartVerify,
  resumeCheck,
  resumeJoined,
  setVerifyNumber,
  startVerify,
  tryAnotherNumber,
  useGymFirst,
} from '@/onboarding/gymFirstApi';
import { useGymShop } from '@/shop/gymStore';

const JOINED = { code: 'B4DFD5', gymName: 'QA Test Gym', firstName: 'Asha' };
const START = { id: 'chk-1', code: '123456', waNumber: '919999999999', waText: 'MettleUp code 123456.', expiresAt: 1_000_000 };
const rec = (o: Record<string, unknown> = {}) => JSON.stringify({ code: 'B4DFD5', host: 'welcome', start: START, mobile: '9876543210', attempt: 1, ...o });
const tick = () => new Promise((r) => setTimeout(r, 0));

/** The phone closed the app: memory is gone, the phone's storage stays. */
function appClosed(): void {
  useGymFirst.setState(useGymFirst.getInitialState(), true);
}

beforeEach(() => {
  resetFakes();
  seen.store = mem;
  forgetGymFirst();
  seen.savedWhenWhatsAppOpened.length = 0;
  seen.status = { state: 'waiting' };
  useGymShop.setState({ link: { memberKey: 'mk-1', joinCode: 'B4DFD5', gymName: 'QA Test Gym' } as never });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  restartVerify();
});

describe('parseCheck (pure)', () => {
  it('reads a check for the same gym, any letter case', () => {
    expect(parseCheck(rec(), 'b4dfd5', 500_000)).toEqual({ code: 'B4DFD5', host: 'welcome', start: START, mobile: '9876543210', attempt: 1 });
  });
  it('keeps "Try another number" (attempt 2)', () => {
    expect(parseCheck(rec({ attempt: 2 }), 'B4DFD5', 500_000)?.attempt).toBe(2);
  });
  it('never resumes another gym\'s check', () => {
    expect(parseCheck(rec(), 'C0FFEE', 500_000)).toBeNull();
  });
  it('a check past its code\'s end is still read for the grace time, then never', () => {
    expect(parseCheck(rec(), 'B4DFD5', START.expiresAt + CHECK_GRACE_MS - 1)).not.toBeNull();
    expect(parseCheck(rec(), 'B4DFD5', START.expiresAt + CHECK_GRACE_MS)).toBeNull();
  });
  it('a damaged or partial record is none', () => {
    expect(parseCheck('{', 'B4DFD5', 0)).toBeNull();
    expect(parseCheck(null, 'B4DFD5', 0)).toBeNull();
    expect(parseCheck(rec({ host: 'other' }), 'B4DFD5', 0)).toBeNull();
    expect(parseCheck(rec({ mobile: undefined }), 'B4DFD5', 0)).toBeNull();
    expect(parseCheck(rec({ start: { ...START, expiresAt: 'soon' } }), 'B4DFD5', 0)).toBeNull();
  });
});

describe('a check running when the phone closed the app', () => {
  async function startOnWelcome(): Promise<void> {
    noteJoined(JOINED);
    setVerifyNumber('98765 43210');
    await startVerify();
    const s = useGymFirst.getState();
    expect({ step: s.step, error: s.error, joined: s.joined?.code ?? null }).toEqual({ step: 'waiting', error: null, joined: 'B4DFD5' });
  }

  it('is saved on the phone BEFORE WhatsApp opens', async () => {
    await startOnWelcome();
    expect(seen.savedWhenWhatsAppOpened).toEqual([true]);
  });

  it('comes back as the waiting card with the same check and number (welcome)', async () => {
    await startOnWelcome();
    appClosed();
    expect(await resumeJoined()).not.toBeNull();
    const s = useGymFirst.getState();
    expect(s.step).toBe('waiting');
    expect(s.start?.id).toBe('chk-1');
    expect(s.triedNumber).toBe('9876543210');
    expect(seen.savedWhenWhatsAppOpened).toEqual([true]); // WhatsApp is not opened a second time
  });

  it('comes back on the set-up app\'s verify screen, which the start-up opens again', async () => {
    openVerify('QA Test Gym', 'Asha', 'B4DFD5');
    setVerifyNumber('98765 43210');
    await startVerify();
    const s0 = useGymFirst.getState();
    expect({ step: s0.step, error: s0.error, host: s0.host }).toEqual({ step: 'waiting', error: null, host: 'app' });
    appClosed();
    expect(await appCheckWaiting('B4DFD5')).toBe(true);
    expect(await appCheckWaiting('C0FFEE')).toBe(false);
    openVerify('QA Test Gym', 'Asha', 'B4DFD5');
    await tick();
    expect(useGymFirst.getState().step).toBe('waiting');
  });

  it('a welcome check is not resumed on the app screen, and the app does not open the screen for it', async () => {
    await startOnWelcome();
    appClosed();
    expect(await appCheckWaiting('B4DFD5')).toBe(false);
    openVerify('QA Test Gym', 'Asha', 'B4DFD5');
    await tick();
    expect(useGymFirst.getState().step).toBe('form');
  });

  it('a tap made while the record is read wins (no resume over a new check)', async () => {
    mem.set(GYM_CHECK_KEY, rec({ start: { ...START, expiresAt: Date.now() + 60_000 } }));
    noteJoined(JOINED);
    useGymFirst.setState({ step: 'waiting', start: { ...START, id: 'chk-new' } });
    expect(await resumeCheck('welcome', 'B4DFD5')).toBe(false);
    expect(useGymFirst.getState().start?.id).toBe('chk-new');
  });

  it('an ended check (expired) is deleted, so it never comes back', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      await startOnWelcome();
      seen.status = { state: 'expired' };
      await vi.advanceTimersByTimeAsync(3100);
      await tick();
      expect(mem.has(GYM_CHECK_KEY)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['Start again', () => restartVerify()],
    ['Try another number', () => tryAnotherNumber()],
    ['Leave gym (forgetGymFirst)', () => forgetGymFirst()],
  ])('%s deletes it', async (_n, act) => {
    await startOnWelcome();
    expect(mem.has(GYM_CHECK_KEY)).toBe(true);
    act();
    await tick();
    expect(mem.has(GYM_CHECK_KEY)).toBe(false);
  });

  it('Erase everything deletes it', async () => {
    await startOnWelcome();
    await eraseDeviceData();
    expect(mem.has(GYM_CHECK_KEY)).toBe(false);
  });
});
