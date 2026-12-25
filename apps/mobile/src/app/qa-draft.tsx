/**
 * R-1132 (D7b) device UAT link, mettleup://qa-draft?reads=fail[&n=<count>]: on a QA build (the 'readFail' stand-in
 * written into app.json by qa-device.yml, and by ios.yml for its trial) the next reads of the running workout fail on
 * purpose (tracker/services/qaDraft.ts), so the cloud phone test can see "Your earlier workout is saved". Any other
 * value takes it back. Store and GitHub release builds ignore it. Goes straight back to where the member was (a
 * Redirect stacks a second copy of the tabs, R-336).
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { armQaDraft, qaDraftCount } from '@/tracker/services/qaDraft';

export default function QaDraft() {
  const router = useRouter();
  const params = useLocalSearchParams<{ reads?: string; n?: string }>();
  const reads = Array.isArray(params.reads) ? params.reads[0] : params.reads;
  const n = Array.isArray(params.n) ? params.n[0] : params.n;
  useEffect(() => {
    void (async () => {
      const count = qaDraftCount({ reads, n });
      try {
        if (await armQaDraft(count)) console.log(`[QA] the next ${count} reads of the running workout fail`);
      } catch (e) {
        console.warn('[QA] the running workout link could not be applied', e);
      }
      if (router.canGoBack()) router.back();
      else router.replace('/workout');
    })();
  }, [router, reads, n]);
  return null;
}
