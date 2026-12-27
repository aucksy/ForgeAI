/**
 * R-1295 device UAT link, QA builds only (the 'clipSite' stand-in, tracker/clips/clipSiteStandIn.ts):
 * mettleup://qa-clips?site=1 takes the exercise clips from the test machine until the app is closed. Goes straight back
 * to where the member was (a Redirect stacks a second copy of the tabs, R-336). Every other build ignores it.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { setClipBase } from '@/tracker/clips/clipManifest';
import { qaClipSite } from '@/tracker/clips/clipSiteStandIn';

export default function QaClips() {
  const router = useRouter();
  const { site } = useLocalSearchParams<{ site?: string }>();
  useEffect(() => {
    const base = qaClipSite(site, Platform.OS);
    if (base) {
      setClipBase(base);
      console.log('[QA] the clips come from the test machine');
    }
    if (router.canGoBack()) router.back();
    else router.replace('/workout');
  }, [router, site]);
  return null;
}
