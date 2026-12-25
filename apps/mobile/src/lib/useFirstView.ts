/**
 * R-1287: the first view of a page. All its parts are read together and drawn in one update; the rules and
 * the limits stand in firstView.ts.
 *
 *   const visit = useVisit();
 *   const { phase, data, open } = useFirstView(workoutReads(day), { visit, placeKeys: ['up'] });
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { firstViewRounds, type Answer, type FirstViewRounds, type FirstViewState, type Phase, type Reads } from './firstView';
import { steadyBuild } from './qaSteady';

export interface FirstView<T> {
  phase: Phase;
  /** One state: set once per read round, in one update. */
  data: Partial<T>;
  answers: Record<keyof T, Answer>;
  /** This visit's first picture is drawn: from now on a late card waits for the next visit. */
  open: boolean;
  /** Grey shapes were shown: the page fades in with FADE_MS. */
  faded: boolean;
  /** When this visit began (Date.now), or 0 before the first one. */
  openedAt: number;
  /** After a change made on this page: the new values show at once. */
  reread: () => void;
}

/**
 * `visit` is `useVisit()`: nothing is read at 0. `placeKeys` are the parts with a kept place: their late value shows
 * at once, in that place. `guestsReady` = the notice cards and the tip have said what they want (absent: no guests).
 * `screen` names the page in the log line of the test build; it has no member data.
 */
export function useFirstView<T>(
  reads: Reads<T>,
  o: { visit: number; capMs?: number; placeKeys?: (keyof T)[]; guestsReady?: boolean; screen?: string },
): FirstView<T> {
  const latest = useRef(reads);
  latest.current = reads;
  const rounds = useRef<FirstViewRounds<T> | null>(null);
  const [state, setState] = useState<FirstViewState<T>>(() => {
    rounds.current = firstViewRounds<T>(Object.keys(reads) as (keyof T)[], {
      capMs: o.capMs,
      placeKeys: o.placeKeys,
      guestsReady: o.guestsReady,
      onChange: (s) => setState(s),
      onDrawn: (ms, late) => {
        if (steadyBuild()) console.log(`[stable] ${o.screen ?? 'page'} first-view ${ms} late=${late.join(',')}`);
      },
    });
    return rounds.current.state();
  });

  const guestsReady = o.guestsReady ?? true;
  useEffect(() => rounds.current?.guests(guestsReady), [guestsReady]);
  useEffect(() => {
    if (o.visit > 0) rounds.current?.visit(latest.current);
  }, [o.visit]);
  useEffect(() => () => rounds.current?.stop(), []);

  const reread = useCallback(() => rounds.current?.reread(latest.current), []);
  return { ...state, openedAt: rounds.current?.openedAt() ?? 0, reread };
}
