/**
 * F671: the Gym tab's own tabs stay under the title while the page moves (openspec gym-feed, design D2.7). Before, they stood
 * inside the part that moves: at the end of a page the names were behind the title and only the coloured line was left.
 * The list of each tab makes them stick (`stickyHeaderIndices`); this file has the row, its ground and where a tab starts.
 */
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { ScreenGround } from '@/components/ui';
import { useFeedbackButton } from '@/lib/feedbackButtonStore';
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
  /** Where the page of the open tab starts (`contentOffset`). */
  startAt: { x: number; y: number };
  /** Call it when the member opens another tab. */
  start: () => void;
}

/** `section` = the open tab. It can change without a tap too: the gym takes its shop away. */
export function useStickyTabs(section: GymSection): StickyTabs {
  const head = useRef(0);
  const offset = useRef(0);
  const [stuck, setStuck] = useState(false);
  const [startAt, setStartAt] = useState({ x: 0, y: 0 });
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
    const y = offset.current;
    setStartAt((s) => (s.y === y ? s : { x: 0, y }));
  }, [look]);
  // Another tab is a page of its own: it starts at its top, and the round Help button is back in its place (R-1410).
  const shown = useRef(section);
  useLayoutEffect(() => {
    if (shown.current === section) return;
    shown.current = section;
    start();
    useFeedbackButton.getState().setAside(false);
  }, [section, start]);
  return { stuck, onHead, onScroll, startAt, start };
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
