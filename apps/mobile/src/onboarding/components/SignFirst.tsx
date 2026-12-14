/**
 * R-1011 (ledger ON-A; member prototype ef9e5b51 v1796836800-d909, screen signFirst; design note
 * docs/designs/R-1011.md section 3): the Android first screen. Logo; the gym face when a waiting gym code is found;
 * "Sign in to join <gym>" or "Get stronger every week"; at the bottom the 18+ box (until ticked once on this phone),
 * the message line, "Continue with Google", a quiet "Continue with phone number" (D1), the R-910 privacy line (D6)
 * and a faint "Other ways to start" (D3). Offline: the prototype's "You're offline" card in place of the buttons.
 *
 * One sign-in at a time (a ref, as WelcomeGoogle). SignFirst signs in itself (useAccount.signIn), so there is no extra
 * "Next". It moves on only on a clean sign-in (signFirst.afterSignIn): with the waiting gym code to today's join
 * screen, else to today's setup steps; an account that already had a profile opens the app by itself. QA builds with
 * the 'googleSignIn' stand-in answer from a qa-google link instead of Google (said on screen).
 */
import NetInfo from '@react-native-community/netinfo';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, ActivityIndicator, Text, View } from 'react-native';

import { googleNameParts, type NameParts } from '@/cloud/accountName';
import { qaGoogleAnswer } from '@/cloud/qaGoogle';
import { MettleUpLogo } from '@/components/brand/MettleUpLogo';
import { Card } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { PressScale } from '@/components/ui/PressScale';
import { success, thud } from '@/lib/haptics';
import { pictureUrl } from '@/cloud/picture';
import { gymInitial, type GymPreview } from '@/shop/gym';
import { apiPreview } from '@/shop/gymApi';
import { JoinAgreement } from '@/shop/JoinAgreement';
import { useTermsAgreement } from '@/shop/useTermsAgreement';
import { useAccount } from '@/store/accountStore';
import { color, radius, space, type } from '@/theme/tokens';

import { SIGN_IN } from '../phoneSignIn';
import { START_WORDS } from '../welcomeStart';
import { afterSignIn, isOffline, SIGN_FIRST_WORDS, signFirstFace, type GymLook, type SignInAnswer, type SignInStep } from '../signFirst';
import { ErasedNote } from './ErasedNote';
import { GoogleG, OrangePill, OutlinePill, TextLink } from './WelcomeParts';
import { WholeWordsText } from '@/components/WholeWordsText';

/** Where SignFirst hands over. `name` = Google's name parts (null parts when Google gave none). */
export type SignFirstDone = { kind: 'join'; name: NameParts } | { kind: 'setup'; skipName: boolean; name: NameParts };

