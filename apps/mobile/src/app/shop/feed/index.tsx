/**
 * F153 Gym feed: this address opens the part Feed of the Gym tab (a pop-up of likes, What's new). In a test build only,
 * ?sample=<name> puts one made-up state there for the owner's pictures (shop/feed/feedQaSample.ts), and &look=1 paints the
 * made-up gym's logo and colour for this run.
 */
import Constants from 'expo-constants';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { todayISO } from '@/lib/date';
import { feedSample, QA_GYM, type SampleOwn } from '@/shop/feed/feedQaSample';
import { useFeedNow } from '@/shop/feed/feedNow';
import { QA_LOGO } from '@/shop/feed/feedQaPictures';
import { ownNumbers } from '@/shop/feed/ranking';
import { requestGymSection } from '@/shop/gymSectionRequest';
import { useGymShop } from '@/shop/gymStore';
import { boardDays, boardFromDay } from '@/shop/leaderboard';
import { hasMateStandIn } from '@/shop/mateQaSample';
import { setQaFeedGym } from '@/shop/membershipQa';
import { applyBrandToTokens } from '@/theme/brandTokens';
import { redrawForLook, useGymTheme } from '@/theme/gymTheme';
import { getLiftedTotalsBetween } from '@/tracker/services/volumeService';

/** The numbers of this phone's own workouts, so that the ranking, the challenge and the Profile of the pictures agree. */
async function ownOfThisPhone(today: string): Promise<SampleOwn | undefined> {
  try {
    const days = boardDays(await getLiftedTotalsBetween(boardFromDay(today), today), today);
    const own = ownNumbers(days, today);
    return own.w > 0 ? { ...own, month: days.reduce((n, d) => (d.d.slice(0, 7) === today.slice(0, 7) ? n + d.w : n), 0) } : undefined;
  } catch (e) {
    console.warn('[feed] the sample could not read the own workouts', e);
    return undefined;
  }
}

async function openSample(name: string, look: boolean): Promise<void> {
  const today = todayISO();
  const own = await ownOfThisPhone(today);
  const now = feedSample(name, today, Date.now(), own);
  if (!now) return;
  setQaFeedGym({ gymName: QA_GYM, memberName: now.me?.name ?? '', today, visits: Math.min(own?.month ?? 0, Number(today.slice(8))) });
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
    const go = (): void => {
      requestGymSection('feed');
      router.replace('/shop');
    };
    if (sample && hasMateStandIn(Constants.expoConfig?.extra)) void openSample(sample, look === '1').then(go);
    else go();
  }, [router, sample, look]);
  return null;
}
