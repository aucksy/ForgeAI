/**
 * R-1298: the pages around the join, drawn for real (test/helpers/draw.ts) and tapped: the phone number page, "Find my
 * gym" after a closed app, the QR scanner, the gym icon offer, the gym's messages and "Verify your gym membership".
 * The pages and their rules are the app's own; the native parts, the phone's storage and the answers of the servers are
 * made up. Scenarios of openspec/changes/join-no-dead-ends (join-start) that this file proves:
 *  - a search fails after her WhatsApp (the phone number page);
 *  - the phone closed the app during "Find your gym" (Android and iPhone);
 *  - camera refused, no gym; camera refused, in a gym;
 *  - the workout summary;
 *  - still works: gym messages; join verify page, number sign-in, wrong number; check-in scanner, notification question;
 *  - "Try again" with no internet (the welcome page).
 * And of openspec/changes/found-member-gets-linked (gym-link-kept): a tap needs no second message.
 * And of openspec/changes/join-lost-answer-says-so (R-1341): a lost list answer, and a lost good answer.
 * And of openspec/changes/desk-types-the-code (R-1403): the waiting page while WhatsApp is down.
 */
import { createElement, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CheckStatus, DownWords } from '@/shop/findGym';
import { dropTrack } from '@/onboarding/waCheckTrack';
import type { SignInOutcome } from '@/store/accountStore';

