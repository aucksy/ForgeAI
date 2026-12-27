/**
 * R-1298: the welcome and the join page, drawn for real (test/helpers/draw.ts) and tapped. The sign-in page, the setup
 * steps, "Join your gym", the join page and the engine of the join (gymFirstApi) are the app's own; the native parts,
 * the phone's storage and the answers of the servers are made up. Scenarios of openspec/changes/join-no-dead-ends
 * (join-start) that this file proves:
 *  - the slow sign-in answers during setup;
 *  - a new member signs in with no gym link; the app was closed before the workouts came;
 *  - a gym code comes while she signs in;
 *  - verify later with a typed name; she goes back; she wants no gym;
 *  - a second QR while the first check waits; a join on its way;
 *  - the internet comes back; still works: held join.
 * And openspec/changes/welcome-back-true (R-1291): the page "Welcome back, {name}" and each of its ends.
 */
import { createElement, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SignInOutcome } from '@/store/accountStore';

type SignInOpts = { way?: 'google' | 'apple'; onPicked?: () => void };
const srv = vi.hoisted(() => ({
  meta: new Map<string, string>(),
  runs: [] as { opts: SignInOpts; answer: (o: SignInOutcome) => void }[],
  /** The numbers that WhatsApp was asked for, and the checks that the app looked at. */
  checks: [] as string[],
  looks: [] as string[],
  offline: false,
  joins: [] as string[],
  /** What the app was set up with. */
  setUp: [] as { name: string; gymName?: string | null }[],
  /** How many saves of the setup fail from now on. */
  saveFails: 0,
  /** Each save of the setup that started, also one that fails; `saveWait`: a slow phone holds it. */
  saves: 0,
  saveWait: null as Promise<void> | null,
  /** R-1291: the answer about the account of the kept "Welcome back", and the erase after 'reset'. */
  account: async (): Promise<unknown> => ({ ok: true, data: { state: 'here' } }),
  erase: async (): Promise<string[]> => [],
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('@react-native-community/netinfo', async () => (await import('../helpers/draw')).netInfoPart());
vi.mock('react-native-reanimated', async () => (await import('../helpers/draw')).motionPart());
vi.mock('react-native-svg', () => ({ default: 'View', Path: () => null }));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: 'View' }));
vi.mock('expo-router', () => ({ useRouter: () => ({ replace: () => undefined, back: () => undefined, canGoBack: () => false }) }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/components/ui/PressScale', () => ({ PressScale: 'Pressable' }));
vi.mock('@/components/ui/Screen', () => ({ useScreenBottomInset: () => 0 }));
vi.mock('@/components/ui/useAnnounce', () => ({ useAnnounce: () => undefined }));
vi.mock('@/components/WholeWordsText', () => ({ WholeWordsText: 'Text' }));
vi.mock('@/components/HelpVideoRow', () => ({ HelpVideoRow: () => null }));
vi.mock('@/components/TapSelectInput', () => ({ TapSelectInput: 'TextInput' }));
vi.mock('@/components/brand/MettleUpLogo', () => ({ MettleUpLogo: () => null }));
vi.mock('@/components/settings/BackupFilePanels', () => ({ RestoreBackupPanel: () => null, refreshAfterRestore: async () => undefined }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, thud: () => undefined, tap: () => undefined, select: () => undefined }));
vi.mock('@/lib/helpVideosStore', () => ({ askHelpVideos: async () => undefined }));
vi.mock('@/theme/appearance', () => ({ useAppearance: (pick: (s: { scheme: string }) => unknown) => pick({ scheme: 'dark' }) }));
vi.mock('@/db', () => ({
  getMeta: async (k: string) => srv.meta.get(k) ?? null,
  setMeta: async (k: string, v: string) => void srv.meta.set(k, v),
}));
vi.mock('@/cloud/drive', () => ({ isDriveConfigured: () => true, peekNewestDriveBackup: async () => null, signOutDrive: async () => undefined }));
vi.mock('@/cloud/googleHere', () => ({ driveRestoreHere: () => true, googleSignInHere: () => true }));
vi.mock('@/cloud/config', () => ({ isAccountBuild: () => true }));
vi.mock('@/cloud/copySync', () => ({ profileUnder18: async () => false, setCopyPaused: () => undefined, bringBackCopy: async () => ({ ok: true }) }));
vi.mock('@/cloud/copyApi', () => ({ apiAccountState: () => srv.account() }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 48, left: 0, right: 0 }) }));
vi.mock('@/cloud/deadAccountLook', () => ({ lookForDeadAccount: async () => false }));
vi.mock('@/shop/PosterScanner', () => ({ PosterScanner: () => null }));
vi.mock('@/tracker/components/SwitcherCard', () => ({ choosePendingImport: () => undefined }));
vi.mock('@/onboarding/components/WelcomePhone', () => ({ WelcomePhone: () => null }));
vi.mock('@/onboarding/components/ErasedNote', () => ({ ErasedNote: () => null }));
vi.mock('@/onboarding/db/dataActions', () => ({ countOwnWorkouts: async () => 0, holdsOwnData: async () => false, hasMemberProfile: async () => false, workoutsSince: async () => 0, workoutInProgress: async () => false }));
vi.mock('@/onboarding/numberTakenApi', () => ({ numberCheckNow: async () => 'free' }));
vi.mock('@/onboarding/provenPhone', () => ({ keepProvenPhone: async () => undefined, deviceProvenDeps: () => ({}) }));
vi.mock('@/shop/termsTickRun', () => ({ sendPendingTick: async () => undefined }));
vi.mock('@/shop/gymActions', () => {
  const join = async (code: string): Promise<string | null> => {
    srv.joins.push(code);
    return null;
  };
  return { joinGym: join, joinFromInvite: join, gymLetGo: () => undefined };
});
vi.mock('@/shop/gymApi', () => ({
  apiPreview: async (code: string) => ({ ok: true, data: { gymName: code === 'BBB222' ? 'Bright Gym' : 'Iron Paradise', joinCode: code, brand: null } }),
  apiMembership: async () => ({ ok: false, error: { kind: 'offline' } }),
}));
vi.mock('@/shop/findGymApi', async (orig) => ({
  ...(await orig<typeof import('@/shop/findGymApi')>()),
  startCheck: async (mobile: string) => {
    if (srv.offline) return { ok: false, problem: 'OFFLINE' };
    srv.checks.push(mobile);
    return { ok: true, start: { id: `0a1b2c3d-0000-4000-8000-00000000000${srv.checks.length}`, code: '123456', waNumber: '919999999999', waText: 'MettleUp code 123456.', expiresAt: Date.now() + 10 * 60_000 } };
  },
  checkStatus: async (id: string) => {
    srv.looks.push(id);
    return { state: 'waiting' };
  },
}));
vi.mock('@/store/settingsStore', async () => ({ useSettings: await (await import('../helpers/draw')).storePart({ setUnitSystem: () => undefined }) }));
vi.mock('@/store/backupStore', async () => ({ useBackup: await (await import('../helpers/draw')).storePart({ busy: false }) }));
vi.mock('@/onboarding/store/onboardingStore', async () => ({
  useOnboarding: await (await import('../helpers/draw')).storePart({
    status: 'welcome',
    busy: false,
    welcomeRound: 0,
    complete: async (v: { name: string; gymName?: string | null }) => {
      srv.saves += 1;
      if (srv.saveWait) await srv.saveWait;
      if (srv.saveFails > 0) {
        srv.saveFails -= 1;
        throw new Error('the phone is full');
      }
      srv.setUp.push(v);
    },
    erase: () => srv.erase(),
    loadDemo: async () => undefined,
  }),
}));
vi.mock('@/store/accountStore', async () => ({
  useAccount: await (await import('../helpers/draw')).storePart({
    ready: true,
    failed: false,
    configured: true,
    busy: false,
    account: null as unknown,
    welcomeProfile: null,
    init: async () => undefined,
    signIn: (opts: SignInOpts) => new Promise<SignInOutcome>((answer) => void srv.runs.push({ opts, answer })),
  }),
}));

