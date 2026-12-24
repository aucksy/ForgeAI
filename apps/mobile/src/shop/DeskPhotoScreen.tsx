/**
 * R-1135 (F584, desk-ask-photo): "Add your photo", the page after "Ask the desk to add me". A member takes or chooses a
 * clear, recent photo of her face, sees it, and sends it with her request; she can skip it at every step, and later
 * change or remove it from the Gym tab card. One page draws all the states (design.md "Screen states"); its rules and
 * words: deskPhoto.ts, the phone's parts (camera, gallery, files, the send): deskPhotoSend.ts, both tested.
 * The buttons are pinned under the words, so the next step is in view at every text size.
 */
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Linking, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { BubbleRoom } from '@/components/BubbleRoom';
import { WholeWordsText } from '@/components/WholeWordsText';
import { askConfirm, Card, GhostButton, Icon, PrimaryButton, Screen, type IconName } from '@/components/ui';
import { ScreenBottomHeld, usePinnedBarEnd } from '@/components/ui/Screen';
import { useAnnounce } from '@/components/ui/useAnnounce';
import { goBack } from '@/lib/goBack';
import { reportCaught } from '@/lib/reportCaught';
import { TextLink } from '@/onboarding/components/WelcomeParts';
import { adultHere, askWhenDrawn } from '@/onboarding/gymFirstApi';
import { color, radius, space, type } from '@/theme/tokens';

import { DESK_PHOTO_WORDS as W, deskPhotoNotSent, deskPhotoPage, deskPhotoRemoveState, deskPhotoState, deskPhotoTitle, type DeskPhotoFrom, type DeskPhotoStep } from './deskPhoto';
import { clearDeskPhoto, pickDeskPhoto, removeDeskPhoto, sendDeskPhoto, type DeskPhotoHow } from './deskPhotoSend';
import { useGymShop } from './gymStore';

/** The steps that show the photo she took or chose. */
const WITH_PHOTO: readonly DeskPhotoStep[] = ['preview', 'sending', 'sent', 'notSent'];

/** The steps that show one line under a round icon: what happened, in the member's words. */
function plainLine(step: DeskPhotoStep, gym: string): { icon: IconName; line: string; good?: boolean; bad?: boolean } | null {
  if (step === 'cannotUse') return { icon: 'camera', line: W.cannotUse };
  if (step === 'cameraRefused') return { icon: 'camera', line: W.cameraRefused };
  if (step === 'noCamera') return { icon: 'camera', line: W.noCamera };
  if (step === 'galleryFailed') return { icon: 'camera', line: W.galleryFailed };
  if (step === 'joined') return { icon: 'check', line: W.joined(gym), good: true };
  if (step === 'cannotAdd') return { icon: 'person', line: W.cannotAdd };
  if (step === 'removed') return { icon: 'check', line: W.removed, good: true };
  if (step === 'removeFailed') return { icon: 'trash', line: W.removeFailed, bad: true };
  return null;
}

