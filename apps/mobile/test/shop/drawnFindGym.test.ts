/**
 * R-1298: "Find my gym", drawn for real (test/helpers/draw.ts) and tapped. The page, its waiting card, the kept proof
 * (findGymApi), the check that the phone keeps (findGymCheck) and "Leave gym" are the app's own; the native parts, the
 * phone's storage and the answers of the servers are made up. Scenarios of openspec/changes/join-no-dead-ends
 * (find-my-gym) that this file proves:
 *  - the search fails after her message; another number; the server refused the proof;
 *  - the phone closes the app during WhatsApp;
 *  - the code is too old; a wrong number;
 *  - still works: Connect your gym, verify pop-up, Leave gym.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CheckStatus } from '@/shop/findGym';

type Find = { ok: true; gyms: object[]; nameCheck: boolean } | { ok: false; problem: string };
const srv = vi.hoisted(() => ({
  params: {} as Record<string, string>,
  /** Where the app went: 'replace /shop'. */
  went: [] as string[],
  /** The numbers that WhatsApp was asked for, and the checks that the app looked at. */
  checks: [] as string[],
  looks: [] as string[],
  status: { state: 'waiting' } as unknown,
  numberCheck: 'free' as 'free' | 'taken' | 'no-answer',
  /** The answers of the gym search, and the proof of each search. */
  answers: [] as unknown[],
  searches: [] as string[],
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('@react-native-community/netinfo', async () => (await import('../helpers/draw')).netInfoPart());
vi.mock('react-native-reanimated', async () => (await import('../helpers/draw')).motionPart());
vi.mock('react-native-svg', () => ({ default: 'View', Path: () => null }));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: 'View' }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  const go = (how: string) => (to: string): void => void srv.went.push(`${how} ${to}`);
  const router = { push: go('push'), replace: go('replace'), back: () => void srv.went.push('back'), canGoBack: () => false };
  const navigation = { addListener: () => () => undefined, setOptions: () => undefined };
  return {
    router,
    useRouter: () => router,
    useNavigation: () => navigation,
    useLocalSearchParams: () => srv.params,
    useSegments: () => ['(tabs)', 'shop'],
    useFocusEffect: (run: () => (() => void) | undefined) => useEffect(run, [run]),
  };
});
vi.mock('@/components/ui', async () => ({ ...(await import('../helpers/draw')).kitPart(), GlassCard: 'View' }));
vi.mock('@/components/ui/useAnnounce', () => ({ useAnnounce: () => undefined }));
vi.mock('@/components/ui/useAboveKeyboard', () => ({ useAboveKeyboard: () => ({ partRef: null, look: () => undefined, onFocus: () => undefined, onBlur: () => undefined }) }));
vi.mock('@/components/WholeWordsText', () => ({ WholeWordsText: 'Text' }));
vi.mock('@/components/HelpVideoRow', () => ({ HelpVideoRow: () => null, HelpVideoButton: () => null }));
vi.mock('@/components/BubbleRoom', () => ({ BubbleRoom: () => null }));
vi.mock('@/shop/ShopParts', () => ({ shopInputStyle: () => ({}) }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, thud: () => undefined, tap: () => undefined, select: () => undefined }));
vi.mock('@/db', () => ({ getMeta: async () => null, setMeta: async () => undefined }));
// The summary of the Home page is not part of these cases; a real one would read the database after the test ends.
vi.mock('@/store/dashboardStore', async () => ({ useDashboard: await (await import('../helpers/draw')).storePart({ refresh: async () => undefined }) }));
vi.mock('@/db/repos/userRepo', () => ({ getProfile: async () => ({ name: 'Asha Rao' }) }));
vi.mock('@/cloud/client', () => ({ getSupabase: () => null }));
vi.mock('@/cloud/copySync', () => ({ profileUnder18: async () => false }));
vi.mock('@/cloud/deadAccountLook', () => ({ lookForDeadAccount: async () => false }));
vi.mock('@/onboarding/db/dataActions', () => ({ getMemberPhone: async () => null, countOwnWorkouts: async () => 0, hasMemberProfile: async () => true }));
vi.mock('@/onboarding/numberTakenApi', () => ({ numberCheckNow: async () => srv.numberCheck }));
vi.mock('@/onboarding/provenPhone', () => ({ keepProvenPhone: async () => undefined, deviceProvenDeps: () => ({}) }));
vi.mock('@/shop/termsTickRun', () => ({ sendPendingTick: async () => undefined }));
vi.mock('@/shop/pendingLeave', () => ({ leaveOnServer: async () => true, leavePendingText: () => '', retryPendingLeaves: async () => undefined, syncLeaveNote: () => undefined }));
vi.mock('@/shop/gymReminders', () => ({ forgetGymReminders: async () => undefined, syncGymReminders: async () => undefined }));
vi.mock('@/shop/gymTimingsSync', () => ({ forgetGymHours: async () => undefined }));
vi.mock('@/tracker/services/gymPlansSync', () => ({ retireGymFolders: async () => undefined }));
vi.mock('@/tracker/services/gymBodySync', () => ({ forgetGymDiets: async () => undefined }));
vi.mock('@/shop/gymApi', () => ({
  apiFindGyms: async (proof: string) => {
    srv.searches.push(proof);
    return srv.answers.shift() ?? { ok: true, gyms: [], nameCheck: false };
  },
}));
vi.mock('@/shop/findGymApi', async (orig) => ({
  ...(await orig<typeof import('@/shop/findGymApi')>()),
  startCheck: async (mobile: string) => {
    srv.checks.push(mobile);
    const n = srv.checks.length;
    return { ok: true, start: { id: `0a1b2c3d-0000-4000-8000-00000000000${n}`, code: `12345${n}`, waNumber: '919999999999', waText: `MettleUp code 12345${n}.`, expiresAt: Date.now() + 10 * 60_000 } };
  },
  checkStatus: async (id: string) => {
    srv.looks.push(id);
    return srv.status;
  },
}));
vi.mock('@/store/accountStore', async () => ({ useAccount: await (await import('../helpers/draw')).storePart({ ready: true, configured: true, account: { userId: 'u1' } as unknown }) }));

