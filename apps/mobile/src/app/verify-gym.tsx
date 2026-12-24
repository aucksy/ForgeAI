/**
 * R-917: "Verify your gym membership" in the set-up app: after a join on the gym's link (InviteScreen) and from the
 * Gym tab's "Verify your membership" card (MembershipCard, NO_PHONE). The same screen as the welcome's verify step
 * (shop/VerifyMembership.tsx). Found -> the Workout tab with the verified card (R-1099 F445; from a Gym tab card,
 * `from=gym`: the Gym tab; after a check-in poster's join: the check-in). "Verify
 * later" / "Continue to the app" -> the same place, nothing changes; the Gym tab's card offers it again.
 */
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { BackHandler } from 'react-native';

import { BubbleRoom } from '@/components/BubbleRoom';
import { Screen } from '@/components/ui';
import { firstNameOf } from '@/shop/findGym';
import { afterJoinPath } from '@/shop/gym';
import { requestGymSection } from '@/shop/gymSectionRequest';
import { useGymShop } from '@/shop/gymStore';
import { showVerifiedNote } from '@/shop/verifiedNote';
import { VerifyMembership } from '@/shop/VerifyMembership';
import { backToNumber, joinedPageClosed, openVerify, restartVerify, useGymFirst } from '@/onboarding/gymFirstApi';

export default function VerifyGymScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ then?: string | string[]; from?: string | string[] }>();
  const link = useGymShop((s) => s.link);
  const step = useGymFirst((s) => s.step);
  const host = useGymFirst((s) => s.host);

  useEffect(() => {
    // A redraw (the gym's colours) keeps a running check: openVerify starts afresh only for a new gym or a done one.
    if (link) openVerify(link.gymName, firstNameOf(link.name), link.joinCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link?.memberId]);
  // The iPhone's swipe back runs no leave(): a message that is still being made stops here, so WhatsApp never opens
  // over the next page (the join page does the same, InviteScreen).
  useEffect(() => joinedPageClosed, []);

  /**
   * Later: where a join went before (the Workout tab, or the check-in). Found (R-1099 F445, design W3): the Workout
   * tab with "Your {gym} membership is verified." (or the check-in); started from a Gym tab card (`from=gym`): the Gym
   * tab with the plan, no card.
   */
  const leave = (found = false): void => {
    restartVerify();
    const next = link ? afterJoinPath(link.joinCode, params.then) : '/shop';
    const fromGym = (Array.isArray(params.from) ? params.from[0] : params.from) === 'gym';
    const to = found && fromGym && next === '/workout' ? '/shop' : next;
    // Found on the Gym tab: "My gym" with the plan, not the Shop a gym with products opens on.
    if (found && to === '/shop') requestGymSection('gym');
    router.replace(to as never);
    if (found && to === '/workout') showVerifiedNote(link?.gymName ?? '');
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

  // 1b (design E10, F426): Back on the not-on-list card goes to the number step with the number in the box (as on the
  // welcome); after a sent join request ('sent') and on every other step it leaves as before.
  const onBack = (): void => {
    const g = useGymFirst.getState();
    if (g.step === 'notOnList' && g.comeBack !== 'sent') backToNumber();
    else leave();
  };
  // Android's Back key on that card does the same; on every other step the phone's own Back runs as before. Only while
  // this screen is in front (review of 1b): a screen opened on top keeps its own Back.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        const g = useGymFirst.getState();
        if (g.step !== 'notOnList' || g.comeBack === 'sent') return false;
        backToNumber();
        return true;
      });
      return () => sub.remove();
    }, []),
  );
  // iPhone swipe-back on that card (spec "Back goes to the step before", review of 1b): an edge swipe would close the
  // screen, so it is off while Back means the number step (the header's back runs onBack); on again on every other step.
  const navigation = useNavigation();
  const comeBack = useGymFirst((s) => s.comeBack);
  const backToForm = step === 'notOnList' && comeBack !== 'sent';
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !backToForm });
  }, [backToForm, navigation]);

  return (
    <Screen onBack={onBack}>
      {link ? <VerifyMembership gymName={link.gymName} onLater={() => leave()} /> : null}
      <BubbleRoom />
    </Screen>
  );
}
