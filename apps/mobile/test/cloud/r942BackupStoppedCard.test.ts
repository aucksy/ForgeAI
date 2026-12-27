/**
 * R-942 (owner, 9 Dec 2026: "Yes, build it"): the Home card "Your workouts are not being backed up".
 * Board: https://claude.ai/artifact/2m9Rd7TTM1BBzsrk97MEBq
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { ACCOUNT_WORDS } from '@/cloud/accountWords';
import { BACKUP_STOPPED_HIDE_DAYS, BACKUP_STOPPED_WORDS, backupStoppedDue, parseBackupStoppedHidden } from '@/cloud/backupStopped';
import { META_LEFT_OUT } from '@/backup/backupCoverage';
import { NOTICE_ORDER, pickNotice } from '@/lib/workoutNotices';

const DAY = 24 * 60 * 60 * 1000;
const src = (p: string) => readFileSync(join(__dirname, '..', '..', p), 'utf8');

/** The test link (app/qa-backup.tsx) with a build that has no 'backupStopped' stand-in. */
const link = vi.hoisted(() => ({ params: {} as Record<string, string>, went: [] as string[], writes: [] as string[], effects: [] as (() => void)[] }));
vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), useEffect: (run: () => void) => void link.effects.push(run) }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: { qaStandIns: ['google'] } } } }));
vi.mock('expo-secure-store', () => ({ deleteItemAsync: async () => void link.writes.push('secure') }));
vi.mock('expo-router', () => ({
  useLocalSearchParams: () => link.params,
  useRouter: () => ({ canGoBack: () => true, back: () => void link.went.push('back'), replace: () => void link.went.push('replace') }),
}));
vi.mock('@/db', () => ({ getMeta: async () => null, setMeta: async (k: string) => void link.writes.push(k) }));
vi.mock('@/db/oneStep', () => ({ inOneStep: (f: () => Promise<unknown>) => f() }));
vi.mock('@/db/writeQueue', () => ({ enqueueWrite: (f: () => Promise<unknown>) => f() }));
vi.mock('@/cloud/copySync', () => ({
  haltCopyAndWait: async () => void link.writes.push('halt'),
  noteScanFailure: async () => void link.writes.push('note'),
  scanFailure: async () => 'other',
  setCopyPaused: () => void link.writes.push('pause'),
}));
vi.mock('@/onboarding/restoreGate', () => ({ RESTORE_MARK_KEY: 'restore-mark' }));

describe('when the backup-stopped card shows', () => {
  it('shows only when the sign-in was lost', () => {
    expect(backupStoppedDue({ needsSignIn: true, hiddenUntil: null, now: 1 })).toBe(true);
    expect(backupStoppedDue({ needsSignIn: false, hiddenUntil: null, now: 1 })).toBe(false);
  });

  it('Not now hides it for 3 days, then it comes back while the sign-in is still lost', () => {
    expect(BACKUP_STOPPED_HIDE_DAYS).toBe(3);
    const now = 1_000 * DAY;
    const until = now + 3 * DAY;
    expect(backupStoppedDue({ needsSignIn: true, hiddenUntil: until, now: now + 2 * DAY })).toBe(false);
    expect(backupStoppedDue({ needsSignIn: true, hiddenUntil: until, now: until })).toBe(true);
  });

  it('a broken hide date never hides it', () => {
    expect(parseBackupStoppedHidden('')).toBeNull();
    expect(parseBackupStoppedHidden('abc')).toBeNull();
    expect(parseBackupStoppedHidden(null)).toBeNull();
    expect(parseBackupStoppedHidden('-5')).toBeNull();
    expect(parseBackupStoppedHidden('86400000')).toBe(86_400_000);
  });
});

describe('the words are the approved board, word for word', () => {
  it('title, body and both buttons', () => {
    expect(BACKUP_STOPPED_WORDS).toEqual({
      title: 'Your workouts are not being backed up',
      body: 'MettleUp lost your sign-in. Sign in again to keep saving your workouts to your account. They are safe on this phone.',
      signIn: 'Sign in again',
      notNow: 'Not now',
    });
  });
});

