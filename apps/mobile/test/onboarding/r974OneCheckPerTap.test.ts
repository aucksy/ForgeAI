/**
 * R-974 (10 Dec 2026): one WhatsApp check per tap on every screen that starts one (Find my gym, the welcome's phone
 * sign-in, Settings phone backup), and a check the member threw away never comes back when the phone refused to
 * delete its saved record. Design: docs/designs/R-974.md.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Answer = { ok: true; start: Record<string, unknown> } | { ok: false; problem: string };

const seen = vi.hoisted(() => ({
  opened: 0,
  starts: 0,
  refuseSave: false,
  refuseDelete: false,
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
      if (seen.refuseSave || seen.refuseDelete) throw new Error('disk full');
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

import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';

import { mem, resetFakes } from './eraseFakes';
import {
  appCheckWaiting,
  forgetGymFirst,
  GYM_CHECK_KEY,
  noteJoined,
  openVerify,
  restartVerify,
  resumeCheck,
  setVerifyNumber,
  startVerify,
  tryAnotherNumber,
  useGymFirst,
} from '@/onboarding/gymFirstApi';
import { oneAtATime } from '@/onboarding/oneAtATime';
import { useGymShop } from '@/shop/gymStore';

const JOINED = { code: 'B4DFD5', gymName: 'QA Test Gym', firstName: 'Asha' };
const tick = () => new Promise((r) => setTimeout(r, 0));

/** The phone closed the app: memory is gone, the phone's storage stays (the module's memory stays in one test run). */
function appClosed(): void {
  useGymFirst.setState(useGymFirst.getInitialState(), true);
}

beforeEach(() => {
  resetFakes();
  forgetGymFirst();
  Object.assign(seen, { opened: 0, starts: 0, refuseSave: false, refuseDelete: false, hold: null, holdNext: false, answer: null });
  useGymShop.setState({ link: { memberKey: 'mk-1', joinCode: 'B4DFD5', gymName: 'QA Test Gym' } as never });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  seen.refuseSave = false;
  seen.refuseDelete = false;
  restartVerify();
});

describe('oneAtATime (the latch every check screen uses)', () => {
  it('two taps in one frame run the work once', async () => {
    const tap = oneAtATime();
    let runs = 0;
    let release: () => void = () => undefined;
    const work = async () => {
      runs += 1;
      await new Promise<void>((r) => (release = r));
    };
    const a = tap.go(work);
    const b = tap.go(work);
    expect(tap.running).toBe(true);
    release();
    await Promise.all([a, b]);
    expect(runs).toBe(1);
    expect(tap.running).toBe(false);
    await tap.go(async () => void (runs += 1));
    expect(runs).toBe(2);
  });

  it('a failure frees it (the next tap works)', async () => {
    const tap = oneAtATime();
    await expect(tap.go(async () => Promise.reject(new Error('offline')))).rejects.toThrow('offline');
    let ran = false;
    await tap.go(async () => void (ran = true));
    expect(ran).toBe(true);
  });

  it('the screen closed mid-start: stillHere turns false and the latch is free at once', async () => {
    const tap = oneAtATime();
    let release: () => void = () => undefined;
    let here: boolean | null = null;
    const first = tap.go(async (stillHere) => {
      await new Promise<void>((r) => (release = r));
      here = stillHere();
    });
    tap.drop();
    expect(tap.running).toBe(false);
    let second = false;
    await tap.go(async (stillHere) => void (second = stillHere()));
    release();
    await first;
    expect(here).toBe(false);
    expect(second).toBe(true);
  });
});

