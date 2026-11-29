/**
 * R-634 device UAT link, mettleup://qa-fail?at=<place>[*n],<place>: on a QA build (the 'readFail' stand-in
 * written into app.json by qa-device.yml) the next read at each listed place fails on purpose
 * (lib/qaFault.ts), so the cloud phone test can see each "Couldn't load ..." state and its Try again. Store
 * and GitHub release builds ignore it. Goes straight back to where the member was (a Redirect stacks a
 * second copy of the tabs, R-336).
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { armQaFaults, hasFaultStandIn } from '@/lib/qaFault';

export default function QaFail() {
  const router = useRouter();
  const { at } = useLocalSearchParams<{ at?: string }>();
  useEffect(() => {
    if (hasFaultStandIn()) {
      armQaFaults(typeof at === 'string' ? at : '');
      console.log('[QA] read failures armed:', at ?? '');
    }
    if (router.canGoBack()) router.back();
    else router.replace('/workout');
  }, [router, at]);
  return null;
}