describe('its place on Home', () => {
  it('comes first after a tapped link, and never waits a day behind another closed notice', () => {
    // R-1099 F445: the verified card (an answer to the member's own verify) sits between the link and this one.
    expect(NOTICE_ORDER.indexOf('backupStopped')).toBe(2);
    expect(pickNotice({ backupStopped: true, whatsNew: true, safekeep: true }, null, '2026-12-09')).toBe('backupStopped');
    expect(pickNotice({ backupStopped: true }, '2026-12-09', '2026-12-09')).toBe('backupStopped');
  });

  it('the Workout tab draws it, and Sign in again opens Settings, Backup and restore', () => {
    expect(src('src/app/(tabs)/workout.tsx')).toMatch(/<BackupStoppedCard hidden=\{notice !== 'backupStopped'\}/);
    expect(src('src/components/BackupStoppedCard.tsx')).toContain("router.push('/settings/backup' as Href)");
  });

  it('its Not now date stays on this phone (named in the backup list)', () => {
    expect(META_LEFT_OUT.backup_stopped_hidden_until).toMatch(/Not now/);
  });
});

describe('Settings, Backup and restore after the sign-in was lost (owner yes, 9 Dec 2026)', () => {
  it('the words are the board frame SignInAgain, word for word', () => {
    expect(ACCOUNT_WORDS.signInAgainTitle).toBe('Sign in again');
    expect(ACCOUNT_WORDS.signInAgainBody).toBe(
      'Use the same phone number or Google account you used before. Your saved workouts are still in your account, and the workouts on this phone are safe.',
    );
  });

  it('a stored account with a lost sign-in says Sign in again, never "Signed in as" or the first-time title', () => {
    const card = src('src/components/settings/AccountCard.tsx');
    expect(card).toContain('const lost = account != null && status?.needsSignIn === true;');
    expect(card).toContain('{lost ? ACCOUNT_WORDS.signInAgainTitle : ACCOUNT_WORDS.cardTitle}');
    // R-1057 S1: the line names the way the stored account was made with (phone, Apple, or the board words).
    expect(card).toMatch(/\{lost \? \(\s*<Text style=\{body\(\)\}>\{signInAgainWords\(againWay\)\}<\/Text>\s*\) : \(/);
  });

  it('where Google sign-in cannot run (iPhone) the words name only the phone number', () => {
    expect(ACCOUNT_WORDS.signInAgainBodyPhoneOnly).toBe(
      'Use the same phone number you used before. Your saved workouts are still in your account, and the workouts on this phone are safe.',
    );
    expect(ACCOUNT_WORDS.signInAgainBodyPhoneOnly).not.toMatch(/Google/);
  });
});

describe('R-1343 (F490): one place writes the mark of a lost sign-in', () => {
  it('[source-text check] only cloud/accountMeta.ts writes it, one time, so every write is heard', () => {
    const root = join(__dirname, '..', '..', 'src');
    const found = (readdirSync(root, { recursive: true }) as string[])
      .filter((f) => /\.tsx?$/.test(f))
      .flatMap((f) => (readFileSync(join(root, f), 'utf8').match(/setMeta\(NEEDS_SIGN_IN_KEY/g) ?? []).map(() => f.replace(/\\/g, '/')));
    expect(found).toEqual(['cloud/accountMeta.ts']);
  });
});

describe('the test link in a build without its stand-in (every store build)', () => {
  it.each([
    ['lost=1', { lost: '1' }],
    ['lost=0', { lost: '0' }],
    ['lost=1&after=1', { lost: '1', after: '1' }],
    ['lost=0&after=1', { lost: '0', after: '1' }],
    ['lost=1&reinstall=1&after=1', { lost: '1', reinstall: '1', after: '1' }],
  ])('%s writes nothing, now or later, and goes back', async (_name, params) => {
    Object.assign(link, { params, went: [], writes: [], effects: [] });
    const { default: QaBackup } = await import('@/app/qa-backup');
    const later = vi.spyOn(globalThis, 'setTimeout');
    try {
      QaBackup();
      for (const run of link.effects) run();
      await Promise.resolve();
      await Promise.resolve();
      expect(link.went).toEqual(['back']);
      expect(link.writes).toEqual([]);
      expect(later).not.toHaveBeenCalled();
    } finally {
      later.mockRestore();
    }
  });
});
