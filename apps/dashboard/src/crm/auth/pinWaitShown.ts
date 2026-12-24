/**
 * R-1188: the sign-in page (ui/Welcome.tsx) hides "Set up a new gym" and "Start demo" while the page of a waiting PIN shows
 * (NewPinWaiting.tsx). A locked-out owner could make a second gym by mistake. The way back shows both again.
 */
import { createContext, useContext, useEffect } from 'react';

export const PinWaitShown = createContext<(on: boolean) => void>(() => undefined);

/** Says "the page of a waiting PIN shows" for as long as the caller is on the screen. */
export function useSayPinWaits(): void {
  const say = useContext(PinWaitShown);
  useEffect(() => {
    say(true);
    return () => say(false);
  }, [say]);
}
