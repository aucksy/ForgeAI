/**
 * Has the gym's leaderboard answered in this app session (leaderboardSync.ts boardIsLive)? For the page
 * "What my gym can see". Asks once if nothing has asked yet, so opening Settings first still finds out.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';

import { boardIsLive, ensureBoardRead, onBoardLiveChange } from './leaderboardSync';
import type { GymLink } from './types';

/** `noAnswer` (R-1302): this ask ended and the gym was not reached. False while it still runs, and for a gym that said it has no leaderboard. */
export function useBoardAnswer(link: GymLink | null): { live: boolean; noAnswer: boolean } {
  const live = useSyncExternalStore(onBoardLiveChange, boardIsLive, boardIsLive);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setFailed(false);
    if (link)
      void ensureBoardRead(link)
        .then((r) => {
          if (alive) setFailed(r?.kind === 'keep');
        })
        .catch((e: unknown) => console.warn('[board] first read', e));
    return () => {
      alive = false;
    };
  }, [link]);
  return { live, noAnswer: failed && !live };
}

export function useBoardLive(link: GymLink | null): boolean {
  return useBoardAnswer(link).live;
}
