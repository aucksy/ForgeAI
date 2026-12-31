/**
 * R-1303: a result that appears on a page is said to a screen reader one time, on Android and iPhone. The pages are
 * drawn for real (test/helpers/draw.ts) with the app's own useAnnounce; what is recorded here is what the phone itself
 * is told to say. A line that is also a live region is said two times on Android, so `live()` is read as well.
 * The servers, the files and the sign-in are made up.
 */
import { createElement, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SignInOutcome } from '@/store/accountStore';

const srv = vi.hoisted(() => ({
  /** Everything the phone was told to say, in order. */
  said: [] as string[],
  dataFile: { ok: true, files: 1 } as unknown,
  history: { written: false } as unknown,
  measurements: { kind: 'empty' } as unknown,
  /** The look in Google Drive; an Error is thrown. */
  drive: { found: false } as unknown,
  /** The account sign-ins that run: a test answers each one. */
  signIns: [] as ((o: SignInOutcome) => void)[],
  /** The answers of the gym search, and of the join of a member. */
  answers: [] as unknown[],
  join: 'in' as unknown,
}));

vi.mock('react-native', async () =>
  (await import('../helpers/draw')).nativePart({ AccessibilityInfo: { announceForAccessibility: (words: string) => void srv.said.push(words) } }),
);
vi.mock('@react-native-community/netinfo', async () => (await import('../helpers/draw')).netInfoPart());
vi.mock('expo-router', () => ({ useFocusEffect: () => undefined }));
vi.mock('@/components/ui', async () => ({ ...(await import('../helpers/draw')).kitPart(), askConfirm: async () => true }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, warn: () => undefined, tap: () => undefined }));
vi.mock('@/shop/JoinAgreement', () => ({ JoinAgreement: () => null }));
vi.mock('@/shop/useTermsAgreement', () => ({ useTermsAgreement: () => ({ ask: false, ticked: true, tick: () => undefined, check: async () => null }) }));

// The start-up error page.
vi.mock('@/onboarding/store/onboardingStore', async () => ({ useOnboarding: await (await import('../helpers/draw')).storePart({ bootError: null, retry: async () => undefined }) }));
vi.mock('@/onboarding/services/saveDataFile', () => ({ NO_DATA_FILE_MESSAGE: 'No data file found on this phone.', saveDataFile: async () => srv.dataFile }));

// The backup cards.
vi.mock('@/backup/remindersAfterRestore', () => ({ askAboutRestoredReminders: async () => undefined }));
vi.mock('@/backup/renewPhotoCopies', () => ({ renewPhotoCopies: async () => undefined }));
vi.mock('@/components/settings/PhotoBackupCard', () => ({ PhotoBackupCard: () => null }));
vi.mock('@/store/chatStore', () => ({ useChat: { getState: () => ({ load: async () => undefined }) } }));
vi.mock('@/store/dashboardStore', () => ({ useDashboard: { getState: () => ({ refresh: async () => undefined }) } }));
vi.mock('@/store/settingsStore', async () => ({ useSettings: await (await import('../helpers/draw')).storePart({ unitSystem: 'metric' }) }));
vi.mock('@/tracker/store/activeWorkoutStore', () => ({ useActiveWorkout: { getState: () => ({ hydrate: async () => undefined, active: null }) } }));
vi.mock('@/tracker/services/historyExport', () => ({ countWorkouts: async () => 0, saveMyHistory: async () => srv.history }));
vi.mock('@/tracker/services/measurementsExport', async (orig) => ({
  ...(await orig<typeof import('@/tracker/services/measurementsExport')>()),
  saveMyMeasurements: async () => srv.measurements,
}));
vi.mock('@/store/backupStore', async () => ({
  undoRestoreBody: () => '',
  useBackup: await (await import('../helpers/draw')).storePart({
    googleEmail: 'asha@example.com',
    busy: false,
    canUndoRestore: false,
    found: null,
    init: async () => undefined,
    checkForBackup: async () => {
      if (srv.drive instanceof Error) throw srv.drive;
      return srv.drive;
    },
    foundRemoves: async () => 0,
    restoreFound: async () => true,
  }),
}));

