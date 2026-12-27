/**
 * R-1291: "Welcome back" of the restore gate (RestoreSignIn), drawn for real (test/helpers/draw.ts). Its first question
 * about the account got no answer. The internet comes back, or the app comes to the front: the page asks again, until
 * there is a clear answer. The gate's own rules are in restoreGateSettle.test.ts.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const srv = vi.hoisted(() => ({
  asked: [] as string[],
  answer: { ok: false, failure: 'offline' } as unknown,
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('@react-native-community/netinfo', async () => (await import('../helpers/draw')).netInfoPart());
vi.mock('expo-linking', () => ({ getInitialURL: async () => null }));
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/components/ui/InlineError', () => ({ InlineError: () => null }));
vi.mock('@/components/ui/Screen', () => ({ useScreenBottomInset: () => 0 }));
vi.mock('@/components/settings/PhoneBackup', () => ({ PhoneBackup: () => null }));
vi.mock('@/lib/haptics', () => ({ warn: () => undefined }));
vi.mock('@/shop/JoinAgreement', () => ({ JoinAgreement: () => null }));
vi.mock('@/shop/pendingInvite', () => ({ inviteCodeFromUrl: () => null }));
vi.mock('@/shop/useTermsAgreement', () => ({ useTermsAgreement: () => ({ ask: false, ticked: true, tick: () => undefined, check: async () => null }) }));
vi.mock('@/shop/gymStore', async () => ({ useGymShop: await (await import('../helpers/draw')).storePart({ link: null }) }));
vi.mock('@/store/accountStore', async () => ({ useAccount: await (await import('../helpers/draw')).storePart({ busy: false, account: null }) }));
vi.mock('@/cloud/copyApi', () => ({
  apiAccountState: async (id: string) => {
    srv.asked.push(id);
    return srv.answer;
  },
}));
// The sign-in page itself is drawn in drawnSignIn.test.ts; here only that it stays on the screen.
vi.mock('@/onboarding/components/SignFirst', () => ({ SignFirst: () => createElement('View', { testID: 'sign-first' } as object) }));
vi.mock('@/onboarding/components/WelcomeParts', () => ({ BackRow: () => null, OutlinePill: () => null, SubHeading: () => null }));

import { RestoreSignIn } from '@/onboarding/components/RestoreSignIn';
import { useRestoreGate } from '@/onboarding/restoreGateRun';

import { draw, phone, type Drawn } from '../helpers/draw';

const ACCOUNT = { userId: 'u1', email: 'a@b.c', name: 'Asha', since: 1, phoneEnd: null };
const g = () => useRestoreGate.getState();
let page: Drawn | null = null;

/** The page after a start with no answer (askRestoreGate leaves the gate like this). */
const open = async (online: boolean): Promise<Drawn> => {
  phone.online = online;
  useRestoreGate.setState({ view: 'signFirst', account: ACCOUNT as never, asked: true, phoneWay: false, settling: false, askAgain: true });
  const p = draw(createElement(RestoreSignIn));
  page = p;
  await p.settle();
  expect(p.has('sign-first')).toBe(true);
  expect(srv.asked).toEqual([]);
  return p;
};

beforeEach(() => {
  phone.reset();
  Object.assign(srv, { asked: [], answer: { ok: false, failure: 'offline' } });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  page?.unmount();
  page = null;
  vi.restoreAllMocks();
});

describe('"Welcome back" got no answer about the account', () => {
  it('the internet comes back: it asks again; no answer again: the app comes to the front and it asks once more', async () => {
    const p = await open(false);
    phone.setOnline(true);
    await p.until(() => srv.asked.length === 1 && g().askAgain);
    srv.answer = { ok: true, data: { state: 'here' } };
    phone.front('background');
    phone.front('active');
    await p.until(() => srv.asked.length === 2);
    await p.settle();
    expect([g().view, g().askAgain, p.has('sign-first')]).toEqual(['signFirst', false, true]);
  });
  it('never after a clear answer, and never because the app goes away', async () => {
    const p = await open(true);
    phone.front('background');
    await p.settle();
    expect(srv.asked).toEqual([]);
    srv.answer = { ok: true, data: { state: 'here' } };
    phone.front('active');
    await p.until(() => srv.asked.length === 1);
    await p.settle();
    phone.setOnline(false);
    await p.settle();
    phone.setOnline(true);
    phone.front('active');
    await p.settle();
    expect(srv.asked).toEqual(['u1']);
  });
});
