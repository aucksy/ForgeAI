/**
 * R-1301: a line that names a button, a page or a folder names one that is there, and "saved" is said only when the app
 * knows it. These are the lines and the rows as the app's own code gives them; the same facts on a drawn page are in
 * drawnNamesThatExist.test.ts, test/onboarding/drawnJoin.test.ts and test/backup/driveBackup.test.ts.
 */
import { describe, expect, it, vi } from 'vitest';

import { DAMAGED_BACKUP as fileWords, NOT_A_BACKUP } from '@/backup/backupFormat';
import type { BackupIo } from '@/backup/backupIo';
import { driveBackupWords, openBackup } from '@/backup/backupOpen';
import { savedText } from '@/backup/backupText';
import { backupVersionWords, DAMAGED_BACKUP, driveStatusWords } from '@/cloud/backupWords';
import { parseSnapshot } from '@/cloud/snapshot';
import { settingsGroups } from '@/components/settings/settingsLines';

/** The rows of Settings on an Android phone and on an iPhone, by their titles. */
const rows = (iphone: boolean): string[] =>
  settingsGroups({ gymName: null, canAddGymLogo: false, hasHealth: false, coach: false, iphone }).flatMap((g) => g.rows.map((r) => r.title));

describe('words name only what is there', () => {
  it('the file of "Download my data" is ready, never "Saved": the save window gives no answer when it closes', () => {
    const t = savedText({ name: 'mettleup-backup-2026-12-30.zip', bytes: 2048, workouts: 3, photos: 1, photosLeftOut: 0 });
    expect(t).toMatch(/^Your file is ready: mettleup-backup-2026-12-30\.zip \(.+\): 3 workouts and 1 photo\. If you did not choose where to keep it, tap "Save the backup file" again\.$/);
    expect(t).not.toMatch(/\bSaved\b/);
    const left = savedText({ name: 'a.zip', bytes: 1, workouts: 1, photos: 2, photosLeftOut: 1 });
    expect(left).toContain(' 1 photo could not be read and was left out. If you did not choose');
  });

  it('a full Google Drive and a damaged backup do not send the member to "Back up now", a button that is not on that page', () => {
    expect(driveStatusWords(507, '')).toBe('Your Google Drive is full. Free some space in Drive, then try again.');
    expect(backupVersionWords('1', 1)).toBe(DAMAGED_BACKUP);
    expect(() => parseSnapshot('{')).toThrow(DAMAGED_BACKUP);
    expect(DAMAGED_BACKUP).toBe('That backup file is damaged, so it can’t be restored. Nothing was changed. For help, write to contact@mettleup.fit.');
  });

  it('a damaged backup, from Drive or from a file, says one thing; the Drive page never asks to pick a file', async () => {
    expect(fileWords).toBe(DAMAGED_BACKUP);
    expect(driveBackupWords(NOT_A_BACKUP)).toBe(DAMAGED_BACKUP);
    // A file that the phone cannot open at all.
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const io = {
      openRead: () => {
        throw new Error('no such file');
      },
    } as unknown as BackupIo;
    const opened = await openBackup(io, 'file:///cache/a.zip');
    warn.mockRestore();
    const why = opened.ok ? '' : opened.why;
    expect(why).toContain('Pick it again');
    expect(driveBackupWords(why)).toBe('MettleUp couldn’t open your backup. Nothing was changed. Try again.');
    expect(driveBackupWords('This backup was made by a newer MettleUp.')).toBe('This backup was made by a newer MettleUp.');
  });

  it('kilograms or pounds, and workout reminders: the rows that their lines name are in Settings', () => {
    expect(rows(false)).toEqual(expect.arrayContaining(['Units', 'Reminders']));
    expect(rows(true)).toContain('Units');
  });
});