/** `first`: what the page shows first: S1, S16 ("Change photo"), or a test build's own state (membershipQa.ts). */
export function DeskPhotoScreen({ from, first, home }: { from: DeskPhotoFrom; first: DeskPhotoStep; home: 'ask' | 'change' }) {
  const router = useRouter();
  const gym = useGymShop((s) => s.link?.gymName ?? null);
  const [step, setStep] = useState<DeskPhotoStep>(first);
  const [photo, setPhoto] = useState<string | null>(null);
  const [how, setHow] = useState<DeskPhotoHow>('camera');
  const barEnd = usePinnedBarEnd();
  const win = useWindowDimensions();
  /** False when the page went away: an answer that comes later draws nothing. */
  const here = useRef(true);
  const closing = useRef(false);
  /** The camera, the gallery, the send or the remove runs: a second tap does nothing. */
  const busy = useRef(false);

  /** Skip, Done, the arrow: one time, so a double tap never closes the page below too. */
  const close = (): void => {
    if (closing.current) return;
    closing.current = true;
    goBack(router, '/workout');
  };

  // The page goes away in any way (a button, Back, the iPhone's swipe): no file stays, and after the ask the phone's
  // question about notifications comes now (design.md, the `from` table).
  useEffect(() => {
    here.current = true;
    deskPhotoPage.open = true;
    return () => {
      here.current = false;
      deskPhotoPage.open = false;
      clearDeskPhoto().catch((e: unknown) => reportCaught('desk-photo/clear', e));
      if (from === 'ask') askWhenDrawn();
    };
  }, [from]);

  // No gym on this phone (she left it meanwhile), or a member under 18: no photo is asked for.
  useEffect(() => {
    if (gym == null) close();
    // close only reads the router.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gym]);
  useEffect(() => {
    adultHere()
      .then((yes) => {
        if (!yes && here.current) close();
      })
      .catch((e: unknown) => reportCaught('desk-photo/age', e));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const name = gym ?? '';
  const plain = plainLine(step, name);
  const notSent = deskPhotoNotSent(home);
  // The steps that change with no tap of hers are spoken; the first page and the preview are read as they are.
  useAnnounce(step === 'getting' ? W.getting : step === 'sending' ? W.sendingLine : step === 'sent' ? W.sent(name) : step === 'notSent' ? notSent.line : plain?.line);

  const pick = async (by: DeskPhotoHow): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    try {
      // The button's own press is drawn before the camera or the gallery covers the page (as edit-profile.tsx).
      await new Promise((r) => setTimeout(r, 260));
      if (!here.current) return;
      const got = await pickDeskPhoto(by, () => {
        if (here.current) setStep('getting');
      });
      if (!here.current) return;
      if (got.kind === 'photo') {
        setPhoto(got.uri);
        setHow(by);
        setStep('preview');
      } else if (got.kind === 'closed') {
        // S11: the photo she had, else the first page.
        setStep(photo ? 'preview' : home);
      } else {
        // Our copy of a photo before is not shown again: she chooses afresh.
        setPhoto(null);
        setStep(got.kind);
      }
    } finally {
      busy.current = false;
    }
  };

  const send = async (): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    setStep('sending');
    try {
      const next = deskPhotoState(await sendDeskPhoto());
      if (!here.current) return;
      if (next === 'closed') return close(); // S13: the page below shows its own closed card.
      if (next === 'cannotUse') setPhoto(null);
      setStep(next);
    } finally {
      busy.current = false;
    }
  };

  const remove = async (): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    setStep('removing');
    try {
      const next = deskPhotoRemoveState(await removeDeskPhoto());
      if (here.current) setStep(next);
    } finally {
      busy.current = false;
    }
  };
  const askRemove = async (): Promise<void> => {
    if (busy.current) return;
    const yes = await askConfirm({ title: W.removeTitle, body: W.removeBody, confirmLabel: W.removeYes, cancelLabel: W.removeNo, destructive: true });
    if (yes && here.current) await remove();
  };

  const body = { fontFamily: type.body, fontSize: type.size.body, lineHeight: 22, color: color.inkSecondary } as const;
  const heading = (words: string) => (
    <WholeWordsText accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h2, color: color.ink }}>
      {words}
    </WholeWordsText>
  );

  const question = (
    <Card style={{ gap: space.md }}>
      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, lineHeight: 18, color: color.accentBright }}>{home === 'change' ? W.withRequest : W.requestWith(name)}</Text>
      {heading(W.heading)}
      <Text style={body}>{home === 'change' ? W.bodyChange : W.body}</Text>
      {/* Who sees the photo, and for how long, stands above the hints: at large text the hints may go under the buttons,
          this may not (pictures of 25 Dec 2026). */}
      <Text style={{ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 18, color: color.inkSecondary }}>{W.whoSees(name)}</Text>
      <View style={{ gap: space.sm }}>
        {W.hints.map((hint) => (
          <View key={hint} style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ paddingTop: 1 }}>
              <Icon name="check" size={16} color={color.accent} />
            </View>
            <Text style={{ flex: 1, fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 18, color: color.ink }}>{hint}</Text>
          </View>
        ))}
      </View>
    </Card>
  );

  // Large, but the words under it and the buttons stay in view on a 360 x 800 phone.
  const side = Math.min(320, win.width - 2 * space.screenX, Math.round(win.height * 0.36));
  const picture = photo ? (
    <Image
      source={{ uri: photo }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={W.photoLabel}
      style={{ width: side, height: side, alignSelf: 'center', borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, backgroundColor: color.surface, opacity: step === 'sending' ? 0.6 : 1 }}
      testID="desk-photo-preview"
    />
  ) : null;

  const withPhoto = (
    <View style={{ gap: space.lg }}>
      {picture}
      {step === 'preview' ? (
        <View style={{ gap: space.sm }}>
          {heading(W.clear)}
          <Text style={body}>{W.useWhat(name)}</Text>
        </View>
      ) : step === 'sending' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md }}>
          <ActivityIndicator color={color.accent} />
          <Text style={[body, { color: color.ink, flexShrink: 1 }]} testID="desk-photo-note">
            {W.sendingLine}
          </Text>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: space.md }}>
          {step === 'sent' ? <Icon name="check" size={22} color={color.goodText} /> : null}
          <Text style={[body, { color: step === 'sent' ? color.ink : color.criticalText, flex: 1 }]} testID="desk-photo-note">
            {step === 'sent' ? W.sent(name) : notSent.line}
          </Text>
        </View>
      )}
    </View>
  );

  const shown: ReactNode = WITH_PHOTO.includes(step) ? (
    withPhoto
  ) : step === 'getting' ? (
    <View style={{ alignItems: 'center', gap: space.lg, paddingVertical: space.xxxl }}>
      <ActivityIndicator size="large" color={color.accent} />
      <Text style={[body, { color: color.ink, textAlign: 'center' }]} testID="desk-photo-note">
        {W.getting}
      </Text>
    </View>
  ) : plain ? (
    <Card style={{ alignItems: 'center', gap: space.lg, paddingVertical: space.xxl }}>
      <View style={{ width: 72, height: 72, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: color.accentSoft }}>
        <Icon name={plain.icon} size={32} color={plain.good ? color.goodText : plain.bad ? color.criticalText : color.accent} />
      </View>
      <Text style={[body, { color: color.ink, textAlign: 'center' }]} testID="desk-photo-note">
        {plain.line}
      </Text>
    </Card>
  ) : (
    question
  );

  const skip = <TextLink label={W.skip} onPress={close} testID="desk-photo-skip" />;
  const done = <PrimaryButton label={W.done} onPress={close} testID="desk-photo-done" />;
  const choose = (main: boolean) =>
    main ? (
      <PrimaryButton label={W.gallery} onPress={() => void pick('gallery')} testID="desk-photo-gallery" />
    ) : (
      <GhostButton label={W.gallery} disabled={step === 'removing'} onPress={() => void pick('gallery')} testID="desk-photo-gallery" />
    );

  const buttons = (): ReactNode => {
    switch (step) {
      case 'getting':
        return null;
      case 'preview':
        return (
          <>
            <PrimaryButton label={W.use} icon="check" onPress={() => void send()} testID="desk-photo-use" />
            <GhostButton label={how === 'camera' ? W.takeAnother : W.chooseAnother} onPress={() => void pick(how)} testID="desk-photo-again" />
            {skip}
          </>
        );
      case 'sending':
        return <PrimaryButton label={W.sending} disabled onPress={() => undefined} testID="desk-photo-use" />;
      case 'notSent':
        return (
          <>
            <PrimaryButton label={W.tryAgain} onPress={() => void send()} testID="desk-photo-try-again" />
            <TextLink label={notSent.leave} onPress={close} testID="desk-photo-without" />
          </>
        );
      case 'cameraRefused':
        return (
          <>
            {choose(true)}
            <GhostButton
              label={W.openSettings}
              icon="settings"
              onPress={() => void Linking.openSettings().catch((e: unknown) => reportCaught('desk-photo/open-settings', e))}
              testID="desk-photo-settings"
            />
            {skip}
          </>
        );
      case 'noCamera':
        return (
          <>
            {choose(true)}
            {skip}
          </>
        );
      case 'removeFailed':
        return (
          <>
            <PrimaryButton label={W.tryAgain} onPress={() => void remove()} testID="desk-photo-try-again" />
            <TextLink label={W.removeNo} onPress={close} testID="desk-photo-keep" />
          </>
        );
      case 'sent':
      case 'joined':
      case 'cannotAdd':
      case 'removed':
      case 'closed':
        return done;
      default:
        // S1, S7, S10 and S16 ("Change photo", and while a remove runs).
        return (
          <>
            <PrimaryButton label={W.take} icon="camera" disabled={step === 'removing'} onPress={() => void pick('camera')} testID="desk-photo-take" />
            {choose(false)}
            {home === 'change' || step === 'removing' ? (
              <GhostButton label={step === 'removing' ? W.removing : W.remove} disabled={step === 'removing'} onPress={() => void askRemove()} testID="desk-photo-remove" />
            ) : (
              skip
            )}
          </>
        );
    }
  };

  return (
    <Screen scroll={false} title={deskPhotoTitle(step, home)} onBack={close}>
      <View style={{ flex: 1 }} testID="desk-photo-screen" collapsable={false}>
        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: space.lg }}>
          {shown}
          {/* The pinned buttons keep the phone's bottom bar clear, so the words add no room for it. */}
          <ScreenBottomHeld.Provider value>
            <BubbleRoom />
          </ScreenBottomHeld.Provider>
        </ScrollView>
        <View style={{ gap: space.sm, paddingTop: space.sm, paddingBottom: barEnd }}>{buttons()}</View>
      </View>
    </Screen>
  );
}