export function SignFirst({
  code,
  finding,
  offline,
  onOffline,
  onDone,
  onPhone,
  onOtherWays,
  onOfflineStart,
  onApp,
  faceWords,
  googleNote,
  otherWays,
}: {
  /** The waiting gym code, or null. */
  code: string | null;
  /** Play's install referrer is still being read (at most 3 s). */
  finding: boolean;
  /** isOffline() of NetInfo, kept by the welcome (it also picks this screen). */
  offline: boolean;
  /** A NetInfo answer read here (Try again, or a failure): the welcome keeps it. */
  onOffline: (offline: boolean) => void;
  onDone: (d: SignFirstDone) => void;
  onPhone: () => void;
  onOtherWays: () => void;
  /** Offline "Start a workout": today's "Use without an account" setup (D5). */
  onOfflineStart: () => void;
  /** R-1054 B: a sign-in on a phone that is already set up (the 'app' step): the restore screen opens the app. */
  onApp?: () => void;
  /** R-1054 B: the title and line in place of the sign-in-first words (the gym tile still shows). */
  faceWords?: { title: string; line: string };
  /** R-1054 B (G2 A1): set for a phone-number account: a Google tap shows this line and makes no sign-in. */
  googleNote?: string | null;
  /** R-1054 B: drawn in place of the "Other ways to start" link once the restore screen has opened it. */
  otherWays?: ReactNode;
}) {
  const [look, setLook] = useState<GymLook>(null);
  const [preview, setPreview] = useState<GymPreview | null>(null);
  const [line, setLine] = useState<string | null>(null);
  const [retry, setRetry] = useState(false);
  const [qaSaid, setQaSaid] = useState<string | null>(null);
  const [signing, setSigning] = useState(false);
  const inFlight = useRef(false);
  const lastName = useRef<NameParts>({ first: null, last: null, full: null });
  const agreement = useTermsAgreement('google');

  // The waiting gym's preview: never blocks the buttons; the words switch when it arrives.
  useEffect(() => {
    let live = true;
    setPreview(null);
    if (!code) {
      setLook(null);
      return;
    }
    setLook({ state: 'loading' });
    void apiPreview(code)
      .then((r) => {
        if (!live) return;
        if (!r.ok) setLook({ state: 'failed' });
        else if (!r.data) setLook({ state: 'none' });
        else {
          setPreview(r.data);
          setLook({ state: 'found', gymName: r.data.gymName });
        }
      })
      .catch((e: unknown) => {
        console.warn('[signFirst] the gym preview failed', e);
        if (live) setLook({ state: 'failed' });
      });
    return () => {
      live = false;
    };
  }, [code]);

  const face = signFirstFace({ code, finding, look });
  const shown = faceWords ? { ...face, title: faceWords.title, line: faceWords.line } : face;

  const readOffline = useCallback(async (): Promise<boolean> => {
    try {
      const now = isOffline(await NetInfo.fetch());
      onOffline(now);
      return now;
    } catch (e) {
      console.warn('[signFirst] could not read the network state', e);
      return false;
    }
  }, [onOffline]);

  const handOver = (step: SignInStep): void => {
    switch (step.kind) {
      case 'stay':
        setLine(step.line);
        if (step.line) thud();
        return;
      case 'offline':
        setLine(null);
        onOffline(true);
        return;
      case 'retry':
        setRetry(true);
        setLine(step.line);
        thud();
        return;
      case 'app':
        success();
        onApp?.();
        return;
      case 'join':
        success();
        onDone({ kind: 'join', name: lastName.current });
        return;
      case 'setup':
        success();
        onDone({ kind: 'setup', skipName: step.skipName, name: lastName.current });
        return;
      // R-1057 build step 1 (pure rules first): the down card, the refusal choices and the welcome-back route are
      // drawn in the next commit; until then they behave as before (the words stay on screen; the app opens).
      case 'down':
      case 'refused':
        setLine(step.line);
        thud();
        return;
      case 'welcomeBack':
        success();
        onApp?.();
        return;
      case 'findGym':
        success();
        onDone({ kind: 'setup', skipName: (lastName.current.full ?? '').trim().length > 0, name: lastName.current });
    }
  };

  /** Google, or the QA stand-in's made-up answer. */
  const ask = async (): Promise<SignInAnswer> => {
    const qa = qaGoogleAnswer();
    if (qa) {
      setQaSaid(SIGN_FIRST_WORDS.qaSaid(qa.answer));
      if (qa.answer === 'cancel') return { kind: 'closed' };
      if (qa.answer === 'error') return { kind: 'error', words: 'Could not sign in with Google. Check your internet and try again.' };
      lastName.current = googleNameParts({ givenName: qa.first, familyName: qa.last, name: [qa.first, qa.last].filter(Boolean).join(' ') });
      return { kind: 'signed-in', setUp: true, copyFailed: false, note: null };
    }
    if (useAccount.getState().busy) return { kind: 'busy' };
    const r = await useAccount.getState().signIn({ fromWelcome: true });
    if (r.kind === 'cancelled') return { kind: 'closed' };
    if (r.kind === 'error') return { kind: 'error', words: r.words };
    lastName.current = r.nameParts ?? googleNameParts({ name: r.name });
    return { kind: 'signed-in', setUp: r.setUp, copyFailed: r.copyFailed === true, note: r.note };
  };

  const go = async (): Promise<void> => {
    if (googleNote) {
      thud();
      setLine(googleNote);
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setLine(null);
    try {
      if (!retry) {
        const notAgreed = await agreement.check();
        if (notAgreed) {
          thud();
          setLine(notAgreed);
          return;
        }
      }
      setSigning(true);
      const answer = await ask();
      const offlineNow = answer.kind === 'error' ? await readOffline() : false;
      if (answer.kind === 'signed-in' && !answer.copyFailed) setRetry(false);
      handOver(afterSignIn(answer, { gymCode: code != null, offlineNow, name: lastName.current.full }));
    } catch (e) {
      console.warn('[signFirst] sign-in failed', e);
      thud();
      setLine('Could not sign in with Google. Check your internet and try again.');
    } finally {
      setSigning(false);
      inFlight.current = false;
    }
  };

  const tryOnline = async (): Promise<void> => {
    if (await readOffline()) AccessibilityInfo.announceForAccessibility(SIGN_FIRST_WORDS.stillOffline);
  };

  /** "Continue without waiting": the copy keeps "bring back first", so nothing here is sent before it comes in. */
  const goOn = (): void => {
    setRetry(false);
    setLine(null);
    onDone(code ? { kind: 'join', name: lastName.current } : { kind: 'setup', skipName: (lastName.current.full ?? '').length > 0, name: lastName.current });
  };

  return (
    <View style={{ flexGrow: 1 }} testID="sign-first">
      <View style={{ minHeight: 48, justifyContent: 'center' }}>
        <MettleUpLogo height={26} />
      </View>

      <View style={{ paddingTop: face.gym ? space.xl : space.xxl, gap: space.sm }}>
        {face.gym && preview ? <GymFace gym={preview} codeLine={face.gym.codeLine} /> : null}
        <WholeWordsText
          accessibilityRole="header"
          style={{ fontFamily: type.display, fontSize: 30, lineHeight: 36, color: color.ink, letterSpacing: -0.3, marginTop: face.gym ? space.lg : 0 }}
        >
          {shown.title}
        </WholeWordsText>
        <Text style={{ fontFamily: type.body, fontSize: 16, color: color.inkMuted, lineHeight: 23 }}>{shown.line}</Text>
        {face.finding ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }} testID="sign-first-finding">
            <ActivityIndicator size="small" color={color.accent} />
            <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }}>{SIGN_FIRST_WORDS.finding}</Text>
          </View>
        ) : null}
      </View>

      <View style={{ flexGrow: 1, minHeight: 28 }} />

      <View>
        {/* R-704: "Everything erased." for a few seconds right after a full erase, over the gap above the buttons. */}
        <ErasedNote style={{ position: 'absolute', bottom: '100%', left: 0, right: 0, marginBottom: space.md }} />
        {offline ? (
          <Card>
            <View style={{ gap: space.sm }} accessibilityRole="summary" accessibilityLiveRegion="polite" testID="sign-first-offline">
              <WholeWordsText style={{ fontFamily: type.display, fontSize: type.size.h2, color: color.ink }}>{SIGN_FIRST_WORDS.offlineTitle}</WholeWordsText>
              <Text style={{ fontFamily: type.body, fontSize: type.size.body, color: color.inkSecondary, lineHeight: 22 }}>{SIGN_FIRST_WORDS.offlineBody}</Text>
              <View style={{ gap: space.sm, marginTop: space.sm }}>
                <OrangePill label={SIGN_FIRST_WORDS.offlineGo} onPress={onOfflineStart} testID="sign-first-offline-go" />
                <OutlinePill label={SIGN_FIRST_WORDS.retry} onPress={() => void tryOnline()} testID="sign-first-offline-retry" />
              </View>
            </View>
          </Card>
        ) : (
          <View style={{ gap: space.md }}>
            {agreement.ask && !retry ? (
              <JoinAgreement
                agreed={agreement.ticked}
                onChange={(v) => {
                  agreement.tick(v);
                  setLine(null);
                }}
              />
            ) : null}
            <InlineError message={line} />
            {qaSaid ? <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }}>{qaSaid}</Text> : null}
            <GoogleButton
              label={retry ? SIGN_FIRST_WORDS.retry : signing ? SIGN_FIRST_WORDS.signingIn : SIGN_FIRST_WORDS.google}
              loading={signing}
              onPress={() => void go()}
              testID="sign-first-google"
            />
            {retry ? (
              <TextLink label={SIGN_FIRST_WORDS.continueAnyway} onPress={goOn} testID="sign-first-continue" />
            ) : (
              <>
                <OutlinePill label={SIGN_IN.button} onPress={onPhone} testID="sign-first-phone" />
                <Text testID="sign-first-account-line" style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 19 }}>
                  {START_WORDS.accountLine}
                </Text>
                {otherWays ?? (
                  <View style={{ alignItems: 'center' }}>
                    <TextLink label={SIGN_IN.otherWays} faint onPress={onOtherWays} testID="sign-first-other-ways" />
                  </View>
                )}
              </>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

