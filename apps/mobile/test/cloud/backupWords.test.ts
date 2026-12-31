/**
 * Audit C9-8 to C9-14: a Google Drive backup or restore problem reaches the member as plain words
 * with a next step. The developer text (SHA-1, OAuth client, Google's JSON, SQLite's message)
 * only goes to the log.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  backupVersionWords,
  DAMAGED_BACKUP,
  DRIVE_NO_INTERNET,
  DRIVE_NOT_IN_THIS_VERSION,
  DRIVE_SIGN_IN_AGAIN,
  DriveError,
  driveStatusWords,
  PlainError,
  RestoredUntidyError,
  shownBackupError,
  welcomeDriveError,
} from '@/cloud/backupWords';
import { parseSnapshot } from '@/cloud/snapshot';

const DEVELOPER_WORDS = /SHA-?1|OAuth|com\.forgeai|Google Cloud|\(\d{3}\)|\{|error_description|DEVELOPER_ERROR/i;

afterEach(() => vi.restoreAllMocks());

describe('Drive web replies become plain words', () => {
  it('a 401 or 403 asks the member to sign in again, naming the buttons on the card', () => {
    expect(driveStatusWords(401, '{"error":{"code":401}}')).toBe(
      'Google Drive needs you to sign in again. Go to Settings → "Backup and restore". Tap "Unlink Google Drive", then "Find my Drive backup".',
    );
    expect(driveStatusWords(403, '{"error":{"reason":"insufficientPermissions"}}')).toContain('sign in again');
  });

  it('a full Drive says so, whether Google sends 403 storageQuotaExceeded or 507', () => {
    const full = 'Your Google Drive is full. Free some space in Drive, then try again.';
    expect(driveStatusWords(403, '{"error":{"errors":[{"reason":"storageQuotaExceeded"}]}}')).toBe(full);
    expect(driveStatusWords(507, '')).toBe(full);
  });

  it('a rate limit asks to wait; anything else is the internet line', () => {
    expect(driveStatusWords(429, '')).toContain('Wait a minute');
    expect(driveStatusWords(403, '{"reason":"userRateLimitExceeded"}')).toContain('Wait a minute');
    expect(driveStatusWords(500, 'Internal error')).toBe('Couldn’t reach Google Drive. Check your internet and try again.');
  });

  it('no line carries a status code, JSON or developer word', () => {
    for (const [s, b] of [[401, ''], [403, 'storageQuotaExceeded'], [429, ''], [500, '{}'], [404, '']] as const) {
      expect(driveStatusWords(s, b)).not.toMatch(DEVELOPER_WORDS);
    }
    expect(DRIVE_NOT_IN_THIS_VERSION).not.toMatch(DEVELOPER_WORDS);
    expect(DRIVE_NOT_IN_THIS_VERSION).toContain('Save my history');
  });
});

describe('the developer detail goes to the log only', () => {
  it('a DriveError logs its detail with [ForgeErr] and shows only its message', () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const e = new DriveError(DRIVE_NOT_IN_THIS_VERSION, 'DEVELOPER_ERROR: add the SHA-1');
    expect(log).toHaveBeenCalledWith('[ForgeErr] drive: DEVELOPER_ERROR: add the SHA-1');
    expect(shownBackupError(e, 'fallback', 'link')).toBe(DRIVE_NOT_IN_THIS_VERSION);
  });

  it('a raw SQLite or file error shows the fixed fallback, and is logged', () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const raw = new Error('SQLITE_FULL: database or disk is full');
    expect(shownBackupError(raw, 'Could not restore. Nothing was changed.', 'restore')).toBe('Could not restore. Nothing was changed.');
    expect(log).toHaveBeenCalledWith('[ForgeErr] backup: restore failed', raw);
  });

  it('a PlainError (already plain words) is shown as it is', () => {
    expect(shownBackupError(new PlainError('Plain.'), 'fallback', 'x')).toBe('Plain.');
  });
});

describe('R-1145: every next step in these lines is there', () => {
  const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');

  it('the two buttons of the sign-in line are the labels on the backup page', () => {
    const card = src('components/settings/BackupCard.tsx');
    expect(card).toContain('label="Unlink Google Drive"');
    expect(card).toContain("button: 'Find my Drive backup'");
    expect(DRIVE_SIGN_IN_AGAIN).toContain('"Unlink Google Drive", then "Find my Drive backup"');
  });

  it('a restore with one step open says that the history is back, and to open the app again', () => {
    expect(new RestoredUntidyError().message).toBe(
      'Restored. Your history is back on this phone, but one small last step didn’t finish. Close MettleUp and open it again to finish it.',
    );
  });

  it('on the welcome: two lines of its own, and neither names Settings', () => {
    const again = welcomeDriveError(new DriveError(DRIVE_SIGN_IN_AGAIN), 'fallback', 'x');
    expect(again).toEqual({ words: 'Sign in with Google again, and we look for your backup.', signInAgain: true });
    const never = welcomeDriveError(new DriveError(DRIVE_NOT_IN_THIS_VERSION), 'fallback', 'x');
    expect(never).toEqual({
      words: 'Google Drive does not work in this version of MettleUp. For help with your backup, write to contact@mettleup.fit.',
      signInAgain: false,
    });
    for (const r of [again, never]) expect(r.words).not.toMatch(/Settings/);
  });

  it('on the welcome: any other fault keeps its line, and "Restore my backup" stays', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(welcomeDriveError(new DriveError(DRIVE_NO_INTERNET), 'fallback', 'x')).toEqual({ words: DRIVE_NO_INTERNET, signInAgain: false });
    expect(welcomeDriveError(new Error('raw'), 'fallback', 'x')).toEqual({ words: 'fallback', signInAgain: false });
    expect(src('onboarding/components/WelcomeGoogle.tsx')).toMatch(/setPhase\(said\.signInAgain \? \{ kind: 'idle' \} : \{ kind: 'found', file \}\)/);
  });
});

describe('C9-14: an older backup restores; a newer one says what to do', () => {
  const envelope = (v: unknown): string => JSON.stringify({ app: 'forgeai', schema_version: v, exported_at: '2026-01-01T00:00:00Z', tables: {} });

  it('the words', () => {
    expect(backupVersionWords(1, 1)).toBeNull();
    expect(backupVersionWords(0, 1)).toBeNull();
    expect(backupVersionWords(2, 1)).toBe('This backup was made by a newer MettleUp. Update MettleUp from the Play Store, then restore again.');
    expect(backupVersionWords('1', 1)).toBe(DAMAGED_BACKUP);
    // R-1301: no button "Back up now" stands on these pages, and nothing was written yet.
    expect(DAMAGED_BACKUP).toBe('That backup file is damaged, so it can’t be restored. Nothing was changed. For help, write to contact@mettleup.fit.');
    expect(() => parseSnapshot('{ not json')).toThrow(DAMAGED_BACKUP);
  });

  it('parseSnapshot takes an older backup and refuses a newer one with the update step', () => {
    expect(parseSnapshot(envelope(0)).schema_version).toBe(0);
    expect(() => parseSnapshot(envelope(99))).toThrow('Update MettleUp from the Play Store');
    expect(() => parseSnapshot(envelope(99))).toThrow(PlainError);
    expect(() => parseSnapshot('not json')).toThrow(PlainError);
  });
});