describe('every screen that starts a WhatsApp check goes through the latch', () => {
  const screens = ['src/app/find-gym.tsx', 'src/onboarding/components/WelcomePhone.tsx', 'src/components/settings/PhoneBackup.tsx'];
  it.each(screens)('%s: one check per tap, and no WhatsApp after the screen closed', (file) => {
    const text = readFileSync(join(__dirname, '..', '..', file), 'utf8');
    expect(text).toMatch(/const tap = useOneAtATime\(\);/);
    expect(text).toMatch(/const go = \(\): Promise<void> => tap\.go\(goOnce\);/);
    const body = text.slice(text.indexOf('const goOnce = async (stillHere'), text.indexOf('const go = (): Promise<void> => tap.go(goOnce);'));
    expect(body).toContain('await startCheck(mobile);');
    const afterStart = body.slice(body.indexOf('await startCheck(mobile);'));
    expect(afterStart.indexOf('if (!stillHere()) return;')).toBeGreaterThan(-1);
    // R-1081 1.3: the screens open WhatsApp through openWa (it notes the time for the 'Opening WhatsApp…' state).
    const opens = afterStart.search(/\bopenWa\(|\bopenWhatsApp\(/);
    expect(opens).toBeGreaterThan(-1);
    expect(afterStart.indexOf('if (!stillHere()) return;')).toBeLessThan(opens);
    // openWa itself opens WhatsApp at once (no second wait that could outlive the screen).
    if (afterStart.includes('openWa(')) expect(text).toMatch(/const openWa = \(s: [^)]*\)(?:: void)? => \{\s*setOpenedAt\(Date\.now\(\)\);\s*openWhatsApp\(s\);\s*\}/);
  });

  it('no other file calls startCheck (a new screen must join this list and use the latch)', () => {
    const root = join(__dirname, '..', '..', 'src');
    const files = (readdirSync(root, { recursive: true }) as string[])
      .filter((f) => /[.](ts|tsx)$/.test(f))
      .filter((f) => /[^A-Za-z]startCheck[(]/.test(readFileSync(join(root, f), 'utf8')))
      .map((f) => f.split(sep).join('/'))
      .sort();
    expect(files).toEqual(['app/find-gym.tsx', 'components/settings/PhoneBackup.tsx', 'onboarding/components/WelcomePhone.tsx', 'onboarding/gymFirstApi.ts', 'shop/findGymApi.ts']);
  });
});

describe('the phone refuses to delete a thrown-away check', () => {
  async function waitingOnWelcome(): Promise<void> {
    noteJoined(JOINED);
    setVerifyNumber('98765 43210');
    await startVerify();
    expect(useGymFirst.getState().step).toBe('waiting');
    expect(mem.has(GYM_CHECK_KEY)).toBe(true);
  }

  it('Start again: the old check does not come back when the welcome opens again', async () => {
    await waitingOnWelcome();
    seen.refuseDelete = true;
    restartVerify();
    await tick();
    expect(mem.has(GYM_CHECK_KEY)).toBe(true); // the phone kept it
    seen.refuseDelete = false;
    appClosed();
    useGymFirst.setState({ joined: JOINED, host: 'welcome' });
    expect(await resumeCheck('welcome', 'B4DFD5')).toBe(false);
    expect(useGymFirst.getState().step).toBe('form');
    await tick();
    expect(mem.has(GYM_CHECK_KEY)).toBe(false); // deleted on the second try
  });

  it('Try another number: the first number does not come back', async () => {
    await waitingOnWelcome();
    seen.refuseDelete = true;
    tryAnotherNumber();
    await tick();
    useGymFirst.setState({ step: 'form', start: null });
    expect(await resumeCheck('welcome', 'B4DFD5')).toBe(false);
    expect(useGymFirst.getState().number).toBe('');
    seen.refuseDelete = false;
    expect(await resumeCheck('welcome', 'B4DFD5')).toBe(false);
    await tick();
    expect(mem.has(GYM_CHECK_KEY)).toBe(false);
  });

  it('set-up app: a thrown-away check does not reopen the verify screen at start-up', async () => {
    openVerify('QA Test Gym', 'Asha', 'B4DFD5');
    setVerifyNumber('98765 43210');
    await startVerify();
    expect(await appCheckWaiting('B4DFD5')).toBe(true);
    seen.refuseDelete = true;
    restartVerify();
    await tick();
    expect(await appCheckWaiting('B4DFD5')).toBe(false);
  });

  it('the delete works: nothing is remembered and a new check resumes as before', async () => {
    await waitingOnWelcome();
    restartVerify();
    await tick();
    expect(mem.has(GYM_CHECK_KEY)).toBe(false);
    setVerifyNumber('98765 43210');
    await startVerify();
    appClosed();
    useGymFirst.setState({ joined: JOINED, host: 'welcome' });
    expect(await resumeCheck('welcome', 'B4DFD5')).toBe(true);
  });
});