/** The prototype's gym face: a 64 dp tile on the gym's own background with its logo (or first letter), name, code. */
function GymFace({ gym, codeLine }: { gym: GymPreview; codeLine: string }) {
  const [failed, setFailed] = useState(false);
  const logo = gym.brand?.logoUrl && !failed ? gym.brand.logoUrl : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }} testID="sign-first-gym">
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: radius.md,
          backgroundColor: gym.brand?.bg ?? color.surfaceSunken,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {logo ? (
          <Image source={{ uri: pictureUrl(logo) }} contentFit="contain" style={{ width: 56, height: 56 }} onError={() => setFailed(true)} accessibilityIgnoresInvertColors />
        ) : (
          <Text style={{ fontFamily: type.display, fontSize: 26, color: gym.brand?.accent ?? color.accent }}>{gymInitial(gym.gymName)}</Text>
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }} numberOfLines={2}>
          {gym.gymName}
        </Text>
        <Text style={{ fontFamily: type.body, fontSize: 13, color: color.inkMuted }}>{codeLine}</Text>
      </View>
    </View>
  );
}

/** The prototype's white Google button (white in dark mode too, as Google asks), with Google's G. */
function GoogleButton({ label, loading, onPress, testID }: { label: string; loading: boolean; onPress: () => void; testID: string }) {
  return (
    <PressScale
      onPress={onPress}
      disabled={loading}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={loading ? { busy: true } : undefined}
      style={{
        minHeight: 52,
        paddingVertical: space.sm,
        paddingHorizontal: space.md,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: color.borderStrong,
        backgroundColor: '#FFFFFF',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.sm,
      }}
    >
      {loading ? <ActivityIndicator size="small" color="#1F1F1F" /> : <GoogleG size={18} />}
      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: '#1F1F1F', textAlign: 'center', flexShrink: 1 }}>{label}</Text>
    </PressScale>
  );
}

/** Read by the welcome: the QA stand-in is in this build. */
export const qaGoogleExtra = (): unknown => Constants.expoConfig?.extra;