import { ACCOUNT_KEY, MERGE_PENDING_KEY } from '@/cloud/accountMeta';
import { SETUP_NOT_SAVED } from '@/onboarding/accountWait';
import { JoinQuiet } from '@/onboarding/components/JoinQuiet';
import { LaterNoteHost } from '@/onboarding/components/LaterNoteHost';
import { useVerifyHere } from '@/onboarding/components/WaCheckWaiting';
import { WelcomeScreen } from '@/onboarding/components/WelcomeScreen';
import { forgetGymFirst, GYM_CHECK_KEY, GYM_HELD_KEY, useGymFirst } from '@/onboarding/gymFirstApi';
import { GYM_FIRST_WORDS } from '@/onboarding/gymFirst';
import { JOIN_QUIET_WORDS } from '@/onboarding/joinQuiet';
import { JOIN_VERIFIED_WORDS } from '@/onboarding/joinVerified';
import { useLaterNote } from '@/onboarding/laterNote';
import { useStraightIn } from '@/onboarding/phoneSignInApi';
import { SIGN_FIRST_WORDS as W } from '@/onboarding/signFirst';
import { useOnboarding } from '@/onboarding/store/onboardingStore';
import { BACK_FIND_WORDS } from '@/onboarding/welcomeBack';
import { newRunOfBackMark, saveWelcomeBack } from '@/onboarding/welcomeBackMark';
import { START_WORDS } from '@/onboarding/welcomeStart';
import { AGREED_KEY, agreementRecord } from '@/shop/joinTerms';
import { peekPendingInvite, setPendingInvite } from '@/shop/pendingInvite';
import { useAccount } from '@/store/accountStore';