import FindGymScreen from '@/app/find-gym';
import { JoinGymCard } from '@/components/settings/JoinGymCard';
import { forgetGymFirst } from '@/onboarding/gymFirstApi';
import { WA_CHECK_WORDS } from '@/onboarding/waCheckPhase';
import { FIND_GYM as W } from '@/shop/findGym';
import { keepLooseProof, proofForSearch } from '@/shop/findGymApi';
import { FIND_CHECK_KEY } from '@/shop/findGymCheck';
import { leaveGym } from '@/shop/gymActions';
import { useGymShop } from '@/shop/gymStore';
import { useVerifyPrompt, VERIFY_PROMPT } from '@/shop/verifyPrompt';
import { VerifyPromptHost } from '@/shop/VerifyPromptHost';

import { draw, phone, type Drawn } from '../helpers/draw';

const ME = '9876500111';
const OTHER = '9876500112';
const IRON = { gymId: 'g1', gymName: 'Iron Paradise', joinCode: 'IRONPA', endsOn: null, pass: false };
const FOUND: Find = { ok: true, gyms: [IRON], nameCheck: false };
const failed = (problem: string): Find => ({ ok: false, problem });
const says = (s: CheckStatus): void => void (srv.status = s);
let page: Drawn | null = null;

const later = async (p: Drawn, ms: number): Promise<void> => {
  await vi.advanceTimersByTimeAsync(ms);
  await p.settle();
};
async function open(): Promise<Drawn> {
  const p = draw(createElement(FindGymScreen));
  page = p;
  await later(p, 10);
  return p;
}
/** She types her number and taps the button. */
async function ask(p: Drawn, mobile: string): Promise<void> {
  await p.type('find-gym-phone', mobile);
  await p.tap('find-gym-go');
}
/** WhatsApp is in front, then the app again; the answer of the check is read on the way back. */
async function toWhatsAppAndBack(p: Drawn): Promise<void> {
  phone.front('background');
  await later(p, 5_000);
  phone.front('active');
  await later(p, 100);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  phone.reset();
  Object.assign(srv, { params: {}, went: [], checks: [], looks: [], status: { state: 'waiting' }, numberCheck: 'free', answers: [], searches: [] });
  useGymShop.setState({ link: null });
  useVerifyPrompt.setState({ gymName: null, held: false });
  forgetGymFirst();
});
afterEach(() => {
  page?.unmount();
  page = null;
  forgetGymFirst();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the search fails after her message', () => {
  /** Her WhatsApp arrived with the proof "pass-1", and the search did not work: she is back on the form. */
  const failedOnce = async (): Promise<Drawn> => {
    const p = await open();
    await ask(p, ME);
    says({ state: 'verified', proof: 'pass-1' });
    await toWhatsAppAndBack(p);
    expect(p.has('find-gym-go')).toBe(true);
    expect(srv.checks).toEqual([ME]);
    expect(phone.opened).toHaveLength(1);
    return p;
  };
  it.each([
    ['the gym search was too slow', 'free', 'MettleUp did not answer. Try again in a moment.'],
    ['the number check gave no answer', 'no-answer', 'MettleUp did not answer. Try again in a moment.'],
  ] as const)('%s: her next tap with the same number searches again and opens no WhatsApp', async (_name, numberCheck, words) => {
    srv.numberCheck = numberCheck;
    srv.answers = numberCheck === 'free' ? [failed('SLOW')] : [];
    const p = await failedOnce();
    expect(p.words()).toContain(words);
    // The next tap needs no WhatsApp, so the line about the message is gone.
    expect(p.words()).not.toContain(W.how);
    const before = srv.searches.length;
    srv.numberCheck = 'free';
    srv.answers = [FOUND];
    await p.tap('find-gym-go');
    expect(srv.searches.slice(before)).toEqual(['pass-1']);
    expect(srv.checks).toEqual([ME]);
    expect(phone.opened).toHaveLength(1);
    expect(srv.went).toEqual(['replace /j/IRONPA?from=find']);
  });
  it('never for another number: WhatsApp is needed again', async () => {
    srv.answers = [failed('SLOW')];
    const p = await failedOnce();
    says({ state: 'waiting' });
    await ask(p, OTHER);
    expect(srv.searches).toEqual(['pass-1']);
    expect(srv.checks).toEqual([ME, OTHER]);
    expect(phone.opened).toHaveLength(2);
  });
});