type Camera = { granted: boolean; canAskAgain: boolean; status: string };
const srv = vi.hoisted(() => ({
  meta: new Map<string, string>(),
  params: {} as Record<string, string>,
  /** The page that is in front, as the router says it. */
  segments: ['(tabs)', 'workout'] as string[],
  /** Where the app went: 'replace /shop'. */
  went: [] as string[],
  /** The numbers that WhatsApp was asked for. */
  checks: [] as string[],
  /** R-1403: the page that each try started on, and what the server says more with the code. */
  from: [] as string[],
  said: {} as object,
  status: { state: 'waiting' } as unknown,
  /** The answers of the two gym searches, and the proof of each search. */
  answers: [] as unknown[],
  searches: [] as string[],
  camera: { granted: false, canAskAgain: true, status: 'undetermined' } as Camera,
  /** What the phone says after its own camera question. */
  cameraAnswer: { granted: false, canAskAgain: true, status: 'denied' } as Camera,
  cameraAsks: 0,
  /** When the newest workout ended. */
  lastFinished: null as number | null,
  messages: { ok: true, data: [] } as unknown,
  messageAsks: 0,
  notificationAsks: 0,
  /** This build can sign in with Google; and each sign-in that runs: a test answers it. */
  accountBuild: false,
  signIns: [] as ((o: SignInOutcome) => void)[],
  /** The proofs that went to the gym, and its answers (a promise: the answer is still on its way). */
  claims: [] as string[],
  claimAnswers: [] as unknown[],
  /** The answers of the gym's list, how often it was asked, and the desk requests. */
  listAnswers: [] as unknown[],
  lists: [] as string[],
  deskAsks: 0,
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('@react-native-community/netinfo', async () => (await import('../helpers/draw')).netInfoPart());
vi.mock('react-native-reanimated', async () => (await import('../helpers/draw')).motionPart());
vi.mock('react-native-svg', () => ({ default: 'View', Path: () => null }));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: 'View' }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('expo-camera', async () => {
  const { createElement: make, useState } = await import('react');
  return {
    CameraView: (p: { onBarcodeScanned: (r: { data: string }) => void }) => make('View', { testID: 'live-camera', onScan: p.onBarcodeScanned } as object),
    useCameraPermissions: () => {
      const [now, setNow] = useState(srv.camera);
      const ask = async (): Promise<Camera> => {
        srv.cameraAsks += 1;
        setNow(srv.cameraAnswer);
        return srv.cameraAnswer;
      };
      return [now, ask, async () => now];
    },
  };
});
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
    useSegments: () => srv.segments,
    useIsFocused: () => true,
    useFocusEffect: (run: () => (() => void) | undefined) => useEffect(run, [run]),
  };
});
vi.mock('@/components/ui', async () => {
  const { createElement: make } = await import('react');
  return { ...(await import('../helpers/draw')).kitPart(), GlassCard: 'View', EmptyState: (p: { title: string }) => make('Text', null, p.title) };
});
vi.mock('@/components/ui/PressScale', () => ({ PressScale: 'Pressable' }));
vi.mock('@/components/ui/useAnnounce', () => ({ useAnnounce: () => undefined }));
vi.mock('@/components/ui/useAboveKeyboard', () => ({ useAboveKeyboard: () => ({ partRef: null, look: () => undefined, onFocus: () => undefined, onBlur: () => undefined }) }));
vi.mock('@/components/WholeWordsText', () => ({ WholeWordsText: 'Text' }));
vi.mock('@/components/HelpVideoRow', () => ({ HelpVideoRow: () => null }));
vi.mock('@/components/BubbleRoom', () => ({ BubbleRoom: () => null }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, thud: () => undefined, tap: () => undefined, select: () => undefined }));
vi.mock('@/lib/helpVideosStore', () => ({ askHelpVideos: async () => undefined }));
// The later tries by themselves have their own tests (test/shop/gymLinkOwed.test.ts).
vi.mock('@/lib/outboxSenders', () => ({ startOutbox: () => undefined }));
vi.mock('@/components/ui/Screen', () => ({ useScreenBottomInset: () => 0 }));
vi.mock('@/components/TapSelectInput', () => ({ TapSelectInput: 'TextInput' }));
vi.mock('@/components/brand/MettleUpLogo', () => ({ MettleUpLogo: () => null }));
vi.mock('@/components/settings/BackupFilePanels', () => ({ RestoreBackupPanel: () => null, refreshAfterRestore: async () => undefined }));
vi.mock('@/tracker/components/SwitcherCard', () => ({ choosePendingImport: () => undefined }));
vi.mock('@/theme/appearance', () => ({ useAppearance: (pick: (s: { scheme: string }) => unknown) => pick({ scheme: 'dark' }) }));
vi.mock('@/cloud/config', async (orig) => ({ ...(await orig<typeof import('@/cloud/config')>()), isAccountBuild: () => srv.accountBuild }));
vi.mock('@/cloud/drive', () => ({ isDriveConfigured: () => true, peekNewestDriveBackup: async () => null, signOutDrive: async () => undefined }));
vi.mock('@/store/backupStore', async () => ({ useBackup: await (await import('../helpers/draw')).storePart({ busy: false }) }));
vi.mock('@/lib/reportCaught', () => ({ reportCaught: () => undefined }));
vi.mock('@/lib/tell', () => ({ tell: async () => undefined }));
vi.mock('@/db', () => ({
  getMeta: async (k: string) => srv.meta.get(k) ?? null,
  setMeta: async (k: string, v: string) => void srv.meta.set(k, v),
  initDb: async () => ({ getFirstAsync: async () => ({ t: srv.lastFinished }) }),
}));
vi.mock('@/db/repos/userRepo', () => ({ getProfile: async () => ({ name: 'Asha Rao' }) }));
vi.mock('@/cloud/client', () => ({ getSupabase: () => null }));
vi.mock('@/cloud/copySync', () => ({ profileUnder18: async () => false }));
vi.mock('@/cloud/deadAccountLook', () => ({ lookForDeadAccount: async () => false }));
vi.mock('@/cloud/restoreAsk', async () => ({ useRestoreAsk: await (await import('../helpers/draw')).storePart({ open: false }) }));
vi.mock('@/onboarding/db/dataActions', () => ({ getMemberPhone: async () => null, countOwnWorkouts: async () => 0, holdsOwnData: async () => false, hasMemberProfile: async () => true }));
vi.mock('@/onboarding/numberTakenApi', () => ({ numberCheckNow: async () => 'free' }));
vi.mock('@/onboarding/provenPhone', () => ({ keepProvenPhone: async () => undefined, deviceProvenDeps: () => ({}) }));
vi.mock('@/onboarding/components/EraseForAnother', () => ({ EraseForAnother: () => null }));
vi.mock('@/onboarding/store/onboardingStore', async () => ({ useOnboarding: await (await import('../helpers/draw')).storePart({ status: 'welcome' }) }));
vi.mock('@/store/settingsStore', async () => ({ useSettings: await (await import('../helpers/draw')).storePart({}) }));
vi.mock('@/shop/termsTickRun', () => ({ sendPendingTick: async () => undefined }));
vi.mock('@/shop/pendingLeave', () => ({ leaveOnServer: async () => true, leavePendingText: () => '', retryPendingLeaves: async () => undefined, syncLeaveNote: () => undefined }));
vi.mock('@/shop/gymReminders', () => ({ forgetGymReminders: async () => undefined, syncGymReminders: async () => undefined }));
vi.mock('@/shop/gymTimingsSync', () => ({ forgetGymHours: async () => undefined }));
vi.mock('@/shop/noticeAlertsRun', () => ({ afterInboxRefresh: async () => undefined }));
vi.mock('@/shop/pushToken', () => ({ syncPushToken: async () => undefined }));
vi.mock('@/tracker/services/workoutAlerts', () => ({
  ensureGymNoticePermission: async () => {
    srv.notificationAsks += 1;
    return true;
  },
}));
vi.mock('@/tracker/services/gymPlansSync', () => ({ retireGymFolders: async () => undefined }));
vi.mock('@/tracker/services/gymBodySync', () => ({ forgetGymDiets: async () => undefined }));
vi.mock('@/tracker/phone/native', () => ({ phoneNative: () => ({ gymShortcutSupported: () => true }) }));
vi.mock('@/shop/gymApi', () => {
  const search = async (proof: string): Promise<unknown> => {
    srv.searches.push(proof);
    return srv.answers.shift() ?? { ok: false, problem: 'OTHER' };
  };
  return {
    apiFindGyms: search,
    apiPhoneSignIn: search,
    apiMessages: async () => {
      srv.messageAsks += 1;
      return srv.messages;
    },
    apiSawMessages: async () => ({ ok: true, data: null }),
    apiMembership: async () => ({ ok: true, data: { ok: false, problem: 'NO_PHONE' } }),
    apiClaimPhone: async (_key: string, proof: string) => {
      srv.claims.push(proof);
      return srv.claimAnswers.shift() ?? { ok: false, problem: 'OFFLINE' };
    },
    apiNotOnList: async (_key: string, proof: string) => {
      srv.lists.push(proof);
      return srv.listAnswers.shift() ?? { ok: false, problem: 'NO_ANSWER' };
    },
    apiAskDesk: async () => {
      srv.deskAsks += 1;
      return { ok: true, linked: false };
    },
  };
});
vi.mock('@/shop/findGymApi', async (orig) => ({
  ...(await orig<typeof import('@/shop/findGymApi')>()),
  startCheck: async (mobile: string, from?: string) => {
    srv.checks.push(mobile);
    srv.from.push(from ?? '');
    const n = srv.checks.length;
    return { ok: true, start: { id: `0a1b2c3d-0000-4000-8000-00000000000${n}`, code: `12345${n}`, waNumber: '919999999999', waText: `MettleUp code 12345${n}.`, expiresAt: Date.now() + 10 * 60_000, ...srv.said } };
  },
  checkStatus: async () => srv.status,
}));
vi.mock('@/store/accountStore', async () => ({
  useAccount: await (await import('../helpers/draw')).storePart({
    ready: true,
    failed: false,
    configured: false,
    busy: false,
    account: { userId: 'u1' } as unknown,
    welcomeProfile: null,
    init: async () => undefined,
    signIn: (o: { onPicked?: () => void }) => {
      o.onPicked?.();
      return new Promise<SignInOutcome>((answer) => void srv.signIns.push(answer));
    },
  }),
}));

