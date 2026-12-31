/**
 * R-1300 (row 7, G2d): a backup from Google Drive had workout reminders on, and this phone blocks notifications. After
 * the restore the question about it comes, in Settings and on the first pages; after a failed restore it does not.
 * Before, the tests only looked for the call in the source text: no test tapped "restore" and read the question.
 * Real here: the two pages, remindersAfterRestore.ts, confirmStore.ts and the app's own question sheet. Stand-ins: Google
 * Drive with the store that restores, the phone's permission, and the start of the app. Made-up member.
 */
import { createElement, Fragment, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  /** What the restore does after it put the settings of the backup back. */
  restore: 'ok' as 'ok' | 'fails' | 'untidy',
  remindersInBackup: true,
  /** The backup has a profile, so the app opens on it. */
  profile: true,
  status: 'welcome' as 'welcome' | 'ready',
  steps: [] as string[],
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-router', () => ({ useFocusEffect: () => undefined }));
vi.mock('@/components/ui', async () => ({ ...(await import('../helpers/draw')).kitPart(), askConfirm: (await import('@/components/ui/confirmStore')).askConfirm }));
// The app's own question sheet (ConfirmHost) with the kit's stand-in parts.
vi.mock('@/components/ui/Sheet', async () => ({ Sheet: (await import('../helpers/draw')).kitPart().Sheet }));
vi.mock('@/components/ui/GhostButton', async () => ({ GhostButton: (await import('../helpers/draw')).kitPart().GhostButton }));
vi.mock('@/components/ui/PrimaryButton', async () => ({ PrimaryButton: (await import('../helpers/draw')).kitPart().PrimaryButton }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, warn: () => undefined, tap: () => undefined, thud: () => undefined }));
vi.mock('@/shop/JoinAgreement', () => ({ JoinAgreement: () => null }));
vi.mock('@/shop/useTermsAgreement', () => ({ useTermsAgreement: () => ({ ask: false, ticked: true, tick: () => undefined, check: async () => null }) }));

// The phone: every notification of MettleUp is blocked, and the member says no to the phone's own question.
vi.mock('@/tracker/phone/reminders', () => ({ remindersBlockedBy: async () => 'all', refreshReminders: async () => undefined }));
vi.mock('@/tracker/services/workoutAlerts', () => ({ ensureAlertPermission: async () => void h.steps.push('the phone asks') }));
vi.mock('@/tracker/services/restAlertAccess', () => ({ openFixFor: () => void h.steps.push('the phone settings open') }));
vi.mock('@/tracker/phone/phonePrefs', () => ({ usePhonePrefs: { getState: () => ({ remindersOn: h.remindersInBackup }) } }));
vi.mock('@/onboarding/store/onboardingStore', () => ({
  useOnboarding: {
    getState: () => ({
      status: h.status,
      boot: async () => {
        h.steps.push('the app opens');
        h.status = h.profile ? 'ready' : 'welcome';
      },
    }),
  },
}));

// Google Drive, and the store that restores. As in the app, the settings of the backup are noted before the end, so a
// restore that fails later has noted them too.
vi.mock('@/cloud/drive', () => ({
  isDriveConfigured: () => true,
  peekNewestDriveBackup: async () => ({ id: 'f1', name: 'mettleup-backup.zip', modifiedTime: '2026-11-20T10:00:00.000Z', workouts: 412 }),
  signOutDrive: async () => undefined,
}));
vi.mock('@/store/backupStore', async () => {
  const { noteRestoredReminders } = await import('@/backup/remindersAfterRestore');
  const { RestoredUntidyError } = await import('@/cloud/backupWords');
  return {
    undoRestoreBody: () => '',
    useBackup: await (await import('../helpers/draw')).storePart({
      googleEmail: 'asha@example.com',
      busy: false,
      canUndoRestore: false,
      found: null,
      init: async () => undefined,
      linkGoogle: async () => 'asha@example.com',
      unlinkGoogle: async () => undefined,
      checkForBackup: async () => ({ found: true }),
      foundRemoves: async () => 0,
      clearFound: () => undefined,
      restoreFound: async () => {
        noteRestoredReminders({ 'forgeai-phone-prefs': { remindersOn: h.remindersInBackup } });
        if (h.restore === 'fails') throw new Error('the internet went away');
        if (h.restore === 'untidy') throw new RestoredUntidyError();
        return true;
      },
    }),
  };
});