// The phone number page. Her WhatsApp is already verified (proofForSearch), so no WhatsApp step runs.
vi.mock('@/plan/memberPlanStore', () => ({ useMemberAccess: () => ({ why: 'off' }) }));
vi.mock('@/shop/TermsSheetParts', () => ({ FeatureSwitch: () => null, sheetText: () => ({}) }));
vi.mock('@/components/NumberPadDone', () => ({ WithPadDone: (p: { children: (id: string | undefined) => unknown }) => p.children(undefined) }));
vi.mock('@/onboarding/components/EraseForAnother', () => ({ EraseForAnother: () => null }));
vi.mock('@/onboarding/components/WelcomeParts', () => ({ TextLink: () => null }));
vi.mock('@/onboarding/components/WaCheckWaiting', () => ({ useWaCheck: () => ({ phase: 'checking', here: false }), WaCheckWaiting: () => null }));
vi.mock('@/cloud/restoreAsk', () => ({ useRestoreAsk: { getState: () => ({ open: false }) } }));
vi.mock('@/shop/findGymApi', () => ({
  afterFailedSearch: () => undefined,
  checkStatus: async () => null,
  dropLooseProof: () => undefined,
  proofForSearch: () => 'pass-1',
  startCheck: async () => ({ ok: false, problem: 'OTHER' }),
}));
vi.mock('@/onboarding/phoneSignInApi', () => ({
  findMe: async () => srv.answers.shift(),
  goStraightIn: async () => srv.join,
  notePicked: () => undefined,
  qaSignInAccount: () => false,
  qaSignInAnswer: () => null,
  qaSignInWait: () => false,
  straightInHeld: () => false,
}));
vi.mock('@/store/accountStore', async () => ({
  useAccount: await (await import('../helpers/draw')).storePart({
    configured: true,
    account: null,
    welcomeProfile: null,
    signIn: () => new Promise<SignInOutcome>((answer) => void srv.signIns.push(answer)),
  }),
}));

import { PHONE_ACCOUNT_WORDS } from '@/cloud/phoneAccount';
import { DRIVE_RESTORE_WORDS, DriveRestoreCard, SaveHistoryCard, SaveMeasurementsCard } from '@/components/settings/BackupCard';
import { bootFileWords, bootMessage } from '@/onboarding/bootFailure';
import { BootErrorScreen } from '@/onboarding/components/BootErrorScreen';
import { WelcomePhone } from '@/onboarding/components/WelcomePhone';
import { GYM_FIRST_WORDS } from '@/onboarding/gymFirst';
import { notFoundCard, signInFindWords, type SignInMatch } from '@/onboarding/phoneSignIn';

import { draw, phone, type Drawn } from '../helpers/draw';

let page: Drawn | null = null;
async function open(element: ReactElement): Promise<Drawn> {
  const p = draw(element);
  page = p;
  await p.settle();
  return p;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  phone.reset();
  Object.assign(srv, {
    said: [],
    dataFile: { ok: true, files: 1 },
    history: { written: false },
    measurements: { kind: 'empty' },
    drive: { found: false },
    signIns: [],
    answers: [],
    join: 'in',
  });
});
afterEach(() => {
  page?.unmount();
  page = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the page that shows when the app can not start', () => {
  it.each([
    ['one file', { ok: true, files: 1 }, bootFileWords(1)],
    ['two files', { ok: true, files: 2 }, bootFileWords(2)],
    ['no file', { ok: false, reason: 'no-file' }, 'No data file found on this phone.'],
    ['no sharing', { ok: false, reason: 'no-share' }, "This phone can't share files right now."],
  ])('"Save my data file", %s: the result shows and is said one time', async (_, answer, words) => {
    srv.dataFile = answer;
    const main = bootMessage({ stage: 'read', storageFull: false, detail: '' }).body;
    const p = await open(createElement(BootErrorScreen));
    expect(p.live()).toEqual([main]);
    expect(srv.said).toEqual([]);
    await p.tap('Save my data file');
    expect(p.words().filter((w) => w === words)).toHaveLength(1);
    expect(srv.said).toEqual([words]);
    expect(p.live()).toEqual([main]);
  });
});

