/**
 * R-1287 (design 6.1): what a card of the Gym part knows of its page (gymSectionReady.tsx gives it): whether it may come
 * in now, or waits for the next visit. Shared code: Android and iPhone alike.
 */
import { createContext, useContext } from 'react';

import { useHeldValue } from '@/lib/useHeldValue';

import type { GymPartKey } from './gymReady';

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
