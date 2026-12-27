/**
 * R-1345: the pages of the gym's shop (a product, the bag, My orders) belong to the "Shop" part of the Gym tab,
 * and the tab opens on "My gym". So the ways back to the shop ask for that part.
 */
import type { Href } from 'expo-router';

import { requestGymSection } from './gymSectionRequest';

type Nav = { canGoBack: () => boolean; back: () => void; replace: (href: Href) => void; dismissTo: (href: Href) => void };

/** Leave a page of the shop. With no page behind it, the Gym tab opens on its Shop part. */
export function leaveShopPage(router: Nav): void {
  if (router.canGoBack()) return router.back();
  requestGymSection('shop');
  router.replace('/shop');
}

/** "Browse the shop": the Gym tab with its Shop part, whatever pages lie between (`dismissTo` as in app/today.tsx). */
export function browseShop(router: Nav): void {
  requestGymSection('shop');
  router.dismissTo('/shop');
}