import { draw, phone, type Drawn } from '../helpers/draw';

const ME = '9876500101';
const OTHER = '9876500102';
const ACCOUNT = { userId: 'u1', email: null, name: 'Priya Sharma', since: 1, way: 'google' as const };
const signedIn = (more: object = {}): SignInOutcome =>
  ({ kind: 'signed-in', setUp: true, name: 'Priya Sharma', note: null, nameParts: { first: 'Priya', last: 'Sharma', full: 'Priya Sharma' }, ...more }) as unknown as SignInOutcome;
const NAME_STEP = 'Welcome to MettleUp';
const UNIT_STEP = 'Kilograms or pounds?';
const GOAL_STEP = 'Your goal and experience';
let page: Drawn | null = null;

const later = async (p: Drawn, ms: number): Promise<void> => {
  await vi.advanceTimersByTimeAsync(ms);
  await p.settle();
};
async function open(): Promise<Drawn> {
  const p = draw(createElement(WelcomeScreen));
  page = p;
  await later(p, 10);
  return p;
}
/** The page of gym IRONPA, for a member who is signed in already. */
async function openJoin(): Promise<Drawn> {
  useAccount.setState({ account: { ...ACCOUNT, name: null } as never });
  setPendingInvite('IRONPA');
  const p = await open();
  await p.until(() => p.has('join-quiet'));
  return p;
}
async function signIn(p: Drawn): Promise<void> {
  await p.tap('join-agreement-change');
  await p.tap('sign-first-google');
  expect(srv.runs).toHaveLength(1);
  srv.runs[0].opts.onPicked?.();
}
const typeName = async (p: Drawn, first: string, last: string): Promise<void> => {
  await p.type('join-quiet-first', first);
  await p.type('join-quiet-last', last);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  phone.reset();
  Object.assign(srv, { runs: [], checks: [], looks: [], offline: false, joins: [], setUp: [], saveFails: 0, saves: 0, saveWait: null, account: async () => ({ ok: true, data: { state: 'here' } }), erase: async () => [] });
  srv.meta.clear();
  srv.meta.set(AGREED_KEY, agreementRecord(Date.now()));
  forgetGymFirst();
  setPendingInvite(null);
  useAccount.setState({ account: null });
  useStraightIn.setState({ gymName: null, needsSteps: null, saveFailed: null, saving: false });
  newRunOfBackMark();
  useLaterNote.setState({ note: null });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(() => {
  page?.unmount();
  page = null;
  forgetGymFirst();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the slow sign-in answers during setup', () => {
  /** 15 seconds with no answer, then "Start a workout". */
  const startMeanwhile = async (): Promise<Drawn> => {
    const p = await open();
    await signIn(p);
    await later(p, 15_000);
    await p.tap('sign-first-down-go');
    expect(p.words()).toContain(NAME_STEP);
    await p.type('Your name', 'Asha Rao');
    return p;
  };
  const answer = async (p: Drawn, more: object = {}): Promise<void> => {
    useAccount.setState({ account: ACCOUNT as never });
    await later(p, 2_000);
    srv.runs[0].answer(signedIn(more));
    await later(p, 5_000);
  };
  it('she stays on her setup step, and her typed name stays', async () => {
    const p = await startMeanwhile();
    await p.tap('onboard-next');
    expect(p.words()).toContain(UNIT_STEP);
    await answer(p);
    expect(p.words()).toContain(UNIT_STEP);
    await p.tap('welcome-screen-back');
    expect(p.words()).toContain(NAME_STEP);
    expect(p.value('Your name')).toBe('Asha Rao');
  });
  it('the answer comes while she is still on the name: the same step, and not the name of the account', async () => {
    const p = await startMeanwhile();
    await answer(p);
    expect(p.words()).toContain(NAME_STEP);
    expect(p.value('Your name')).toBe('Asha Rao');
  });
  it('she has a saved profile with a gym: "Welcome back" takes the place of the questions, and her new answers are not used', async () => {
    const p = await startMeanwhile();
    await p.tap('onboard-next');
    expect(p.words()).toContain(UNIT_STEP);
    await answer(p, { setUp: false, welcomeBack: { firstName: 'Priya', workouts: 12, photoUrl: null, gymCode: null, gymName: 'Iron Paradise' } });
    expect(p.text()).toContain('Welcome back, Priya');
    expect(p.text()).not.toMatch(new RegExp(`${NAME_STEP}|${UNIT_STEP.replace('?', '\\?')}`));
    expect(p.has('onboard-next')).toBe(false);
    expect(srv.setUp).toEqual([]);
    // The answers that she had typed do not come back at the next start of the app.
    await later(p, 1_000);
    expect(srv.meta.get('welcome_resume') ?? '').toBe('');
  });
  it('the app was closed at that moment: it opens on "Welcome back", not on the kept answers', async () => {
    const { welcomeDraft } = await import('@/onboarding/form');
    const { saveWelcomeResume, readWelcomeResume } = await import('@/onboarding/welcomeResume');
    const { saveWelcomeBack } = await import('@/onboarding/welcomeBackMark');
    await saveWelcomeResume({ step: 1, units: null, draft: { ...welcomeDraft(), name: 'Asha Rao' } });
    expect(await readWelcomeResume()).not.toBeNull();
    await saveWelcomeBack({ back: { firstName: 'Priya', workouts: 12, photoUrl: null, gymCode: null, gymName: 'Iron Paradise' }, profile: {} as never });
    newRunOfBackMark();
    useAccount.setState({ account: ACCOUNT as never });
    const p = await open();
    // The mark is read after the page is drawn (TF-450).
    await p.until(() => p.text().includes('Welcome back, Priya'));
    await later(p, 1_000);
    expect(p.text()).toContain('Welcome back, Priya');
    expect(p.text()).not.toMatch(new RegExp(`${NAME_STEP}|${UNIT_STEP.replace('?', '\\?')}`));
    expect(await readWelcomeResume()).toBeNull();
  });
});

describe('the setup questions open after the answer', () => {
  it('a new member with no gym link: no question before the answer, then they open one time and never jump back', async () => {
    const p = await open();
    await signIn(p);
    useAccount.setState({ account: ACCOUNT as never });
    await later(p, 10_000);
    expect(p.has('sign-first')).toBe(true);
    expect(p.text()).not.toContain(UNIT_STEP);
    srv.runs[0].answer(signedIn());
    await later(p, 1_000);
    expect(p.words()).toContain(UNIT_STEP);
    await p.tap('Kilograms, kg and km');
    await p.tap('onboard-next');
    expect(p.words()).toContain(GOAL_STEP);
    await later(p, 120_000);
    expect(p.words()).toContain(GOAL_STEP);
    expect(p.has('sign-first')).toBe(false);
  });
  it('the app was closed before the workouts came: "Try again" shows, not the setup questions', async () => {
    useAccount.setState({ account: ACCOUNT as never });
    srv.meta.set(ACCOUNT_KEY, JSON.stringify(ACCOUNT));
    srv.meta.set(MERGE_PENDING_KEY, '1');
    const p = await open();
    await p.until(() => p.has('sign-first'));
    await later(p, 60_000);
    expect(p.words()).toEqual(expect.arrayContaining([W.notBack, W.retry, W.continueAnyway]));
    expect(p.text()).not.toMatch(new RegExp(`${NAME_STEP}|${UNIT_STEP.replace('?', '\\?')}`));
  });
  it('never: with nothing owed the same start opens the setup questions', async () => {
    useAccount.setState({ account: ACCOUNT as never });
    srv.meta.set(ACCOUNT_KEY, JSON.stringify(ACCOUNT));
    const p = await open();
    await p.until(() => p.words().includes(NAME_STEP) || p.words().includes(UNIT_STEP));
    expect(p.has('sign-first')).toBe(false);
  });
  it('a gym code comes after her tap on the sign-in button: the join page of that gym opens, not the questions', async () => {
    const p = await open();
    await signIn(p);
    useGymFirst.setState({ playCode: 'IRONPA' });
    await later(p, 100);
    useAccount.setState({ account: ACCOUNT as never });
    srv.runs[0].answer(signedIn());
    await later(p, 1_000);
    await p.until(() => p.has('join-quiet'));
    expect(p.text()).toContain('Iron Paradise');
    expect(p.text()).not.toContain(UNIT_STEP);
  });
});

describe('the name and the gym that she chose', () => {
  it('"Verify later" with a typed name: the app is set up with that name, and nothing is joined', async () => {
    const p = await openJoin();
    await typeName(p, 'Asha', 'Rao');
    await p.tap('join-quiet-later');
    await p.until(() => srv.setUp.length > 0);
    expect(srv.setUp).toHaveLength(1);
    expect(srv.setUp[0].name).toMatch(/^Asha/);
    expect(srv.setUp[0].gymName ?? '').toBe('');
    expect(srv.joins).toEqual([]);
    expect(srv.checks).toEqual([]);
  });
  it('"Not your gym?", then Back: the page of her gym again, with the name that she typed', async () => {
    const p = await openJoin();
    await typeName(p, 'Asha', 'Rao');
    await p.tap('join-quiet-other-ways');
    expect(p.words()).toContain(START_WORDS.gymTitle);
    expect(p.has('join-quiet')).toBe(false);
    await p.tap('welcome-gym-back');
    await p.until(() => p.has('join-quiet'));
    expect(p.text()).toContain('Iron Paradise');
    expect(p.text()).toContain('Asha Rao');
  });
  it('"Continue without a gym", also after she typed a code: no gym is kept, and the setup goes on with no gym', async () => {
    const p = await openJoin();
    await p.tap('join-quiet-other-ways');
    await p.type(START_WORDS.codeLabel, 'BBB222');
    await later(p, 20_000);
    expect(peekPendingInvite()).toBe('BBB222');
    await p.tap('welcome-gym-none');
    await later(p, 1_000);
    expect(peekPendingInvite()).toBeNull();
    expect(p.words()).toContain(NAME_STEP);
    expect(p.text()).not.toMatch(/Bright Gym|Iron Paradise/);
  });
});

describe('still works: held join', () => {
  it('"Not your gym?" while a join is held: the held join, its check and the code go', async () => {
    const p = await openJoin();
    await typeName(p, 'Asha', 'Rao');
    await p.type('join-quiet-phone', ME);
    await p.tap('join-quiet-go');
    // WhatsApp opens and the app is still in front: the join is held, its check runs, and the page is still here.
    expect(srv.checks).toEqual([ME]);
    expect(useGymFirst.getState()).toMatchObject({ step: 'waiting', held: { code: 'IRONPA', joined: false } });
    expect(phone.storage.has(GYM_HELD_KEY)).toBe(true);
    expect(phone.storage.has(GYM_CHECK_KEY)).toBe(true);
    await p.tap('join-quiet-other-ways');
    expect(p.words()).toContain(START_WORDS.gymTitle);
    expect(useGymFirst.getState()).toMatchObject({ step: 'form', held: null, joined: null, start: null, number: '' });
    expect(peekPendingInvite()).toBeNull();
    await p.until(() => !phone.storage.has(GYM_HELD_KEY) && !phone.storage.has(GYM_CHECK_KEY));
    // The app does not look at that check any more, and nothing is joined later.
    const looks = srv.looks.length;
    await later(p, 60_000);
    expect(srv.looks).toHaveLength(looks);
    expect(srv.joins).toEqual([]);
  });
});

describe('the join page of a second gym (host: the app)', () => {
  const Second = (): ReactElement =>
    createElement(JoinQuiet, { code: 'BBB222', start: { first: 'Asha', last: 'Rao' }, fromGoogle: false, onOtherWays: () => undefined, here: useVerifyHere(), host: 'app' });
  const held = (joined: boolean): void =>
    useGymFirst.setState({
      host: 'app',
      step: 'waiting',
      start: { id: 'check-of-a', code: '654321', waNumber: '919999999999', waText: 'MettleUp code 654321.', expiresAt: Date.now() + 600_000 },
      joined: { code: 'AAA111', gymName: 'Gym A', firstName: 'Asha' },
      held: { v: 1, code: 'AAA111', gymName: 'Gym A', first: 'Asha', last: 'Rao', choice: { trainers: true, machines: false, messages: true }, joined, at: Date.now() },
    } as never);
  const openSecond = async (): Promise<Drawn> => {
    const p = draw(createElement(Second));
    page = p;
    await p.until(() => p.has('join-quiet'));
    return p;
  };
  it('a check for gym A waits and nothing is joined: the tap ends it, and the check of gym B starts with the number that she typed', async () => {
    held(false);
    const p = await openSecond();
    await p.type('join-quiet-phone', OTHER);
    await p.tap('join-quiet-go');
    expect(srv.checks).toEqual([OTHER]);
    expect(useGymFirst.getState()).toMatchObject({ step: 'waiting', held: { code: 'BBB222', joined: false }, number: OTHER });
    expect(useGymFirst.getState().start?.id).not.toBe('check-of-a');
    await later(p, 10_000);
    expect(srv.looks).not.toContain('check-of-a');
  });
  it('never: gym A is joined already: the tap for gym B does not stop it', async () => {
    held(true);
    const p = await openSecond();
    await p.type('join-quiet-phone', OTHER);
    await p.tap('join-quiet-go');
    expect(srv.checks).toEqual([]);
    expect(useGymFirst.getState()).toMatchObject({ step: 'waiting', start: { id: 'check-of-a' }, held: { code: 'AAA111', joined: true } });
  });
  it('the internet comes back: the line "No internet" on the page goes by itself', async () => {
    const p = await openSecond();
    await p.type('join-quiet-phone', ME);
    srv.offline = true;
    await p.tap('join-quiet-go');
    expect(p.words()).toContain('No internet. Connect and try again.');
    phone.setOnline(true);
    await p.settle();
    expect(p.text()).not.toMatch(/no internet/i);
    expect(p.has('join-quiet')).toBe(true);
    expect(p.words()).not.toContain(JOIN_QUIET_WORDS.offlineTitle);
  });
});

describe('R-1291: the kept page "Welcome back, {name}"', () => {
  const NAME = 'Welcome back, Priya';
  /** The app was closed on that page; `gym`: a scanned QR waits too. It is drawn as the root layout draws it. */
  const root = (look: number): ReactElement => {
    const Root = (): ReactElement => createElement(WelcomeScreen, { key: `${look}-${useOnboarding((s) => s.welcomeRound)}` });
    return createElement(Root);
  };
  /** The gym's colours change: the root layout makes the whole app afresh (its key is the colours' `epoch`). */
  const newColours = (p: Drawn): Promise<void> => p.redraw(root(2));
  const openKept = async (gym = false): Promise<Drawn> => {
    await saveWelcomeBack({ back: { firstName: 'Priya', workouts: 12, photoUrl: null, gymCode: null, gymName: 'Iron Paradise' }, profile: { name: 'Priya Sharma', gymName: 'Iron Paradise' } as never });
    newRunOfBackMark();
    srv.meta.set(ACCOUNT_KEY, JSON.stringify(ACCOUNT));
    useAccount.setState({ account: ACCOUNT as never });
    if (gym) setPendingInvite('IRONPA');
    const p = draw(root(1));
    page = p;
    return p;
  };
  const shownKept = async (): Promise<Drawn> => {
    const p = await openKept();
    await p.until(() => p.text().includes(NAME));
    await later(p, 1_000);
    return p;
  };
  /**
   * The question, answered by the test. The spinner comes before it: the app loads the part that asks in between, which
   * takes real time in the first test that needs it. So a test waits for `asked` before it answers or moves the clock.
   */
  const question = (): { asked: () => number; say: (a: unknown) => void } => {
    let count = 0;
    let say: (a: unknown) => void = () => undefined;
    const answer = new Promise<unknown>((r) => (say = r));
    srv.account = () => {
      count += 1;
      return answer;
    };
    return { asked: () => count, say: (a) => say(a) };
  };
  /** The erase after "reset": it waits for the test, as the question does. */
  const slowErase = (): { runs: () => number; end: () => void; fail: () => void } => {
    let runs = 0;
    let end: () => void = () => undefined;
    let fail: () => void = () => undefined;
    const done = new Promise<string[]>((r, bad) => {
      end = () => r([]);
      fail = () => bad(new Error('locked'));
    });
    srv.erase = () => {
      runs += 1;
      return done;
    };
    return { runs: () => runs, end: () => end(), fail: () => fail() };
  };
  const only = (p: Drawn): void => {
    expect(p.has('restore-settling')).toBe(true);
    expect(p.words()).toEqual([]);
    expect(p.has('join-quiet')).toBe(false);
  };

  it.each([false, true])('the server thinks: only the spinner, and Android Back does nothing; then the page (a scanned gym waits: %s)', async (gym) => {
    const q = question();
    const p = await openKept(gym);
    await p.until(() => q.asked() === 1);
    await later(p, 2_000);
    only(p);
    expect(phone.back()).toBe(true);
    await later(p, 500);
    only(p);
    q.say({ ok: true, data: { state: 'here' } });
    await p.until(() => p.has('join-quiet'));
    expect(p.has('restore-settling')).toBe(false);
    expect([srv.setUp, srv.joins]).toEqual([[], []]);
  });
  it('the answer is "reset": the spinner stays until the phone is empty, then the new member pages', async () => {
    srv.account = async () => ({ ok: true, data: { state: 'reset', at: 1000 } });
    const erase = slowErase();
    const p = await openKept(true);
    await p.until(() => erase.runs() === 1);
    await later(p, 8_000);
    only(p);
    srv.meta.clear();
    useAccount.setState({ account: null });
    erase.end();
    await p.until(() => p.has('sign-first'));
    expect(p.has('restore-settling')).toBe(false);
    expect(p.text()).not.toContain('Priya');
    expect(peekPendingInvite()).toBe('IRONPA');
  });
  it('the gym goes in the erase, so its colours draw the app afresh: the spinner stays until the phone is empty', async () => {
    srv.account = async () => ({ ok: true, data: { state: 'reset', at: 1000 } });
    const erase = slowErase();
    const p = await openKept();
    await p.until(() => erase.runs() === 1);
    srv.meta.clear();
    useAccount.setState({ account: null });
    await newColours(p);
    await later(p, 8_000);
    only(p);
    expect(phone.back()).toBe(true);
    erase.end();
    await p.until(() => p.has('sign-first'));
    expect([p.has('restore-settling'), erase.runs()]).toEqual([false, 1]);
  });
  it('never for good: the erase fails after the app was drawn afresh, and the kept page shows', async () => {
    srv.account = async () => ({ ok: true, data: { state: 'reset', at: 1000 } });
    const erase = slowErase();
    const p = await openKept();
    await p.until(() => erase.runs() === 1);
    await newColours(p);
    only(p);
    erase.fail();
    await p.until(() => p.text().includes(NAME));
    expect([p.has('restore-settling'), erase.runs()]).toEqual([false, 1]);
  });
  it("the gym's colours draw the app afresh after the answer: the page again, and no second question", async () => {
    const q = question();
    q.say({ ok: true, data: { state: 'here' } });
    const p = await shownKept();
    expect(q.asked()).toBe(1);
    await newColours(p);
    await p.until(() => p.text().includes(NAME));
    await later(p, 1_000);
    expect([q.asked(), p.has('restore-settling')]).toEqual([1, false]);
  });
  it('she signed in a moment ago, in this run of the app: her page is not a kept one, so a redraw asks nothing', async () => {
    const q = question();
    const p = await openKept();
    await p.until(() => q.asked() === 1);
    q.say({ ok: true, data: { state: 'here' } });
    await p.until(() => p.text().includes(NAME));
    newRunOfBackMark();
    await saveWelcomeBack({ back: { firstName: 'Priya', workouts: 12, photoUrl: null, gymCode: null, gymName: 'Iron Paradise' }, profile: { name: 'Priya Sharma', gymName: 'Iron Paradise' } as never });
    await newColours(p);
    await p.until(() => p.text().includes(NAME));
    await later(p, 1_000);
    expect(q.asked()).toBe(1);
  });
  it('no internet: the page after the 3 seconds of the question, and nothing goes', async () => {
    const erase = vi.fn(async () => []);
    srv.erase = erase;
    let asked = 0;
    srv.account = () => {
      asked += 1;
      return new Promise((r) => setTimeout(() => r({ ok: false, failure: 'offline' }), 3_000));
    };
    const p = await openKept();
    await p.until(() => asked === 1);
    await later(p, 2_900);
    only(p);
    await later(p, 200);
    await p.until(() => p.text().includes(NAME));
    expect(p.has('restore-settling')).toBe(false);
    expect(erase).not.toHaveBeenCalled();
  });

  it('the save fails, then Android Back saves it: "We could not save your setup" goes', async () => {
    const p = await shownKept();
    srv.saveFails = 1;
    await p.tap('join-quiet-later');
    await p.until(() => p.has('welcome-not-saved'));
    expect(p.words()).toContain(SETUP_NOT_SAVED.title);
    expect(phone.back()).toBe(true);
    await p.until(() => srv.setUp.length > 0);
    await later(p, 100);
    expect(srv.setUp).toHaveLength(1);
    expect(useStraightIn.getState().saveFailed).toBeNull();
    expect(p.has('welcome-not-saved')).toBe(false);
  });
  /** "Verify later" with a save that fails: "We could not save your setup" shows. */
  const notSaved = async (): Promise<Drawn> => {
    const p = await shownKept();
    srv.saveFails = 1;
    await p.tap('join-quiet-later');
    await p.until(() => p.has('welcome-not-saved'));
    expect(srv.saves).toBe(1);
    return p;
  };
  /** A slow phone: the next saves wait until the test lets them go. */
  const slowSave = (): (() => void) => {
    let go: () => void = () => undefined;
    srv.saveWait = new Promise<void>((r) => (go = r));
    return () => go();
  };
  it('two taps on "Try again" in one frame, then Android Back: one save, and the button is off until it ends', async () => {
    const p = await notSaved();
    const go = slowSave();
    const tap = p.byId('welcome-not-saved-retry').onPress as () => void;
    tap();
    tap();
    await p.until(() => srv.saves === 2);
    expect(p.byId('welcome-not-saved-retry').disabled).toBe(true);
    expect(phone.back()).toBe(true);
    await later(p, 1_000);
    expect(srv.saves).toBe(2);
    go();
    await p.until(() => srv.setUp.length > 0);
    await later(p, 100);
    expect([srv.saves, srv.setUp.length, p.has('welcome-not-saved')]).toEqual([2, 1, false]);
  });
  it('the save of Android Back fails too: the page stays, its button is free, and "Try again" works', async () => {
    const p = await notSaved();
    srv.saveFails = 1;
    expect(phone.back()).toBe(true);
    await p.until(() => srv.saves === 2);
    await later(p, 100);
    expect([p.has('welcome-not-saved'), p.byId('welcome-not-saved-retry').disabled]).toEqual([true, false]);
    await p.tap('welcome-not-saved-retry');
    await p.until(() => srv.setUp.length > 0);
    await later(p, 100);
    expect([srv.saves, p.has('welcome-not-saved')]).toEqual([3, false]);
  });

  it.each(['android', 'ios'] as const)('%s: no gym has her number: the whole note is on the page long enough to read it', async (os) => {
    phone.os = os;
    const p = await shownKept();
    const host = draw(createElement(LaterNoteHost));
    useGymFirst.setState({ triedNumber: ME, backFind: { gymName: 'Iron Paradise', first: 'Priya', last: '', choice: {} as never, route: { kind: 'none' } } });
    await p.until(() => useLaterNote.getState().note != null);
    await host.settle();
    const words = BACK_FIND_WORDS.none('+91 98765 00101');
    expect(host.words()).toEqual([words]);
    await later(host, Math.floor(words.length / 15) * 1000);
    expect(host.text()).toContain('If there is a MettleUp QR code at its front desk, scan it to join.');
    await later(host, 2_000);
    expect(host.words()).toEqual([]);
    host.unmount();
  });

  const foundOther = async (): Promise<Drawn> => {
    const p = await shownKept();
    useGymFirst.setState({
      triedNumber: ME,
      backFind: { gymName: 'Iron Paradise', first: 'Priya', last: 'Sharma', choice: {} as never, route: { kind: 'verified', gym: { gymId: 'g2', gymName: 'Bright Gym', joinCode: 'BBB222' } as never } },
    });
    await p.until(() => p.has('join-quiet-verified'));
    return p;
  };
  it('another gym has her number (fault 4): the link says "Skip for now", and it opens the app with no join', async () => {
    const p = await foundOther();
    expect(p.words()).toContain(JOIN_VERIFIED_WORDS.skipForNow);
    expect(p.text()).not.toContain(JOIN_QUIET_WORDS.notYourGym);
    await p.tap('join-quiet-other-ways');
    await p.until(() => srv.setUp.length > 0);
    expect([srv.setUp[0].gymName, srv.joins]).toEqual(['Iron Paradise', []]);
  });
  it('a verified join, and the save fails: Android Back saves it, and the app opens as for a verified member', async () => {
    const p = await foundOther();
    // The made-up answer of a test build: it joins with no WhatsApp proof.
    useGymFirst.setState({ qa: true });
    srv.saveFails = 1;
    await p.tap('join-quiet-go');
    await p.until(() => p.has('welcome-not-saved'));
    expect([srv.joins, srv.saves, useGymFirst.getState().landVerified]).toEqual([['BBB222'], 1, null]);
    expect(phone.back()).toBe(true);
    await p.until(() => srv.setUp.length > 0);
    await later(p, 100);
    expect([srv.saves, srv.setUp[0].gymName, useGymFirst.getState().landVerified]).toEqual([2, 'Bright Gym', 'Bright Gym']);
    expect([p.has('welcome-not-saved'), srv.joins]).toEqual([false, ['BBB222']]);
  });
  it('her proof is too old (fault 5): the form comes back and says why; nothing is joined', async () => {
    const p = await foundOther();
    await p.tap('join-quiet-go');
    await p.until(() => p.has('join-quiet'));
    expect(p.words()).toContain(GYM_FIRST_WORDS.verifyTooOld);
    expect(p.has('join-quiet-verified')).toBe(false);
    expect(srv.joins).toEqual([]);
  });
});