import FindGymScreen from '@/app/find-gym';
import VerifyGymScreen from '@/app/verify-gym';
import { ACCOUNT_KEY } from '@/cloud/accountMeta';
import { JoinGymCard } from '@/components/settings/JoinGymCard';
import { PhoneBackup } from '@/components/settings/PhoneBackup';
import { WelcomePhone } from '@/onboarding/components/WelcomePhone';
import { WelcomeScreen } from '@/onboarding/components/WelcomeScreen';
import { GYM_FIRST_WORDS } from '@/onboarding/gymFirst';
import { forgetGymFirst } from '@/onboarding/gymFirstApi';
import { joinPathAtStart, type JoinAtStart } from '@/onboarding/joinAtStart';
import { SIGN_FIRST_WORDS } from '@/onboarding/signFirst';
import { WA_CHECK_WORDS as W } from '@/onboarding/waCheckPhase';
import { forgetFound } from '@/shop/findGymApi';
import { COME_BACK_WORDS } from '@/shop/comeBack';
import { FRONT_DESK_WORDS } from '@/shop/frontDesk';
import { GYM_ICON_WORDS } from '@/shop/gymIconWords';
import { GymIconOfferHost } from '@/shop/GymIconOffer';
import { linkSeenKey } from '@/shop/gymIconOfferRule';
import { SHORTCUT_OFFERED_KEY } from '@/shop/gymShortcut';
import { useGymShop } from '@/shop/gymStore';
import { InboxScreen } from '@/shop/InboxScreen';
import { useGymInbox } from '@/shop/inboxStore';
import { AGREED_KEY, agreementRecord } from '@/shop/joinTerms';
import { SCAN_WORDS, takeCodeBoxAsk } from '@/shop/scanPoster';
import { ScanPosterScreen } from '@/shop/ScanPosterScreen';
import { setTrayForTest } from '@/shop/trayClear';
import { useWorkoutDone } from '@/shop/workoutDone';
import { useAccount } from '@/store/accountStore';

import { draw, phone, type Drawn } from '../helpers/draw';

const ME = '9876500121';
const OTHER = '9876500122';
const LINK = {
  gymId: 'g1',
  gymName: 'Iron Paradise',
  joinCode: 'IRONPA',
  memberId: 'm1',
  memberKey: 'k1',
  name: 'Asha Rao',
  brand: { accent: null, bg: null, logoUrl: 'https://example.com/logo.png', heading: null },
};
const inGym = (): void => void useGymShop.setState({ link: LINK as never });
const says = (s: CheckStatus): void => void (srv.status = s);
let page: Drawn | null = null;

const later = async (p: Drawn, ms: number): Promise<void> => {
  await vi.advanceTimersByTimeAsync(ms);
  await p.settle();
};
async function open(element: ReactElement): Promise<Drawn> {
  const p = draw(element);
  page = p;
  await later(p, 10);
  return p;
}
const close = (): void => {
  page?.unmount();
  page = null;
};
/** WhatsApp is in front, then the app again; the answer of the check is read on the way back. */
async function toWhatsAppAndBack(p: Drawn): Promise<void> {
  phone.front('background');
  await later(p, 5_000);
  phone.front('active');
  await later(p, 100);
}
const openPhonePage = (): Promise<Drawn> =>
  open(createElement(WelcomePhone, { initialName: 'Asha Rao', onPicked: (): void => undefined, onSetUp: (): void => undefined, onSkip: (): void => undefined }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  phone.reset();
  // The made-up server gives each case the same check ids; a real one never does.
  for (let n = 1; n < 10; n += 1) dropTrack(`0a1b2c3d-0000-4000-8000-00000000000${n}`);
  srv.meta.clear();
  Object.assign(srv, {
    params: {},
    segments: ['(tabs)', 'workout'],
    went: [],
    checks: [],
    from: [],
    said: {},
    status: { state: 'waiting' },
    answers: [],
    searches: [],
    camera: { granted: false, canAskAgain: true, status: 'undetermined' },
    cameraAnswer: { granted: false, canAskAgain: true, status: 'denied' },
    cameraAsks: 0,
    lastFinished: null,
    messages: { ok: true, data: [] },
    messageAsks: 0,
    notificationAsks: 0,
    accountBuild: false,
    signIns: [],
    claims: [],
    claimAnswers: [],
    listAnswers: [],
    lists: [],
    deskAsks: 0,
  });
  useAccount.setState({ configured: false, account: { userId: 'u1' } as never });
  srv.meta.set(AGREED_KEY, agreementRecord(Date.now()));
  useGymShop.setState({ link: null });
  useGymInbox.getState().clear();
  setTrayForTest(null);
  takeCodeBoxAsk();
  forgetGymFirst();
  forgetFound();
});
afterEach(() => {
  close();
  forgetGymFirst();
  forgetFound();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the phone number page: a search fails after her WhatsApp', () => {
  const FOUND = { ok: true, matches: [{ gymId: 'g1', gymName: 'Iron Paradise', joinCode: 'IRONPA', role: 'trainer', endsOn: null, pass: false, brand: null }] };
  /** Her WhatsApp arrived with the proof "pass-1", and the search did not work: she is back on the form. */
  const failedOnce = async (problem: string): Promise<Drawn> => {
    srv.answers = [{ ok: false, problem }];
    const p = await openPhonePage();
    await p.type('welcome-phone-number', ME);
    await p.tap('welcome-phone-go');
    says({ state: 'verified', proof: 'pass-1' });
    await toWhatsAppAndBack(p);
    expect(p.has('welcome-phone-go')).toBe(true);
    expect(srv.searches).toEqual(['pass-1']);
    expect(srv.checks).toEqual([ME]);
    expect(phone.opened).toHaveLength(1);
    return p;
  };
  it.each([
    ['the server was too slow', 'SLOW', 'MettleUp did not answer. Try again in a moment.'],
    ['there was no internet', 'OFFLINE', 'Your phone is not connected to the internet. Connect, then try again.'],
  ])('%s: her next tap with the same number searches again and opens no second WhatsApp', async (_name, problem, words) => {
    const p = await failedOnce(problem);
    expect(p.words()).toContain(words);
    srv.answers = [FOUND];
    await p.tap('welcome-phone-go');
    expect(srv.searches).toEqual(['pass-1', 'pass-1']);
    expect(srv.checks).toEqual([ME]);
    expect(phone.opened).toHaveLength(1);
    expect(p.text()).toContain('We found you: trainer at Iron Paradise.');
  });
  it('never for another number: WhatsApp is needed again', async () => {
    const p = await failedOnce('SLOW');
    says({ state: 'waiting' });
    await p.type('welcome-phone-number', OTHER);
    await p.tap('welcome-phone-go');
    expect(srv.searches).toEqual(['pass-1']);
    expect(srv.checks).toEqual([ME, OTHER]);
    expect(phone.opened).toHaveLength(2);
  });
  it('never after 15 minutes: WhatsApp is needed again', async () => {
    const p = await failedOnce('SLOW');
    says({ state: 'waiting' });
    vi.setSystemTime(Date.now() + 15 * 60_000);
    await p.tap('welcome-phone-go');
    expect(srv.searches).toEqual(['pass-1']);
    expect(srv.checks).toEqual([ME, ME]);
    expect(phone.opened).toHaveLength(2);
  });
});

