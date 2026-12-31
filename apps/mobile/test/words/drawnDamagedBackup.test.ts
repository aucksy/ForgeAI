/**
 * R-1301 (row 6): the words of a full Google Drive and of a damaged backup, drawn on the two pages of Settings that show
 * them: "Google Drive backup" and "Restore from a backup". Before, the words were tested as rules and in the store; no
 * test drew a page with them.
 * Real here: the pages, backupStore.ts, drive.ts, backupOpen.ts and the ZIP reader. Stand-ins: Google's servers and
 * sign-in, the file picker, the phone's files (memIo.ts), and the database (it fails when a restore touches it).
 */
import { createElement, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { MemIo } from '../backup/memIo';

const h = vi.hoisted(() => ({
  io: null as unknown as MemIo,
  meta: new Map<string, string>(),
  /** Google answers "full" to everything that makes a file or folder. */
  full: false,
  /** The backup that is in Google Drive; null = none, and no folder. */
  inDrive: null as Uint8Array | null,
  /** The file that the member picks. */
  picked: '',
  asked: [] as string[],
}));

vi.mock('react-native', async () => {
  const { MemIo: Io, legacyFiles } = await import('../backup/memIo');
  h.io = new Io();
  return (await import('../helpers/draw')).nativePart({
    ...legacyFiles(() => h.io),
    downloadAsync: async (_url: string, uri: string) => {
      if (h.inDrive) h.io.put(uri, h.inDrive.slice());
      return { status: 200, uri };
    },
  });
});
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '1.0.0', extra: { googleWebClientId: 'made-up.apps.example.com' } } } }));
vi.mock('expo-document-picker', () => ({ getDocumentAsync: async () => ({ canceled: false, assets: [{ uri: h.picked }] }) }));
vi.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useNavigation: () => ({ setOptions: () => undefined }),
  usePathname: () => '/settings/backup',
  useRouter: () => ({}),
}));
vi.mock('@react-native-google-signin/google-signin', () => {
  const asha = { type: 'success', data: { user: { email: 'asha@example.com' } } };
  return {
    GoogleSignin: {
      configure: () => undefined,
      hasPlayServices: async () => true,
      signIn: async () => asha,
      signInSilently: async () => asha,
      getTokens: async () => ({ accessToken: 'made-up' }),
      signOut: async () => undefined,
    },
    isErrorWithCode: () => false,
    statusCodes: {},
  };
});
vi.mock('@/backup/backupIo', () => ({ deviceBackupIo: h.io }));
vi.mock('@/db', () => ({
  getDb: () => {
    throw new Error('the database was touched');
  },
  getMeta: async (k: string) => h.meta.get(k) ?? null,
  setMeta: async (k: string, v: string) => void h.meta.set(k, v),
}));
vi.mock('@/components/ui', async () => ({
  ...(await import('../helpers/draw')).kitPart(),
  askConfirm: async (o: { title: string }) => {
    h.asked.push(o.title);
    return false;
  },
}));
vi.mock('@/components/BubbleRoom', () => ({ BubbleRoom: () => null }));
vi.mock('@/lib/newDotsStore', () => {
  const none: never[] = [];
  return { markNewDotsSeen: () => undefined, useFeaturesAt: () => none };
});
vi.mock('@/lib/haptics', () => ({ success: () => undefined, warn: () => undefined, tap: () => undefined, thud: () => undefined }));
vi.mock('@/shop/JoinAgreement', () => ({ JoinAgreement: () => null }));
vi.mock('@/shop/useTermsAgreement', () => ({ useTermsAgreement: () => ({ ask: false, ticked: true, tick: () => undefined, check: async () => null }) }));
vi.mock('@/components/settings/PhotoBackupCard', () => ({ PhotoBackupCard: () => null }));
vi.mock('@/store/chatStore', () => ({ useChat: { getState: () => ({ load: async () => undefined }) } }));
vi.mock('@/store/dashboardStore', () => ({ useDashboard: { getState: () => ({ refresh: async () => undefined }) } }));
vi.mock('@/tracker/store/activeWorkoutStore', () => ({ useActiveWorkout: { getState: () => ({ hydrate: async () => undefined, active: null }) } }));

import DriveRestorePage from '@/app/settings/drive-restore';
import RestoreBackupPage from '@/app/settings/restore-backup';
import { utf8Encode, ZipWriter } from '@/backup/zipStore';
import { useBackup } from '@/store/backupStore';

import { draw, phone, type Drawn } from '../helpers/draw';

