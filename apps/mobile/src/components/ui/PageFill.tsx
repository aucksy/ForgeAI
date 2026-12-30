/**
 * R-1410 (owner, 29 Dec 2026): a page that scrolls runs down to the tab bar or the phone's edge, with no empty strip under
 * it, and the round Help button steps aside while the member scrolls down. The one home of this: a page's own ScrollView or
 * FlatList takes `onScroll` from usePageFill(); ui/Screen.tsx does it for every page that scrolls through it. A page that
 * does not call it (a pinned bottom bar, a chat, an exercise picker) keeps the strip. The rules are in lib/feedbackButton.ts.
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

import { buttonAfterScroll, SCROLL_START } from '@/lib/feedbackButton';
import { useFeedbackButton } from '@/lib/feedbackButtonStore';

import { PageInFront } from './useTypingRoom';

export interface PageFill {
  /** The round button rests on this page (it is switched on and may show here). */
  rests: boolean;
  /** This page fills to the bottom: no strip is drawn under it, so its list keeps the room at its end. */
  fills: boolean;
  /** A page says that it fills; the answer takes it back. */
  claim: () => () => void;
}
/** null outside the two navigators (welcome, restore) and inside a sheet: no strip, no room. */
export const PageFillContext = createContext<PageFill | null>(null);

/** The state one page of a navigator needs: does it fill? `always`: a tab page, which never has a strip of its own. */
export function usePageFillState(rests: boolean, always = false): PageFill {
  const [claims, setClaims] = useState(0);
  const claim = useCallback(() => {
    setClaims((n) => n + 1);
    return () => setClaims((n) => n - 1);
  }, []);
  const fills = always || claims > 0;
  return useMemo(() => ({ rests, fills, claim }), [rests, fills, claim]);
}

/** Inside a sheet nothing keeps room for the button: the sheet lies over it. */
export function NoPageFill({ children }: { children: ReactNode }) {
  return <PageFillContext.Provider value={null}>{children}</PageFillContext.Provider>;
}

export interface PageFillScroll {
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  scrollEventThrottle: number;
}

/** Spread the answer on the page's own up-and-down ScrollView or FlatList. `on` = false: this page does not fill now. */
export function usePageFill(on = true): PageFillScroll {
  const claim = useContext(PageFillContext)?.claim;
  const front = useContext(PageInFront);
  // In the commit that draws the page, so it is never painted once with the strip and once without.
  useLayoutEffect(() => {
    if (!on || !claim) return;
    const release = claim();
    return () => {
      release();
      // The page is gone, or it no longer fills: the button never stays away with nothing to scroll.
      useFeedbackButton.getState().setAside(false);
    };
  }, [on, claim]);
  // Every page starts with the button in place, also the same page opened twice and a page she comes back to.
  useEffect(() => {
    if (on && front) useFeedbackButton.getState().setAside(false);
  }, [on, front]);
  const track = useRef(SCROLL_START);
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
      const next = buttonAfterScroll(track.current, { y: contentOffset.y, viewHeight: layoutMeasurement.height, contentHeight: contentSize.height });
      track.current = next.track;
      // A page behind another one can still move by itself; only the page in front moves the button.
      if (on && front && next.aside !== null) useFeedbackButton.getState().setAside(next.aside);
    },
    [on, front],
  );
  // 16, not 32: Android drops an event that comes within this time of the one before, also the last one of a scroll, so the
  // end of the page could go unheard. Under 17 nothing is dropped.
  return { onScroll, scrollEventThrottle: 16 };
}
