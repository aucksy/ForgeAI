/**
 * R-974 (10 Dec 2026): one WhatsApp check per tap. A screen's busy flag is React state, so two taps in one frame both
 * pass it and start two checks (two server checks, WhatsApp opened twice). This latch is a plain variable, set at once.
 * Used by Find my gym, the welcome's phone sign-in and Settings phone backup (gymFirstApi has its own, R-972).
 * Design: docs/designs/R-974.md.
 */
import { useEffect, useState } from 'react';

export type OneAtATime = {
  /** Runs `fn` only when none is running; a tap meanwhile does nothing. `stillHere()` turns false after drop(). */
  go: (fn: (stillHere: () => boolean) => Promise<void>) => Promise<void>;
  /** The screen closed: a run still waiting for the server is dropped, and the latch is free at once. */
  drop: () => void;
  readonly running: boolean;
};

/** PURE (no React): the latch itself. */
export function oneAtATime(): OneAtATime {
  let running = false;
  let run = 0;
  return {
    async go(fn) {
      if (running) return;
      running = true;
      const mine = run;
      try {
        await fn(() => mine === run);
      } finally {
        if (mine === run) running = false;
      }
    },
    drop() {
      run += 1;
      running = false;
    },
    get running() {
      return running;
    },
  };
}

/** One latch per screen, dropped when the screen closes (WhatsApp never opens over the screen the member moved to). */
export function useOneAtATime(): OneAtATime {
  const [tap] = useState(oneAtATime);
  useEffect(() => () => tap.drop(), [tap]);
  return tap;
}
