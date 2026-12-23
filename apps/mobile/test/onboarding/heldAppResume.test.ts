/**
 * join-one-journey A4 (start S16): the phone closes the set-up app while WhatsApp is open. Before: the join was lost and
 * the message she sent was wasted. Now the next start opens "Join {gym}" with the waiting card, or, when the code of the
 * message is over, the Gym tab keeps the gym. Scenarios of "A join survives a closed app". The join is started for real
 * (startJoinVerify) on a fake phone storage; the server's answers are made up.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const on = vi.hoisted(() => ({ account: null as { userId: string } | null, remembered: [] as unknown[] }));

vi.mock('@/shop/gymApi', () => ({ apiClaimPhone: async () => null, apiFindGyms: async () => null, apiMembership: async () => null }));
vi.mock('@/shop/findGymApi', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  startCheck: async () => ({ ok: true, start: { id: 'chk-1', code: '123456', waNumber: '919999999999', waText: 'MettleUp code 123456.', expiresAt: Date.now() + 10 * 60_000 } }),
  checkStatus: async () => ({ state: 'waiting' }),
  noteQaFound: () => undefined,
  qaFindAnswer: () => null,
  setQaFind: () => undefined,
}));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@/onboarding/phoneSignInApi', () => ({
  finishStraightIn: async () => 'in',
  useStraightIn: { getState: () => ({ gymName: null, needsSteps: null }), setState: () => undefined },
}));
vi.mock('@/cloud/accountMeta', async (orig) => ({ ...(await orig<Record<string, unknown>>()), getStoredAccount: async () => on.account }));
vi.mock('@/onboarding/pendingGym', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  readPendingGym: async () => null,
  savePendingGym: async (g: unknown) => void on.remembered.push(g),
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

import { mem, resetFakes } from './eraseFakes';
import { CHECK_GRACE_MS } from '@/onboarding/gymFirst';
import {
  appHeldWaiting,
  forgetGymFirst,
  GYM_CHECK_KEY,
  GYM_HELD_KEY,
  restartVerify,
  resumeHeldApp,
  setVerifyNumber,
  startJoinVerify,
  useGymFirst,
} from '@/onboarding/gymFirstApi';
import { FIND_GYM_ASK_KEY } from '@/onboarding/findGymAsk';
import { joinPathAtStart, type JoinAtStart } from '@/onboarding/joinAtStart';
import { heldJoinPath, heldRoute, parseHeldJoin } from '@/onboarding/joinQuiet';
import { useGymShop } from '@/shop/gymStore';
import { peekPendingInvite, setPendingInvite } from '@/shop/pendingInvite';

const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');
const JOIN = { code: 'B4DFD5', gymName: 'QA Test Gym', first: 'Asha', last: 'Rao', choice: { trainers: true, machines: false, messages: true } };
const START: JoinAtStart = { iphone: false, fromWelcome: false, onLink: false, landed: false, verified: false, onJoinPage: false };

/** The phone closed the app: memory is gone, the phone's storage stays. */
function appClosed(): void {
  restartVerifyPollOnly();
  useGymFirst.setState(useGymFirst.getInitialState(), true);
}
/** Stops the poll of the run that ended, without touching what is saved. */
function restartVerifyPollOnly(): void {
  const kept = new Map(mem);
  restartVerify();
  mem.clear();
  for (const [k, v] of kept) mem.set(k, v);
}
async function joinInTheApp(more: { then?: string; from?: string } = {}): Promise<void> {
  setVerifyNumber('98765 43210');
  await startJoinVerify({ ...JOIN, ...more }, 'app');
  expect(useGymFirst.getState().step).toBe('waiting');
}
/** The saved check, with its code over for longer than the grace time. */
function codeIsOver(): void {
  const c = JSON.parse(mem.get(GYM_CHECK_KEY) ?? '{}') as { start: { expiresAt: number } };
  mem.set(GYM_CHECK_KEY, JSON.stringify({ ...c, start: { ...c.start, expiresAt: Date.now() - CHECK_GRACE_MS - 1 } }));
}

beforeEach(() => {
  resetFakes();
  forgetGymFirst();
  setPendingInvite(null);
  useGymShop.setState({ link: null });
  on.account = { userId: 'u1' };
  on.remembered.length = 0;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  restartVerify();
});

