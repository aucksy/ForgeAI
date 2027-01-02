/**
 * R-1057 + R-1058 (15 Dec 2026, design note docs/designs/R-1057.md section 11; prototype screen signFirst): the first
 * screen on BOTH phones. The 18+ and terms tick is asked every time (D2). iPhone: "Continue with Apple" (Apple's own
 * black button) then "Continue with Google"; Android: Google only (D17). No phone button, no account line and no
 * "Other ways to start" here (D4, D20): the restore screen (mode 'restore', R-1054) keeps its phone button, and QA
 * builds keep a faint "Other ways to start" for the cloud-phone flows (D-S1, S7). New: "I am under 18" and its stop
 * (S8), the down card after a failure or 15 s online (S3), the shared-phone refusal (S4: sign in as the other account,
 * then erase), "Not now" only on the upgrade ask (S2), and the welcome-back / find-my-gym hand-overs (D21).
 *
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
import { ActivityIndicator, Platform, Text, View } from 'react-native';

import { googleNameParts, type NameParts } from '@/cloud/accountName';
import { hasQaGoogleStandIn, QA_COPY_MS, qaAccount, qaGoogleAnswer, qaPhoneRefusal, qaSavedProfile, qaWelcomeBack } from '@/cloud/qaGoogle';
import { unpackProfile } from '@/cloud/pack';
import { welcomeRefusal } from '@/cloud/accountWords';
import { MettleUpLogo } from '@/components/brand/MettleUpLogo';
import { HelpVideoButton } from '@/components/HelpVideoRow';
import { Card } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { PressScale } from '@/components/ui/PressScale';
import { success, thud } from '@/lib/haptics';
import { askHelpVideos } from '@/lib/helpVideosStore';
import { pictureUrl } from '@/cloud/picture';
import { gymInitial, type GymPreview } from '@/shop/gym';
import { apiPreview } from '@/shop/gymApi';
import { JoinAgreement } from '@/shop/JoinAgreement';
import { useTermsAgreement } from '@/shop/useTermsAgreement';
import { onboardingFromProfile, useAccount } from '@/store/accountStore';
import { useAppearance } from '@/theme/appearance';
import { color, radius, space, type } from '@/theme/tokens';

import { SIGN_IN } from '../phoneSignIn';
import { START_WORDS } from '../welcomeStart';
import {
  afterSignIn,
  DOWN_LIMIT_MS,
  isOffline,
  otherWaysShown,
  QA_LATE_NAME_MS,
  SIGN_FIRST_WORDS,
  signFirstFace,
  signInAsLine,
  signInWays,
  type GymLook,
  type SignInAnswer,
  type SignInStep,
  type WelcomeBack,
} from '../signFirst';
import { noteSignInPassed } from '../findGymAsk';
import { showLaterNote } from '../laterNote';
import { saveWelcomeBack } from '../welcomeBackMark';
import { useOnboarding } from '../store/onboardingStore';
import { peekPendingInvite } from '@/shop/pendingInvite';
import { ErasedNote } from './ErasedNote';
import { EraseForAnother } from './EraseForAnother';
import { GoogleG, OrangePill, OutlinePill, TextLink } from './WelcomeParts';
import { WholeWordsText } from '@/components/WholeWordsText';

/** Where SignFirst hands over. `name` = Google's (or Apple's) name parts (null parts when none was given). */
export type SignFirstDone =
  | { kind: 'join'; name: NameParts }
  | { kind: 'setup'; skipName: boolean; name: NameParts }
  /** D21/D33: her saved data names a gym: the join screen in welcome-back mode (builder J). */
  | { kind: 'back'; back: WelcomeBack; name: NameParts }
  /** D15/D21: iPhone with no gym code: builder G's find-my-gym verify screen. */
  | { kind: 'findGym'; name: NameParts };

type Way = 'google' | 'apple';

