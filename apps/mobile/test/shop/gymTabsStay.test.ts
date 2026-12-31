/**
 * F671 (openspec gym-feed, design D2.7): the tabs of the Gym tab stay under the title while the page moves. Before, they
 * stood inside the part that moves: at the end of a page their names were behind the title.
 */
import { readFileSync } from 'node:fs';

import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('@/components/ui', async () => {
  const { createElement: el } = await import('react');
  return { ...(await import('../helpers/draw')).kitPart(), ScreenGround: (p: { y: number }) => el('View', { testID: `ground-${p.y}` } as object) };
});
vi.mock('@/tracker/components/SegmentedTabs', async () => {
  const { createElement: el } = await import('react');
  type Row = { tabs: { id: string; label: string }[]; onChange: (id: string) => void; flush?: boolean };
  return { SegmentedTabs: (p: Row) => el('View', { testID: p.flush ? 'row-flush' : 'row' } as object, ...p.tabs.map((t) => el('Pressable', { key: t.id, onPress: () => p.onChange(t.id) } as object, el('Text', null, t.label)))) };
});

vi.mock('@/lib/feedbackButtonStore', async () => {
  const { create } = await import('zustand');
  return { useFeedbackButton: create((set) => ({ aside: false, setAside: (aside: boolean) => set({ aside }) })) };
});

import { useFeedbackButton } from '@/lib/feedbackButtonStore';
import type { GymSection } from '@/shop/gymTab';
import { GymTabsRow, tabsStuck, tabStart, useStickyTabs } from '@/shop/GymTabsRow';

import { draw } from '../helpers/draw';

const src = (f: string): string => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

describe('where the tabs stand', () => {
  it('stuck = the page has moved past the head (the logo and the name of the gym)', () => {
    expect([0, 60, 120, 120.4, 121, 2000].map((y) => tabsStuck(y, 120))).toEqual([false, false, false, false, true, true]);
    // A gym without its own logo has an empty head: stuck from the first move.
    expect([0, 0.4, 1].map((y) => tabsStuck(y, 0))).toEqual([false, false, true]);
  });
  it('another tab starts at its own top: the head stays as far away as it is, never further', () => {
    expect([0, 60, 120, 5000].map((y) => tabStart(y, 120))).toEqual([0, 60, 120, 120]);
    expect(tabStart(5000, 0)).toBe(0);
    // iPhone: a page pulled down has an offset under 0.
    expect(tabStart(-40, 120)).toBe(0);
  });
  it('the page moves far down, another tab opens: it starts under the head, and nothing is stuck there', async () => {
    let s: ReturnType<typeof useStickyTabs> | null = null;
    const Page = () => {
      s = useStickyTabs('gym');
      return createElement('Text' as never, null, s.stuck ? 'stuck' : 'free');
    };
    const p = draw(createElement(Page));
    s!.onHead({ nativeEvent: { layout: { height: 120 } } } as never);
    s!.onScroll({ nativeEvent: { contentOffset: { y: 3000 } } } as never);
    await p.settle();
    expect(p.words()).toEqual(['stuck']);
    s!.start();
    await p.settle();
    expect(s!.startAt).toEqual({ x: 0, y: 120 });
    expect(p.words()).toEqual(['free']);
  });
  it('the open tab changes by itself (the gym takes its shop away): the same, and the round Help button is back', async () => {
    let s: ReturnType<typeof useStickyTabs> | null = null;
    const Page = ({ section }: { section: GymSection }) => {
      s = useStickyTabs(section);
      return createElement('Text' as never, null, s.stuck ? 'stuck' : 'free');
    };
    const p = draw(createElement(Page, { section: 'shop' }));
    s!.onHead({ nativeEvent: { layout: { height: 120 } } } as never);
    s!.onScroll({ nativeEvent: { contentOffset: { y: 3000 } } } as never);
    useFeedbackButton.getState().setAside(true);
    await p.redraw(createElement(Page, { section: 'shop' }));
    expect(p.words()).toEqual(['stuck']);
    expect(useFeedbackButton.getState().aside).toBe(true);
    await p.redraw(createElement(Page, { section: 'gym' }));
    await p.settle();
    expect(p.words()).toEqual(['free']);
    expect(s!.startAt).toEqual({ x: 0, y: 120 });
    expect(useFeedbackButton.getState().aside).toBe(false);
  });
});

describe('the row', () => {
  const row = (stuck: boolean, did: string[] = []) =>
    draw(createElement(GymTabsRow, { tabs: [{ id: 'shop', label: 'Shop' }, { id: 'gym', label: 'My gym' }], value: 'gym', onChange: (id) => void did.push(id), stuck, groundY: 96 }));
  it('has the ground of the page under it only while it is stuck, drawn for the place where it stands', () => {
    expect(row(true).has('ground-96')).toBe(true);
    expect(row(false).has('ground-96')).toBe(false);
  });
  it('a tap opens the tab; the row keeps no room under it', async () => {
    const did: string[] = [];
    const p = row(true, did);
    expect(p.has('row-flush')).toBe(true);
    await p.tap('Shop');
    expect(did).toEqual(['shop']);
  });
});

describe('both lists make the row stick', () => {
  it('"My gym" and "Shop": the head is always the first child, also when it is empty; the tabs are the second', () => {
    const shop = src('src/shop/ShopScreen.tsx');
    expect(shop).toContain('stickyHeaderIndices={tabs ? [1] : undefined}');
    expect(shop).toMatch(/\n {6}>\n {8}\{head\}\n {8}\{tabs\}\n/);
    expect(shop).toMatch(/const head = \(\n {4}<View onLayout=\{sticky\.onHead\}/);
    expect(shop).toContain('contentOffset={sticky.startAt}');
    expect(shop).toContain('useStickyTabs(section)');
    // Each tab is a page of its own.
    expect(shop).toContain('key={section}');
  });
  it('the keyboard room and the stuck row hear the same move; a field comes to rest under the row', () => {
    const shop = src('src/shop/ShopScreen.tsx');
    expect(shop).toMatch(/onScroll=\{\(e\) => \{\n\s+sticky\.onScroll\(e\);\n\s+typing\.onScroll\?\.\(e\);/);
    expect(shop).toContain('useTypingRoom(scrollRef, sections.length > 1 ? GYM_TABS_HEIGHT : 0)');
    // The later prop wins: the own onScroll stands after the spread one.
    expect(shop.indexOf('{...typing}')).toBeLessThan(shop.indexOf('sticky.onScroll(e)'));
  });
  it('the other rows of tabs in the app are as before', () => {
    for (const f of ['src/tracker/components/SegmentedTabs.tsx']) expect(src(f)).toContain('marginBottom: flush ? 0 : space.lg');
  });

  it('the ground is measured from the top of the screen: measureInWindow leaves out the status bar on Android', () => {
    const shop = readFileSync('src/shop/ShopScreen.tsx', 'utf8');
    expect(shop).toMatch(/\.measure\?\.\(\(_x, _y, _w, _h, _pageX, pageY\) => setGroundY\(pageY\)\)/);
    expect(shop).not.toMatch(/\?\.measureInWindow/);
  });
});
