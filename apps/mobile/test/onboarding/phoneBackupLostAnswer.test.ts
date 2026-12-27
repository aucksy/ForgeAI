/**
 * openspec/changes/join-lost-answer-says-so (R-1341), "phone backup in Settings": the first good answer of her WhatsApp
 * gets lost and the second one comes. The page is drawn for real and tapped; WhatsApp, the server and the account are
 * made up.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const srv = vi.hoisted(() => ({
  checks: [] as string[],
  status: { state: 'waiting' } as unknown,
  signIns: [] as unknown[],
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('@react-native-community/netinfo', async () => (await import('../helpers/draw')).netInfoPart());
vi.mock('react-native-reanimated', async () => (await import('../helpers/draw')).motionPart());
vi.mock('react-native-svg', () => ({ default: 'View', Path: () => null }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/components/ui/PressScale', () => ({ PressScale: 'Pressable' }));
vi.mock('@/components/ui/useAnnounce', () => ({ useAnnounce: () => undefined }));
vi.mock('@/components/WholeWordsText', () => ({ WholeWordsText: 'Text' }));
vi.mock('@/components/NumberPadDone', () => ({ WithPadDone: (p: { children: (id: string | undefined) => unknown }) => p.children(undefined) }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, warn: () => undefined, thud: () => undefined, tap: () => undefined, select: () => undefined }));
vi.mock('@/db/repos/userRepo', () => ({ getProfile: async () => ({ name: 'Asha Rao' }) }));
vi.mock('@/shop/findGymApi', () => ({
  startCheck: async (mobile: string) => {
    srv.checks.push(mobile);
    return { ok: true, start: { id: 'chk-1', code: '123451', waNumber: '919999999999', waText: 'MettleUp code 123451.', expiresAt: Date.now() + 10 * 60_000 } };
  },
  checkStatus: async () => srv.status,
  askWhoIsSignedIn: () => undefined,
}));
// The waiting card can also read the join's own check; Settings does not use that part.
vi.mock('@/onboarding/gymFirstApi', async () => ({ useGymFirst: await (await import('../helpers/draw')).storePart({ step: 'form', start: null, error: null, openedAt: null }) }));
vi.mock('@/store/accountStore', async () => ({
  useAccount: await (await import('../helpers/draw')).storePart({
    busy: false,
    signIn: async (o: unknown) => {
      srv.signIns.push(o);
      return { kind: 'signed-in' };
    },
  }),
}));

import { PhoneBackup } from '@/components/settings/PhoneBackup';

import { draw, phone, type Drawn } from '../helpers/draw';

const ME = '9876500123';
let page: Drawn | null = null;
const later = async (p: Drawn, ms: number): Promise<void> => {
  await vi.advanceTimersByTimeAsync(ms);
  await p.settle();
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  phone.reset();
  Object.assign(srv, { checks: [], status: { state: 'waiting' }, signIns: [] });
});
afterEach(() => {
  page?.unmount();
  page = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('phone backup in Settings', () => {
  it('a lost good answer: the next one signs her in, with one WhatsApp', async () => {
    const p = draw(createElement(PhoneBackup));
    page = p;
    await later(p, 10);
    await p.type('phone-backup-number', ME);
    await p.tap('phone-backup-go');
    expect(phone.opened).toHaveLength(1);
    phone.front('background');
    await later(p, 5_000);
    srv.status = null;
    phone.front('active');
    await later(p, 100);
    expect(srv.signIns).toEqual([]);
    srv.status = { state: 'verified', proof: 'pass-1' };
    await later(p, 3_100);
    await p.until(() => srv.signIns.length > 0);
    expect(srv.signIns).toEqual([{ phone: { proof: 'pass-1', firstName: 'Asha', mobile10: ME } }]);
    expect(srv.checks).toEqual([ME]);
    expect(phone.opened).toHaveLength(1);
  });
});
