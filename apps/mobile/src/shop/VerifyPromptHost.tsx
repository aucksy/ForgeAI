/**
 * R-782 item 7 (owner, 2 Dec 2026): the verify-membership pop-up, drawn outside the rebuilt app screen
 * (app/_layout.tsx), so a gym-colour rebuild after the join does not lose it. Android only.
 * It waits for the gym's welcome opening and for the gym icon offer, then asks once:
 * "Verify with WhatsApp" opens Find my gym (verifyPath); "Later" closes it.
 * It asks again at show time, because the member's plan may have changed while it waited.
 */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { GhostButton, PrimaryButton, Sheet } from '@/components/ui';
import { onIphone } from '@/lib/onIphone';
import { plusPageOpen } from '@/plan/memberPlan';
import { isQaPlanBuild, memberAccessNow } from '@/plan/memberPlanStore';
import { useGymTheme } from '@/theme/gymTheme';
import { color, space, type } from '@/theme/tokens';

import { proofWaiting } from './findGymApi';
import { useVerifyPrompt, VERIFY_PROMPT, verifyPath, verifyPromptShows } from './verifyPrompt';

/** After the gym icon offer had its turn (it waits 500 ms after the opening, then reads one saved mark). */
const AFTER_OTHERS_MS = 900;

/** Is the pop-up right for this member now? Reads the plan at show time. */
function showsNow(): boolean {
  const why = memberAccessNow().why;
  return verifyPromptShows({
    platform: Platform.OS,
    findGymOpen: plusPageOpen({ page: 'find-gym', qaBuild: isQaPlanBuild(), iphone: onIphone(), why }),
    why,
    proofWaiting: proofWaiting(),
  });
}

/**
 * Offer the pop-up after a join (InviteScreen). `hadProof` is read BEFORE the join: the join hands a waiting
 * Find my gym proof in (claimIfJoined), and that member is linked already. It shows only if showsNow() still holds.
 */
export function offerVerifyAfterJoin(gymName: string, hadProof: boolean): void {
  if (Platform.OS !== 'android' || hadProof) return;
  useVerifyPrompt.getState().offer(gymName);
}

export function VerifyPromptHost() {
  const gymName = useVerifyPrompt((s) => s.gymName);
  const held = useVerifyPrompt((s) => s.held);
  const opening = useGymTheme((s) => s.opening);
  const [shown, setShown] = useState<string | null>(null);

  useEffect(() => {
    if (!gymName || held || opening || shown) return undefined;
    const t = setTimeout(() => {
      const s = useVerifyPrompt.getState();
      if (!s.gymName || s.held || useGymTheme.getState().opening) return;
      if (!showsNow()) {
        s.clear();
        return;
      }
      setShown(s.gymName);
    }, AFTER_OTHERS_MS);
    return () => clearTimeout(t);
  }, [gymName, held, opening, shown]);

  if (Platform.OS !== 'android' || !shown) return null;

  const later = (): void => {
    useVerifyPrompt.getState().clear();
    setShown(null);
  };
  const go = (): void => {
    const name = shown;
    useVerifyPrompt.getState().clear();
    setShown(null);
    router.push(verifyPath(name) as never);
  };
  const body = { fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 } as const;

  return (
    <Sheet
      visible
      title={VERIFY_PROMPT.title}
      onClose={later}
      closeLabel={VERIFY_PROMPT.later}
      footer={
        <View style={{ gap: space.sm }}>
          <PrimaryButton label={VERIFY_PROMPT.go} onPress={go} testID="verify-prompt-host-go" />
          <GhostButton label={VERIFY_PROMPT.later} onPress={later} />
        </View>
      }
    >
      <View testID="verify-prompt">
        <Text style={body}>{VERIFY_PROMPT.body}</Text>
      </View>
    </Sheet>
  );
}
