/**
 * R-1405 (design D13): which of the three pop-ups that live outside the shared confirm box is up: the gym logo offer, the
 * app update and the watch update. The page "MettleUp Plus is yours." (plan/PlusLifeHost.tsx) waits for them. That page
 * says here that it is up too: the terms page (shop/termsTickRun.ts) waits until it is closed.
 */
import { useEffect } from 'react';
import { create } from 'zustand';

export interface OpenPopUps {
  offer: boolean;
  update: boolean;
  watchUpdate: boolean;
  /** The page "MettleUp Plus is yours." is on screen. */
  lifePage: boolean;
}

export const useOpenPopUps = create<OpenPopUps>(() => ({ offer: false, update: false, watchUpdate: false, lifePage: false }));

/** A pop-up says that it is up; false again when it closes or goes away. */
export function useSaysOpen(which: keyof OpenPopUps, up: boolean): void {
  useEffect(() => {
    useOpenPopUps.setState({ [which]: up });
    return () => useOpenPopUps.setState({ [which]: false });
  }, [which, up]);
}

/** The tabs are back in front this long after the page closed. */
const LIFE_PAGE_LEFT_MS = 300;

/** At once while the page "MettleUp Plus is yours." is not up, else shortly after it closed. */
export function lifePageClosed(): Promise<void> {
  if (!useOpenPopUps.getState().lifePage) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = useOpenPopUps.subscribe((s) => {
      if (s.lifePage) return;
      stop();
      setTimeout(resolve, LIFE_PAGE_LEFT_MS);
    });
  });
}
