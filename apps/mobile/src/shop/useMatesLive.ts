/**
 * Can this gym's server hold shared workouts (0040 live)? For the Settings switch "Let my gym mates
 * see my workouts" (R-164). Asks once if nothing has asked yet in this app session.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';

import { matesAreLive, onMatesLiveChange, readMateBoard } from './mateSync';
import type { GymLink } from './types';

/** `ended` (R-1302): the question to the gym ended, with or without an answer; it stays true. */
export function useMatesAnswer(link: GymLink | null): { live: boolean; ended: boolean } {
  const live = useSyncExternalStore(onMatesLiveChange, matesAreLive, matesAreLive);
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    let alive = true;
    // readMateBoard never throws.
    if (link && !matesAreLive()) void readMateBoard(link).then(() => alive && setEnded(true));
    return () => {
      alive = false;
    };
  }, [link]);
  return { live, ended: ended || live };
}
