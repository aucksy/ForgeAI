/**
 * R-704 escape (30 Nov 2026, phone run of part G for R-716): the round Help button rests low in the bottom-right
 * corner, so the last row of a list (a routine folder's "...", a row's chevron) could sit under it with no way to
 * scroll it clear, and a tap meant for the row opened Help. Every scrolling screen where the button shows keeps
 * empty room at the end of its list: `<BubbleRoom />` as the last child of a scrolling page, or `useBubbleRoom()`
 * added to a list's bottom padding. One value for every screen (lib/feedbackButton.ts listEndRoom); the family
 * check (test/lib/bubbleListRoom.test.ts) fails for a scrolling screen without it.
 */
import { useContext } from 'react';
import { View } from 'react-native';

import { listEndRoom } from '@/lib/feedbackButton';
import { PageFillContext } from '@/components/ui/PageFill';
import { useScreenBottomInset } from '@/components/ui/Screen';

/** The room (dp) to keep at the end of this screen's list. */
export function useBubbleRoom(): number {
  // R-1410: the page knows whether a strip is drawn under it (then none is needed here) or it fills to the bottom.
  const page = useContext(PageFillContext);
  // R-934: a list that scrolls on its own ends above the phone's bottom bar too (0 where the strip or tab bar holds it).
  return listEndRoom({ rests: page?.rests ?? false, fills: page?.fills ?? false }) + useScreenBottomInset();
}

/** Empty room at the end of a scrolling page, so its last row scrolls clear of the round Help button. */
export function BubbleRoom() {
  const height = useBubbleRoom();
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height }} />;
}
