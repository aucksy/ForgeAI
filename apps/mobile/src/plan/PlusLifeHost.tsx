/**
 * R-1405 (design D12, D13): opens the page "MettleUp Plus is yours." over the tabs when the gift came anywhere but on the
 * finish page (no internet then, the first start of this version, a sign-in). It waits while anything else is up and looks
 * again when that changes. Drawn in the root layout, outside the part that is drawn again with a gym's colours.
 */
import { useRouter, useSegments } from 'expo-router';
import { useEffect, useState } from 'react';

import { useRestoreAsk } from '@/cloud/restoreAsk';
import { useConfirmStore } from '@/components/ui/confirmStore';
import { useOpenPopUps } from '@/lib/openPopUps';
import { iconOfferMayShow } from '@/shop/gym';
import { afterTermsPage, termsPageUp } from '@/shop/termsFirst';
import { useVerifyPrompt } from '@/shop/verifyPrompt';
import { useGymTheme } from '@/theme/gymTheme';
import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';

import { lifePageDue, useMemberAccess, useMemberPlan } from './memberPlanStore';
import { plusLifeMayShow } from './plusForLife';

/** A pop-up that opens in the same moment goes first: the page waits this long and looks again. */
const SETTLE_MS = 400;

export function PlusLifeHost({ setUp, started }: { setUp: boolean; started: boolean }): null {
  const router = useRouter();
  const tabInFront = iconOfferMayShow(useSegments());
  const access = useMemberAccess();
  const show = useMemberPlan((s) => s.gift != null && s.giftShow);
  const workout = useActiveWorkout((s) => !!s.active || !s.hydrated);
  const gymOpening = useGymTheme((s) => s.opening != null);
  const confirmBox = useConfirmStore((s) => s.request != null);
  const verifyAsk = useVerifyPrompt((s) => s.gymName != null);
  const restoreChoice = useRestoreAsk((s) => !!s.open);
  const popUps = useOpenPopUps();
  // The terms page has no store to listen to: when it closes, this one looks again.
  const [look, setLook] = useState(0);
  const due = show && access.why !== 'off';

  const free = plusLifeMayShow({
    due,
    setUp,
    started,
    tabInFront,
    workout,
    termsPage: false,
    gymOpening,
    confirmBox,
    verifyAsk,
    restoreChoice,
    gymLogoOffer: popUps.offer,
    update: popUps.update,
    watchUpdate: popUps.watchUpdate,
  });

  useEffect(() => {
    if (!free) return;
    let live = true;
    const again = (): void => {
      if (live) setLook((n) => n + 1);
    };
    if (termsPageUp()) {
      afterTermsPage(again);
      return () => {
        live = false;
      };
    }
    const t = setTimeout(() => {
      if (termsPageUp()) afterTermsPage(again);
      else if (lifePageDue()) router.push('/plus-for-life');
    }, SETTLE_MS);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [free, look, router]);

  return null;
}