describe('the phone closed the app during "Find your gym"', () => {
  /** The app is opened from its icon, with no gym link. */
  const NEXT_START: Omit<JoinAtStart, 'iphone'> = { fromWelcome: false, onLink: false, landed: false, verified: false, onJoinPage: false };
  const closedInWhatsApp = async (): Promise<void> => {
    srv.meta.set(ACCOUNT_KEY, JSON.stringify({ userId: 'u1', email: null, name: 'Asha Rao', since: 1 }));
    const p = await open(createElement(FindGymScreen));
    await p.type('find-gym-phone', ME);
    await p.tap('find-gym-go');
    expect(phone.opened).toHaveLength(1);
    phone.front('background');
    close();
  };
  it.each(['ios', 'android'] as const)('%s: she opens the app again, "Find your gym" opens and the same check goes on to her gym', async (os) => {
    phone.os = os;
    await closedInWhatsApp();
    expect(await joinPathAtStart({ ...NEXT_START, iphone: os === 'ios' })).toBe('/find-gym');
    const p = await open(createElement(FindGymScreen));
    expect(p.has('find-gym-waiting')).toBe(true);
    expect(p.has('find-gym-phone')).toBe(false);
    says({ state: 'verified', proof: 'pass-1' });
    srv.answers = [{ ok: true, gyms: [{ gymId: 'g1', gymName: 'Iron Paradise', joinCode: 'IRONPA', endsOn: null, pass: false }], nameCheck: false }];
    await later(p, 3_100);
    expect(srv.searches).toEqual(['pass-1']);
    expect(srv.checks).toEqual([ME]);
    expect(phone.opened).toHaveLength(1);
    expect(srv.went).toEqual(['replace /j/IRONPA?from=find']);
  });
  it('never on an iPhone when she is in a gym now', async () => {
    phone.os = 'ios';
    await closedInWhatsApp();
    inGym();
    expect(await joinPathAtStart({ ...NEXT_START, iphone: true })).toBeNull();
  });
});

describe('the QR scanner', () => {
  const CHECK_IN = /check(ed)?[ -](you )?in\b/i;
  it.each([
    ['refuses the camera', true, SCAN_WORDS.allow],
    ['refuses the camera for good', false, SCAN_WORDS.openSettings],
  ])('no gym, she %s: the card speaks about joining, and "Type a gym code" opens the box for the code', async (_name, canAskAgain, button) => {
    srv.cameraAnswer = { granted: false, canAskAgain, status: 'denied' };
    const p = await open(createElement(ScanPosterScreen));
    expect(srv.cameraAsks).toBe(1);
    expect(p.text()).toMatch(/join/);
    expect(p.text()).not.toMatch(CHECK_IN);
    expect(p.words()).toContain(button);
    expect(p.words()).toContain('Type a gym code');
    await p.tap('poster-scanner-type-code');
    expect(srv.went).toEqual(['replace /shop']);
    close();
    // The Gym tab: its card has the box open, and the code goes on to the join page.
    const card = await open(createElement(JoinGymCard, { scan: true }));
    await card.type('Gym code', 'ironpa');
    await card.tap('Join with this code');
    expect(srv.went).toEqual(['replace /shop', 'push /j/IRONPA']);
  });
  it('never by itself: with no tap on "Type a gym code" the card on the Gym tab keeps its box closed', async () => {
    await open(createElement(ScanPosterScreen));
    close();
    const card = await open(createElement(JoinGymCard, { scan: true }));
    expect(card.has('join-gym-card-set-typing')).toBe(true);
  });
  it.each([
    ['refuses the camera', true, SCAN_WORDS.asking],
    ['refuses the camera for good', false, SCAN_WORDS.camOff],
  ])('in a gym, she %s: the check-in words stay, and there is no "Type a gym code"', async (_name, canAskAgain, words) => {
    inGym();
    srv.cameraAnswer = { granted: false, canAskAgain, status: 'denied' };
    const p = await open(createElement(ScanPosterScreen));
    expect(p.words()).toContain(words);
    expect(words).toMatch(CHECK_IN);
    expect(p.has('poster-scanner-type-code')).toBe(false);
    expect(p.text()).not.toMatch(/join|gym code/i);
  });
  it('in a gym with the camera on: the line about the poster shows, a wrong QR code says so, and the poster opens the check-in', async () => {
    inGym();
    srv.camera = { granted: true, canAskAgain: true, status: 'granted' };
    const p = await open(createElement(ScanPosterScreen));
    expect(srv.cameraAsks).toBe(0);
    expect(p.words()).toEqual([SCAN_WORDS.title, SCAN_WORDS.aim]);
    const scan = async (data: string): Promise<void> => {
      (p.byId('live-camera').onScan as (r: { data: string }) => void)({ data });
      await p.settle();
    };
    await scan('https://example.com/menu');
    expect(p.words()).toContain(SCAN_WORDS.notOurs);
    expect(srv.went).toEqual([]);
    await scan('mettleup://c/IRONPA');
    expect(srv.went).toEqual(['replace /c/IRONPA']);
  });
});

