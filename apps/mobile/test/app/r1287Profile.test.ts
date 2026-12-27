/**
 * R-1287 (find of 27 Dec 2026, film c4): the first visit to Profile showed a half empty page for a second, and then
 * everything moved down when the name, the numbers and the backup card came. It opens as one picture.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { PLACE_FAIL_MS, QUIET_MS } from '@/lib/firstView';
import { onePicture } from '@/lib/useOnePicture';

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

describe('Profile [source-text check: no test draws the page]', () => {
  const page = src('app/(tabs)/profile.tsx');
  it('waits for all eight parts; a failed one counts', () => {
    const list = page.slice(page.indexOf('useOnePicture(['), page.indexOf(']);', page.indexOf('useOnePicture([')));
    for (const part of ['header != null || headerFailed', 'bars != null || chartFailed', "feedStatus !== 'loading'", 'months != null', 'goalKnown', 'hintKnown', 'backupKnown', 'badgesKnown']) expect(list).toContain(part);
    expect(page).toContain('setGoalKnown(true);');
    expect(page).toContain('<BackupReminderCard onKnown={onBackupKnown} />');
    expect(page).toContain('<BadgeShelfRow onKnown={onBadgesKnown} />');
  });
  it('shows the grey shapes (profile-wait) while it waits, and nothing of the page', () => {
    expect(page).toContain('testID="profile-wait"');
    expect(page).toMatch(/<OnePicture phase=\{phase\}[^>]*<ProfileGrey \/>/);
  });
  it('the title and its buttons stand outside: Settings never waits', () => {
    expect(page.indexOf('<SettingsButton onPress')).toBeLessThan(page.indexOf('<OnePicture phase={phase}'));
  });
  it('the two cards tell it also when their read failed', () => {
    for (const f of ['tracker/components/profile/BadgeShelf.tsx', 'components/BackupReminderCard.tsx']) expect(src(f)).toMatch(/\.catch\([^\n]+\n\s+\.finally\(\(\) => \{\n\s+if \(live\) onKnown\?\.\(\);/);
  });
});

describe('the grey shapes', () => {
  it('can be seen on the light look: a dark plate there, a white one on the dark look', () => {
    expect(src('components/ui/Skeleton.tsx')).toContain("backgroundColor: isLightLook() ? 'rgba(28, 25, 20, 0.07)' : 'rgba(255, 255, 255, 0.055)'");
  });
});
