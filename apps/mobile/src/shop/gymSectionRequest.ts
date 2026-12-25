/**
 * A request from outside the Gym tab to open one of its parts (R-225 review): a gym reminder tap and a
 * What's new button ask for "My gym" or "Ranking", also when the member picked another part before.
 * `n` counts requests, so asking for the same part twice still moves the tab.
 * R-1159: My orders and the shop's pages ask for "Shop". A request is used once, a request for "Shop" names its
 * member, and a join or a leave forgets it (gymStore.ts): a new gym always opens on "My gym".
 */
import { create } from 'zustand';

import type { GymSection } from './gymTab';

type GymSectionRequest = { want: GymSection | null; n: number; memberId: string | null };

export const useGymSectionRequest = create<GymSectionRequest>(() => ({ want: null, n: 0, memberId: null }));

export function requestGymSection(section: GymSection, memberId: string | null = null): void {
  useGymSectionRequest.setState((s) => ({ want: section, n: s.n + 1, memberId }));
}

/** Used once. A request made for another gym's member is dropped. */
export function takeGymSection(memberId: string): GymSection | null {
  const { want, memberId: forId } = useGymSectionRequest.getState();
  if (want) clearGymSection();
  return forId === null || forId === memberId ? want : null;
}

/** Forget the request. `n` stays, so no screen moves. */
export function clearGymSection(): void {
  useGymSectionRequest.setState({ want: null, memberId: null });
}
