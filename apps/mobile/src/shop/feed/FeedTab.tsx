/** F153 Gym feed: the part "Feed" inside the Gym tab, joined to the feed on this phone. */
import { hasFeature } from '@forgeai/theme';

import { useGymShop } from '../gymStore';
import { useFeedPage } from './feedActs';
import { FeedPart, type FeedFrame } from './FeedPart';

export function FeedTab({ frame, pulling, onPull }: { frame: FeedFrame; pulling: boolean; onPull: () => void }) {
  const { now, around, go, act, sheets } = useFeedPage();
  const link = useGymShop((s) => s.link);
  if (!now.view) return null;
  // The switch, the notices, "Try again" and older posts get their work in tasks 2.9 and 2.10.
  const none = (): void => undefined;
  return (
    <>
      <FeedPart
        view={now.view}
        around={around}
        frame={frame}
        // The rule of today: the ranking is in the pack of the gym.
        ranking={link && hasFeature(link, 'challenge') ? { rank: now.rank } : null}
        pulling={pulling}
        onPull={onPull}
        act={{ ...act, closed: go.closed, yes: none, terms: go.terms, tell: go.tell, gotIt: none, tryAgain: onPull, older: none, ranking: go.ranking }}
      />
      {sheets.node}
    </>
  );
}
