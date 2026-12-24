/**
 * R-908 (owner, 5 Dec 2026; approved board https://claude.ai/artifact/PrceXXGstz6nuWrwqdGCqx, then 3 optional
 * feature switches in place of the one sharing box): the short "We've updated our terms" sheet. One title, one
 * line; in a gym, 3 optional features (each starts as its switch is now, each with Learn more saying what it
 * shares); the required box with the Terms and Privacy notice; Learn more with what changed; one "Continue",
 * dimmed until the box is ticked. The back arrow (and Android's back) is the way out: nothing new is shared with
 * the gym until the tick, and the sheet is shown again at the next open.
 * Opened once per app open by shop/termsTickRun.startTermsCheck (R-630 slice B), and again when the app comes back
 * from the background without the tick (G5). Closing it closes every copy. Shared code: Android and iPhone alike.
 * G5 review (5 Dec 2026): laid out as the board (a plain page, a small capitals label, a line between the parts, and
 * Continue pinned at the bottom so it is always on screen, even at the largest text); a switch not shown is saved
 * off; a failed save keeps the sheet open with the app's "Could not save" line.
 */
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, ScrollView, Text, View } from 'react-native';

import { BubbleRoom } from '@/components/BubbleRoom';
import { PrimaryButton, Screen } from '@/components/ui';
import { useGymShop } from '@/shop/gymStore';
import { withSwitch } from '@/shop/joinSharing';
import { AgreeBox, Bullet, FeatureSwitch, LearnMore, sheetText } from '@/shop/TermsSheetParts';
import { choiceToSave, reaskAfterList, REASK_WORDS, sharingFromPrefs, shownFeatures } from '@/shop/termsReask';
import { agreeFromReask, askAfterTerms, closeTermsSheet, termsSheetShown, topSheetCopies } from '@/shop/termsTickRun';
import { color, space, type } from '@/theme/tokens';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';
import { ScreenBottomHeld, useScreenBottomInset } from '@/components/ui/Screen';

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
  const [saveFailed, setSaveFailed] = useState(false);
  // R-934: the phone's bottom bar room this page keeps itself (0 where the round button's strip holds it).
  const bottomInset = useScreenBottomInset();
  const features = shownFeatures({ os: Platform.OS, machinesOn });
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
    setSaveFailed(false);
    try {
      // G5: a switch not shown on this sheet is saved off (never a "yes" the member was not asked for).
      const saved = inGym ? choiceToSave(choice, features) : null;
      const ok = await agreeFromReask(saved);
      // G5: the sheet closes only once the phone kept the tick; otherwise it stays, and Continue tries again.
      if (ok) {
        close('continue');
        void askAfterTerms(saved); // F444: the iPhone's question, after the sheet is gone
      } else setSaveFailed(true);
    } finally {
      setBusy(false);
      going.current = false;
    }
  };

  return (
    <Screen title={REASK_WORDS.title} subtitle={REASK_WORDS.sub} onBack={() => close('back')} scroll={false}>
      {/* The scroll bar shows that more sits below at large text; Continue stays pinned under the list. */}
      {/* R-934: this list ends above the pinned bar, which keeps the phone's bottom bar clear itself. */}
      <ScreenBottomHeld.Provider value>
      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator persistentScrollbar contentContainerStyle={{ paddingBottom: space.lg }}>
        {inGym ? (
          <View style={{ gap: space.xs, marginBottom: space.xl }}>
            <Text
              accessibilityRole="header"
              style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkMuted, letterSpacing: 0.6, textTransform: 'uppercase' }}
            >
              {REASK_WORDS.featuresLabel}
            </Text>
            {features.map((f) => (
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
            <View style={{ height: 1, backgroundColor: color.border, marginTop: space.xl }} />
          </View>
        ) : null}
        <AgreeBox agreed={agreed} onChange={setAgreed} />
        {/* Under the sentence, as the board: lined up with the words, not the box. */}
        <View style={{ paddingLeft: 48 + space.xs }}>
          <LearnMore about="what changed" open={open === 'changed'} onToggle={() => toggle('changed')} testID="terms-changed-agree-more">
            <Text style={[sheetText(), { fontFamily: type.bodySemi }]}>{REASK_WORDS.changedTitle}</Text>
            {REASK_WORDS.changed.map((line) => (
              <Bullet key={line}>{line}</Bullet>
            ))}
            <Text style={sheetText()}>{reaskAfterList(inGym)}</Text>
          </LearnMore>
        </View>
        <BubbleRoom />
      </ScrollView>
      </ScreenBottomHeld.Provider>
      <View style={{ paddingTop: space.md, paddingBottom: bottomInset + space.lg, gap: space.sm }}>
        {saveFailed ? (
          <Text accessibilityLiveRegion="polite" style={[sheetText(), { color: color.criticalText }]} testID="terms-changed-save-failed">
            {REASK_WORDS.saveFailed}
          </Text>
        ) : null}
        <PrimaryButton label={REASK_WORDS.continue} onPress={() => void onContinue()} disabled={!agreed} loading={busy} testID="terms-changed-continue" />
      </View>
    </Screen>
  );
}
