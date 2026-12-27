/**
 * R-1287 (design 6.1): what a card of the Gym part knows of its page (gymSectionReady.tsx gives it): whether it may come
 * in now, or waits for the next visit. Shared code: Android and iPhone alike.
 */
import { createContext, useContext } from 'react';

import { useHeldValue } from '@/lib/useHeldValue';

import type { GymPartKey, LateStore } from './gymReady';

export interface GymReadyApi {
  report: (key: GymPartKey, answered: boolean) => void;
  forget: (key: GymPartKey) => void;
  /** The page is on screen (before it: "Loading your gym…"). */
  ready: boolean;
  /** This visit's picture is drawn. */
  open: boolean;
  /** Late cards come in: a tap on a gym notification, or the Gym part is not on screen now. */
  now: boolean;
  /** A visit without a new focus: every part reads again, and what waited comes in. */
  newVisit: () => void;
  /** +1 at each `newVisit()`: the parts read again. */
  look: number;
  /** Shop or Leaderboard is open: nothing that changes now is seen. */
  away: boolean;
  /** What stands under "Check in" (gymLate.tsx). */
  late: LateStore;
}

export const GymReadyContext = createContext<GymReadyApi | null>(null);

/** The Gym part is on screen (always, outside a gate). */
export function useGymPageShown(): boolean {
  return useContext(GymReadyContext)?.ready ?? true;
}

/** +1 each time the parts read again without a new focus. 0 outside a gate. */
export function useGymLook(): number {
  return useContext(GymReadyContext)?.look ?? 0;
}

/**
 * R-1287: is this card there or not. `has` = it has something to show. What comes after the page was drawn waits for
 * the next visit; what is gone goes at once, and does not come back in the same visit. `now` = the answer to a tap.
 */
export function useGateHeld(has: boolean, now = false): boolean {
  const gate = useContext(GymReadyContext);
  const held = useHeldValue(has, { open: gate?.open ?? false, now: now || !has || (gate?.now ?? true) });
  return has && held;
}

/** R-1287: what a card says stays as the page was drawn; a change waits for the next visit. */
export function useGateValue<T>(value: T, now = false): T {
  const gate = useContext(GymReadyContext);
  return useHeldValue(value, { open: gate?.open ?? false, now: now || (gate?.now ?? true) });
}

/**
 * R-1287: where a part about money stands. It shows as soon as it has something: 'card' = in the membership card, when it
 * was there in time, or when the card kept its place (`room`); 'below' = under "Check in", when it came after the page
 * was drawn (also after a tap on a push).
 */
export function useMoneyPlace(has: boolean, room = false): 'card' | 'below' | 'none' {
  const gate = useContext(GymReadyContext);
  // After a tap on a push the picture counts as drawn from its first moment: "Check in" stays there too.
  const drawn = gate != null && (gate.open || (gate.ready && gate.now));
  const inCard = useHeldValue(has, { open: drawn, now: !has || (gate?.away ?? true) });
  if (!has) return 'none';
  return inCard || room ? 'card' : 'below';
}
