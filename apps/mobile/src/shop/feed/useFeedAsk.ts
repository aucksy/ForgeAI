/** F153 Gym feed: when the screens ask the server (design D2.3), and when the kept feed was read. */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { askFeed, askPerson, askRanking, showFeed } from './feedLive';
import { feedSync } from './feedSync';

/** While this page is in front: a question when it opens and when the app comes back; the likes go when it or the app closes. */
export function useFeedAsk(active = true): void {
  useFocusEffect(
    useCallback(() => {
      if (!active) return undefined;
      void askFeed(false);
      const sub = AppState.addEventListener('change', (to) => {
        if (to === 'active') void askFeed(false);
        else if (to === 'background') void feedSync.likesNow();
      });
      return () => {
        sub.remove();
        void feedSync.likesNow();
      };
    }, [active]),
  );
}

/** The same for the page "Ranking". `on`: Feed is open for this member; when that changes here, the lists are asked at once. */
export function useRankingAsk(active: boolean, on: boolean): void {
  useFocusEffect(
    useCallback(() => {
      if (!active) return undefined;
      void askRanking(false);
      const sub = AppState.addEventListener('change', (to) => {
        if (to === 'active') void askRanking(false);
      });
      return () => sub.remove();
      // `on` is no value of the work: a switch turned on at this page starts it anew.
    }, [active, on]),
  );
}

/** The same for the page of one gym mate. */
export function usePersonAsk(active: boolean, person: number): void {
  useFocusEffect(
    useCallback(() => {
      if (!active) return undefined;
      void askPerson(person, false);
      const sub = AppState.addEventListener('change', (to) => {
        if (to === 'active') void askPerson(person, false);
        else if (to === 'background') void feedSync.likesNow();
      });
      return () => {
        sub.remove();
        void feedSync.likesNow();
      };
    }, [active, person]),
  );
}

/** A pull or "Try again": always a question. `asking` = the wheel turns. `ask` is one of feedLive.ts. */
export function useFeedPull(ask: (always: boolean) => Promise<void> = askFeed): { asking: boolean; again: () => void } {
  const [asking, setAsking] = useState(false);
  const again = useCallback(() => {
    setAsking(true);
    void ask(true).finally(() => setAsking(false));
  }, [ask]);
  return { asking, again };
}

/** The kept feed was read: only then is it known which tab opens. */
export function useFeedShown(): boolean {
  const [done, setDone] = useState(false);
  useEffect(() => {
    let alive = true;
    void showFeed().then(() => {
      if (alive) setDone(true);
    });
    return () => {
      alive = false;
    };
  }, []);
  return done;
}