describe('after a workout in her gym', () => {
  const SUMMARY = ['session', 'finish'];
  const TITLE = GYM_ICON_WORDS.addTitle('Iron Paradise');
  const host = (): ReactElement => createElement(GymIconOfferHost);
  const goTo = async (p: Drawn, segments: string[]): Promise<void> => {
    srv.segments = segments;
    await p.redraw(host());
  };
  /** She joined an hour ago, ended a workout now, and its summary is open. */
  const onSummary = async (): Promise<Drawn> => {
    inGym();
    srv.meta.set(linkSeenKey('IRONPA'), String(Date.now() - 60 * 60_000));
    srv.lastFinished = Date.now();
    srv.segments = SUMMARY;
    const p = await open(host());
    // She shares the workout and comes back: the app looks again.
    phone.front('active');
    await later(p, 5_000);
    return p;
  };
  /** She leaves the summary (session/finish.tsx raises the count) for this page. */
  const leaveTo = async (p: Drawn, segments: string[]): Promise<void> => {
    useWorkoutDone.getState().bump();
    await goTo(p, segments);
    await later(p, 600);
  };
  it('the gym icon offer waits while the summary is open, and comes on the next main page', async () => {
    const p = await onSummary();
    expect(p.words()).toEqual([]);
    // Another page that is not a main page: it still waits.
    await leaveTo(p, ['session', '[id]']);
    expect(p.words()).toEqual([]);
    await goTo(p, ['(tabs)', 'workout']);
    await later(p, 600);
    expect(p.words()).toContain(TITLE);
  });
  it('the notification question waits while the summary is open, and comes one time on a main page', async () => {
    // The icon was offered before, so the question has its turn.
    phone.storage.set(SHORTCUT_OFFERED_KEY, JSON.stringify(['IRONPA']));
    const p = await onSummary();
    expect(srv.notificationAsks).toBe(0);
    await leaveTo(p, ['(tabs)', 'workout']);
    expect(p.words()).toEqual([]);
    expect(srv.notificationAsks).toBe(1);
    await leaveTo(p, ['(tabs)', 'shop']);
    expect(srv.notificationAsks).toBe(1);
  });
  it('with the icon offer open, the notification question comes after "Not now"', async () => {
    const p = await onSummary();
    await leaveTo(p, ['(tabs)', 'workout']);
    expect(p.words()).toContain(TITLE);
    expect(srv.notificationAsks).toBe(0);
    await p.tap(GYM_ICON_WORDS.notNow);
    expect(p.words()).toEqual([]);
    expect(srv.notificationAsks).toBe(1);
  });
});

describe('still works: the gym messages', () => {
  const NEWS = { id: 'n1', kind: 'closed', title: 'Closed on Friday', body: 'We open again on Saturday.', createdAt: '2026-12-20T06:00:00.000Z', seen: true };
  it.each([
    ['the phone is offline', { kind: 'offline' }, 'No internet — showing the last messages.'],
    ['the server answered with an error', { kind: 'offline', answered: true }, 'Couldn\'t refresh — showing the last messages.'],
  ])('%s: the messages of before stay on the page, and a line says so', async (_name, error, words) => {
    inGym();
    srv.messages = { ok: true, data: [NEWS] };
    const p = await open(createElement(InboxScreen));
    expect(p.words()).toContain(NEWS.title);
    expect(p.words()).not.toContain(words);
    close();
    srv.messages = { ok: false, error };
    const again = await open(createElement(InboxScreen));
    expect(srv.messageAsks).toBe(2);
    expect(again.words()).toContain(words);
    expect(again.words()).toContain(NEWS.title);
    expect(again.words()).toContain(NEWS.body);
    expect(again.words()).not.toContain('No messages yet');
  });
});

describe('still works: a check on the join verify page and on the phone number page', () => {
  const PAGES = [
    ['the join verify page', 'verify-membership', 'verify-membership-number'],
    ['the phone number page', 'welcome-phone', 'welcome-phone-number'],
  ] as const;
  /** Her number is typed, WhatsApp was open, and the check has this answer. */
  const answered = async (id: string, box: string, s: CheckStatus): Promise<Drawn> => {
    if (id === 'verify-membership') inGym();
    const p = await (id === 'verify-membership' ? open(createElement(VerifyGymScreen)) : openPhonePage());
    await p.type(box, ME);
    await p.tap(`${id}-go`);
    expect(phone.opened).toHaveLength(1);
    says(s);
    await toWhatsAppAndBack(p);
    return p;
  };
  it.each(
    PAGES.flatMap(([name, id, box]) => [
      [name, 'the code is too old', id, box, 'expired', 'This took too long. Tap Start again.'] as const,
      [name, 'too many messages', id, box, 'too_many', 'Too many messages came from other numbers. Tap Start again.'] as const,
    ]),
  )('%s, %s: the card has "Start again" only, and it opens the form', async (_name, _why, id, box, state, words) => {
    const p = await answered(id, box, { state });
    expect(p.words()).toContain(words);
    expect(p.has('wa-check-ended-start-again')).toBe(true);
    expect(p.text()).not.toMatch(/123451|Open WhatsApp/);
    await p.tap('wa-check-ended-start-again');
    expect(p.has(box)).toBe(true);
    expect(srv.checks).toEqual([ME]);
    expect(phone.opened).toHaveLength(1);
  });
  it.each(PAGES)('%s, F590, another number: the card says it, shows the typed number, and offers both ways', async (_name, id, box) => {
    const p = await answered(id, box, { state: 'wrong_number' });
    expect(p.has('wa-check-other-number')).toBe(true);
    expect(p.words()).toContain('Your message came from another number');
    expect(p.words()).toContain('The number in the app is 98765 00121. Send the message from the WhatsApp with this number.');
    expect(p.text()).not.toMatch(/Send the message in WhatsApp|different number/);
    expect(p.words()).toEqual(expect.arrayContaining(['Send to:', 'Message:', 'MettleUp code 123451']));
    expect(p.has('wa-check-ended-start-again')).toBe(false);
    expect(p.has(box)).toBe(false);
    await p.tap('wa-check-waiting-open');
    expect(phone.opened).toHaveLength(2);
    expect(phone.opened[1]).toBe(phone.opened[0]);
    expect(srv.checks).toEqual([ME]);
  });
  it.each(PAGES)('%s, F590, wrong for the second time: the title says that her message is still not here', async (_name, id, box) => {
    const p = await answered(id, box, { state: 'wrong_number' });
    // Another app in front, and back: nothing new was tried, so the title stays.
    await toWhatsAppAndBack(p);
    expect(p.words()).toContain('Your message came from another number');
    await p.tap('wa-check-waiting-open');
    await toWhatsAppAndBack(p);
    expect(p.has('wa-check-other-number')).toBe(false);
    expect(p.words()).toContain('Verifying your number…');
    await later(p, 21_000);
    expect(p.has('wa-check-other-number')).toBe(true);
    expect(p.words()).toContain('There is still no message from your number');
    expect(p.words()).not.toContain('Your message came from another number');
    expect(p.has('wa-check-use-another')).toBe(true);
  });
  it.each(PAGES)('%s, F590, "Use another number": the box is back and empty, and nothing starts by itself', async (_name, id, box) => {
    const p = await answered(id, box, { state: 'wrong_number' });
    await p.tap('wa-check-use-another');
    expect(p.has(box)).toBe(true);
    expect(p.value(box)).toBe('');
    expect(srv.checks).toEqual([ME]);
    expect(phone.opened).toHaveLength(1);
  });
});