const FULL = 'Your Google Drive is full. Free some space in Drive, then try again.';
const DAMAGED = 'That backup file is damaged, so it can’t be restored. Nothing was changed. For help, write to contact@mettleup.fit.';
const NOT_OURS = 'That file isn’t a MettleUp backup, so nothing was changed. Pick the file that starts with “mettleup-backup”.';
const DRIVE_PAGE = [
  'Google Drive backup',
  'Bring back a Google Drive backup',
  'Looking in the Google Drive of asha@example.com. Bring your old backup to this phone.',
  'Find my Drive backup',
  'Unlink Google Drive',
];
const FILE_PAGE = [
  'Restore from a backup',
  'Choose a backup file made by MettleUp or the old ForgeAI app. You see what is inside before anything changes.',
  'Choose backup file',
];
const NO_BACKUP = new Uint8Array(64).fill(7);

let page: Drawn | null = null;
async function open(element: ReactElement): Promise<Drawn> {
  page = draw(element);
  await page.settle();
  return page;
}

beforeEach(() => {
  phone.reset();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  h.io.files.clear();
  h.meta.clear();
  Object.assign(h, { full: false, inDrive: null, picked: '', asked: [] });
  useBackup.setState({ ready: false, googleEmail: null, busy: false, found: null });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    if (init.method === 'POST' && h.full) {
      return new Response(JSON.stringify({ error: { code: 403, errors: [{ reason: 'storageQuotaExceeded' }] } }), { status: 403 });
    }
    if (init.method === 'POST') return new Response('{"id":"folder"}');
    if (!h.inDrive) return new Response('{"files":[]}');
    const made = new Date(Date.now() - 86_400_000).toISOString(); // yesterday, by the clock that the page reads
    const folders = decodeURIComponent(url).includes("name = 'MettleUp'");
    return new Response(JSON.stringify({ files: [folders ? { id: 'folder' } : { id: 'f1', name: `mettleup-backup-${made.slice(0, 10)}-100000.zip`, modifiedTime: made }] }));
  });
});
afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the page "Google Drive backup"', () => {
  it.each([
    ['Google says that the Drive is full', () => void (h.full = true), FULL],
    ['the backup in Drive is damaged', () => void (h.inDrive = NO_BACKUP), DAMAGED],
  ])('%s: the page says so, with no other button and no file to pick', async (_name, set, words) => {
    set();
    const p = await open(createElement(DriveRestorePage));
    await p.tap('Find my Drive backup');
    await p.until(() => !useBackup.getState().busy);
    expect(p.words()).toEqual([...DRIVE_PAGE, words]);
    // She is not asked to bring back something that can not be read, and the download is gone from the phone.
    expect(h.asked).toEqual([]);
    expect([...h.io.files.keys()]).toEqual([]);
  });
});

describe('the page "Restore from a backup"', () => {
  /** A backup file whose contents changed after it was saved. */
  async function damagedZip(uri: string): Promise<void> {
    const file = h.io.openWrite(uri);
    const zip = new ZipWriter(file);
    await zip.addBytes('backup.json', utf8Encode('{"format":"mettleup-backup","formatVersion":1}'));
    await zip.finish();
    file.close();
    const bytes = h.io.files.get(uri);
    if (!bytes) throw new Error('no file');
    bytes[60] ^= 1;
  }
  async function pick(uri: string): Promise<Drawn> {
    h.picked = uri;
    const p = await open(createElement(RestoreBackupPage));
    expect(p.words()).toEqual(FILE_PAGE);
    await p.tap('Choose backup file');
    return p;
  }

  it('a damaged backup file: the page says so, and only "Choose backup file" is there', async () => {
    await damagedZip('file:///cache/mettleup-backup-1.zip');
    const p = await pick('file:///cache/mettleup-backup-1.zip');
    expect(p.words()).toEqual([...FILE_PAGE, DAMAGED]);
  });

  it('a backup file whose end is missing (a download that stopped): the same words, not "Pick the file that starts with..."', async () => {
    const uri = 'file:///cache/mettleup-backup-2.zip';
    await damagedZip(uri);
    h.io.put(uri, (h.io.files.get(uri) as Uint8Array).slice(0, -30));
    const p = await pick(uri);
    expect(p.words()).toEqual([...FILE_PAGE, DAMAGED]);
  });

  it('a file that is no backup: the page says which file to pick', async () => {
    h.io.put('file:///cache/holiday.bin', NO_BACKUP);
    const p = await pick('file:///cache/holiday.bin');
    expect(p.words()).toEqual([...FILE_PAGE, NOT_OURS]);
  });
});
