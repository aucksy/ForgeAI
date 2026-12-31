/**
 * F153 Gym feed: the feed as the screens read it now. feedLive.ts fills it from what the phone keeps; a test build can put
 * made-up answers here (feedQaSample.ts), and then they stay.
 */
import { create } from 'zustand';

import type { BoardChallenge } from '../leaderboard';
import type { FeedView } from './FeedPart';
import type { FeedMe, FeedPersonAnswer, FeedPost } from './feedTypes';
import type { Ranking, RankPair } from './ranking';

export interface FeedNow {
  /** null = this phone has no feed. */
  view: FeedView | null;
  /** The member as the feed has them: the name, and what "Gym feed settings" shows. */
  me: FeedMe | null;
  /** The profiles by person. */
  persons: Readonly<Record<string, FeedPersonAnswer>>;
  /** By person: when the profile came (ms; null = not yet), and why the newest question got no answer. */
  personAsks: Readonly<Record<string, { at: number | null; fault: 'offline' | 'failed' | null }>>;
  /** The photos by person, as an address for an image. */
  faces: Readonly<Record<string, string>>;
  /** The member opened Feed one time: no dot on the tab. */
  visited: boolean;
  challenge: BoardChallenge | null;
  /** The own place for the row in Feed: undefined = not known yet, null = no workout in the 30 days. */
  rank: RankPair | null | undefined;
  /** The lists of the page "Ranking"; null = not read yet. */
  ranking: Ranking | null;
  /** The newest question for the lists got no answer. */
  rankingFault: 'offline' | 'failed' | null;
  /** When the lists came (ms). */
  rankingAt: number | null;
  /** The time that the screens take as now; null = the phone's clock. */
  now: number | null;
  /** Test builds only: the pictures of a gym without a shop (two tabs). Never set in a member's app. */
  noShop: boolean;
  /** Test builds only: made-up answers. No real answer comes over them, and nothing is asked or sent. */
  sample: boolean;
}

export const NO_FEED: FeedNow = { view: null, me: null, persons: {}, personAsks: {}, faces: {}, visited: false, challenge: null, rank: undefined, ranking: null, rankingFault: null, rankingAt: null, now: null, noShop: false, sample: false };

export const useFeedNow = create<FeedNow>(() => NO_FEED);

/** The part Feed of the Gym tab: no part, a part, or a part that opens first. PURE. */
export function feedTab(view: FeedView | null): 'none' | 'tab' | 'on' {
  if (!view || (view.kind === 'closed' && (view.state === 'gym_off' || view.state === 'no_list'))) return 'none';
  return view.kind === 'on' ? 'on' : 'tab';
}

/** A post on this phone by its id, from the feed or a profile. PURE. */
export function findPost(s: Pick<FeedNow, 'view' | 'persons'>, id: number): FeedPost | null {
  const inFeed = s.view?.kind === 'on' ? s.view.list.posts.find((p) => p.id === id) : undefined;
  if (inFeed) return inFeed.gone ? null : inFeed;
  for (const a of Object.values(s.persons)) {
    if (a.state !== 'on') continue;
    const text = a.posts.find((p) => p.id === id);
    const row = a.list.find((r) => r.id === id);
    if (text) return { ...text, likes: row?.likes ?? 0, likers: row?.likers ?? [] };
  }
  return null;
}
