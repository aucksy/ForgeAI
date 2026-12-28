/**
 * F153 Gym feed: this address opens the part Feed of the Gym tab (a pop-up of likes, What's new). In a test build only,
 * ?sample=<name> puts one made-up state there for the owner's pictures (shop/feed/feedQaSample.ts), and &look=1 paints the
 * made-up gym's logo and colour for this run.
 */
import Constants from 'expo-constants';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { todayISO } from '@/lib/date';
import { feedSample, QA_GYM } from '@/shop/feed/feedQaSample';
import { useFeedNow } from '@/shop/feed/feedNow';
import { QA_LOGO } from '@/shop/feed/feedQaPictures';
import { requestGymSection } from '@/shop/gymSectionRequest';
import { useGymShop } from '@/shop/gymStore';
import { hasMateStandIn } from '@/shop/mateQaSample';
import { applyBrandToTokens } from '@/theme/brandTokens';
import { redrawForLook, useGymTheme } from '@/theme/gymTheme';

function openSample(name: string, look: boolean): void {
  const now = feedSample(name, todayISO(), Date.now());
  if (!now) return;
  useFeedNow.setState(now);
  const link = useGymShop.getState().link;
  // Painted one time only: the redraw draws this page again too.
  if (!look || !link || useGymTheme.getState().look?.gymName === QA_GYM) return;
  const brand = { accent: '#F5B82E', bg: null, logoUrl: QA_LOGO, heading: 'normal' as const, updatedAt: null };
  applyBrandToTokens(brand);
  useGymTheme.setState({ look: { gymId: link.gymId, gymName: QA_GYM, brand } });
  redrawForLook();
}

export default function FeedRoute() {
  const router = useRouter();
  const { sample, look } = useLocalSearchParams<{ sample?: string; look?: string }>();
  useEffect(() => {
    if (sample && hasMateStandIn(Constants.expoConfig?.extra)) openSample(sample, look === '1');
    requestGymSection('feed');
    router.replace('/shop');
  }, [router, sample, look]);
  return null;
}
