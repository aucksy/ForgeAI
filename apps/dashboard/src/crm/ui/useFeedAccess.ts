/** R-1402: is the page "Gym feed" there for this person? Asked once for each key (shop/feedApi.ts), and again when the person comes back while there is no answer; hidden until the server says yes. */
import { useEffect, useSyncExternalStore } from 'react';

import { useAuth } from '../auth/AuthProvider';
import * as feedApi from '../shop/feedApi';

export function useFeedAccess(): boolean {
  const { session } = useAuth();
  const key = session?.online ? (session.ownerKey ?? null) : null;
  const access = useSyncExternalStore(feedApi.onFeedAccessChange, () => feedApi.feedAccess(key), () => 'no' as const);
  useEffect(() => {
    if (!key) return;
    const ask = () => {
      if (document.visibilityState !== 'visible' || feedApi.feedAccess(key) !== 'unknown') return;
      feedApi.askFeedAccess(key).catch((e: unknown) => console.warn('[gym feed] asking if the page is there', e));
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => document.removeEventListener('visibilitychange', ask);
  }, [key]);
  return access === 'yes';
}
