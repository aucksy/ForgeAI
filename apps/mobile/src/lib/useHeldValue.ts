/**
 * R-1287: `heldValue` as a hook. Until the page's first picture, and in the picture itself, the value shows as it is;
 * after that a change waits for the next visit, and comes in the one update of that visit's picture. `now: true` for
 * the answer to a tap.
 */
import { useRef } from 'react';

import { heldValue } from './firstView';

/**
 * True = what is on screen stays. `open` turns true in the same update as the picture of a visit: what comes with that
 * update is part of it. Between a new visit and its picture the former picture stays, whole.
 */
export function useHolds(open: boolean): boolean {
  const drawn = useRef(false);
  const wasOpen = useRef(false);
  const holds = drawn.current && !(open && !wasOpen.current);
  wasOpen.current = open;
  if (open) drawn.current = true;
  return holds;
}

export function useHeldValue<T>(value: T, o: { open: boolean; now?: boolean }): T {
  const held = useRef(value);
  held.current = heldValue({ held: held.current, value, open: useHolds(o.open), now: o.now === true });
  return held.current;
}
