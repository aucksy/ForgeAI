/**
 * F153 Gym feed, task 2.15: a tap on the pop-up of likes (its route is `/shop/feed`, migration 0239) opens Feed in the Gym tab, also
 * when the app was closed. Serves "how the poster hears of likes", "still works: links into the Gym tab".
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { createElement as el } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => async () => (await import('../helpers/feedParts')).feedPhonePart({ useLocalSearchParams: () => ({}) }));
vi.mock('react-native', native);
vi.mock('expo-router', native);
vi.mock('expo-file-system/legacy', native);
vi.mock('@react-native-async-storage/async-storage', native);
vi.mock('@/shop/feed/feedQaSample', () => ({ feedSample: () => null, QA_GYM: '' }));
vi.mock('@/shop/feed/feedQaPictures', () => ({ QA_LOGO: '' }));
vi.mock('@/shop/membershipQa', () => ({ setQaFeedGym: () => undefined }));
vi.mock('@/theme/gymTheme', () => ({ redrawForLook: () => undefined, useGymTheme: { getState: () => ({}), setState: () => undefined } }));
vi.mock('@/tracker/services/volumeService', () => ({ getLiftedTotalsBetween: async () => [] }));

import FeedRoute from '@/app/shop/feed/index';
import { alertTapPath } from '@/lib/alertRoute';
import { feedTab } from '@/shop/feed/feedNow';
import type { FeedView } from '@/shop/feed/FeedPart';
import { clearGymSectionRequest, useGymSectionRequest } from '@/shop/gymSectionRequest';
import { gymSectionShown, gymTabReady, requestOpens } from '@/shop/gymTab';

import { draw } from '../helpers/draw';
import { went } from '../helpers/feedParts';

/** The part that the Gym tab shows for the request that waits, as ShopScreen.tsx decides it. */
const opens = (view: FeedView | null): string => {
  const to = requestOpens(useGymSectionRequest.getState().want!, feedTab(view), true);
  return to === 'ranking' ? to : gymSectionShown(to, true, feedTab(view));
};

beforeEach(() => {
  went.length = 0;
  clearGymSectionRequest();
});

describe('a tap on the pop-up of likes', () => {
  it('opens the Gym tab with Feed; the request waits for a tab that is not drawn yet (the app was closed)', async () => {
    expect(alertTapPath('/shop/feed')).toBe('/shop/feed');
    const page = draw(el(FeedRoute));
    await page.settle();
    expect(went).toEqual(['/shop']);
    expect(useGymSectionRequest.getState().want).toBe('feed');
    // The kept feed, one that is too old to show, and one that never came: Feed. A gym without a feed: "My gym".
    expect(opens({ kind: 'on' } as FeedView)).toBe('feed');
    expect(opens({ kind: 'loading' })).toBe('feed');
    expect(opens({ kind: 'closed', state: 'gym_off', wasOn: false })).toBe('gym');
    page.unmount();
  });

  it('the Gym tab is drawn only after the kept feed was read, or Feed would not be there for the request', () => {
    // (the phone's own gym was read, the member has a gym, the kept feed was read)
    expect(gymTabReady(true, true, false)).toBe(false);
    expect(gymTabReady(true, true, true)).toBe(true);
    // Without a gym nothing waits for a feed; before the gym is known nothing is drawn.
    expect(gymTabReady(true, false, false)).toBe(true);
    expect(gymTabReady(false, false, true)).toBe(false);
  });

  it('the server names this page', () => {
    expect(readFileSync(path.resolve(__dirname, '../../../../supabase/migrations/0239_gym_feed.sql'), 'utf8')).toContain("'/shop/feed'");
  });
});
