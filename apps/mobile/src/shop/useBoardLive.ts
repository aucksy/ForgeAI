/**
 * Has the gym's leaderboard answered in this app session (leaderboardSync.ts boardIsLive)? For the
 * Settings row and page "What my gym can see". Asks once if nothing has asked yet, so opening
 * Settings first still finds out.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';

import type { BoardState } from './gymSeesParts';
import { boardIsLive, ensureBoardRead, onBoardLiveChange } from './leaderboardSync';
import type { GymLink } from './types';

/** R-1277: the leaderboard's state, for the page "What my gym can see": 'waiting' until the question has ended. */
export function useBoardState(link: GymLink | null): BoardState {
  const live = useSyncExternalStore(onBoardLiveChange, boardIsLive, boardIsLive);
  const [ended, setEnded] = useState<{ link: GymLink; state: BoardState } | null>(null);
  useEffect(() => {
    if (!link) return;
    let alive = true;
    const end = (state: BoardState): void => {
      if (alive) setEnded({ link, state });
    };
    void ensureBoardRead(link)
      .then(end)
      .catch((e: unknown) => {
        console.warn('[board] first read', e);
        end('none');
      });
    return () => {
      alive = false;
    };
  }, [link]);
  if (live) return 'live';
  return ended && ended.link === link ? ended.state : 'waiting';
}

export function useBoardLive(link: GymLink | null): boolean {
  return useBoardState(link) === 'live';
}