// The rest of the two pages.
vi.mock('@/backup/renewPhotoCopies', () => ({ renewPhotoCopies: async () => undefined }));
vi.mock('@/components/settings/PhotoBackupCard', () => ({ PhotoBackupCard: () => null }));
vi.mock('@/components/settings/BackupFilePanels', () => ({ refreshAfterRestore: async () => undefined }));
vi.mock('@/store/chatStore', () => ({ useChat: { getState: () => ({ load: async () => undefined }) } }));
vi.mock('@/store/dashboardStore', () => ({ useDashboard: { getState: () => ({ refresh: async () => undefined }) } }));
vi.mock('@/store/settingsStore', async () => ({ useSettings: await (await import('../helpers/draw')).storePart({ unitSystem: 'metric' }) }));
vi.mock('@/tracker/store/activeWorkoutStore', () => ({ useActiveWorkout: { getState: () => ({ hydrate: async () => undefined, active: null }) } }));
vi.mock('@/tracker/services/historyExport', () => ({ countWorkouts: async () => 0, saveMyHistory: async () => ({ written: false }) }));
vi.mock('@/tracker/services/measurementsExport', () => ({ measurementsNote: () => null, saveMyMeasurements: async () => ({ kind: 'empty' }) }));
vi.mock('@/shop/gymStore', async () => ({ useGymShop: await (await import('../helpers/draw')).storePart({ link: null }) }));
vi.mock('@/store/accountStore', async () => ({ useAccount: await (await import('../helpers/draw')).storePart({ configured: false, ready: true, busy: false }) }));
vi.mock('@/onboarding/components/EraseForAnother', () => ({ EraseForAnother: () => null }));
vi.mock('@/onboarding/components/WelcomeParts', async () => {
  const { PrimaryButton } = (await import('../helpers/draw')).kitPart();
  return { GoogleG: () => null, OrangePill: PrimaryButton, OutlinePill: PrimaryButton };
});

import { noteRestoredReminders } from '@/backup/remindersAfterRestore';
import { DriveRestoreCard } from '@/components/settings/BackupCard';
import { ConfirmHost } from '@/components/ui/ConfirmSheet';
import { answerConfirm, useConfirmStore } from '@/components/ui/confirmStore';
import { WelcomeGoogle } from '@/onboarding/components/WelcomeGoogle';

import { draw, phone, type Drawn } from '../helpers/draw';

const TITLE = 'Your workout reminders are silent';
const QUESTION = [
  TITLE,
  'They were on in your backup, but this phone blocks notifications from MettleUp. Allow them to get your reminders.',
  'Open settings',
  'Not now',
];
const UNTIDY = 'Restored. Your history is back on this phone, but one small last step didn’t finish. Close MettleUp and open it again to finish it.';

let page: Drawn | null = null;
async function open(element: ReactElement): Promise<Drawn> {
  page = draw(createElement(Fragment, null, element, createElement(ConfirmHost)));
  await page.settle();
  return page;
}
/** The words of the question that stands over the page; [] when there is none. */
const question = (p: Drawn): string[] => (p.words().includes(TITLE) ? p.words().slice(p.words().indexOf(TITLE)) : []);

beforeEach(() => {
  phone.reset();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  Object.assign(h, { restore: 'ok', remindersInBackup: true, profile: true, status: 'welcome', steps: [] });
});
afterEach(() => {
  page?.unmount();
  page = null;
  const left = useConfirmStore.getState().request;
  if (left) answerConfirm(left.id, false);
  noteRestoredReminders({}); // a failed restore leaves its note
  vi.restoreAllMocks();
});

