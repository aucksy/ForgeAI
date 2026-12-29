/**
 * D-50 (R-1147): a phone with no older app version gets no upgrade news: no "New in this version" card, no
 * new-feature dots, no "it moved" note. This is true today; the test holds it.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const meta = new Map<string, string>();
vi.mock('@/db', () => ({
  getMeta: async (k: string) => meta.get(k) ?? null,
  setMeta: async (k: string, v: string) => void meta.set(k, v),
  getDb: () => ({}),
}));

import { litFeatures, seenOnFirstInstall } from '@/lib/newDots';
import { installMetEarlierVersion, WHATS_NEW, WHATS_NEW_LOG, whatsNewToShow } from '@/lib/whatsNew';

const current = WHATS_NEW_LOG[0].version;
const older = WHATS_NEW_LOG[1].version;

beforeEach(() => meta.clear());

describe('D-50: a new phone or a new install', () => {
  it('shows no upgrade card for the newest version', () => {
    expect(whatsNewToShow(current, null)).toBeNull();
  });
  it('met no earlier version, so no "it moved" note: nothing kept, or the same version kept', async () => {
    expect(await installMetEarlierVersion(current)).toBe(false);
    meta.set('whats_new_seen', current);
    expect(await installMetEarlierVersion(current)).toBe(false);
  });
  it('starts with every feature up to its version as seen, so no dot', () => {
    const now = new Date(2026, 11, 24, 12).getTime();
    const seen = seenOnFirstInstall(WHATS_NEW_LOG, current);
    expect(seen.length).toBeGreaterThan(0);
    expect(litFeatures({ log: WHATS_NEW_LOG, now, seen: new Set(seen) })).toEqual([]);
  });
});

describe('D-50: a phone that ran an older version', () => {
  it('shows the lines of the new version, and knows the older one', async () => {
    const lines = WHATS_NEW[current];
    expect(whatsNewToShow(current, older)).toEqual(lines && lines.length > 0 ? lines : null);
    expect(whatsNewToShow('0.50.0', '0.49.0')).toEqual(WHATS_NEW['0.50.0']);
    meta.set('whats_new_seen', older);
    expect(await installMetEarlierVersion(current)).toBe(true);
  });
});
