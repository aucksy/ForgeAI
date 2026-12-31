/** F153 Gym feed: the part "Feed" inside the Gym tab, joined to the feed on this phone. */
import { useEffect, useState } from 'react';

import { hasFeature } from '@forgeai/theme';

import { useGymShop } from '../gymStore';
import { useFeedPage } from './feedActs';
import { closeOlder, noticeRead, olderFeed } from './feedLive';
import { FeedPart, type FeedFrame } from './FeedPart';
import { StopSharing } from './FeedSettings';
import { offNoteRead, turnFeedOff, turnFeedOn } from './feedSwitch';
import { useFeedAsk, useFeedPull } from './useFeedAsk';

export function FeedTab({ frame, pulling, onPull }: { frame: FeedFrame; pulling: boolean; onPull: () => void }) {
  const { now, around, go, act, sheets } = useFeedPage();
  const link = useGymShop((s) => s.link);
  useFeedAsk();
  const { asking, again } = useFeedPull();
  const [stopping, setStopping] = useState(false);
  useEffect(() => closeOlder, []);
  if (!now.view) return null;
  // The rule of today: the ranking is in the pack of the gym.
  const pack = link != null && hasFeature(link, 'challenge');
  return (
    <>
      <FeedPart
        view={now.view}
        around={around}
        frame={frame}
        ranking={pack ? { rank: now.rank } : null}
        pulling={pulling || asking}
        // A pull reads the gym again too, as in the other parts.
        onPull={() => {
          onPull();
          again();
        }}
        act={{ ...act, closed: (a) => (a === 'off' ? setStopping(true) : go.closed(a)), yes: (withPhoto) => void turnFeedOn(withPhoto), offRead: offNoteRead, terms: go.terms, tell: go.tell, gotIt: noticeRead, tryAgain: again, older: () => void olderFeed(), ranking: go.ranking }}
      />
      <StopSharing visible={stopping} ranking={pack} onStop={() => void turnFeedOff()} onClose={() => setStopping(false)} />
      {sheets.node}
    </>
  );
}