describe('the server refused the proof', () => {
  it.each([
    ['it is old', 'BAD_PROOF', 'This took too long. Tap “Verify with WhatsApp” again.'],
    ['it was used five times', 'TOO_MANY', 'Too many searches. Tap “Verify with WhatsApp” again.'],
  ])('%s: it is dropped, the words name the button "Verify with WhatsApp", and that button opens WhatsApp', async (_name, problem, words) => {
    srv.answers = [failed(problem)];
    const p = await open();
    await ask(p, ME);
    says({ state: 'verified', proof: 'pass-1' });
    await toWhatsAppAndBack(p);
    expect(p.words()).toContain(words);
    expect(p.byId('find-gym-go').accessibilityLabel).toBe('Verify with WhatsApp');
    expect(proofForSearch(ME)).toBeNull();
    says({ state: 'waiting' });
    await p.tap('Verify with WhatsApp');
    expect(srv.searches).toEqual(['pass-1']);
    expect(srv.checks).toEqual([ME, ME]);
    expect(phone.opened).toHaveLength(2);
  });
});

describe('the phone closes the app during WhatsApp', () => {
  /** She tapped, WhatsApp opened, and the phone closed the app: no page is left, only the phone's storage. */
  const closed = async (): Promise<void> => {
    const p = await open();
    await ask(p, ME);
    expect(phone.opened).toHaveLength(1);
    phone.front('background');
    p.unmount();
    page = null;
  };
  it('she opens "Find my gym" again: the waiting card shows, and the same check goes on with her number', async () => {
    await closed();
    const p = await open();
    expect(p.has('find-gym-waiting')).toBe(true);
    expect(p.has('find-gym-phone')).toBe(false);
    expect(p.text()).toContain('MettleUp code 123451');
    expect(srv.checks).toEqual([ME]);
    // Her message arrives: the search runs, and it is her number that the found gym is kept for.
    says({ state: 'verified', proof: 'pass-1' });
    srv.answers = [failed('SLOW')];
    await later(p, 3_100);
    expect(srv.looks[srv.looks.length - 1]).toBe('0a1b2c3d-0000-4000-8000-000000000001');
    expect(srv.searches).toEqual(['pass-1']);
    expect(p.value('find-gym-phone')).toBe(ME);
    expect(proofForSearch(ME)).toBe('pass-1');
  });
  it('"Start again" on that card opens the form with her number in the box', async () => {
    await closed();
    const p = await open();
    await p.tap(W.startAgain);
    expect(p.has('find-gym-waiting')).toBe(false);
    expect(p.value('find-gym-phone')).toBe(ME);
  });
  it('never after the check ended: the form shows, with no number', async () => {
    await closed();
    // The code counts for 10 minutes, and the server's answer can be read for a while after that.
    vi.setSystemTime(Date.now() + 3 * 60 * 60_000);
    const p = await open();
    expect(p.has('find-gym-waiting')).toBe(false);
    expect(p.value('find-gym-phone')).toBe('');
  });
});

