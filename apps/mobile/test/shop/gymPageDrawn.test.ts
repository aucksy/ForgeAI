/**
 * F671 and R-1428: the page of a gym (src/shop/ShopScreen.tsx) drawn for real (test/helpers/draw.ts): its tabs stick under the
 * title, another tab starts at its own top, the round Help button comes back, and a page without a list can be asked again. The
 * cards inside the tabs have their own tests and are left out. Made-up data.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type List = { stickyHeaderIndices?: number[]; contentOffset: { x: number; y: number }; onScroll: (e: object) => void; children?: unknown };
const h = vi.hoisted(() => ({
  /** The page's list, as it was drawn. */
  list: {} as unknown as List,
  /** How many lists came: each tab has its own. */
  lists: 0,
  /** The words of a failed refresh, or null. */
  problem: null as string | null,
  asked: 0,
  typing: [] as unknown[],
  went: [] as string[],
}));

// The phone's storage is the same stand-in file (vitest.config.ts): a second mock of it would win and take this list away.
vi.mock('react-native', async () => {
  const { createElement: el, useEffect } = await import('react');
  const ScrollView = (p: List & { horizontal?: boolean }) => {
    if (!p.horizontal) h.list = p;
    useEffect(() => void (h.lists += p.horizontal ? 0 : 1), [p.horizontal]);
    return el('View', null, p.children as never);
  };
  return (await import('../helpers/draw')).nativePart({ ScrollView, RefreshControl: () => null });
});
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  return { useRouter: () => ({ push: (to: string) => void h.went.push(to) }), useIsFocused: () => true, useFocusEffect: (run: () => (() => void) | undefined) => useEffect(run, [run]) };
});
const nothing = vi.hoisted(() => (...names: string[]) => Object.fromEntries(names.map((n) => [n, () => null])));
vi.mock('@/components/ui', async () => ({ ...(await import('../helpers/draw')).kitPart(), Chip: () => null, ScreenGround: () => null }));
vi.mock('@/components/ui/useTypingRoom', () => ({ useTypingRoom: () => ({ onScroll: (e: unknown) => void h.typing.push(e) }) }));
vi.mock('@/components/ui/InlineError', async () => {
  const { createElement: el } = await import('react');
  return { InlineError: (p: { message: string }) => el('Text', null, p.message) };
});
vi.mock('@/components/ui/Chip', () => ({ CHIP_TOUCH_SLOP: 0 }));
vi.mock('@/components/ui/PressScale', () => nothing('PressScale'));
vi.mock('@/components/ui/PageFill', () => ({ usePageFill: () => ({ onScroll: () => undefined }) }));
vi.mock('@/components/BubbleRoom', () => nothing('BubbleRoom'));
vi.mock('@/components/HelpVideoRow', () => nothing('HelpVideoButton'));
vi.mock('@/components/brand/BrandCorner', () => nothing('BrandCorner'));
vi.mock('@/components/settings/JoinGymCard', () => nothing('JoinGymCard'));
vi.mock('@/components/stats/parts', () => nothing('LinkRow'));
vi.mock('@/onboarding/components/WelcomeParts', () => nothing('TextLink'));
vi.mock('@/lib/feedbackButtonStore', async () => {
  const { create } = await import('zustand');
  return { useFeedbackButton: create((set) => ({ aside: false, setAside: (aside: boolean) => set({ aside }) })) };
});
vi.mock('@/lib/layoutHints', () => ({ HINT_TEXT: {}, hintDue: async () => false, dismissHint: async () => undefined }));
vi.mock('@/lib/shareOnce', () => ({ shareOnce: () => undefined }));
vi.mock('@/theme/gymTheme', async () => ({ useGymTheme: await (await import('../helpers/draw')).storePart({ look: null, opening: null }) }));
vi.mock('@/tracker/components/SegmentedTabs', async () => {
  const { createElement: el } = await import('react');
  type Row = { tabs: { id: string; label: string }[]; value: string; onChange: (id: string) => void };
  return { SegmentedTabs: (p: Row) => el('View', { testID: `open-${p.value}` } as object, ...p.tabs.map((t) => el('Pressable', { key: t.id, onPress: () => p.onChange(t.id) } as object, el('Text', null, t.label)))) };
});
vi.mock('@/tracker/services/gymBodySync', () => ({ readGymDiets: async () => null, syncGymDiets: async () => ({ kind: 'kept' }), syncGymMeasures: async () => undefined }));
vi.mock('@/shop/gymTimingsSync', () => ({ readGymHours: async () => null, syncGymHours: async () => null }));
vi.mock('@/shop/gymActions', () => ({
  refreshProducts: async () => {
    h.asked += 1;
    return h.problem;
  },
  refreshOrders: async () => null,
  refreshGymNow: async () => undefined,
}));
vi.mock('@/shop/gymAddedYouApi', () => ({ runGymAddedCheck: async () => undefined, useGymAddedYou: () => false }));
vi.mock('@/shop/shopSource', () => ({ useGymHydrated: () => true }));
vi.mock('@/shop/gymSectionReady', async () => {
  const { createElement: el } = await import('react');
  return { ReportReady: () => null, GymReadyGate: (p: { children?: unknown }) => el('View', { testID: 'part-gym' } as object) };
});
// Feed is a list of its own: it gets the head, the tabs and the place where it starts.
vi.mock('@/shop/feed/FeedTab', async () => {
  const { createElement: el, useEffect } = await import('react');
  return {
    FeedTab: (p: { frame: { head: unknown; tabs: unknown; onScroll: List['onScroll']; startAt: List['contentOffset'] } }) => {
      h.list = { contentOffset: p.frame.startAt, onScroll: p.frame.onScroll, children: [p.frame.head, p.frame.tabs] };
      useEffect(() => void (h.lists += 1), []);
      return el('View', { testID: 'part-feed' } as object, p.frame.head as never, p.frame.tabs as never);
    },
  };
});
vi.mock('@/shop/feed/feedLive', () => ({ feedVisited: () => undefined }));
vi.mock('@/shop/feed/useFeedAsk', () => ({ useFeedShown: () => true, useFeedAsk: () => undefined }));
vi.mock('@/shop/ChallengeCard', () => nothing('ChallengeCard'));
vi.mock('@/shop/StaffDoorCard', () => nothing('StaffDoorCard'));
vi.mock('@/shop/staffDoor', () => ({ STAFF_DOOR_ON: false }));
vi.mock('@/shop/GymAddedYouCard', () => nothing('GymAddedYouCard'));
vi.mock('@/shop/GymHeaderMark', () => nothing('GymHeaderMark'));
vi.mock('@/shop/GymHoursRow', () => nothing('GymHoursRow'));
vi.mock('@/shop/GymBusyCard', () => nothing('GymBusyCard'));
vi.mock('@/shop/GymTalkRow', () => nothing('GymTalkRow'));
vi.mock('@/shop/BringFriendCard', () => nothing('BringFriendCard'));
vi.mock('@/shop/MachineTipCard', () => nothing('MachineTipCard'));
vi.mock('@/shop/MembershipCard', () => nothing('MembershipCard'));
vi.mock('@/shop/NotByLocation', () => nothing('NotByLocation'));
vi.mock('@/shop/OfferCard', () => nothing('OfferCard'));
vi.mock('@/shop/ProductPicture', () => nothing('ProductPicture'));
vi.mock('@/shop/ShopParts', () => nothing('BagButton', 'BellButton', 'DemoNote', 'MyOrdersRow', 'QuietLine'));
vi.mock('@/shop/recommendGym', () => ({}));
vi.mock('@/shop/scanPoster', () => ({ peekCodeBoxAsk: () => false }));

