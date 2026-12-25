/**
 * R-1287: `heldValue` as a hook. While this visit's first picture is not drawn, and in the picture itself, the
 * value shows as it is; after that a change waits for the next visit. `now: true` for the answer to a tap.
 */
import { useRef } from 'react';

import { heldValue } from './firstView';

export function useHeldValue<T>(value: T, o: { open: boolean; now?: boolean }): T {
  const held = useRef(value);
  // `open` turns true in the same update as the picture: what comes with that update is part of it.
  const wasOpen = useRef(false);
  held.current = heldValue({ held: held.current, value, open: o.open && wasOpen.current, now: o.now === true });
  wasOpen.current = o.open;
  return held.current;
}
