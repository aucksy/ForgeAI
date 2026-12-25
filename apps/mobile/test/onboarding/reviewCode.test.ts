/**
 * ios-store-review (design B3, spec review-number): Apple's reviewer verifies MettleUp's own business number with a fixed
 * code in place of a WhatsApp message. The real findGymApi and gymFirstApi run; the panel's answers (`fetch`) are made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const seen = vi.hoisted(() => ({
  opened: 0,
  refuseSave: false,
  qaBuild: false,
  /** Every call to the panel: "start", "status" or "review", with its body. */
  calls: [] as { what: string; body: Record<string, unknown> | null }[],
  review: null as null | { status: number; body: unknown },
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
vi.mock('@/plan/memberPlanStore', async (orig) => ({ ...(await orig<Record<string, unknown>>()), isQaJoinProofBuild: () => seen.qaBuild }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@/onboarding/phoneSignInApi', () => ({
  finishStraightIn: async () => 'in',
  useStraightIn: { getState: () => ({ gymName: null, needsSteps: null }), setState: () => undefined },
}));
// react-native and AsyncStorage are ONE stub file in this lane (vitest.config.ts), so the phone's storage lives here.
vi.mock('react-native', async () => {
  const { mem } = await import('./eraseFakes');
  const fixed: Record<string, unknown> = {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      if (seen.refuseSave) throw new Error('disk full');
      mem.set(k, v);
    },
    removeItem: async (k: string) => void mem.delete(k),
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

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { mem, resetFakes } from './eraseFakes';
import { parseCheck } from '@/onboarding/gymFirst';
import { forgetGymFirst, GYM_CHECK_KEY, noteJoined, restartVerify, resumeCheck, setVerifyNumber, startJoinVerify, startVerify, useGymFirst } from '@/onboarding/gymFirstApi';
import { checkStatus, forgetFound, keepLooseProof, looseProof, qaFindAnswer, sendReviewCode, setQaFind, startCheck } from '@/shop/findGymApi';
import { useGymShop } from '@/shop/gymStore';

/** MettleUp's own business number, and a member's. */
const REVIEW = '8690560741';
const ME = '9876500101';
const ID = '0f8b2c4e-1a2b-4c3d-9e8f-0123456789ab';
const DEMO = { code: '3A9DE2', gymName: 'Crispy Curves', firstName: 'Review' };
const JOIN = { code: 'IRONPA', gymName: 'Iron Paradise', first: 'Review', last: 'Apple', choice: { trainers: true, machines: false, messages: true } };
const starts = (): number => seen.calls.filter((c) => c.what === 'start').length;

/** The panel: `review: true` only for the review number, as deploy/panel/phoneInbound.js start(). */
async function panel(url: string, init?: { body?: string }): Promise<{ status: number; json: () => Promise<unknown> }> {
  const what = /inbound\/(\w+)/.exec(url)?.[1] ?? url;
  const body = init?.body ? (JSON.parse(init.body) as Record<string, unknown>) : null;
  seen.calls.push({ what, body });
  if (what === 'start') {
    const start = { ok: true, id: ID, code: '123456', waNumber: '919999999999', waText: 'MettleUp code 123456.', expiresAt: Date.now() + 10 * 60_000 };
    return { status: 200, json: async () => (body?.phone === REVIEW ? { ...start, review: true } : start) };
  }
  if (what === 'review') {
    const r = seen.review;
    if (!r) throw new Error('no internet');
    return { status: r.status, json: async () => r.body };
  }
  return { status: 200, json: async () => ({ ok: true, state: 'waiting' }) };
}

beforeEach(() => {
  resetFakes();
  forgetGymFirst();
  forgetFound();
  Object.assign(seen, { opened: 0, refuseSave: false, qaBuild: false, calls: [], review: null });
  useGymShop.setState({ link: null });
  vi.stubGlobal('fetch', panel);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  seen.refuseSave = false;
  restartVerify();
  vi.unstubAllGlobals();
});

describe('sendReviewCode: each answer of POST /inbound/review', () => {
  const answer = async (status: number, body: unknown): Promise<unknown> => {
    seen.review = { status, body };
    return sendReviewCode(ID, '111111');
  };
  it('the server\'s own answers', async () => {
    expect(await answer(200, { ok: true })).toEqual({ kind: 'ok' });
    expect(seen.calls).toEqual([{ what: 'review', body: { id: ID, code: '111111' } }]);
    expect(await answer(400, { error: 'WRONG_CODE', triesLeft: 4 })).toEqual({ kind: 'wrong', triesLeft: 4 });
    expect(await answer(400, { error: 'WRONG_CODE', triesLeft: 0 })).toEqual({ kind: 'wrong', triesLeft: 0 });
    expect(await answer(429, { error: 'LOCKED' })).toEqual({ kind: 'locked' });
    expect(await answer(503, { error: 'OFF' })).toEqual({ kind: 'off' });
    expect(await answer(400, { error: 'NOT_REVIEW' })).toEqual({ kind: 'notReview' });
    expect(await answer(503, { error: 'TRY_AGAIN' })).toEqual({ kind: 'retry' });
  });
  it('negative: no answer is "offline", and an odd one is "try again", never "ok"', async () => {
    expect(await sendReviewCode(ID, '111111')).toEqual({ kind: 'offline' });
    for (const [status, body] of [[404, null], [500, 'x'], [400, { error: 'BAD_REQUEST' }], [400, { error: 'NEW' }]] as const) {
      expect(await answer(status, body)).toEqual({ kind: 'retry' });
    }
    // The number of tries is missing: the box stays, and the server says when the attempt has ended.
    expect(await answer(400, { error: 'WRONG_CODE' })).toEqual({ kind: 'wrong', triesLeft: 1 });
  });
});

describe('the proof of the review number is never kept for another gym', () => {
  it('a join of another code asks the server again, and WhatsApp does not open', async () => {
    keepLooseProof('older', ME);
    expect((await startCheck(REVIEW)).ok).toBe(true);
    keepLooseProof('p-review', REVIEW);
    expect(looseProof()).toBeNull();
    setVerifyNumber(REVIEW);
    await startJoinVerify(JOIN, 'app');
    expect(starts()).toBe(2);
    expect(useGymFirst.getState()).toMatchObject({ step: 'waiting', start: { review: true } });
    expect(seen.opened).toBe(0);
  });
  it('negative: a normal number still keeps its proof, also after a review start', async () => {
    await startCheck(REVIEW);
    await startCheck(ME);
    keepLooseProof('p1', ME);
    expect(looseProof()).toMatchObject({ proof: 'p1', mobile: ME });
  });
});

describe('the join page: a review start never opens WhatsApp', () => {
  const verify = async (number: string): Promise<void> => {
    noteJoined(DEMO);
    setVerifyNumber(number);
    await startVerify();
  };
  it('the card shows at once: no "Opening WhatsApp…" time, and the check is saved', async () => {
    await verify(REVIEW);
    expect(useGymFirst.getState()).toMatchObject({ step: 'waiting', openedAt: null, saveFailed: false });
    expect(seen.opened).toBe(0);
    expect(mem.get(GYM_CHECK_KEY) ?? '').toContain('"review":true');
  });
  it('the phone refuses the save: no line that asks for WhatsApp', async () => {
    seen.refuseSave = true;
    await verify(REVIEW);
    expect(useGymFirst.getState()).toMatchObject({ step: 'waiting', openedAt: null, saveFailed: false });
    expect(seen.opened).toBe(0);
  });
  it('negative: a normal number opens WhatsApp one time, as today', async () => {
    await verify(ME);
    expect(seen.opened).toBe(1);
    expect(useGymFirst.getState().openedAt).not.toBeNull();
    expect('review' in (useGymFirst.getState().start ?? {})).toBe(false);
  });
  it('the phone closed the app: the review card comes back, and WhatsApp stays closed', async () => {
    await verify(REVIEW);
    const saved = mem.get(GYM_CHECK_KEY) ?? null;
    expect(parseCheck(saved, DEMO.code, Date.now())?.start.review).toBe(true);
    useGymFirst.setState(useGymFirst.getInitialState(), true);
    noteJoined(DEMO);
    if (saved) mem.set(GYM_CHECK_KEY, saved);
    expect(await resumeCheck('welcome', DEMO.code)).toBe(true);
    expect(useGymFirst.getState()).toMatchObject({ step: 'waiting', openedAt: null, start: { review: true } });
    expect(seen.opened).toBe(0);
  });
});

describe('the screens (source check: they draw with React Native)', () => {
  const read = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8').replace(/\r\n/g, '\n');
  it('the three screens that open WhatsApp by themselves skip it for a review start', () => {
    for (const p of ['app/find-gym.tsx', 'components/settings/PhoneBackup.tsx', 'onboarding/components/WelcomePhone.tsx']) {
      const src = read(p);
      expect(src).toContain('if (!r.start.review) openWa(r.start);');
      expect(src).not.toMatch(/\n\s*openWa\(r\.start\);/);
    }
  });
  it('each card says which gym it is for; a phone sign-in has none', () => {
    expect(read('app/find-gym.tsx')).toContain('reviewGym="find"');
    for (const p of ['components/settings/PhoneBackup.tsx', 'onboarding/components/WelcomePhone.tsx']) expect(read(p)).toContain('reviewGym={null}');
    const verify = read('shop/VerifyMembership.tsx');
    expect(verify).toContain("s.held?.code ?? s.joined?.code ?? (s.backFind ? 'find' : null)");
    expect(verify).toContain('reviewGym={reviewGym ?? linkCode}');
  });
  it('the card: the saving line first, then the review card, then the phases of WhatsApp', () => {
    const card = read('onboarding/components/WaCheckWaiting.tsx');
    expect(card).toMatch(/const inside = busyLine \? \([^]*?\) : mode !== 'whatsapp' \? \([^]*?\) : phase === 'opening' \? \(/);
    expect(card).toContain('<ReviewCodeBox key={start.id} ');
    expect(card).toContain('onPress={onStartAgain} testID="wa-check-review-start-again"');
  });
  it('the box: one send at a time, digits only, and the names that the iPhone test uses', () => {
    const box = read('onboarding/components/ReviewCodeBox.tsx');
    expect(box).toMatch(/if \(working\.current\) return;/);
    expect(box).toMatch(/if \(code\.length !== 6\) return setLine\(REVIEW_WORDS\.wrong\);[^]*await sendReviewCode\(start\.id, code\)/);
    expect(box).toMatch(/setCode\(t\.replace\(\/\\D\/g, ''\)\.slice\(0, 6\)\)/);
    for (const id of ['review-code-input', 'review-code-verify', 'review-code-sent']) expect(box).toContain(`testID="${id}"`);
    expect(box).toContain('<WithPadDone screen="review-code" testID="pad-done-done-bar-review-code">');
  });
});

describe('test builds only: qa-plan?find=review', () => {
  afterEach(() => {
    setQaFind({ find: 'off' });
  });
  it('the made-up review check never asks a server', async () => {
    seen.qaBuild = true;
    setQaFind({ find: 'review' });
    expect(qaFindAnswer()).toBeNull();
    expect(await startCheck(ME)).toMatchObject({ ok: true, start: { id: 'qa-review', review: true } });
    expect(await checkStatus('qa-review')).toEqual({ state: 'waiting' });
    expect(await sendReviewCode('qa-review', '111111')).toEqual({ kind: 'wrong', triesLeft: 4 });
    expect(await sendReviewCode('qa-review', '123456')).toEqual({ kind: 'ok' });
    expect(seen.calls).toEqual([]);
    setQaFind({ find: 'off' });
    await startCheck(ME);
    expect(starts()).toBe(1);
  });
  it('negative: outside a test build the link changes nothing', async () => {
    setQaFind({ find: 'review' });
    const r = await startCheck(ME);
    expect(starts()).toBe(1);
    expect(r).toMatchObject({ ok: true, start: { id: ID } });
    expect(r.ok && r.start.review).toBe(undefined);
  });
});
