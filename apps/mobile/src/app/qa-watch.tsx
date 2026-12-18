/**
 * F446 (R-1099, design X5) device UAT link, QA builds only (the 'watchCard' stand-in written into app.json by
 * qa-device.yml): mettleup://qa-watch?watch=missing|installed|none stands in for Wear OS's answer for this run, so
 * the watch cards (the first workout start, the Workout tab) can be photographed on the cloud phone, which has no
 * watch (tracker/services/qaWatch.ts). The welcome reads the same link before setup (app/_layout.tsx); this route
 * reads it after setup. Store and GitHub release builds ignore it. Goes straight back to where the member was (a
 * Redirect stacks a second copy of the tabs, R-336).
 */
import Constants from 'expo-constants';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { applyQaWatch, qaWatchFromParam } from '@/tracker/services/qaWatch';

export default function QaWatch() {
  const router = useRouter();
  const params = useLocalSearchParams<{ watch?: string }>();
  const watch = Array.isArray(params.watch) ? params.watch[0] : params.watch;
  useEffect(() => {
    applyQaWatch(qaWatchFromParam(watch), Constants.expoConfig?.extra);
    if (router.canGoBack()) router.back();
    else router.replace('/workout');
  }, [router, watch]);
  return null;
}
