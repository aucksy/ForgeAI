/** R-1402: is the page "Gym feed" there for this person? Asked once for each sign-in (shop/feedApi.ts); hidden until the server says yes. */
import { useEffect, useSyncExternalStore } from 'react';

import { useAuth } from '../auth/AuthProvider';
import * as feedApi from '../shop/feedApi';

export function useFeedAccess(): boolean {
  const { session } = useAuth();
  const key = session?.online ? (session.ownerKey ?? null) : null;
  const access = useSyncExternalStore(feedApi.onFeedAccessChange, () => feedApi.feedAccess(key), () => 'no' as const);
  useEffect(() => {
    if (!key || feedApi.feedAccess(key) !== 'unknown') return;
    feedApi.askFeedAccess(key).catch((e: unknown) => console.warn('[gym feed] asking if the page is there', e));
  }, [key]);
  return access === 'yes';
}
