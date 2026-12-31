/** F153 Gym feed: the part "Feed" inside the Gym tab, joined to the feed on this phone. */
import { useEffect } from 'react';

import { hasFeature } from '@forgeai/theme';

import { useGymShop } from '../gymStore';
import { useFeedPage } from './feedActs';
import { closeOlder, noticeRead, olderFeed } from './feedLive';
import { FeedPart, type FeedFrame } from './FeedPart';
import { useFeedAsk, useFeedPull } from './useFeedAsk';

export function FeedTab({ frame, pulling, onPull }: { frame: FeedFrame; pulling: boolean; onPull: () => void }) {
  const { now, around, go, act, sheets } = useFeedPage();
  const link = useGymShop((s) => s.link);
  useFeedAsk();
  const { asking, again } = useFeedPull();
  useEffect(() => closeOlder, []);
  if (!now.view) return null;
  // The switch gets its work in task 2.10.
  const none = (): void => undefined;
  return (
    <>
      <FeedPart
        view={now.view}
        around={around}
        frame={frame}
        // The rule of today: the ranking is in the pack of the gym.
        ranking={link && hasFeature(link, 'challenge') ? { rank: now.rank } : null}
        pulling={pulling || asking}
        // A pull reads the gym again too, as in the other parts.
        onPull={() => {
          onPull();
          again();
        }}
        act={{ ...act, closed: go.closed, yes: none, terms: go.terms, tell: go.tell, gotIt: noticeRead, tryAgain: again, older: () => void olderFeed(), ranking: go.ranking }}
      />
      {sheets.node}
    </>
  );
}