describe('Settings: "Bring back a Google Drive backup"', () => {
  /** Finds the backup and says yes to "Bring back your Drive backup?". */
  async function restore(): Promise<Drawn> {
    h.status = 'ready';
    const p = await open(createElement(DriveRestoreCard));
    await p.tap('Find my Drive backup');
    expect(p.words()).toContain('Bring back your Drive backup?');
    expect(question(p)).toEqual([]);
    await p.tap('Bring it back');
    return p;
  }

  it('after the restore the question comes, and its button opens the settings of the phone', async () => {
    const p = await restore();
    expect(p.words()).toContain('Your workouts are back on this phone. To keep them safe from now on, sign in on the “Backup and restore” page.');
    expect(question(p)).toEqual(QUESTION);
    expect(h.steps).toEqual(['the phone asks']);
    await p.tap('Open settings');
    expect(h.steps).toEqual(['the phone asks', 'the phone settings open']);
    expect(question(p)).toEqual([]);
  });

  it('a restore whose last small step did not finish: the data is back, so the question comes too', async () => {
    h.restore = 'untidy';
    const p = await restore();
    expect(p.words()).toContain(UNTIDY);
    expect(question(p)).toEqual(QUESTION);
  });

  it('a failed restore: its own words, and no question', async () => {
    h.restore = 'fails';
    const p = await restore();
    expect(p.words()).toContain('Could not bring back your backup. Nothing was changed. Check your internet and try again.');
    expect(question(p)).toEqual([]);
    expect(h.steps).toEqual([]);
  });

  it('the reminders were off in the backup: no question', async () => {
    h.remindersInBackup = false;
    const p = await restore();
    expect(question(p)).toEqual([]);
    expect(h.steps).toEqual([]);
  });
});

describe('the first pages: "Continue with Google"', () => {
  /** Signs in, finds the backup and restores it. The page remembers a found backup, also from the test before. */
  async function restore(): Promise<Drawn> {
    const none = (): void => undefined;
    const p = await open(createElement(WelcomeGoogle, { onName: none, gymCodeWaiting: false, keptWorkouts: 0, onContinue: none }));
    if (!p.has('welcome-google-restore')) await p.tap(p.words().includes('Continue with Google') ? 'Continue with Google' : 'Use another Google account');
    expect(p.words()).toContain('We found your backup from 20 Nov 2026 with 412 workouts. Bring it back to this phone?');
    expect(question(p)).toEqual([]);
    await p.tap('welcome-google-restore');
    return p;
  }

  it.each([
    ['after the restore', 'ok'],
    ['after a restore whose last small step did not finish', 'untidy'],
  ])('%s the app opens first, and then the question comes', async (_when, how) => {
    h.restore = how as typeof h.restore;
    const p = await restore();
    expect(h.steps).toEqual(['the app opens', 'the phone asks']);
    expect(question(p)).toEqual(QUESTION);
    await p.tap('Not now');
    expect(question(p)).toEqual([]);
    expect(h.steps).toEqual(['the app opens', 'the phone asks']);
  });

  it('a failed restore: its own words, the backup is still there to try again, and no question', async () => {
    h.restore = 'fails';
    const p = await restore();
    expect(p.words()).toContain('Could not restore your backup. Please try again.');
    expect(p.has('welcome-google-restore')).toBe(true);
    expect(question(p)).toEqual([]);
    expect(h.steps).toEqual([]);
  });

  it('a backup with no profile: the app is not open yet, so no question', async () => {
    h.profile = false;
    const p = await restore();
    expect(p.words()).toContain('Your workouts are back. Tap Next and add your name to carry on.');
    expect(question(p)).toEqual([]);
    expect(h.steps).toEqual(['the app opens']);
  });
});