describe('R-1403: WhatsApp is down while a page waits for the message', () => {
  const NUMBER: DownWords = { down: 'number' };
  const NUMBER_DESK: DownWords = { down: 'number', desk: true };
  const SILENT: DownWords = { down: 'silent' };
  const SILENT_DESK: DownWords = { down: 'silent', desk: true };
  const JOIN = ['the join verify page', 'verify-membership', 'verify-membership-number', 'join'] as const;
  const OTHERS = [
    ['the phone number page', 'welcome-phone', 'welcome-phone-number', 'signin'],
    ['Find my gym', 'find-gym', 'find-gym-phone', 'find'],
    ['the backup in Settings', 'phone-backup', 'phone-backup-number', 'backup'],
  ] as const;
  const DESK = /front desk/;
  /** Her number is typed and the button is tapped; the server says these words with the code and with each status. */
  const tapped = async (id: string, box: string, said: DownWords): Promise<Drawn> => {
    srv.said = said;
    says({ state: 'waiting', ...said });
    if (id === 'verify-membership') inGym();
    const p = await (id === 'verify-membership'
      ? open(createElement(VerifyGymScreen))
      : id === 'find-gym'
        ? open(createElement(FindGymScreen))
        : id === 'phone-backup'
          ? open(createElement(PhoneBackup))
          : openPhonePage());
    await p.type(box, ME);
    await p.tap(`${id}-go`);
    return p;
  };
  const join = (said: DownWords): Promise<Drawn> => tapped(JOIN[1], JOIN[2], said);

  it('number, door open: WhatsApp does not open; the code in big figures, and the ways on', async () => {
    const p = await join(NUMBER_DESK);
    expect(phone.opened).toEqual([]);
    expect(p.has('wa-check-down')).toBe(true);
    expect(p.words()).toEqual(expect.arrayContaining([W.downTitle, W.downDesk, '123 451', W.downNotHere]));
    expect(p.text()).not.toMatch(/Please try again later|Send the message|It takes one WhatsApp message/);
    expect(p.byId('wa-check-waiting-open').accessibilityLabel).toBe('Try WhatsApp');
    await later(p, 30_000);
    expect(p.words()).toContain('123 451');
    await p.tap('wa-check-waiting-open');
    expect(phone.opened).toHaveLength(1);
    // Back from WhatsApp: the same page, and the code never went.
    await toWhatsAppAndBack(p);
    expect(p.words()).toEqual(expect.arrayContaining([W.downTitle, '123 451']));
    expect(srv.checks).toEqual([ME]);
  });

  it('number, door open: "Start again" opens the form', async () => {
    const p = await join(NUMBER_DESK);
    await p.tap('wa-check-down-start-again');
    expect(p.has('verify-membership-number')).toBe(true);
    expect(p.has('wa-check-down')).toBe(false);
  });

  it('number, door open: "Verify later" leaves the page', async () => {
    const p = await join(NUMBER_DESK);
    await p.tap('wa-check-down-later');
    expect(srv.went).toHaveLength(1);
    expect(phone.opened).toEqual([]);
  });

  it('number, door closed: "Please try again later", never the front desk', async () => {
    const p = await join(NUMBER);
    expect(phone.opened).toEqual([]);
    expect(p.words()).toEqual(expect.arrayContaining([W.downTitle, W.downClosed]));
    expect(p.has('wa-check-down-later')).toBe(true);
    expect(p.has('wa-check-desk-code')).toBe(false);
    expect(p.text()).not.toMatch(DESK);
  });

  it('silent, door open: WhatsApp opens, and the code with its line stays, also in the 20 seconds after she is back', async () => {
    const p = await join(SILENT_DESK);
    expect(phone.opened).toHaveLength(1);
    await toWhatsAppAndBack(p);
    expect(p.words()).toEqual(expect.arrayContaining(['Verifying your number…', W.silentDesk]));
    expect(p.text()).toContain('MettleUp code 123451');
    await later(p, 21_000);
    expect(p.words()).toEqual(expect.arrayContaining(['We have not got your message yet', W.silentDesk]));
    expect(p.text()).toContain('MettleUp code 123451');
    expect(p.has('wa-check-down')).toBe(false);
    // The desk can say "tap Verify later", so the button is there.
    await p.tap('wa-check-down-later');
    expect(srv.went).toHaveLength(1);
  });

  it.each([
    ['silent, door closed', SILENT],
    ['no word', {}],
  ] as const)('%s: each step is the page of today', async (_n, said) => {
    const p = await join(said);
    expect(phone.opened).toHaveLength(1);
    await toWhatsAppAndBack(p);
    expect(p.words()).toContain('Verifying your number…');
    expect(p.text()).not.toMatch(/123451|front desk|not working right now/);
    await later(p, 21_000);
    expect(p.words()).toContain('We have not got your message yet');
    expect(p.text()).toContain('MettleUp code 123451');
    expect(p.has('wa-check-down-later')).toBe(false);
    expect(p.text()).not.toMatch(/front desk|not working right now|Verify later/);
  });

  it('WhatsApp stops while she waits, and comes back: the same code, and the page of today by itself', async () => {
    const p = await join({});
    await toWhatsAppAndBack(p);
    says({ state: 'waiting', ...NUMBER_DESK });
    await later(p, 3_100);
    expect(p.words()).toEqual(expect.arrayContaining([W.downTitle, '123 451']));
    says({ state: 'waiting' });
    await later(p, 3_100);
    expect(p.has('wa-check-down')).toBe(false);
    expect(p.words()).toContain('Verifying your number…');
    expect(srv.checks).toEqual([ME]);
  });

  it('WhatsApp comes back and it was never open: "Open WhatsApp", also when the phone was locked meanwhile', async () => {
    const p = await join(NUMBER_DESK);
    await toWhatsAppAndBack(p);
    await later(p, 3_100);
    says({ state: 'waiting' });
    await later(p, 3_100);
    expect(p.has('wa-check-down')).toBe(false);
    expect(p.text()).not.toMatch(/We have not got your message yet|Verifying your number/);
    expect(p.byId('wa-check-waiting-open').accessibilityLabel).toBe('Open WhatsApp');
    expect(p.text()).toContain('MettleUp code 123451');
    expect(phone.opened).toEqual([]);
  });

  it('no internet: the line about the internet, not the one about WhatsApp; the code stays; then down again', async () => {
    const p = await join(NUMBER_DESK);
    srv.status = null;
    await later(p, 3_100);
    expect(p.words()).toEqual(expect.arrayContaining([W.offlineBody, '123 451']));
    expect(p.words()).not.toContain(W.downTitle);
    says({ state: 'waiting', ...NUMBER_DESK });
    await later(p, 3_100);
    expect(p.words()).toContain(W.downTitle);
    expect(p.words()).not.toContain(W.offlineBody);
  });

  it('no internet at silent: the page of today, without the line about WhatsApp', async () => {
    const p = await join(SILENT_DESK);
    await toWhatsAppAndBack(p);
    srv.status = null;
    await later(p, 21_000);
    expect(p.words()).toContain(W.offlineBody);
    expect(p.words()).not.toContain(W.silentDesk);
    expect(p.text()).toContain('MettleUp code 123451');
  });

  it('the code ended: only "Start again"', async () => {
    const p = await join(NUMBER_DESK);
    says({ state: 'expired' });
    await later(p, 3_100);
    expect(p.has('wa-check-ended-start-again')).toBe(true);
    expect(p.has('wa-check-down')).toBe(false);
    expect(p.text()).not.toMatch(/123 451/);
  });

  it.each([JOIN, ...OTHERS])('%s tells the server where the try starts', async (_n, id, box, from) => {
    await tapped(id, box, {});
    expect(srv.from).toEqual([from]);
    expect(phone.opened).toHaveLength(1);
  });

  it.each(OTHERS)('%s: number says it, with no front desk and no "Verify later", also when the server says `desk`', async (_n, id, box) => {
    const p = await tapped(id, box, NUMBER_DESK);
    expect(phone.opened).toEqual([]);
    expect(p.words()).toEqual(expect.arrayContaining([W.downTitle, W.downNoLater]));
    expect(p.text()).not.toMatch(/front desk|Verify later/);
    expect(p.has('wa-check-desk-code')).toBe(false);
    says({ state: 'waiting' });
    await later(p, 3_100);
    expect(p.has('wa-check-down')).toBe(false);
    expect(p.byId('wa-check-waiting-open').accessibilityLabel).toBe('Open WhatsApp');
  });

  it.each(OTHERS)('%s: silent never shows the line of the desk', async (_n, id, box) => {
    const p = await tapped(id, box, SILENT_DESK);
    expect(phone.opened).toHaveLength(1);
    await toWhatsAppAndBack(p);
    await later(p, 21_000);
    expect(p.words()).toContain('We have not got your message yet');
    expect(p.text()).not.toMatch(DESK);
  });
});

