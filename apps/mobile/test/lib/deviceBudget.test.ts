/**
 * R-947 (family D-14): the phone reads its free space and how close Android's 25 MB backup is, so a
 * warning can come BEFORE anything is lost. Readings only: the words that show them wait for the
 * owner's yes on the picture.
 */
import { describe, expect, it } from 'vitest';

import { FREE_WARN_BYTES, freeSpaceLevel, warnFreeSpaceToday } from '@/lib/deviceBudget';
import { androidBackupFit, ANDROID_BACKUP_LIMIT, BACKUP_SAFE_TOTAL, MB } from '@/tracker/services/photoBackupPlan';

describe('R-947: free space on the phone', () => {
  it('warns under 300 MB free, never on an unknown reading', () => {
    expect(FREE_WARN_BYTES).toBe(300 * MB);
    expect(freeSpaceLevel(2000 * MB)).toBe('ok');
    expect(freeSpaceLevel(300 * MB)).toBe('ok');
    expect(freeSpaceLevel(299 * MB)).toBe('warn');
    expect(freeSpaceLevel(null)).toBe('unknown');
    expect(freeSpaceLevel(Number.NaN)).toBe('unknown');
  });

  it('warns at most once a day (never a banner that stays)', () => {
    expect(warnFreeSpaceToday('warn', null, '2026-12-09')).toBe(true);
    expect(warnFreeSpaceToday('warn', '2026-12-09', '2026-12-09')).toBe(false);
    expect(warnFreeSpaceToday('warn', '2026-12-08', '2026-12-09')).toBe(true);
    expect(warnFreeSpaceToday('ok', null, '2026-12-09')).toBe(false);
    expect(warnFreeSpaceToday('unknown', null, '2026-12-09')).toBe(false);
  });
});

describe("R-947: Android's 25 MB backup: the database decides", () => {
  it('fits: everything is backed up', () => {
    expect(androidBackupFit(10 * MB, 0)).toBe('ok');
  });

  it('past 22 MB the photos leave the backup first, the workouts stay', () => {
    expect(BACKUP_SAFE_TOTAL).toBe(22 * MB);
    expect(androidBackupFit(BACKUP_SAFE_TOTAL + 1, 0)).toBe('photos-out');
    expect(androidBackupFit(20 * MB, 3 * MB)).toBe('photos-out');
  });

  it('past 25 MB Android backs up nothing, the workouts included', () => {
    expect(ANDROID_BACKUP_LIMIT).toBe(25 * MB);
    expect(androidBackupFit(25 * MB + 1, 0)).toBe('too-big');
    expect(androidBackupFit(24 * MB, 2 * MB)).toBe('too-big');
  });
});
