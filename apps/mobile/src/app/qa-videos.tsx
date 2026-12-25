/**
 * R-1334 device UAT link, QA builds only (the 'helpVideos' stand-in written into app.json by the test-build workflows):
 * mettleup://qa-videos?join=1&workout=1 sets made-up links for the two Hindi help videos; join=0 or workout=0 takes one
 * away. It goes back only when the links are kept, so the page behind gets the focus with the new links (a Redirect
 * stacks a second copy of the tabs, R-336). On the welcome the root layout reads the link itself (applyQaVideosLink).
 * Store and GitHub release builds ignore it.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { hasHelpVideosStandIn, qaHelpVideos } from '@/lib/helpVideosStandIn';
import { takeHelpVideos } from '@/lib/helpVideosStore';

export default function QaVideos() {
  const router = useRouter();
  const { join, workout } = useLocalSearchParams<{ join?: string; workout?: string }>();
  useEffect(() => {
    let live = true;
    void (async () => {
      if (hasHelpVideosStandIn()) {
        await takeHelpVideos(qaHelpVideos({ join, workout }));
        console.log('[QA] help videos stand-in set');
      }
      if (!live) return;
      if (router.canGoBack()) router.back();
      else router.replace('/workout');
    })();
    return () => {
      live = false;
    };
  }, [router, join, workout]);
  return null;
}
