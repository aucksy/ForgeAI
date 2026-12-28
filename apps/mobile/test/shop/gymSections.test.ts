import { describe, expect, it } from 'vitest';

import { GYM_SECTION_LABELS, gymSectionShown, gymSections } from '../../src/shop/gymTab';

describe('the parts of the Gym tab (F153)', () => {
  it('Feed, My gym, Shop, in this order; no "Ranking"', () => {
    expect(gymSections(true, 'tab').map((s) => GYM_SECTION_LABELS[s])).toEqual(['Feed', 'My gym', 'Shop']);
    expect(gymSections(false, 'on')).toEqual(['feed', 'gym']);
  });
  it('a gym without a feed: "My gym" alone, or with the shop', () => {
    expect(gymSections(false)).toEqual(['gym']);
    expect(gymSections(true, 'none')).toEqual(['gym', 'shop']);
  });
  it('Feed opens first for a member who shares, "My gym" for all others, also with a shop', () => {
    expect(gymSectionShown(null, true, 'on')).toBe('feed');
    expect(gymSectionShown(null, true, 'tab')).toBe('gym');
    expect(gymSectionShown(null, true)).toBe('gym');
    expect(gymSectionShown(null, false)).toBe('gym');
  });
  it("the member's pick holds while that part is there", () => {
    expect(gymSectionShown('gym', true, 'on')).toBe('gym');
    expect(gymSectionShown('shop', true, 'on')).toBe('shop');
    expect(gymSectionShown('shop', false, 'on')).toBe('feed');
    expect(gymSectionShown('feed', false, 'none')).toBe('gym');
  });
});

describe('a reminder or a What\'s new button opens one part of the Gym tab', () => {
  it('each request counts, so the same part asked twice still moves the tab', async () => {
    const { requestGymSection, useGymSectionRequest } = await import('@/shop/gymSectionRequest');
    const n = useGymSectionRequest.getState().n;
    requestGymSection('gym');
    requestGymSection('gym');
    expect(useGymSectionRequest.getState()).toEqual({ want: 'gym', n: n + 2 });
    requestGymSection('board');
    // The leaderboard is gone: an old request for it opens "My gym".
    expect(useGymSectionRequest.getState().want).toBe('gym');
  });

  it('every What\'s new button to a gym page names its part; the plain "Open the Gym tab" news does not', async () => {
    const { WHATS_NEW_LOG } = await import('@/lib/whatsNew');
    const lines = WHATS_NEW_LOG.flatMap((e) => e.lines).filter((l) => l.go?.href === '/shop');
    const words = (s: string) => lines.find((l) => l.text.includes(s))?.go?.section;
    expect(words('a leaderboard of your gym')).toBe('board');
    expect(words('pause or renew your membership')).toBe('gym');
    expect(words('New "My membership" page')).toBe('gym');
    expect(words('The Gym tab now has 3 parts')).toBeUndefined();
  });
});
