/**
 * R-630 slice B (design note docs/designs/R-630.md 3d): "Our terms and privacy notice changed". Opened at an app open
 * (shop/termsTickRun.startTermsCheck) when a member in a gym, or signed in, has a tick older than the notice. It says
 * what changed, asks for the same tick as joining, and (in a gym) lets the member choose again what to share; the box
 * starts from the switches as they are now. "Not now" goes back: nothing new is shared with the gym until the tick,
 * and the sheet is shown again at the next open. Check-ins and payments keep working meanwhile.
 * Shared code: Android and iPhone alike.
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Card, GhostButton, PrimaryButton, Screen } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { JoinAgreement } from '@/shop/JoinAgreement';
import { JoinSharingBox } from '@/shop/JoinSharingBox';
import { reaskOptionalLine } from '@/shop/joinSharing';
import { useGymShop } from '@/shop/gymStore';
import { leave } from '@/shop/ShopParts';
import { REASK_WORDS, sharingFromPrefs } from '@/shop/termsReask';
import { agreeFromReask } from '@/shop/termsTickRun';
import { color, space, type } from '@/theme/tokens';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';
import { BubbleRoom } from '@/components/BubbleRoom';

export default function TermsChangedScreen() {
  const router = useRouter();
  const inGym = useGymShop((s) => s.link != null);
  const [choice, setChoice] = useState(() => sharingFromPrefs(usePhonePrefs.getState()));
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onAgree = async () => {
    if (busy) return;
    if (!agreed) {
      setError(REASK_WORDS.needTick);
      return;
    }
    setBusy(true);
    await agreeFromReask(inGym ? choice : null);
    setBusy(false);
    leave(router, '/');
  };

  return (
    <Screen title={REASK_WORDS.title} onBack={() => leave(router, '/')}>
      <Card style={{ gap: space.lg }}>
        <View style={{ gap: space.sm }}>
          <Text style={body()}>{REASK_WORDS.when}</Text>
          {REASK_WORDS.changed.map((line) => (
            <View key={line} style={{ flexDirection: 'row', gap: space.sm }}>
              <Text style={body()}>•</Text>
              <Text style={[body(), { flex: 1 }]}>{line}</Text>
            </View>
          ))}
        </View>
        {inGym ? (
          <>
            <JoinSharingBox choice={choice} onChange={setChoice} optional={reaskOptionalLine(choice)} />
            <Text style={quiet()}>{REASK_WORDS.until}</Text>
          </>
        ) : null}
        <JoinAgreement
          agreed={agreed}
          onChange={(v) => {
            setAgreed(v);
            setError(null);
          }}
        />
        <InlineError message={error} />
        <PrimaryButton label={REASK_WORDS.agree} onPress={() => void onAgree()} loading={busy} testID="terms-changed-agree" />
        <GhostButton label={REASK_WORDS.later} onPress={() => leave(router, '/')} />
        <Text style={quiet()}>{REASK_WORDS.laterNote}</Text>
      </Card>
      <BubbleRoom />
    </Screen>
  );
}

/** Read when drawn: gym branding repaints the tokens. */
const body = () => ({ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 }) as const;
const quiet = () => ({ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted, lineHeight: 20 }) as const;
