/**
 * A request from outside the Gym tab to open one of its parts (R-225 review): a gym reminder
 * tap and a What's new button ask for "My gym" or "Ranking", also when she picked another part before.
 * The tab opens on "My gym" (F435, R-1345), so the pages of the shop ask for "Shop" (shopPart.ts).
 * `n` counts requests, so asking for the same part twice still moves the tab.
 * Her own pick on the row of parts is a request too: the page mounts again at each change of the look and
 * reads the newest one, so an older request never wins over her pick.
 */
import { create } from 'zustand';

import { useGymShop } from './gymStore';
import type { GymSection } from './gymTab';

type GymSectionRequest = { want: GymSection | null; n: number };

export const useGymSectionRequest = create<GymSectionRequest>(() => ({ want: null, n: 0 }));

export function requestGymSection(section: GymSection): void {
  useGymSectionRequest.setState((s) => ({ want: section, n: s.n + 1 }));
}

/** Another member on this phone (she joined another gym, or left): the old request is forgotten. */
useGymShop.subscribe((s, was) => {
  if (s.link?.memberId !== was.link?.memberId) useGymSectionRequest.setState({ want: null });
});