export function SignFirst({
  code,
  finding,
  offline,
  onOffline,
  onDone,
  onPhone,
  onOtherWays,
  onOfflineStart,
  onRunning,
  owedWay,
  onApp,
  faceWords,
  googleNote,
  otherWays,
  mode,
  onNotNow,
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
  /** F370: the sign-in here works on, or its "Try again" waits: the setup steps wait too (signFirst.accountCounts). */
  onRunning?: (running: boolean) => void;
  /** F370: the app was closed before the saved workouts came: this page opens on "Try again" for that account's way. */
  owedWay?: Way | null;
  /** R-1054 B: a sign-in on a phone that is already set up (the 'app' step): the restore screen opens the app. */
  onApp?: () => void;
  /** R-1054 B: the title and line in place of the sign-in-first words (the gym tile still shows). */
  faceWords?: { title: string; line: string };
  /** R-1054 B (G2 A1): set for a phone-number account: a Google tap shows this line and makes no sign-in. */
  googleNote?: string | null;
  /** R-1054 B: drawn in place of the "Other ways to start" link once the restore screen has opened it. */
  otherWays?: ReactNode;
  /** R-1057 D-S6: the R-1054 restore screen keeps its phone button, account line and other ways. */
  mode?: 'restore';
  /** R-1057 S2: the upgrade ask only (a phone used with no account): a quiet "Not now". Never on a new install. */
  onNotNow?: () => void;
}) {
  const [look, setLook] = useState<GymLook>(null);
  const [preview, setPreview] = useState<GymPreview | null>(null);
  const [line, setLine] = useState<string | null>(owedWay ? SIGN_FIRST_WORDS.notBack : null);
  const [retry, setRetry] = useState(owedWay != null);
  const [slow, setSlow] = useState(false);
  const [qaSaid, setQaSaid] = useState<string | null>(null);
  const [signing, setSigning] = useState<Way | null>(null);
  const [down, setDown] = useState(false);
  const [under18, setUnder18] = useState(false);
  const [refused, setRefused] = useState<{ other: string | null; otherWay: 'google' | 'apple' | 'phone' | null; noWorkouts: boolean } | null>(null);
  const inFlight = useRef(false);
  /** F370: starts the 15 s again while a sign-in still runs ("Try again" on the slow card); null when none runs. */
  const countAgain = useRef<(() => void) | null>(null);
  /** The way of the last sign-in: "Try again" (workouts did not come back) uses it again. */
  const lastWay = useRef<Way>(owedWay ?? 'google');
  const lastName = useRef<NameParts>(owedWay ? googleNameParts({ name: useAccount.getState().account?.name }) : { first: null, last: null, full: null });
  /** R-1081 (D1b): this sign-in was answered by the QA stand-in (only then can the late-name mode run). */
  const usedQa = useRef(false);
  /** The QA stand-in asked for the late-name order (link late=1 or EXPO_PUBLIC_QA_LATE_NAME=1 in the build). */
  const qaLate = useRef(false);
  // D2 / D-S5: the tick is asked every time the sign-in screen shows (it is the consent for the account).
  const agreement = useTermsAgreement('google', { always: true });
  const iphone = Platform.OS === 'ios';
  const restore = mode === 'restore';
  const ways = signInWays(iphone);
  const dark = useAppearance((st) => st.scheme) === 'dark';
  const qaBuild = hasQaGoogleStandIn(Constants.expoConfig?.extra);

  // R-1334: a new person's phone asks for the help videos' links once, after this page is drawn; nothing waits for it.
  useEffect(() => {
    if (useOnboarding.getState().status === 'welcome') void askHelpVideos('welcome');
  }, []);

  // F370: this page went (a gym code came, another view opened): the setup steps never wait for it again.
  const letGo = useRef(onRunning);
  letGo.current = onRunning;
  useEffect(() => () => letGo.current?.(false), []);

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

  // The no-internet line of "Try again" is over when the internet is back (B13).
  useEffect(() => {
    if (!offline) setLine((now) => (now === SIGN_FIRST_WORDS.retryOffline ? SIGN_FIRST_WORDS.notBack : now));
  }, [offline]);

  const handOver = (step: SignInStep): void => {
    // F370: no account came, or the app opens by itself: nothing waits for this screen any more.
    if (step.kind === 'app' || (step.kind !== 'retry' && useAccount.getState().account == null)) onRunning?.(false);
    switch (step.kind) {
      case 'stay':
        setDown(false);
        setLine(step.line);
        if (step.line) thud();
        return;
      case 'offline':
        // M2: with "Try again" on, the offline card does not show: the line says why.
        setLine(retry ? SIGN_FIRST_WORDS.retryOffline : null);
        if (retry) thud();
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
        // R-1081 F397 (design D1b): QA "late name" mode, the real Google order: the account counts as signed in
        // first (the join screen draws with no name) and the name arrives 1,500 ms later. Test builds only.
        if (usedQa.current && qaLate.current) {
          const name = lastName.current;
          onDone({ kind: 'join', name: { first: null, last: null, full: null } });
          setTimeout(() => onDone({ kind: 'join', name }), QA_LATE_NAME_MS);
          return;
        }
        onDone({ kind: 'join', name: lastName.current });
        return;
      case 'setup':
        success();
        onDone({ kind: 'setup', skipName: step.skipName, name: lastName.current });
        return;
      case 'down':
        // S3: online, but the sign-in failed: never a dead end.
        setLine(null);
        setDown(true);
        thud();
        return;
      case 'refused':
        setDown(false);
        setLine(step.line);
        setRefused({ other: step.other, otherWay: step.otherWay, noWorkouts: step.noWorkouts === true });
        thud();
        return;
      case 'welcomeBack':
        success();
        // The restore screen (R-1054) has no join screen: it opens the app as before.
        if (restore) onApp?.();
        else onDone({ kind: 'back', back: step.back, name: lastName.current });
        return;
      case 'findGym':
        success();
        onDone({ kind: 'findGym', name: lastName.current });
    }
  };

  /** Google or Apple, or the QA stand-in's made-up answer (QA builds: the qa-google link answers both buttons). */
  const ask = async (way: Way, onPicked: () => void): Promise<SignInAnswer> => {
    const qa = qaGoogleAnswer();
    usedQa.current = qa != null;
    qaLate.current = qa != null && (qa.late === true || process.env.EXPO_PUBLIC_QA_LATE_NAME === '1');
    if (qa) {
      setQaSaid(SIGN_FIRST_WORDS.qaSaid(way === 'apple' ? `Apple, ${qa.answer}` : qa.answer));
      if (qa.answer === 'cancel') return { kind: 'closed', way };
      if (qa.answer === 'error') return { kind: 'error', words: SIGN_FIRST_WORDS.failed(way) };
      // R-1081 (1.10 answer): the real refused state for a phone-number account; "Sign in as ..." opens the phone screen.
      if (qa.answer === 'phone') return qaPhoneRefusal(qa, welcomeRefusal(false));
      // A real sign-in marks the once-only upgrade ask as answered (cloud/account.ts); so does the made-up one, or the next
      // start asks a question that no real member meets (TF-164, TF-190, TF-700).
      await import('@/db')
        .then(async (db) => db.setMeta((await import('../upgradeAsk')).UPGRADE_SEEN_KEY, 'test-google'))
        .catch((e: unknown) => console.warn('[qa] could not mark the upgrade ask', e));
      lastName.current = googleNameParts({ givenName: qa.first, familyName: qa.last, name: [qa.first, qa.last].filter(Boolean).join(' ') });
      // join-one-journey A3: the account "has a profile with no gym": the app opens by itself. The welcome only (`onApp`
      // is set on a phone that is set up already: never set up again over its data).
      if (qa.profile === 'nogym' && !onApp) {
        const { finishStraightIn } = await import('../phoneSignInApi');
        await finishStraightIn(lastName.current.full ?? 'Priya', '');
        return { kind: 'signed-in', setUp: false, copyFailed: false, note: null };
      }
      // F370: the real order: the store names the account, and the server's copy answers 3 seconds later.
      if (qa.then && !onApp) {
        useAccount.setState({ account: qaAccount(way, lastName.current.full) });
        await new Promise<void>((r) => setTimeout(r, QA_COPY_MS));
        if (qa.then === 'fail') return { kind: 'signed-in', setUp: true, copyFailed: true, note: null };
        const made = qaSavedProfile(qa, Constants.expoConfig?.extra);
        const saved = made?.data ? unpackProfile(made.data) : null;
        if (saved) await saveWelcomeBack({ back: qaWelcomeBack(qa), profile: onboardingFromProfile(saved) });
        if (qa.then === 'back') return { kind: 'signed-in', setUp: false, copyFailed: false, note: null, welcomeBack: qaWelcomeBack(qa) };
      }
      return { kind: 'signed-in', setUp: true, copyFailed: false, note: null };
    }
    if (useAccount.getState().busy) return { kind: 'busy' };
    const r = await useAccount.getState().signIn({ fromWelcome: true, way, onPicked });
    if (r.kind === 'cancelled') return { kind: 'closed', way };
    if (r.kind === 'error') return { kind: 'error', words: r.refused ? welcomeRefusal(r.noWorkouts === true) : r.words, signedIn: r.signedIn, refused: r.refused, noWorkouts: r.noWorkouts, other: r.other, otherWay: r.otherWay };
    lastName.current = r.nameParts ?? googleNameParts({ name: r.name });
    return { kind: 'signed-in', setUp: r.setUp, copyFailed: r.copyFailed === true, note: r.note, welcomeBack: restore ? null : r.welcomeBack ?? null };
  };

  /** A gym code can come while she signs in (Play answers late): the answer is read against the code of now. */
  const codeNow = (): boolean => code != null || peekPendingInvite() != null;

  const go = async (way: Way): Promise<void> => {
    if (googleNote) {
      thud();
      setLine(googleNote);
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setLine(null);
    setRefused(null);
    // S3: a sign-in that has not answered in 15 s shows the down card (it may still finish: then it moves on).
    // R-1057 review fix: the 15 s count starts only once Google's or Apple's account picker has returned (the 18+
    // tick check and her time in the picker never count), both phones.
    const down: { timer: ReturnType<typeof setTimeout> | null } = { timer: null };
    const startDownCount = (): void => {
      // F370: with the account known the server did answer: the wait for the workouts ends by itself (cloud/copyApi).
      if (down.timer == null) down.timer = setTimeout(() => {
        if (useAccount.getState().account == null) setDown(true);
        else setSlow(true);
      }, DOWN_LIMIT_MS);
    };
    countAgain.current = () => {
      if (down.timer != null) clearTimeout(down.timer);
      down.timer = null;
      startDownCount();
    };
    try {
      if (!retry) {
        const notAgreed = await agreement.check();
        if (notAgreed) {
          thud();
          setLine(notAgreed);
          return;
        }
      }
      setSigning(way);
      onRunning?.(true);
      lastWay.current = way;
      const answer = await ask(way, startDownCount);
      const offlineNow = answer.kind === 'error' || (answer.kind === 'signed-in' && answer.copyFailed) ? await readOffline() : false;
      if (answer.kind === 'signed-in' && !answer.copyFailed) setRetry(false);
      if (answer.kind === 'signed-in') setDown(false);
      // join-one-journey A3: the app's first screen reads it ("Find your gym" on iPhone).
      if (answer.kind === 'signed-in') noteSignInPassed();
      handOver(afterSignIn(answer, { gymCode: codeNow(), offlineNow, name: lastName.current.full, iphone }));
    } catch (e) {
      console.warn('[signFirst] sign-in failed', e);
      handOver(afterSignIn({ kind: 'error', words: SIGN_FIRST_WORDS.failed(way), signedIn: useAccount.getState().account != null }, { gymCode: codeNow(), offlineNow: await readOffline(), name: null, iphone }));
    } finally {
      if (down.timer != null) clearTimeout(down.timer);
      setSigning(null);
      setSlow(false);
      inFlight.current = false;
      countAgain.current = null;
    }
  };

  /** S4: "Sign in as <other>": that account's own way (a phone-number account: the phone sign-in). */
  const signInAsOther = (): void => {
    const w = refused?.otherWay;
    if (w === 'phone') {
      onPhone();
      return;
    }
    void go(w === 'apple' && iphone ? 'apple' : 'google');
  };

  const tryOnline = async (): Promise<void> => {
    if (await readOffline()) showLaterNote(SIGN_FIRST_WORDS.stillOffline);
  };

  const label = (way: Way): string => {
    if (retry) return SIGN_FIRST_WORDS.retry;
    if (signing === way) return SIGN_FIRST_WORDS.signingIn;
    return way === 'apple' ? SIGN_FIRST_WORDS.apple : SIGN_FIRST_WORDS.google;
  };

  /** "Continue without waiting": the copy keeps "bring back first", so nothing here is sent before it comes in. */
  const goOn = (): void => {
    setRetry(false);
    setLine(null);
    onDone(code ? { kind: 'join', name: lastName.current } : { kind: 'setup', skipName: (lastName.current.full ?? '').length > 0, name: lastName.current });
  };

  return (
    <View style={{ flexGrow: 1 }} testID="sign-first">
      <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <MettleUpLogo height={26} />
      </View>

      <View style={{ paddingTop: face.gym ? space.xl : space.xxl, gap: space.sm }}>
        {face.gym && preview ? <GymFace gym={preview} codeLine={face.gym.codeLine} /> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: face.gym ? space.lg : 0 }}>
          <WholeWordsText accessibilityRole="header" style={{ flex: 1, fontFamily: type.display, fontSize: 30, lineHeight: 36, color: color.ink, letterSpacing: -0.3 }}>
            {shown.title}
          </WholeWordsText>
          {/* R-1426 (F667): "how to join your gym" only for a person with a gym's code. R-1428: beside the title. */}
          {code && !restore && !retry ? <HelpVideoButton kind="join" spot="first" firstPage busy={signing !== null} /> : null}
        </View>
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
        {under18 ? (
          <Card>
            <View style={{ gap: space.sm }} accessibilityRole="summary" accessibilityLiveRegion="polite" testID="sign-first-under18">
              <Text style={{ fontFamily: type.body, fontSize: type.size.body, color: color.ink, lineHeight: 22 }}>{SIGN_FIRST_WORDS.under18Body}</Text>
              <View style={{ marginTop: space.sm }}>
                <OutlinePill label={SIGN_FIRST_WORDS.under18Close} onPress={() => setUnder18(false)} testID="sign-first-under18-close" />
              </View>
            </View>
          </Card>
        ) : down && !offline ? (
          <Card>
            <View style={{ gap: space.sm }} accessibilityRole="summary" accessibilityLiveRegion="polite" testID="sign-first-down">
              <Text style={{ fontFamily: type.body, fontSize: type.size.body, color: color.inkSecondary, lineHeight: 22 }}>{SIGN_FIRST_WORDS.downBody}</Text>
              <View style={{ gap: space.sm, marginTop: space.sm }}>
                <OrangePill label={SIGN_FIRST_WORDS.offlineGo} onPress={onOfflineStart} testID="sign-first-down-go" />
                <OutlinePill
                  label={SIGN_FIRST_WORDS.retry}
                  onPress={() => {
                    setDown(false);
                    setLine(null);
                    // The first sign-in can still run: with no new count this page said "Signing in…" for ever.
                    countAgain.current?.();
                  }}
                  testID="sign-first-down-retry"
                />
              </View>
            </View>
          </Card>
        ) : offline && !retry ? (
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
            <InlineError message={retry && lastWay.current === 'apple' && line === SIGN_FIRST_WORDS.notBack ? SIGN_FIRST_WORDS.notBackApple : line} />
            {slow ? (
              <Text accessibilityLiveRegion="polite" testID="sign-first-slow" style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 }}>
                {SIGN_FIRST_WORDS.slowCopy}
              </Text>
            ) : null}
            {refused ? (
              <View style={{ gap: space.sm }} testID="sign-first-refused">
                {refused.other ? <OutlinePill label={signInAsLine(refused.other)} onPress={signInAsOther} testID="sign-first-sign-in-as" /> : null}
                <EraseForAnother
                  noWorkouts={refused.noWorkouts}
                  onErased={() => {
                    setRefused(null);
                    setLine(null);
                  }}
                  onFailed={setLine}
                />
              </View>
            ) : null}
            {qaSaid ? <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }}>{qaSaid}</Text> : null}
            {(retry ? [lastWay.current] : ways).map((way) =>
              way === 'apple' ? (
                <AppleButton key="apple" label={label('apple')} loading={signing === 'apple'} dark={dark} onPress={() => void go('apple')} testID="sign-first-apple" />
              ) : (
                <GoogleButton key="google" label={label('google')} loading={signing === 'google'} onPress={() => void go('google')} testID="sign-first-google" />
              ),
            )}
            {retry ? (
              <View style={{ gap: space.xs }}>
                <TextLink label={SIGN_FIRST_WORDS.continueAnyway} onPress={goOn} testID="sign-first-continue" />
                <Text testID="sign-first-come-by-themselves" style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20, textAlign: 'center' }}>
                  {SIGN_FIRST_WORDS.comeByThemselves}
                </Text>
              </View>
            ) : restore ? (
              <>
                {/* R-1054 (D-S6): the restore screen keeps its phone button, account line and other ways. */}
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
            ) : (
              <View style={{ alignItems: 'center', gap: space.xs }}>
                {onNotNow ? <TextLink label={SIGN_FIRST_WORDS.notNow} onPress={onNotNow} testID="sign-first-not-now" /> : null}
                <TextLink label={SIGN_FIRST_WORDS.under18Link} faint onPress={() => setUnder18(true)} testID="sign-first-under18-link" />
                {/* D-S1 / S7: QA builds only (the cloud-phone flows start from here); a store build never shows it. */}
                {otherWaysShown({ qaBuild, restore }) ? (
                  <TextLink label={SIGN_IN.otherWays} faint onPress={onOtherWays} testID="sign-first-other-ways" />
                ) : null}
              </View>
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

/**
 * R-1057 (prototype applebtn, Apple HIG): Apple's own "Continue with Apple" button, the same height and corner as the
 * Google button. Black on the light look; white on the dark look (Apple asks for contrast with the background).
 */
export function AppleButton({
  label,
  loading,
  dark,
  onPress,
  testID = 'sign-first-apple',
}: {
  label: string;
  loading: boolean;
  dark: boolean;
  onPress: () => void;
  /** R-1057 S1: Settings' sign-in card uses the same button with its own id. */
  testID?: string;
}) {
  const [Apple, setApple] = useState<typeof import('expo-apple-authentication') | null>(null);
  useEffect(() => {
    let live = true;
    void import('expo-apple-authentication')
      .then((m) => {
        if (live) setApple(m);
      })
      .catch((e: unknown) => console.warn('[signFirst] the Apple button could not load', e));
    return () => {
      live = false;
    };
  }, []);
  if (loading || !Apple) {
    return (
      <View
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ busy: Boolean(loading) }}
        style={{ minHeight: 52, borderRadius: radius.pill, backgroundColor: dark ? '#FFFFFF' : '#000000', alignItems: 'center', justifyContent: 'center' }}
      >
        {loading ? <ActivityIndicator size="small" color={dark ? '#000000' : '#FFFFFF'} /> : null}
      </View>
    );
  }
  return (
    <View>
      <Apple.AppleAuthenticationButton
        testID={testID}
        buttonType={Apple.AppleAuthenticationButtonType.CONTINUE}
        buttonStyle={dark ? Apple.AppleAuthenticationButtonStyle.WHITE : Apple.AppleAuthenticationButtonStyle.BLACK}
        cornerRadius={26}
        style={{ height: 52, width: '100%' }}
        onPress={onPress}
      />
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
      accessibilityState={{ busy: Boolean(loading) }}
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
