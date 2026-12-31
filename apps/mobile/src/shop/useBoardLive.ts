/**
 * Has the gym's leaderboard answered in this app session (leaderboardSync.ts boardIsLive)? For the page
 * "What my gym can see". Asks once if nothing has asked yet, so opening Settings first still finds out.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';

import { boardIsLive, ensureBoardRead, onBoardLiveChange, type BoardRead } from './leaderboardSync';
import type { GymLink } from './types';

/**
 * R-1302. `ended`: the question to the gym ended, with or without an answer; it stays true.
 * `noAnswer`: it ended with no answer that the app can use (no internet, a slow server, a server error). False while it
 * still runs, when the gym has no leaderboard (or its plan has none: then nobody was asked), and when the gym does not
 * know this member any more.
 */
export function useBoardAnswer(link: GymLink | null): { live: boolean; noAnswer: boolean; ended: boolean } {
  const live = useSyncExternalStore(onBoardLiveChange, boardIsLive, boardIsLive);
  // undefined: the question still runs. A new question keeps the last end, so nothing on the page moves meanwhile.
  const [end, setEnd] = useState<BoardRead | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    if (link)
      void ensureBoardRead(link)
        .catch((e: unknown): BoardRead => {
          console.warn('[board] first read', e);
          return { kind: 'keep' };
        })
        .then((r) => {
          if (alive) setEnd(r);
        });
    return () => {
      alive = false;
    };
  }, [link]);
  return { live, noAnswer: !live && end?.kind === 'keep' && !end.keyGone, ended: end !== undefined };
}

export function useBoardLive(link: GymLink | null): boolean {
  return useBoardAnswer(link).live;
}