import { useFeedbackButton } from '@/lib/feedbackButtonStore';
import { NO_FEED, useFeedNow } from '@/shop/feed/feedNow';
import { requestGymSection } from '@/shop/gymSectionRequest';
import { useGymShop } from '@/shop/gymStore';
import { ShopScreen } from '@/shop/ShopScreen';
import type { GymLink, Product } from '@/shop/types';

import { draw, type Drawn } from '../helpers/draw';

const LINK = { memberKey: 'k', memberId: 'm1', gymId: 'g1', gymName: 'Iron Temple', joinCode: 'AB23CD', name: 'Asha', brand: null } as unknown as GymLink;
const WATER: Product = {
  id: 'p1', name: 'Water', category: 'drinks', description: '', priceP: 2_000, options: [], stock: 5, active: true, art: { kind: 'jar', tint: '#3377AA' },
};
let p: Drawn;

/** `feed`: the member shares, so the page opens on Feed. Else this gym has no Feed. */
const open = async (products: Product[], productsAt: number | null = Date.now(), feed = false): Promise<void> => {
  useFeedNow.setState({ ...NO_FEED, visited: true, view: (feed ? { kind: 'on' } : null) as never });
  useGymShop.setState({ link: LINK, products, productsAt: productsAt as never });
  p = draw(createElement(ShopScreen));
  await p.settle();
};
/** The head of the page (the gym's logo and name) is this high. The first child of the list, the tabs are the second. */
const parts = (): { props: { onLayout?: (e: object) => void; tabs?: unknown[] } }[] => (h.list.children as never[]).filter(Boolean);
const headIs = (height: number): void => parts()[0].props.onLayout!({ nativeEvent: { layout: { height } } });
const scrollTo = async (y: number): Promise<void> => {
  h.list.onScroll({ nativeEvent: { contentOffset: { x: 0, y }, layoutMeasurement: { height: 600 }, contentSize: { height: 4_000 } } });
  await p.settle();
};

