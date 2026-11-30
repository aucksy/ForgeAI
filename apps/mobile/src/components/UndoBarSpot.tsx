/**
 * Every Undo bar in the app is drawn through this (R-704 escape, 30 Nov 2026). It is the frozen UndoBar, unchanged,
 * plus one thing: while it is on screen it tells the round feedback button to hide (lib/undoBarsShowing.ts), so the
 * button never sits on the "Undo" word (phone run 46401901623: a member's tap on Undo opened "Help and feedback"
 * and the routine change stayed). The button comes back when the bar goes.
 * Place it as you placed the UndoBar; give it the same `key` so a new change starts a fresh clock.
 *
 * Review (G5): the count goes up in the same commit that draws the bar (layout effect, so the button is never
 * painted over a fresh bar), is let go a little after the bar leaves (its fade-out is 160 ms, so the button does not
 * come back over the fading Undo), and is held only while this screen is the one in front (a bar on the Workout
 * tab, left by switching tabs, does not hide the button on the tab the member is looking at).
 */
import { useIsFocused } from 'expo-router';
import { useLayoutEffect } from 'react';

import { UndoBar, type UndoBarProps } from '@/components/ui';
import { useUndoBarsShowing } from '@/lib/undoBarsShowing';

/** UndoBar's fade-out is 160 ms; the button waits this long before it comes back. */
const AFTER_EXIT_MS = 200;

export function UndoBarSpot(props: UndoBarProps) {
  const focused = useIsFocused();
  useLayoutEffect(() => {
    if (!focused) return;
    const release = useUndoBarsShowing.getState().hold();
    return () => {
      setTimeout(release, AFTER_EXIT_MS);
    };
  }, [focused]);
  return <UndoBar {...props} />;
}
