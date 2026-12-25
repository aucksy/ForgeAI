/**
 * R-1150, branch lab/r1150-design only: mettleup://qa-photos?card=on|off|newest&gone=1 shows sample numbers and photos on
 * a QA build (tracker/services/qaPhotos.ts). Other builds ignore it. Goes straight back to where the member was (a
 * Redirect stacks a second copy of the tabs, R-336).
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { applyQaPhotos } from '@/tracker/services/qaPhotos';

export default function QaPhotos() {
  const router = useRouter();
  const { card, gone } = useLocalSearchParams<{ card?: string; gone?: string }>();
  useEffect(() => {
    applyQaPhotos({ card, gone });
    if (router.canGoBack()) router.back();
    else router.replace('/workout');
  }, [router, card, gone]);
  return null;
}