describe('A join survives a closed app (S16)', () => {
  it('closed in WhatsApp, app already set up: the next start opens the join page, and the waiting card comes back', async () => {
    await joinInTheApp();
    appClosed();
    expect(await appHeldWaiting(null)).toEqual({ kind: 'open', code: 'B4DFD5', path: '/j/B4DFD5' });
    expect(await joinPathAtStart(START)).toBe('/j/B4DFD5');
    // The page itself: the join and its running check are back; the poll finds the message that she already sent.
    expect((await resumeHeldApp('b4dfd5'))?.first).toBe('Asha');
    const s = useGymFirst.getState();
    expect(s).toMatchObject({ host: 'app', step: 'waiting', triedNumber: '9876543210', joined: { code: 'B4DFD5', gymName: 'QA Test Gym' } });
    expect(s.held).toMatchObject({ code: 'B4DFD5', last: 'Rao', joined: false, choice: JOIN.choice });
    expect(s.start?.id).toBe('chk-1');
  });
  it('then and from are kept: a check-in poster ends at the check-in, the Gym tab on the Gym tab', async () => {
    await joinInTheApp({ then: 'checkin', from: 'door' });
    appClosed();
    expect(await joinPathAtStart(START)).toBe('/j/B4DFD5?then=checkin&from=door');
    expect(heldJoinPath({ code: 'B4DFD5', from: 'door' })).toBe('/j/B4DFD5?from=door');
    expect(heldRoute('checkin', undefined)).toEqual({ then: 'checkin' });
    // Must not: anything that is not a plain word reaches the link.
    expect(heldRoute('checkin&x=1', '../shop')).toEqual({});
    const old = { v: 1, ...JOIN, joined: false, at: 1_000 };
    expect(parseHeldJoin(JSON.stringify(old), 2_000)).toEqual(old);
  });
  it('closed, and the message was never sent: no screen opens; the Gym tab gets the gym with the typed name', async () => {
    await joinInTheApp();
    appClosed();
    codeIsOver();
    // Also on an iPhone straight after a sign-in: the gym is known, so "Find your gym" does not ask.
    expect(await joinPathAtStart({ ...START, iphone: true, fromWelcome: true })).toBeNull();
    expect(on.remembered).toEqual([{ joinCode: 'B4DFD5', gymName: 'QA Test Gym', first: 'Asha', last: 'Rao' }]);
    expect(mem.has(GYM_HELD_KEY)).toBe(false);
    expect(mem.has(FIND_GYM_ASK_KEY)).toBe(false);
    expect(peekPendingInvite()).toBeNull();
  });
  it('no account: the card cannot show, so the code waits like a tapped link', async () => {
    on.account = null;
    await joinInTheApp();
    appClosed();
    codeIsOver();
    expect(await joinPathAtStart(START)).toBeNull();
    expect(on.remembered).toEqual([]);
    expect(peekPendingInvite()).toBe('B4DFD5');
    expect(mem.has(GYM_HELD_KEY)).toBe(false);
  });
  it('a switch was held: she stays in the old gym, nothing changed, and nothing comes back', async () => {
    await joinInTheApp();
    appClosed();
    const old = { memberKey: 'mk-1', joinCode: 'AAAAAA', gymName: 'Old Gym' };
    useGymShop.setState({ link: old as never });
    expect(await joinPathAtStart(START)).toBeNull();
    expect(mem.has(GYM_HELD_KEY)).toBe(false);
    expect(useGymShop.getState().link).toEqual(old);
    expect(on.remembered).toEqual([]);
  });
  it('joined already: the record is left to the screens that read it, no page opens', async () => {
    const rec = JSON.stringify({ v: 1, ...JOIN, joined: true, at: Date.now() });
    mem.set(GYM_HELD_KEY, rec);
    useGymShop.setState({ link: { memberKey: 'mk-1', joinCode: 'B4DFD5', gymName: 'QA Test Gym' } as never });
    expect(await appHeldWaiting('B4DFD5')).toBeNull();
    expect(mem.get(GYM_HELD_KEY)).toBe(rec);
    expect(await resumeHeldApp('B4DFD5')).toBeNull();
  });
  it('another gym: its join page never takes this join', async () => {
    await joinInTheApp();
    appClosed();
    expect(await resumeHeldApp('C0FFEE')).toBeNull();
    expect(useGymFirst.getState().held).toBeNull();
    expect(mem.has(GYM_HELD_KEY)).toBe(true);
  });
  it('a join page is open already (a link opened the app): nothing opens over it, the record stays for that page', async () => {
    await joinInTheApp();
    appClosed();
    expect(await joinPathAtStart({ ...START, onJoinPage: true })).toBeNull();
    expect(mem.has(GYM_HELD_KEY)).toBe(true);
  });
  it('the page closed before the phone answered, or the join is on the screen: nothing changes', async () => {
    await joinInTheApp();
    expect(await appHeldWaiting(null)).toBeNull();
    appClosed();
    expect(await resumeHeldApp('B4DFD5', () => false)).toBeNull();
    expect(useGymFirst.getState().held).toBeNull();
  });
});

describe('the join page', () => {
  it('brings the join back once, for a first join only, and keeps where the join goes on to', () => {
    const i = src('shop/InviteScreen.tsx');
    expect(i).toContain("if (standing !== 'fresh' || !code || quietVerified || resumed.current) return;");
    expect(i).toContain('void resumeHeldApp(code, () => live);');
    expect(i).toMatch(/host="app"\s*route=\{heldRoute\(/);
    expect(src('onboarding/components/JoinQuiet.tsx')).toContain('choice, ...route }, host);');
  });
});
