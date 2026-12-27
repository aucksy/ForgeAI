/**
 * R-1287 (find of 27 Dec 2026, film c4): the first visit to Profile showed a half empty page for a second, and then
 * everything moved down when the name, the numbers and the backup card came. It opens as one picture.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { PLACE_FAIL_MS, QUIET_MS } from '@/lib/firstView';
import { afterFirstView, onePicture } from '@/lib/useOnePicture';

const src = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8').replace(/\r\n/g, '\n');

describe('one picture', () => {
  it('shows when each part has its first answer, whatever the order', () => {
    for (let last = 0; last < 8; last++) {
      const known = Array.from({ length: 8 }, (_, i) => i !== last);
      expect(onePicture({ known, sinceMs: 1300 })).toBe('grey');
    }
    expect(onePicture({ known: Array(8).fill(true), sinceMs: 0 })).toBe('shown');
  });
  it('a quick phone sees no grey shapes', () => {
    expect(onePicture({ known: [false], sinceMs: QUIET_MS - 1 })).toBe('quiet');
    expect(onePicture({ known: [false], sinceMs: QUIET_MS })).toBe('grey');
  });
  it('a part that never answers does not hold the page', () => {
    expect(onePicture({ known: [true, false], sinceMs: PLACE_FAIL_MS })).toBe('shown');
  });
});

describe('the parts below the first view', () => {
  it('wait until the first view stands, then never again', async () => {
    const said: string[] = [];
    const below = afterFirstView();
    const read = below.ready.then(() => said.push('below'));
    await Promise.resolve();
    said.push('first');
    below.open();
    await read;
    await below.ready.then(() => said.push('next visit'));
    expect(said).toEqual(['first', 'below', 'next visit']);
  });
});

describe('Profile [source-text check: no test draws the page]', () => {
  const page = src('app/(tabs)/profile.tsx');
  it('waits for the four parts of the first view and not for those below it; a failed one counts', () => {
    const list = page.slice(page.indexOf('useOnePicture(['), page.indexOf(']);', page.indexOf('useOnePicture([')));
    for (const part of ['header != null || headerFailed', 'bars != null || chartFailed', 'hintKnown', 'backupKnown']) expect(list).toContain(part);
    // Film of 28 Dec 2026 (run 52153370850): with the parts below the first view in the list the page came 1 second later.
    for (const below of ['feedStatus', 'months', 'badges', 'goalKnown']) expect(list).not.toContain(below);
    expect(page).toContain('setGoalKnown(true);');
    expect(page).toContain('<BackupReminderCard onKnown={onBackupKnown} />');
  });
  it('reads the goal, the workouts, the months and the badges only after the first view stands', () => {
    // Film of 28 Dec 2026 (run 52173990307): read at the same time, they made the first view 0.6 seconds later.
    expect(page).toMatch(/below\.ready\n\s+\.then\(\(\) => readWithRetry\(\(\) => Promise\.all\(\[getFeedUpTo/);
    expect(page).toMatch(/below\.ready\n\s+\.then\(getTrainedMonths\)/);
    // Film of 28 Dec 2026 (run 52182505579): the goal reads the targets of the next workout; its line has a kept place.
    expect(page).toMatch(/below\.ready\n\s+\.then\(getTodayGoal\)/);
    expect(page).toMatch(/!goalKnown && todayMode && [^?]+\? <Skeleton width="100%" height=\{GOAL_PLACE\}/);
    expect(page).toContain('<BadgeShelfRow after={below.ready} />');
    expect(page).toMatch(/if \(phase === 'shown'\) below\.open\(\);/);
  });
  it('shows the grey shapes (profile-wait) while it waits, and nothing of the page', () => {
    expect(page).toContain('testID="profile-wait"');
    expect(page).toMatch(/<OnePicture phase=\{phase\}[^>]*<ProfileGrey \/>/);
  });
  it('the title and its buttons stand outside: Settings never waits', () => {
    expect(page.indexOf('<SettingsButton onPress')).toBeLessThan(page.indexOf('<OnePicture phase={phase}'));
  });
  it('the backup card tells it also when its read failed', () => {
    expect(src('components/BackupReminderCard.tsx')).toMatch(/\.catch\([^\n]+\n\s+\.finally\(\(\) => \{\n\s+if \(live\) onKnown\?\.\(\);/);
  });
});

describe('the grey shapes', () => {
  it('can be seen on the light look: a dark plate there, a white one on the dark look', () => {
    expect(src('components/ui/Skeleton.tsx')).toContain("backgroundColor: isLightLook() ? 'rgba(28, 25, 20, 0.07)' : 'rgba(255, 255, 255, 0.055)'");
  });
});