describe('the backup cards', () => {
  it.each([
    ['Save my history', SaveHistoryCard, 'Nothing to save yet — log a workout first.'],
    ['Save my measurements', SaveMeasurementsCard, 'Nothing to save yet — log your body weight or a measurement first.'],
  ])('"%s": the note shows and is said one time', async (button, card, words) => {
    const p = await open(createElement(card));
    expect(srv.said).toEqual([]);
    await p.tap(button);
    expect(p.words().filter((w) => w === words)).toHaveLength(1);
    expect(srv.said).toEqual([words]);
    expect(p.live()).toEqual([]);
  });

  it('the Google Drive backup: the note and then the error are each said one time', async () => {
    const p = await open(createElement(DriveRestoreCard));
    expect(srv.said).toEqual([]);
    await p.tap('backup-card-restore');
    expect(p.words()).toContain(DRIVE_RESTORE_WORDS.nothing);
    expect(srv.said).toEqual([DRIVE_RESTORE_WORDS.nothing]);
    expect(p.live()).toEqual([]);

    const failed = 'Could not bring back your backup. Nothing was changed. Check your internet and try again.';
    srv.drive = new Error('no answer');
    await p.tap('backup-card-restore');
    expect(p.words()).toContain(failed);
    expect(srv.said).toEqual([DRIVE_RESTORE_WORDS.nothing, failed]);
    expect(p.live()).toEqual([]);

    srv.drive = { found: true };
    await p.tap('backup-card-restore');
    expect(srv.said).toEqual([DRIVE_RESTORE_WORDS.nothing, failed, DRIVE_RESTORE_WORDS.done]);
    expect(p.live()).toEqual([]);
  });
});

describe('the phone number page', () => {
  const den = (role: SignInMatch['role']): SignInMatch => ({ gymId: 'g1', gymName: 'Iron Den', joinCode: 'IRONDE', role, endsOn: null, pass: false, brand: null }) as SignInMatch;
  const none = (): void => undefined;
  const SAVED = { kind: 'signed-in', broughtBack: 0, note: null } as unknown as SignInOutcome;
  const NOT_SAVED = { kind: 'error', words: 'No answer from MettleUp.' } as unknown as SignInOutcome;
  const notSaved = `No answer from MettleUp. ${PHONE_ACCOUNT_WORDS.backupOff}`;

  /** The number is typed and the button tapped: the sign-in runs, and only the "Checking" line is a live region. */
  const go = async (p: Drawn): Promise<void> => {
    const before = [...srv.said];
    await p.type('welcome-phone-number', '9876500124');
    expect(p.live()).toEqual([]);
    await p.tap('welcome-phone-go');
    expect(p.live()).toEqual([GYM_FIRST_WORDS.checking]);
    expect(srv.said).toEqual(before);
  };
  const answer = async (p: Drawn, o: SignInOutcome): Promise<void> => {
    srv.signIns.shift()?.(o);
    await p.settle();
    expect(p.live()).toEqual([]);
  };
  const openPage = (): Promise<Drawn> => open(createElement(WelcomePhone, { initialName: 'Asha Rao', onPicked: none, onSetUp: none, onSkip: none }));

  it('a gym is found: the backup line and the result are each said one time', async () => {
    srv.answers = [{ ok: true, matches: [den('trainer')] }];
    const p = await openPage();
    await go(p);
    await answer(p, SAVED);
    expect(p.words()).toContain(PHONE_ACCOUNT_WORDS.savingOk);
    expect(p.has('welcome-phone-pick')).toBe(true);
    expect(srv.said).toEqual([PHONE_ACCOUNT_WORDS.savingOk, 'We found you: trainer at Iron Den.']);
  });

  it('no gym is found: the title of the card is said one time', async () => {
    srv.answers = [{ ok: true, matches: [] }];
    const p = await openPage();
    await go(p);
    await answer(p, SAVED);
    expect(p.words()).toContain(notFoundCard(null).title);
    expect(srv.said).toEqual([PHONE_ACCOUNT_WORDS.savingOk, notFoundCard(null).title]);
  });

  it('a join that failed: only the reason is said, not "We found you"', async () => {
    srv.answers = [{ ok: true, matches: [den('member')] }];
    srv.join = { words: 'Iron Den did not answer.' };
    const p = await openPage();
    await go(p);
    await answer(p, SAVED);
    expect(p.has('welcome-phone-pick')).toBe(true);
    expect(srv.said).toEqual([PHONE_ACCOUNT_WORDS.savingOk, 'Opening Iron Den…', 'Iron Den did not answer.']);
  });

  it('a second try with the same backup result says it again, and not while it runs', async () => {
    const failed = signInFindWords('SLOW');
    srv.answers = [{ ok: false, problem: 'SLOW' }, { ok: true, matches: [den('trainer')] }];
    const p = await openPage();
    await go(p);
    await answer(p, NOT_SAVED);
    expect(srv.said).toEqual([notSaved, failed]);
    await go(p);
    await answer(p, NOT_SAVED);
    expect(srv.said).toEqual([notSaved, failed, notSaved, 'We found you: trainer at Iron Den.']);
  });
});
