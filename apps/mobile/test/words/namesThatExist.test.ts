/**
 * R-1301: a line that names a button, a page or a folder names one that is there, and "saved" is said only when the app
 * knows it. Each test reads the words and the place they name, so the two cannot drift apart again.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { DAMAGED_BACKUP as fileWords, NOT_A_BACKUP } from '@/backup/backupFormat';
import { driveBackupWords } from '@/backup/backupOpen';
import { savedText } from '@/backup/backupText';
import { DAMAGED_BACKUP } from '@/cloud/backupWords';
import { settingsGroups } from '@/components/settings/settingsLines';

const SRC = join(__dirname, '../../src');
const src = (p: string): string => readFileSync(join(SRC, p), 'utf8');
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
/** The rows of Settings on an Android phone and on an iPhone, by their titles. */
const rows = (iphone: boolean): string[] =>
  settingsGroups({ gymName: null, canAddGymLogo: false, hasHealth: false, coach: false, iphone }).flatMap((g) => g.rows.map((r) => r.title));

describe('words name only what is there', () => {
  it('the file of "Download my data" is ready, never "Saved": the save window gives no answer when it closes', () => {
    const t = savedText({ name: 'mettleup-backup-2026-12-30.zip', bytes: 2048, workouts: 3, photos: 1, photosLeftOut: 0 });
    expect(t).toMatch(/^Your file is ready: mettleup-backup-2026-12-30\.zip \(.+\): 3 workouts and 1 photo\. If you did not choose where to keep it, tap "Save the backup file" again\.$/);
    expect(t).not.toMatch(/\bSaved\b/);
    expect(src('components/settings/BackupFilePanels.tsx')).toContain("'Save the backup file'");
    const left = savedText({ name: 'a.zip', bytes: 1, workouts: 1, photos: 2, photosLeftOut: 1 });
    expect(left).toContain(' 1 photo could not be read and was left out. If you did not choose');
  });

  it('only the Profile card that has a "Back up now" button says these words', () => {
    const saying = files(SRC)
      .filter((p) => /(['"`])(?:(?!\1).)*Back up now/.test(readFileSync(p, 'utf8').replace(/\/\*[^]*?\*\/|\/\/.*$/gm, '')))
      .map((p) => p.slice(SRC.length + 1).replace(/\\/g, '/'));
    expect(saying).toEqual(['onboarding/gymFirst.ts']);
  });

  it('a damaged backup, from Drive or from a file, says one thing; the Drive page never asks to pick a file', () => {
    expect(fileWords).toBe(DAMAGED_BACKUP);
    expect(src('store/backupStore.ts')).toContain('throw new PlainError(driveBackupWords(opened.why));');
    expect(driveBackupWords(NOT_A_BACKUP)).toBe(DAMAGED_BACKUP);
    const cannotOpen = src('backup/backupOpen.ts').match(/CANNOT_OPEN = '([^']+)'/)?.[1] ?? '';
    expect(cannotOpen).toContain('Pick it again');
    expect(driveBackupWords(cannotOpen)).toBe('MettleUp couldn’t open your backup. Nothing was changed. Try again.');
    expect(driveBackupWords('This backup was made by a newer MettleUp.')).toBe('This backup was made by a newer MettleUp.');
  });

  it('kilograms or pounds: the row is in Settings', () => {
    const step = src('onboarding/components/WelcomeScreen.tsx').match(/1: \{ title: 'Kilograms or pounds\?', sub: '([^']+)' \}/);
    expect(step?.[1]).toBe('The app shows every weight in the one you pick. You can change it in Settings.');
    expect(rows(false)).toContain('Units');
    expect(rows(true)).toContain('Units');
  });

  it('workout reminders: the row is in Settings', () => {
    expect(src('tracker/phone/reminders.ts')).toContain("description: 'On the days and at the time you chose in Settings → Reminders',");
    expect(rows(false)).toContain('Reminders');
  });

  it('workout sounds: the rest sound is the one the member picked, so the row names no bell', () => {
    expect(src('tracker/components/WorkoutPrefsCard.tsx')).toContain('caption="A sound when rest is over, a chime for a new record"');
  });
});
