/**
 * The gym's tab. Release A, A1 (docs/ux/MEMBER-APP-MAP.md, 24 Oct 2026): the tab is ALWAYS shown and
 * ALWAYS called "Gym". With no gym it is one "Join your gym" screen (ShopScreen's JoinGymDoor); with a
 * gym it is the gym's home, and the gym's shop, once the gym lists something, is a part of it.
 * (Before Release A the tab was missing without a gym and turned into "Shop" with products, R-77.)
 * The route stays `shop`, so `/shop` links from notifications, What's new and older builds still open it.
 * PURE.
 */
import { hasFeature } from '@forgeai/theme';

import type { GymLink } from './types';

export const GYM_TAB_LABEL = 'Gym';

/** The shop part of the Gym tab shows once the gym lists at least one product. PURE. */
export function gymShopOn(joined: boolean, productCount: number): boolean {
  return joined && productCount > 0;
}

/** R-1159: the gym page has its "Shop" part: a gym joined, a product listed, and the shop in the gym's pack. PURE. */
export function shopPartOn(link: GymLink | null, productCount: number): boolean {
  return link != null && gymShopOn(true, productCount) && hasFeature(link, 'shop');
}

/**
 * The Gym tab's own tabs (R-1159, F435, owner 17 Dec 2026, in place of R-225's "Shop" first): "My gym" first and
 * opened first (plan, hours, check in, diet, offer), then "Shop" when the gym's shop is on, then "Ranking". PURE.
 * UAT A-02 (30 Oct 2026): "Leaderboard" broke mid-word at large text; "Ranking" fits.
 */
export type GymSection = 'shop' | 'gym' | 'board';
export const GYM_SECTION_LABELS: Record<GymSection, string> = { shop: 'Shop', gym: 'My gym', board: 'Ranking' };

export function gymSections(shopOn: boolean): GymSection[] {
  return shopOn ? ['gym', 'shop', 'board'] : ['gym', 'board'];
}

/** The tab to show: the member's pick while it exists, else the first. PURE. */
export function gymSectionShown(picked: GymSection | null, shopOn: boolean): GymSection {
  const all = gymSections(shopOn);
  return picked && all.includes(picked) ? picked : all[0];
}
