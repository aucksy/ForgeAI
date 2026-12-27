import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

// The gym store saves to the phone: an in-memory stand-in.
vi.mock('@react-native-async-storage/async-storage', () => {
  const mem = new Map<string, string>();
  return {
    default: {
      getItem: async (k: string) => mem.get(k) ?? null,
      setItem: async (k: string, v: string) => void mem.set(k, v),
      removeItem: async (k: string) => void mem.delete(k),
    },
  };
});

import { GYM_SECTION_LABELS, gymSectionShown, gymSections } from '../../src/shop/gymTab';

describe('the Gym tab has its own tabs (R-225)', () => {
  it('F435 (R-1345): My gym first and opened first when the shop is on, then Shop, then Ranking', () => {
    expect(gymSections(true).map((s) => GYM_SECTION_LABELS[s])).toEqual(['My gym', 'Shop', 'Ranking']);
    expect(gymSectionShown(null, true)).toBe('gym');
  });
  it('the first product list arrives while she reads: My gym stays open', () => {
    expect([gymSectionShown(null, false), gymSectionShown(null, true)]).toEqual(['gym', 'gym']);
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
    expect(useGymSectionRequest.getState()).toEqual({ want: 'gym', n: n + 2 });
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

describe('R-1345: the kept request never wins over her own pick', () => {
  const shop = readFileSync(join(__dirname, '..', '..', 'src', 'shop', 'ShopScreen.tsx'), 'utf8');
  const LINK = { memberKey: 'k'.repeat(48), memberId: 'm1', gymId: 'g1', gymName: 'Iron Temple Fitness', joinCode: 'IRON01', name: 'Asha' };

  it('Shop was asked for, then she picks My gym: a page that mounts again (dark mode) shows My gym', async () => {
    const { requestGymSection, useGymSectionRequest } = await import('@/shop/gymSectionRequest');
    requestGymSection('shop');
    requestGymSection('gym'); // her tap on the row of parts
    expect(gymSectionShown(useGymSectionRequest.getState().want, true)).toBe('gym');
    // The row of parts hands her pick to the request, and a page with no request keeps no pick.
    expect(shop).toContain('value={section} onChange={requestGymSection} />');
    expect(shop).toMatch(/setPicked\(useGymSectionRequest\.getState\(\)\.want\);\n {2}\}, \[asked\]\);/);
  });

  it('another member (she joins another gym): the request is forgotten; the same member keeps it', async () => {
    const { requestGymSection, useGymSectionRequest } = await import('@/shop/gymSectionRequest');
    const { useGymShop } = await import('@/shop/gymStore');
    useGymShop.setState({ link: LINK });
    requestGymSection('shop');
    useGymShop.setState({ link: { ...LINK, gymName: 'Iron Temple' } }); // only the gym's name is new
    expect(useGymSectionRequest.getState().want).toBe('shop');
    useGymShop.setState({ link: { ...LINK, memberId: 'm2', gymId: 'g2' } });
    expect(useGymSectionRequest.getState().want).toBeNull();
    requestGymSection('gym'); // the "joined" note comes after the join, so it holds
    expect(useGymSectionRequest.getState().want).toBe('gym');
  });
});

describe('R-1345: the pages of the shop go to the Shop part', () => {
  const calls: string[] = [];
  const nav = (behind: boolean) => ({
    canGoBack: () => behind,
    back: () => void calls.push('back'),
    replace: (h: unknown) => void calls.push(`replace ${String(h)}`),
    dismissTo: (h: unknown) => void calls.push(`dismissTo ${String(h)}`),
  });
  beforeEach(async () => {
    calls.length = 0;
    (await import('@/shop/gymSectionRequest')).useGymSectionRequest.setState({ want: null });
  });
  const want = async () => (await import('@/shop/gymSectionRequest')).useGymSectionRequest.getState().want;

  it('"Browse the shop" asks for the Shop and goes to the Gym tab, whatever pages lie between', async () => {
    const { browseShop } = await import('@/shop/shopPart');
    for (const behind of [true, false]) {
      calls.length = 0;
      browseShop(nav(behind));
      expect(calls).toEqual(['dismissTo /shop']);
      expect(await want()).toBe('shop');
    }
  });

  it('the back arrow with no page behind it asks for the Shop', async () => {
    const { leaveShopPage } = await import('@/shop/shopPart');
    leaveShopPage(nav(false));
    expect(calls).toEqual(['replace /shop']);
    expect(await want()).toBe('shop');
  });

  it('negative: with a page behind it, it only goes back and asks for nothing', async () => {
    const { leaveShopPage } = await import('@/shop/shopPart');
    leaveShopPage(nav(true));
    expect(calls).toEqual(['back']);
    expect(await want()).toBeNull();
  });

  it('both "Browse the shop" buttons and the three back arrows use them', () => {
    const src = (f: string) => readFileSync(join(__dirname, '..', '..', 'src', 'shop', f), 'utf8');
    for (const [f, id] of [['BagScreen.tsx', 'bag-browse-the-shop'], ['OrdersScreen.tsx', 'orders-browse-the-shop']]) {
      expect(src(f), f).toContain(`<GhostButton label="Browse the shop" onPress={() => browseShop(router)} testID="${id}" />`);
      expect(src(f), f).toContain('onBack={() => leaveShopPage(router)}');
    }
    expect(src('ProductScreen.tsx')).toContain('const back = () => leaveShopPage(router);');
    for (const f of ['BagScreen.tsx', 'OrdersScreen.tsx', 'ProductScreen.tsx']) expect(src(f), f).not.toMatch(/\bleave\(router/);
  });
});
