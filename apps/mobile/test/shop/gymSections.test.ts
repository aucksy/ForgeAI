import { describe, expect, it } from 'vitest';

import { GYM_SECTION_LABELS, gymSectionShown, gymSections, openingSection, requestOpens } from '../../src/shop/gymTab';

describe('the tabs of the Gym tab (F153; owner, 31 Dec 2026)', () => {
  it('Feed, Shop, My gym, in this order; no "Ranking"', () => {
    expect(gymSections(true, 'tab').map((s) => GYM_SECTION_LABELS[s])).toEqual(['Feed', 'Shop', 'My gym']);
    expect(gymSections(false, 'on')).toEqual(['feed', 'gym']);
  });
  it('a gym without a feed: "My gym" alone, or after the shop', () => {
    expect(gymSections(false)).toEqual(['gym']);
    expect(gymSections(true, 'none')).toEqual(['shop', 'gym']);
  });
  it('the first visit opens Feed, also with the switch off; later only for a member who shares', () => {
    expect(openingSection('tab', false)).toBe('feed');
    expect(openingSection('on', false)).toBe('feed');
    expect(openingSection('on', true)).toBe('feed');
    expect(openingSection('tab', true)).toBe('gym');
    expect(openingSection('none', false)).toBe('gym');
    expect(openingSection('none', true)).toBe('gym');
  });
  it("the member's tab holds while it is there; when it goes, \"My gym\" opens", () => {
    expect(gymSectionShown('gym', true, 'on')).toBe('gym');
    expect(gymSectionShown('shop', true, 'on')).toBe('shop');
    expect(gymSectionShown('shop', false, 'on')).toBe('gym');
    expect(gymSectionShown('feed', false, 'none')).toBe('gym');
  });
});

describe('a reminder or a What\'s new button opens one part of the Gym tab', () => {
  it('each request counts, so the same part asked twice still moves the tab; an answered one is gone', async () => {
    const { clearGymSectionRequest, requestGymSection, useGymSectionRequest } = await import('@/shop/gymSectionRequest');
    const n = useGymSectionRequest.getState().n;
    requestGymSection('gym');
    requestGymSection('gym');
    expect(useGymSectionRequest.getState()).toEqual({ want: 'gym', n: n + 2 });
    clearGymSectionRequest();
    // `n` stays: clearing is no new request.
    expect(useGymSectionRequest.getState()).toEqual({ want: null, n: n + 2 });
    requestGymSection('board');
    expect(useGymSectionRequest.getState().want).toBe('board');
    clearGymSectionRequest();
  });

  it('"Ranking" opens the page behind Feed; without Feed or without a ranking it opens "My gym"', () => {
    expect(requestOpens('board', 'tab', true)).toBe('ranking');
    expect(requestOpens('board', 'on', true)).toBe('ranking');
    expect(requestOpens('board', 'none', true)).toBe('gym');
    expect(requestOpens('board', 'on', false)).toBe('gym');
    expect((['feed', 'shop', 'gym'] as const).map((w) => requestOpens(w, 'none', false))).toEqual(['feed', 'shop', 'gym']);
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
