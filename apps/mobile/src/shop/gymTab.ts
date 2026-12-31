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
 * The Gym tab's own tabs (F153; owner, 31 Dec 2026): "Feed" (what gym mates train, with the ranking), "Shop" once the gym's
 * shop is on, "My gym" (plan, hours, check in, diet, offer, challenge). PURE.
 */
export type GymSection = 'feed' | 'shop' | 'gym';
/** What an older line or notification may still ask for: 'board' was the tab "Ranking"; now a page behind Feed. */
export type GymSectionAsk = GymSection | 'board';
export const GYM_SECTION_LABELS: Record<GymSection, string> = FEED_WORDS.tabs;

/** `none`: no Feed tab; `tab`: a tab, the switch is off or Feed is closed; `on`: the member shares. */
export type FeedTabState = 'none' | 'tab' | 'on';

export function gymSections(shopOn: boolean, feed: FeedTabState = 'none'): GymSection[] {
  return [...(feed === 'none' ? [] : (['feed'] as const)), ...(shopOn ? (['shop'] as const) : []), 'gym'];
}

/** The tab that a start of the app opens: Feed the first time and for a member who shares, else "My gym". PURE. */
export function openingSection(feed: FeedTabState, visited: boolean): GymSection {
  return feed !== 'none' && (feed === 'on' || !visited) ? 'feed' : 'gym';
}

/**
 * What opens when a reminder or a What's new button asks for one part. 'board' is the old name for the ranking: a page behind
 * Feed now, so without Feed, or without a ranking in the gym's pack, "My gym" opens. PURE.
 */
export function requestOpens(want: GymSection | 'board', feed: FeedTabState, ranking: boolean): GymSection | 'ranking' {
  if (want !== 'board') return want;
  return feed !== 'none' && ranking ? 'ranking' : 'gym';
}

/**
 * May the Gym tab be drawn? First the gym that the phone keeps, then the feed that it keeps: a tap on the pop-up of likes asks
 * for Feed at once, and Feed must stand in the row by then. A phone without a gym waits for no feed. PURE.
 */
export function gymTabReady(gymRead: boolean, linked: boolean, feedShown: boolean): boolean {
  return gymRead && (!linked || feedShown);
}

/** The tab to show: the open one while it exists, else "My gym". PURE. */
export function gymSectionShown(open: GymSection, shopOn: boolean, feed: FeedTabState = 'none'): GymSection {
  return gymSections(shopOn, feed).includes(open) ? open : 'gym';
}
