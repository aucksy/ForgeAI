/**
 * F671: the Gym tab's own tabs stay under the title while the page moves (openspec gym-feed, design D2.7). Before, they stood
 * inside the part that moves: at the end of a page the names were behind the title and only the coloured line was left.
 * The list of each tab makes them stick (`stickyHeaderIndices`); this file has the row, its ground and where a tab starts.
 */
import { useCallback, useRef, useState } from 'react';
import { View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { ScreenGround } from '@/components/ui';
import { space } from '@/theme/tokens';
import { SegmentedTabs } from '@/tracker/components/SegmentedTabs';

import type { GymSection } from './gymTab';

/** The height of the row: what lies over the top of a page that has moved. */
export const GYM_TABS_HEIGHT = 50;

/** The page has moved past the head, so its text runs under the tabs. PURE. */
export function tabsStuck(offset: number, head: number): boolean {
  return offset > head + 0.5;
}

/** Where another tab starts: at its top, with the head as far away as it is now. PURE. */
export function tabStart(offset: number, head: number): number {
  return Math.max(0, Math.min(offset, head));
}

export interface StickyTabs {
  stuck: boolean;
  onHead: (e: LayoutChangeEvent) => void;
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** Call it when another tab opens: gives the place where that tab starts. */
  start: () => number;
}

export function useStickyTabs(): StickyTabs {
  const head = useRef(0);
  const offset = useRef(0);
  const [stuck, setStuck] = useState(false);
  const look = useCallback(() => setStuck(tabsStuck(offset.current, head.current)), []);
  const onHead = useCallback(
    (e: LayoutChangeEvent) => {
      head.current = e.nativeEvent.layout.height;
      look();
    },
    [look],
  );
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = e.nativeEvent.contentOffset.y;
      look();
    },
    [look],
  );
  const start = useCallback(() => {
    offset.current = tabStart(offset.current, head.current);
    look();
    return offset.current;
  }, [look]);
  return { stuck, onHead, onScroll, start };
}

/**
 * How far under the top of the SCREEN a page starts, as the ground is drawn. Not measureInWindow: on Android it leaves out the
 * status bar (seen 31 Dec 2026).
 */
export function readGroundY(page: Pick<View, 'measure'> | null, set: (y: number) => void): void {
  page?.measure?.((_x, _y, _w, _h, _pageX, pageY) => set(pageY));
}

export interface GymTabsRowProps {
  tabs: readonly { id: GymSection; label: string; dot?: boolean }[];
  value: GymSection;
  onChange: (id: GymSection) => void;
  stuck: boolean;
  /** How far under the top of the screen the row stands while it is stuck. */
  groundY: number;
}

export function GymTabsRow({ tabs, value, onChange, stuck, groundY }: GymTabsRowProps) {
  return (
    <View testID="gym-tabs" collapsable={false} style={{ marginHorizontal: -space.screenX, paddingHorizontal: space.screenX }}>
      {stuck ? <ScreenGround y={groundY} /> : null}
      <SegmentedTabs tabs={tabs} value={value} onChange={onChange} flush />
    </View>
  );
}
