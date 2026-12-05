/**
 * R-908 (owner, 5 Dec 2026; approved board https://claude.ai/artifact/PrceXXGstz6nuWrwqdGCqx, then 3 optional
 * feature switches in place of the one sharing box): the short "We've updated our terms" sheet. One title, one
 * line; in a gym, 3 optional features (each starts as its switch is now, each with Learn more saying what it
 * shares); the required box with the Terms and Privacy notice; Learn more with what changed; one "Continue",
 * dimmed until the box is ticked. The back arrow (and Android's back) is the way out: nothing new is shared with
 * the gym until the tick, and the sheet is shown again at the next open.
 * Opened once per app open by shop/termsTickRun.startTermsCheck (R-630 slice B). Closing it closes every copy.
 * Shared code: Android and iPhone alike.
 */
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, Text, View } from 'react-native';

import { BubbleRoom } from '@/components/BubbleRoom';
import { Card, PrimaryButton, Screen } from '@/components/ui';
import { useGymShop } from '@/shop/gymStore';
import { withSwitch } from '@/shop/joinSharing';
import { AgreeBox, Bullet, FeatureSwitch, LearnMore, sheetText } from '@/shop/TermsSheetParts';
import { reaskAfterList, REASK_WORDS, sharingFromPrefs, shownFeatures } from '@/shop/termsReask';
import { agreeFromReask, closeTermsSheet, termsSheetShown, topSheetCopies } from '@/shop/termsTickRun';
import { color, space, type } from '@/theme/tokens';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';

export default function TermsChangedScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const link = useGymShop((s) => s.link);
  const inGym = link != null;
  // G2: "See how busy the gym is" only when the gym has busy machines on (as Settings -> What your gym sees).
  const [machinesOn, setMachinesOn] = useState(false);
  const [choice, setChoice] = useState(() => sharingFromPrefs(usePhonePrefs.getState()));
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  // A ref, not state: two fast taps in one frame must not run the tick twice (R-908).
  const going = useRef(false);

  useEffect(() => {
    termsSheetShown(true);
    return () => termsSheetShown(false);
  }, []);

  useEffect(() => {
    if (!link) return;
    let alive = true;
    void import('@/shop/machineBusySync')
      .then((m) => m.syncMachines(link, 'focus'))
      .then((a) => {
        if (alive) setMachinesOn(a?.on === true);
      })
      .catch((e: unknown) => console.warn('[terms] could not read the busy machines switch', e));
    return () => {
      alive = false;
    };
  }, [link]);

  /** G2: close only the sheet's own copies on top of the stack, never a screen the member opened. */
  const close = useCallback(
    (why: 'continue' | 'back') => {
      const names = navigation.getState()?.routes.map((r) => r.name) ?? [];
      closeTermsSheet(router, topSheetCopies(names), why);
    },
    [navigation, router],
  );

  // Android's back closes every copy too, like the back arrow.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        close('back');
        return true;
      });
      return () => sub.remove();
    }, [close]),
  );

  const toggle = (key: string) => setOpen((o) => (o === key ? null : key));

  const onContinue = async () => {
    if (going.current || !agreed) return;
    going.current = true;
    setBusy(true);
    try {
      await agreeFromReask(inGym ? choice : null);
      close('continue');
    } finally {
      setBusy(false);
      going.current = false;
    }
  };

  return (
    <Screen title={REASK_WORDS.title} subtitle={REASK_WORDS.sub} onBack={() => close('back')}>
      <View style={{ gap: space.lg }}>
        {inGym ? (
          <Card style={{ gap: space.xs }}>
            <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkMuted }}>
              {REASK_WORDS.featuresLabel}
            </Text>
            {shownFeatures({ os: Platform.OS, machinesOn }).map((f) => (
              <FeatureSwitch
                key={f.key}
                id={f.key}
                title={f.title}
                more={f.more}
                value={choice[f.key]}
                onChange={(on) => setChoice((c) => withSwitch(c, f.key, on))}
                open={open === f.key}
                onToggle={() => toggle(f.key)}
              />
            ))}
            <Text style={[sheetText(), { color: color.inkMuted }]}>{REASK_WORDS.stay}</Text>
          </Card>
        ) : null}
        <Card style={{ gap: space.xs }}>
          <AgreeBox agreed={agreed} onChange={setAgreed} />
          <LearnMore about="what changed" open={open === 'changed'} onToggle={() => toggle('changed')} testID="terms-changed-agree-more">
            <Text style={[sheetText(), { fontFamily: type.bodySemi }]}>{REASK_WORDS.changedTitle}</Text>
            {REASK_WORDS.changed.map((line) => (
              <Bullet key={line}>{line}</Bullet>
            ))}
            <Text style={sheetText()}>{reaskAfterList(inGym)}</Text>
          </LearnMore>
        </Card>
        <PrimaryButton label={REASK_WORDS.continue} onPress={() => void onContinue()} disabled={!agreed} loading={busy} testID="terms-changed-continue" />
      </View>
      <BubbleRoom />
    </Screen>
  );
}