describe('an ended code has one way on', () => {
  const answered = async (s: CheckStatus): Promise<Drawn> => {
    const p = await open();
    await ask(p, ME);
    says(s);
    await toWhatsAppAndBack(p);
    return p;
  };
  it.each([
    ['too old', 'expired', 'This took too long. Tap Start again.'],
    ['too many messages', 'too_many', 'Too many messages came from other numbers. Tap Start again.'],
  ] as const)('%s: "Start again" is the one big button; no code and no "Open WhatsApp"', async (_name, state, words) => {
    const p = await answered({ state });
    // The card has the line and the button, and nothing else.
    expect(p.words()).toEqual([W.title, words, W.startAgain]);
    expect(p.has('wa-check-ended-start-again')).toBe(true);
    expect(p.text()).not.toMatch(/123451|Open WhatsApp/);
    expect(phone.storage.has(FIND_CHECK_KEY)).toBe(false);
    await p.tap('wa-check-ended-start-again');
    expect(p.value('find-gym-phone')).toBe(ME);
    says({ state: 'waiting' });
    await p.tap('find-gym-go');
    expect(srv.checks).toEqual([ME, ME]);
  });
  it('F590, another number: the card names it, and the same code still works', async () => {
    const p = await answered({ state: 'wrong_number' });
    expect(p.words()).toContain(WA_CHECK_WORDS.otherTitle);
    expect(p.words()).toContain('The number in the app is 98765 00111. Send the message from the WhatsApp with this number.');
    expect(p.text()).toContain('MettleUp code 123451');
    expect(p.has('wa-check-ended-start-again')).toBe(false);
    expect(p.byId('wa-check-waiting-open').accessibilityLabel).toBe(WA_CHECK_WORDS.openAgain);
    await p.tap('wa-check-waiting-open');
    expect(phone.opened).toHaveLength(2);
    expect(phone.opened[1]).toBe(phone.opened[0]);
    expect(srv.checks).toEqual([ME]);
    says({ state: 'verified', proof: 'pass-1' });
    srv.answers = [FOUND];
    await later(p, 3_100);
    expect(srv.went).toEqual(['replace /j/IRONPA?from=find']);
  });
});

describe('still works: the doors of "Find my gym"', () => {
  /** The page that the door opened, with what its address carries; her gym is found there. */
  const findsHerGym = async (door: string): Promise<void> => {
    expect(srv.went).toEqual([door]);
    const [path, query] = door.replace('push ', '').split('?');
    expect(path).toBe('/find-gym');
    srv.params = Object.fromEntries(new URLSearchParams(query ?? ''));
    srv.went = [];
    srv.answers = [FOUND];
    const p = await open();
    await ask(p, ME);
    says({ state: 'verified', proof: 'pass-1' });
    await toWhatsAppAndBack(p);
    expect(srv.went).toEqual(['replace /j/IRONPA?from=find']);
  };
  it('"Verify with my phone number" on the Gym tab opens it, and her gym is found', async () => {
    const card = draw(createElement(JoinGymCard, { scan: true }));
    await card.tap('join-gym-card-verify');
    card.unmount();
    await findsHerGym('push /find-gym');
  });
  it('the pop-up "Verify your gym membership" opens it, and her gym is found', async () => {
    const host = draw(createElement(VerifyPromptHost));
    useVerifyPrompt.getState().offer('Iron Paradise');
    await later(host, 1_000);
    expect(host.words()).toContain(VERIFY_PROMPT.title);
    await host.tap('verify-prompt-host-go');
    expect(host.words()).toEqual([]);
    host.unmount();
    await findsHerGym('push /find-gym?from=verify&gym=Iron%20Paradise');
  });
  it('Leave gym: the running check, her number and the proof go; the next page starts empty', async () => {
    const p = await open();
    await ask(p, ME);
    expect(phone.storage.has(FIND_CHECK_KEY)).toBe(true);
    phone.front('background');
    p.unmount();
    keepLooseProof('pass-1', ME);
    expect(proofForSearch(ME)).toBe('pass-1');
    useGymShop.setState({ link: { gymId: 'g1', gymName: 'Iron Paradise', joinCode: 'IRONPA', memberId: 'm1', memberKey: 'k1' } as never });
    await leaveGym();
    const next = await open();
    await next.until(() => !phone.storage.has(FIND_CHECK_KEY));
    next.unmount();
    const again = await open();
    expect(again.has('find-gym-waiting')).toBe(false);
    expect(again.value('find-gym-phone')).toBe('');
    expect(proofForSearch(ME)).toBeNull();
  });
});
