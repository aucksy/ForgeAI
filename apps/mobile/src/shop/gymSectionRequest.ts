/**
 * A request from outside the Gym tab to open one of its parts (R-225 review): a gym reminder
 * tap and a What's new button ask for "My gym" or "Leaderboard", not the Shop the tab opens on.
 * `n` counts requests, so asking for the same part twice still moves the tab.
 */
import { create } from 'zustand';

import type { GymSectionAsk } from './gymTab';

type GymSectionRequest = { want: GymSectionAsk | null; n: number };

export const useGymSectionRequest = create<GymSectionRequest>(() => ({ want: null, n: 0 }));

/** The Gym tab has answered: drawing it again, or a second go to it, opens nothing. */
export function clearGymSectionRequest(): void {
  useGymSectionRequest.setState({ want: null });
}

export function requestGymSection(section: GymSectionAsk): void {
  // F153: 'board' (an old line of What's new) opens the ranking page behind Feed; ShopScreen.tsx decides.
  useGymSectionRequest.setState((s) => ({ want: section, n: s.n + 1 }));
}
