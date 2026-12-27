/** R-1287: true = a workout just started here and its page is on its way: the tab stays as it was (lib/startHold.ts). */
import { useEffect, useRef, useState } from 'react';

import { START_COVERED_MS, START_HOLD_MAX_MS, START_OPENS_MS, holdsStart } from '../lib/startHold';
import { workoutPageAskedAt } from '../services/workoutStart';

/** `none`: the phone has read that no workout is open (a workout that comes back after a restart is no start). */
export function useStartHold(i: { active: boolean; none: boolean; focused: boolean }): boolean {
  const startedAt = useRef<number | null>(null);
  const blurredAt = useRef<number | null>(null);
  const before = useRef({ active: i.active, none: i.none });
  const [, look] = useState(0);

  if (i.active !== before.current.active) {
    startedAt.current = i.active && before.current.none && i.focused ? Date.now() : null;
    blurredAt.current = null;
  }
  before.current = { active: i.active, none: i.none };
  if (startedAt.current != null) {
    if (!i.focused) blurredAt.current ??= Date.now();
    // Back on this tab: now it shows the open workout.
    else if (blurredAt.current != null) startedAt.current = null;
  }
  const holds = holdsStart({ startedAt: startedAt.current, openedAt: workoutPageAskedAt(), blurredAt: blurredAt.current, now: Date.now() });
  // Once over, a later tap on "Resume workout" does not begin it again.
  if (!holds) startedAt.current = null;

  useEffect(() => {
    if (!holds) return undefined;
    const waits = i.focused ? [START_OPENS_MS, START_HOLD_MAX_MS] : [START_COVERED_MS];
    const timers = waits.map((ms) => setTimeout(() => look((n) => n + 1), ms + 20));
    return () => timers.forEach(clearTimeout);
  }, [holds, i.focused]);
  return holds;
}
