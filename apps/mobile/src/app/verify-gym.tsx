/**
 * R-917: "Verify your gym membership" in the set-up app: after a join on the gym's link (InviteScreen) and from the
 * Gym tab's "Verify your membership" card (MembershipCard, NO_PHONE). The same screen as the welcome's verify step
 * (shop/VerifyMembership.tsx). Found -> the Workout tab with the verified card (R-1099 F445; from a Gym tab card,
 * `from=gym`: the Gym tab; after a check-in poster's join: the check-in). "Verify
 * later" / "Continue to the app" -> the same place, nothing changes; the Gym tab's card offers it again.
 */
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

import { BubbleRoom } from '@/components/BubbleRoom';
import { Screen } from '@/components/ui';
import { backStepOf, verifyPageGym, verifyPageMoves } from '@/shop/comeBack';
import { firstNameOf } from '@/shop/findGym';
import { afterJoinPath } from '@/shop/gym';
import { requestGymSection } from '@/shop/gymSectionRequest';
import { useGymShop } from '@/shop/gymStore';
import { showVerifiedNote } from '@/shop/verifiedNote';
import { VerifyMembership } from '@/shop/VerifyMembership';
import { backToNumber, joinAgain, joinedPageClosed, letGoIfGone, openVerify, readComeBack, restartVerify, useGymFirst } from '@/onboarding/gymFirstApi';

/**
 * join-one-journey F475: she leaves this page by her own tap, which also lets a gym go that is gone already: until this
 * time the "no gym" effect never moves her to the Gym tab. Outside the page, because the app draws its pages again when
 * the gym's colours go; a time, so that it can never stay on.
 */
let leavingUntil = 0;
const LEAVING_MS = 5000;

export default function VerifyGymScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ then?: string | string[]; from?: string | string[] }>();
  const link = useGymShop((s) => s.link);
  const step = useGymFirst((s) => s.step);
  const host = useGymFirst((s) => s.host);
  const joined = useGymFirst((s) => s.joined);
  const joiningAgain = useGymFirst((s) => s.joiningAgain);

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
    // F475: on the "no longer joined" card the phone lets that gym go first, and the Workout tab opens.
    leavingUntil = Date.now() + LEAVING_MS;
    const gone = letGoIfGone();
    restartVerify();
    const next = gone ? '/workout' : link ? afterJoinPath(link.joinCode, params.then) : '/shop';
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

  /** F475 "Join again": the old gym goes, and this page becomes the join page of the same gym. */
  const rejoin = async (): Promise<void> => {
    if (useGymFirst.getState().joiningAgain) return;
    leavingUntil = Number.POSITIVE_INFINITY;
    try {
      const code = await joinAgain();
      if (code) router.replace(`/j/${code}` as never);
    } finally {
      leavingUntil = Date.now() + LEAVING_MS;
    }
  };

  // No gym on this phone (left meanwhile): nothing to verify. When another reader let it go while her card was open, the
  // card says so (with no gym, readComeBack shows "no longer joined").
  const hasLink = link != null;
  const hasJoined = joined != null;
  useEffect(() => {
    const moves = verifyPageMoves({ hasLink, joiningAgain, leaving: Date.now() < leavingUntil, step, hasJoined });
    if (moves === 'sayGone') void readComeBack();
    else if (moves === 'gymTab') router.replace('/shop');
  }, [hasLink, joiningAgain, step, hasJoined, router]);

  // 1b (design E10, F426): Back on the not-on-list card goes to the number step with the number in the box (as on the
  // welcome); after a sent join request ('sent') and on every other step it leaves as before. F475: on the "no longer
  // joined" card Back is "Skip for now", and it waits while "Join again" is at work.
  const onBack = (): void => {
    const g = useGymFirst.getState();
    const at = backStepOf(g);
    if (at === 'joining') return;
    if (at === 'gone') return leave();
    if (g.step === 'notOnList' && g.comeBack !== 'sent') backToNumber();
    else leave();
  };
  // Android's Back key on that card does the same; on every other step the phone's own Back runs as before. Only while
  // this screen is in front (review of 1b): a screen opened on top keeps its own Back.
  const backHere = useRef(onBack);
  backHere.current = onBack;
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        const g = useGymFirst.getState();
        const at = backStepOf(g);
        if (at === 'joining' || at === 'gone') {
          backHere.current();
          return true;
        }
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

  const gymName = verifyPageGym({ linkGym: link?.gymName ?? null, joinedGym: joined?.gymName ?? null, step });
  return (
    <Screen onBack={onBack}>
      {gymName != null ? <VerifyMembership gymName={gymName} onLater={() => leave()} onJoinAgain={rejoin} /> : null}
      <BubbleRoom />
    </Screen>
  );
}
