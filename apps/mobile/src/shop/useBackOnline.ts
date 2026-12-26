/** B13: calls `clear` when the internet is back and the page still shows a "No internet" line (offlineLine.ts). */
import NetInfo from '@react-native-community/netinfo';
import { useEffect, useRef } from 'react';

import { isOffline } from '@/onboarding/signFirst';

import { clearsOfflineLine } from './offlineLine';

/** F475: a call gave no answer: is the phone offline, or did the server not answer? Unknown counts as online. */
export async function whyNoAnswer(): Promise<'OFFLINE' | 'SLOW'> {
  try {
    return isOffline(await NetInfo.fetch()) ? 'OFFLINE' : 'SLOW';
  } catch (e) {
    console.warn('[join] could not read the network state', e);
    return 'SLOW';
  }
}

export function useBackOnline(shown: string | null, clear: () => void): void {
  const now = useRef({ shown, clear });
  now.current = { shown, clear };
  useEffect(
    () =>
      NetInfo.addEventListener((st) => {
        if (clearsOfflineLine(now.current.shown, st)) now.current.clear();
      }),
    [],
  );
}