describe('"Try again" with no internet, on the welcome page', () => {
  const PRIYA = { userId: 'u1', email: null, name: 'Priya Sharma', since: 1, way: 'google' as const };
  /** The account is known, and her saved workouts could not be read. */
  const noAnswer = { kind: 'error', words: 'The words of Settings.', signedIn: true } as unknown as SignInOutcome;
  it('the page says that she is signed in with no internet, and the line changes by itself when the phone is online again', async () => {
    srv.accountBuild = true;
    useAccount.setState({ configured: true, account: null });
    const p = await open(createElement(WelcomeScreen));
    await p.until(() => p.has('sign-first-google'));
    await p.tap('join-agreement-change');
    await p.tap('sign-first-google');
    expect(srv.signIns).toHaveLength(1);
    useAccount.setState({ account: PRIYA as never });
    srv.signIns[0](noAnswer);
    await p.settle();
    expect(p.words()).toEqual(expect.arrayContaining([SIGN_FIRST_WORDS.notBack, 'Try again']));
    // The internet goes, and she taps "Try again".
    phone.setOnline(false);
    await p.settle();
    await p.tap('Try again');
    expect(srv.signIns).toHaveLength(2);
    srv.signIns[1](noAnswer);
    await p.settle();
    expect(p.words()).toEqual(expect.arrayContaining(['You are signed in, but there is no internet. Connect and try again.', 'Try again']));
    await later(p, 60_000);
    expect(p.words()).toContain(SIGN_FIRST_WORDS.retryOffline);
    // Only the phone changes: nobody tells the page.
    phone.setOnline(true);
    await p.settle();
    expect(p.words()).toEqual(expect.arrayContaining([SIGN_FIRST_WORDS.notBack, 'Try again']));
    expect(p.text()).not.toMatch(/no internet/i);
    expect(srv.signIns).toHaveLength(2);
  });
});

