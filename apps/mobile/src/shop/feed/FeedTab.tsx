/** F153 Gym feed: the part "Feed" inside the Gym tab, joined to the feed on this phone. */
import type { ReactElement } from 'react';

import { useFeedPage } from './feedActs';
import { FeedPart } from './FeedPart';

export function FeedTab({ top, pulling, onPull }: { top: ReactElement | null; pulling: boolean; onPull: () => void }) {
  const { now, around, go, act, sheets, router } = useFeedPage();
  if (!now.view) return top;
  // The switch, the notices, "Try again" and older posts get their work in tasks 2.9 and 2.10.
  const none = (): void => undefined;
  return (
    <>
      <FeedPart
        view={now.view}
        around={around}
        top={top}
        pulling={pulling}
        onPull={onPull}
        act={{ ...act, closed: go.closed, yes: none, notNow: go.myGym, terms: go.terms, me: () => router.push('/shop/feed/me'), tell: go.tell, gotIt: none, tryAgain: onPull, older: none }}
      />
      {sheets.node}
    </>
  );
}
