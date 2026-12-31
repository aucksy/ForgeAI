/** F153 Gym feed: when the screens ask the server (design D2.3), and when the kept feed was read. */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { askFeed, showFeed } from './feedLive';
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

/** A pull or "Try again": always a question. `asking` = the wheel turns. */
export function useFeedPull(): { asking: boolean; again: () => void } {
  const [asking, setAsking] = useState(false);
  const again = useCallback(() => {
    setAsking(true);
    void askFeed(true).finally(() => setAsking(false));
  }, []);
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