describe('the gym gave no answer after her WhatsApp', () => {
  it('a tap needs no second message: the page shows that it works while the gym is asked again, and then she is in', async () => {
    inGym();
    const p = await open(createElement(VerifyGymScreen));
    await p.type('verify-membership-number', ME);
    await p.tap('verify-membership-go');
    says({ state: 'verified', proof: 'pass-1' });
    await toWhatsAppAndBack(p);
    await p.until(() => p.words().includes(GYM_FIRST_WORDS.keepTrying));
    expect(srv.claims).toEqual(['pass-1']);
    expect(phone.opened).toHaveLength(1);
    // Her second tap; the answer of the gym is on its way.
    let answer = (_a: unknown): void => undefined;
    srv.claimAnswers = [new Promise((go) => (answer = go))];
    await p.tap('verify-membership-go');
    await p.until(() => srv.claims.length === 2);
    expect(srv.claims).toEqual(['pass-1', 'pass-1']);
    const works = (): void => {
      expect(p.has('verify-membership-checking')).toBe(true);
      expect(p.words()).toContain(GYM_FIRST_WORDS.checking);
      expect(p.words()).not.toContain(GYM_FIRST_WORDS.keepTrying);
      // No button is left for one more tap, and no page asks for a message.
      expect(p.has('verify-membership-go')).toBe(false);
      expect(p.text()).not.toMatch(/Open WhatsApp|MettleUp code/);
    };
    works();
    await later(p, 5_000);
    works();
    expect(srv.went).toEqual([]);
    answer({ ok: true });
    await p.until(() => srv.went.length > 0);
    expect(srv.went).toEqual(['replace /workout']);
    expect(srv.claims).toHaveLength(2);
    expect(srv.checks).toEqual([ME]);
    expect(phone.opened).toHaveLength(1);
  });
});

describe('R-1341: her number is not on the list, and the next answer of the gym gets lost', () => {
  it.each([
    ['the server is slow', 'NO_ANSWER', COME_BACK_WORDS.noAnswer],
    ['the phone is offline', 'OFFLINE', COME_BACK_WORDS.offline],
  ])('%s: the card says why, and one tap on "Try again" asks the list one time and the desk never', async (_name, problem, words) => {
    inGym();
    srv.claimAnswers = [{ ok: false, problem: 'NOT_ON_ROSTER' }];
    srv.listAnswers = [{ ok: false, problem }, { ok: true, gymName: 'Iron Paradise', onList: false, joinOpen: true, desk: null }];
    const p = await open(createElement(VerifyGymScreen));
    await p.type('verify-membership-number', ME);
    await p.tap('verify-membership-go');
    says({ state: 'verified', proof: 'pass-1' });
    await toWhatsAppAndBack(p);
    await p.until(() => p.has('verify-membership-try-again'));
    expect(p.words()).toEqual(expect.arrayContaining([words, 'Try again', FRONT_DESK_WORDS.askAtDesk]));
    expect(p.has('verify-membership-ask-desk')).toBe(false);
    expect(p.has('verify-membership-become')).toBe(false);
    await p.tap('verify-membership-try-again');
    await p.until(() => p.has('verify-membership-ask-desk'));
    expect(p.has('verify-membership-become')).toBe(true);
    expect(p.has('verify-membership-try-again')).toBe(false);
    expect(p.words()).not.toContain(words);
    expect(srv.lists).toEqual(['pass-1', 'pass-1']);
    expect(srv.deskAsks).toBe(0);
    expect(srv.checks).toEqual([ME]);
    expect(phone.opened).toHaveLength(1);
  });
});

describe('R-1341: the first good answer of her WhatsApp gets lost, the second one comes', () => {
  /** WhatsApp was open; the answer on the way back is lost, and the next one, 3 seconds later, is good. */
  const lostThenGood = async (p: Drawn): Promise<void> => {
    srv.status = null;
    await toWhatsAppAndBack(p);
    expect(srv.searches).toEqual([]);
    says({ state: 'verified', proof: 'pass-1' });
    await later(p, 3_100);
    await p.until(() => srv.searches.length > 0);
    expect(srv.searches).toEqual(['pass-1']);
    expect(srv.checks).toEqual([ME]);
    expect(phone.opened).toHaveLength(1);
  };
  it('Find my gym: her gym shows, with one WhatsApp', async () => {
    srv.answers = [{ ok: true, gyms: [{ gymId: 'g1', gymName: 'Iron Paradise', joinCode: 'IRONPA', endsOn: null, pass: false }], nameCheck: false }];
    const p = await open(createElement(FindGymScreen));
    await p.type('find-gym-phone', ME);
    await p.tap('find-gym-go');
    await lostThenGood(p);
    await p.until(() => srv.went.length > 0);
    expect(srv.went).toEqual(['replace /j/IRONPA?from=find']);
  });
  it('the phone number page: her gym shows, with one WhatsApp', async () => {
    srv.answers = [{ ok: true, matches: [{ gymId: 'g1', gymName: 'Iron Paradise', joinCode: 'IRONPA', role: 'trainer', endsOn: null, pass: false, brand: null }] }];
    const p = await openPhonePage();
    await p.type('welcome-phone-number', ME);
    await p.tap('welcome-phone-go');
    await lostThenGood(p);
    await p.until(() => p.text().includes('We found you: trainer at Iron Paradise.'));
  });
});
