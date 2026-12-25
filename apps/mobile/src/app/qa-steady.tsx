/**
 * R-1287 device UAT link, mettleup://qa-steady?slow=<ms>[&hang=<ms>]: on a QA build (the 'steady' stand-in written into
 * app.json by qa-device.yml, and by ios.yml for its trial) the reads of the phone's database are slow from the next
 * start (lib/qaSteady.ts), so the films show the pages of a weak phone. Store and GitHub release builds ignore it.
 * Goes straight back to where the member was (a Redirect stacks a second copy of the tabs, R-336).
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { armQaSteady, qaSteadyAsk } from '@/lib/qaSteady';

export default function QaSteady() {
  const router = useRouter();
  const params = useLocalSearchParams<{ slow?: string; hang?: string }>();
  const slow = Array.isArray(params.slow) ? params.slow[0] : params.slow;
  const hang = Array.isArray(params.hang) ? params.hang[0] : params.hang;
  useEffect(() => {
    void (async () => {
      const ask = qaSteadyAsk({ slow, hang });
      try {
        if (await armQaSteady(ask)) console.log('[QA] slow reads from the next start:', JSON.stringify(ask));
      } catch (e) {
        console.warn('[QA] the slow phone link could not be applied', e);
      }
      if (router.canGoBack()) router.back();
      else router.replace('/workout');
    })();
  }, [router, slow, hang]);
  return null;
}
