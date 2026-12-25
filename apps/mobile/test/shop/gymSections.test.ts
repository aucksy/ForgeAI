import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { GYM_SECTION_LABELS, gymSectionShown, gymSections } from '../../src/shop/gymTab';

const read = (p: string): string => readFileSync(join(__dirname, '..', '..', 'src', p), 'utf8').replace(/\r\n/g, '\n');

describe('the Gym tab has its own tabs (R-225)', () => {
  it('My gym first and opened first, then Shop, then Ranking', () => {
    expect(gymSections(true).map((s) => GYM_SECTION_LABELS[s])).toEqual(['My gym', 'Shop', 'Ranking']);
    expect(gymSectionShown(null, true)).toBe('gym');
    expect(gymSectionShown('shop', true)).toBe('shop');
  });
  it('no shop: My gym opens first and Shop is not offered', () => {
    expect(gymSections(false)).toEqual(['gym', 'board']);
    expect(gymSectionShown(null, false)).toBe('gym');
    expect(gymSectionShown('shop', false)).toBe('gym');
  });
  it("the member's pick holds", () => {
    expect(gymSectionShown('board', true)).toBe('board');
    expect(gymSectionShown('gym', false)).toBe('gym');
  });
});

describe('a reminder or a What\'s new button opens one part of the Gym tab', () => {
  it('each request counts, so the same part asked twice still moves the tab', async () => {
    const { requestGymSection, useGymSectionRequest } = await import('@/shop/gymSectionRequest');
    const n = useGymSectionRequest.getState().n;
    requestGymSection('gym');
    requestGymSection('gym');
    expect(useGymSectionRequest.getState()).toEqual({ want: 'gym', n: n + 2, memberId: null });
    requestGymSection('board');
    expect(useGymSectionRequest.getState().want).toBe('board');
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

describe('R-1159: a request is used one time, and only by the member it was made for', () => {
  const load = () => import('@/shop/gymSectionRequest');

  it('the member it names takes it once; the count stays, so no screen moves', async () => {
    const { requestGymSection, takeGymSection, useGymSectionRequest } = await load();
    requestGymSection('shop', 'm1');
    const n = useGymSectionRequest.getState().n;
    expect(takeGymSection('m1')).toBe('shop');
    expect(takeGymSection('m1')).toBeNull();
    expect(useGymSectionRequest.getState().n).toBe(n);
  });
  it("another gym's member never gets it, and it is gone after that", async () => {
    const { requestGymSection, takeGymSection } = await load();
    requestGymSection('shop', 'm1');
    expect(takeGymSection('m2')).toBeNull();
    expect(takeGymSection('m1')).toBeNull();
  });
  it('cleared by a leave: the same gym joined again opens on My gym', async () => {
    const { clearGymSection, requestGymSection, takeGymSection } = await load();
    requestGymSection('shop', 'm1');
    clearGymSection();
    expect(takeGymSection('m1')).toBeNull();
  });
  it('a request with no member is taken by any member', async () => {
    const { requestGymSection, takeGymSection } = await load();
    requestGymSection('gym');
    expect(takeGymSection('m7')).toBe('gym');
  });
});

describe('R-1159: the ways into the Gym tab (source)', () => {
  it('a join and a leave both forget the request', () => {
    const store = read('shop/gymStore.ts');
    for (const name of ['setLink', 'unlink']) {
      const start = store.search(new RegExp(`^      ${name}: `, 'm'));
      const body = store.slice(start, store.indexOf('\n      },', start));
      expect(start, name).toBeGreaterThan(0);
      expect(body, name).toMatch(/clearGymSection\(\);\n\s*set\(\{ \.\.\.EMPTY_GYM_BLOB/);
    }
  });
  it('an old What\'s new button and the plan card ask for My gym', () => {
    expect(read('components/WhatsNewList.tsx')).toContain("requestGymSection(l.go?.section ?? 'gym')");
    expect(read('shop/PlanEndsCard.tsx')).toMatch(/requestGymSection\('gym'\);\s*router\.push\('\/shop'\);/);
  });
  it('the note about the shop shows once, on My gym, before its cards', () => {
    const screen = read('shop/ShopScreen.tsx');
    expect(screen.split('HINT_TEXT.shopInGym').length).toBe(2);
    expect(screen.indexOf('HINT_TEXT.shopInGym')).toBeLessThan(screen.indexOf('<GymReadyGate key'));
    expect(screen).toContain('takeGymSection(link.memberId)');
    expect(screen).toContain('[asked, link.memberId]');
  });
});
