/**
 * The gym's tab. Release A, A1 (docs/ux/MEMBER-APP-MAP.md, 24 Oct 2026): the tab is ALWAYS shown and
 * ALWAYS called "Gym". With no gym it is one "Join your gym" screen (ShopScreen's JoinGymDoor); with a
 * gym it is the gym's home, and the gym's shop, once the gym lists something, is a part of it.
 * (Before Release A the tab was missing without a gym and turned into "Shop" with products, R-77.)
 * The route stays `shop`, so `/shop` links from notifications, What's new and older builds still open it.
 * PURE.
 */
import { FEED_WORDS } from './feed/feedWords';

export const GYM_TAB_LABEL = 'Gym';

/** The shop part of the Gym tab shows once the gym lists at least one product. PURE. */
export function gymShopOn(joined: boolean, productCount: number): boolean {
  return joined && productCount > 0;
}

/**
 * The Gym tab's own tabs (F153, 28 Dec 2026): "Feed" (what gym mates train), "My gym" (plan, hours, check in, diet, offer,
 * challenge), "Shop" once the gym's shop is on. "Ranking" (R-225) is gone. `feed`: no Feed part, a part, or `on` = the
 * member shares, and it opens first. PURE.
 */
export type GymSection = 'feed' | 'gym' | 'shop';
/** What an older line or notification may still ask for: 'board' was the leaderboard. */
export type GymSectionAsk = GymSection | 'board';
export const GYM_SECTION_LABELS: Record<GymSection, string> = FEED_WORDS.tabs;

export type FeedTabState = 'none' | 'tab' | 'on';

export function gymSections(shopOn: boolean, feed: FeedTabState = 'none'): GymSection[] {
  return [...(feed === 'none' ? [] : (['feed'] as const)), 'gym', ...(shopOn ? (['shop'] as const) : [])];
}

/** The tab to show: the member's pick while it exists, else the feed of a member who shares, else "My gym". PURE. */
export function gymSectionShown(picked: GymSection | null, shopOn: boolean, feed: FeedTabState = 'none'): GymSection {
  if (picked && gymSections(shopOn, feed).includes(picked)) return picked;
  return feed === 'on' ? 'feed' : 'gym';
}
