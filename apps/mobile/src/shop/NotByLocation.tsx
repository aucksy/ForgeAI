/**
 * R-1208 (F221) task 3.16, design D8 "The Gym tab does not flicker": what is inside shows only at a gym that does NOT
 * check this member in by location. ShopScreen puts the row "Check in" in it. The answer is taken when the tab comes to
 * the front and is kept until the tab is opened again, so the row never comes or goes under a finger. While the app does
 * not know yet, nothing shows and the GymReadyGate waits (part 'check-in'); after GYM_READY_CAP_MS the row shows.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { GYM_READY_CAP_MS } from './gymReady';
import { useReportReady } from './gymSectionReady';
import { nearIsFor } from './nearCheckIn';
import { useNearCheckIn } from './nearCheckInRun';

export function NotByLocation({ children }: { children: ReactNode }) {
  const known = useNearCheckIn((s) => s.known);
  const [shows, setShows] = useState<boolean | null>(null);
  /** The tab was opened and has no answer for this visit yet. */
  const [open, setOpen] = useState(false);
  const decide = useCallback(() => {
    setShows(!nearIsFor(useNearCheckIn.getState()));
    setOpen(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (useNearCheckIn.getState().known) decide();
      else setOpen(true);
      return () => setOpen(false);
    }, [decide]),
  );
  useEffect(() => {
    // An answer from an earlier visit stays: only a tab with none waits for the first one.
    if (!open || shows != null) return;
    if (known) {
      decide();
      return;
    }
    const t = setTimeout(decide, GYM_READY_CAP_MS);
    return () => clearTimeout(t);
  }, [open, known, shows, decide]);
  useReportReady('check-in', shows != null);

  return shows ? <>{children}</> : null;
}
