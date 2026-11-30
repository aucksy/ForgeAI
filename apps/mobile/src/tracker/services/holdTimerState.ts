/**
 * Is the hold timer (a timed set) in use? A leaf module: the sheet sets it, the idle check reads it.
 * R-731 (C-64): "in use" = its clock has started (running or paused part-way), not just open; and
 * it blocks the forgotten-workout pause for at most an hour from that start (a timer left running
 * is itself forgotten). Listeners hear each change (the shade card's idle time moves with it).
 */
const HOLD_MAX_MS = 60 * 60_000;

let open = false;
let since = 0;
const listeners = new Set<(isOpen: boolean) => void>();

export function noteHoldTimer(isOpen: boolean): void {
  if (isOpen === open) return;
  open = isOpen;
  since = isOpen ? Date.now() : 0;
  for (const fn of [...listeners]) {
    try {
      fn(isOpen);
    } catch (e) {
      console.warn('[ForgeErr] hold timer listener', e);
    }
  }
}

/** In use at [now]: started, and started under an hour before. */
export function holdTimerOpen(now: number = Date.now()): boolean {
  return open && now - since <= HOLD_MAX_MS;
}

/** When the timer in use started (epoch ms), or null when none is. */
export function holdTimerSince(): number | null {
  return open ? since : null;
}

/** Hear each start / stop. Returns the stop function. */
export function onHoldTimer(fn: (isOpen: boolean) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
