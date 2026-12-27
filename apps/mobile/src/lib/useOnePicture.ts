/**
 * R-1287: a page whose parts read on their own opens as ONE picture. Until every part has its first answer (or
 * PLACE_FAIL_MS) the page is drawn unseen, so all sizes are final when it shows; from QUIET_MS grey shapes stand there.
 * 'shown' never goes back: a later visit refreshes the parts in their places.
 */
import { useEffect, useRef, useState } from 'react';

import { PLACE_FAIL_MS, QUIET_MS, type Phase } from './firstView';

/** PURE. `known`: has each part its first answer (shown, empty or failed all count)? */
export function onePicture(i: { known: readonly boolean[]; sinceMs: number }): Phase {
  if (i.sinceMs >= PLACE_FAIL_MS || i.known.every(Boolean)) return 'shown';
  return i.sinceMs >= QUIET_MS ? 'grey' : 'quiet';
}

/**
 * PURE. The phone answers its reads one after the other. So the parts below the first view wait for `ready`, and the
 * parts that a member sees first are read first. After `open` nothing waits any more.
 */
export function afterFirstView(): { ready: Promise<void>; open: () => void } {
  let open = (): void => undefined;
  const ready = new Promise<void>((done) => {
    open = done;
  });
  return { ready, open };
}

/** Counts from the first draw of the page. */
export function useOnePicture(known: readonly boolean[]): Phase {
  const [openedAt] = useState(() => Date.now());
  const [, look] = useState(0);
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) return undefined;
    const timers = [QUIET_MS, PLACE_FAIL_MS].map((ms) => setTimeout(() => look((n) => n + 1), ms + 5));
    return () => timers.forEach(clearTimeout);
  }, []);
  console.log(`[QA] one picture ${known.map((k) => (k ? 1 : 0)).join('')} ${Date.now() - openedAt}`);
  const phase = shown.current ? 'shown' : onePicture({ known, sinceMs: Date.now() - openedAt });
  if (phase === 'shown') shown.current = true;
  return phase;
}
