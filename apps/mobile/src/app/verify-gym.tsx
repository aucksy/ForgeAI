/**
 * R-917: "Verify your gym membership" in the set-up app: after a join on the gym's link (InviteScreen) and from the
 * Gym tab's "Verify your membership" card (MembershipCard, NO_PHONE). The same screen as the welcome's verify step
 * (shop/VerifyMembership.tsx). Found -> the Gym tab (or, after a check-in poster's join, the check-in). "Verify
 * later" / "Continue to the app" -> the same place, nothing changes; the Gym tab's card offers it again.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { BottomBarSpace } from '@/components/BottomBarSpace';
import { BubbleRoom } from '@/components/BubbleRoom';
import { Screen } from '@/components/ui';
import { firstNameOf } from '@/shop/findGym';
import { afterJoinPath } from '@/shop/gym';
import { requestGymSection } from '@/shop/gymSectionRequest';
import { useGymShop } from '@/shop/gymStore';
import { VerifyMembership } from '@/shop/VerifyMembership';
import { openVerify, restartVerify, useGymFirst } from '@/onboarding/gymFirstApi';

export default function VerifyGymScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ then?: string | string[] }>();
  const link = useGymShop((s) => s.link);
  const step = useGymFirst((s) => s.step);
  const host = useGymFirst((s) => s.host);

  useEffect(() => {
    // A redraw (the gym's colours) keeps a running check: openVerify starts afresh only for a new gym or a done one.
    if (link) openVerify(link.gymName, firstNameOf(link.name), link.joinCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link?.memberId]);

  /** Later: where a join went before (the Workout tab, or the check-in). Found: the Gym tab with the plan. */
  const leave = (found = false): void => {
    restartVerify();
    const next = link ? afterJoinPath(link.joinCode, params.then) : '/shop';
    const to = found && next === '/workout' ? '/shop' : next;
    // Found on the Gym tab: "My gym" with the plan, not the Shop a gym with products opens on.
    if (found && to === '/shop') requestGymSection('gym');
    router.replace(to as never);
  };

  useEffect(() => {
    if (host === 'app' && step === 'found') leave(true);
    // leave only reads the route and the link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host, step]);

  // No gym on this phone (left meanwhile): nothing to verify.
  useEffect(() => {
    if (!link) router.replace('/shop');
  }, [link, router]);

  return (
    <Screen onBack={() => leave()}>
      {link ? <VerifyMembership gymName={link.gymName} onLater={() => leave()} /> : null}
      {/* R-917 fresh eyes: "Verify later" scrolls clear of the phone's bottom bar (also sideways). */}
      <BottomBarSpace />
      <BubbleRoom />
    </Screen>
  );
}
