/**
 * R-1405 (design D13): which of the three pop-ups that live outside the shared confirm box is up: the gym logo offer, the
 * app update and the watch update. The page "MettleUp Plus is yours." (plan/PlusLifeHost.tsx) waits for them.
 */
import { useEffect } from 'react';
import { create } from 'zustand';

export interface OpenPopUps {
  offer: boolean;
  update: boolean;
  watchUpdate: boolean;
}

export const useOpenPopUps = create<OpenPopUps>(() => ({ offer: false, update: false, watchUpdate: false }));

/** A pop-up says that it is up; false again when it closes or goes away. */
export function useSaysOpen(which: keyof OpenPopUps, up: boolean): void {
  useEffect(() => {
    useOpenPopUps.setState({ [which]: up });
    return () => useOpenPopUps.setState({ [which]: false });
  }, [which, up]);
}