beforeEach(() => {
  Object.assign(h, { lists: 0, problem: null, asked: 0, typing: [], went: [] });
  useFeedbackButton.setState({ aside: false } as never);
});
afterEach(() => p.unmount());

describe('the tabs of the Gym page', () => {
  it('they stick: the head is the first part of the list, also when it is empty, and the tabs are the second', async () => {
    await open([WATER]);
    await p.tap('Shop');
    await p.settle();
    expect(p.has('open-shop')).toBe(true);
    expect(p.has('gym-tabs')).toBe(true);
    expect(h.list.stickyHeaderIndices).toEqual([1]);
    expect(parts()[0].props.onLayout).toBeTypeOf('function');
    expect(parts()[1].props.tabs).toHaveLength(2);
  });
  it('far down in one tab, a tap on another: its own list starts under the head, and the round Help button is back', async () => {
    await open([WATER], undefined, true);
    expect(p.has('part-feed')).toBe(true);
    headIs(120);
    await scrollTo(3_000);
    useFeedbackButton.getState().setAside(true);
    await p.tap('My gym');
    await p.settle();
    expect(p.has('part-gym')).toBe(true);
    expect(h.lists).toBe(2);
    expect(h.list.contentOffset).toEqual({ x: 0, y: 120 });
    expect(useFeedbackButton.getState().aside).toBe(false);
  });
  it('near the top in one tab: another tab starts as far down, so the head does not jump', async () => {
    await open([WATER], undefined, true);
    await p.tap('My gym');
    await p.settle();
    headIs(120);
    await scrollTo(40);
    await p.tap('Feed');
    await p.settle();
    expect(p.has('part-feed')).toBe(true);
    expect(h.list.contentOffset).toEqual({ x: 0, y: 40 });
  });
  it('the gym takes its shop away while Shop is open: My gym opens at its top, and the round Help button is back', async () => {
    await open([WATER]);
    await p.tap('Shop');
    await p.settle();
    headIs(120);
    await scrollTo(3_000);
    useFeedbackButton.getState().setAside(true);
    useGymShop.setState({ products: [] });
    await p.settle();
    expect(p.has('part-gym')).toBe(true);
    expect(p.words()).not.toContain('Shop');
    expect(h.list.contentOffset).toEqual({ x: 0, y: 120 });
    expect(useFeedbackButton.getState().aside).toBe(false);
  });
  it('a reminder or a What’s new button asks for one tab: it opens the same way', async () => {
    await open([WATER], undefined, true);
    headIs(120);
    await scrollTo(3_000);
    requestGymSection('gym');
    await p.settle();
    expect(p.has('part-gym')).toBe(true);
    expect(h.list.contentOffset).toEqual({ x: 0, y: 120 });
  });
  it('the room for the keyboard hears each move too', async () => {
    await open([WATER]);
    await scrollTo(200);
    expect(h.typing).toHaveLength(1);
  });
});

describe('no list yet', () => {
  it('the refresh fails: its words and "Try again", which asks again and goes when it works', async () => {
    h.problem = 'No internet';
    await open([], null);
    expect(p.words()).toContain('No internet');
    expect(h.asked).toBe(1);
    h.problem = null;
    await p.tap('gym-tab-try-again');
    await p.settle();
    expect(h.asked).toBe(2);
    expect(p.has('gym-tab-try-again')).toBe(false);
  });
});
