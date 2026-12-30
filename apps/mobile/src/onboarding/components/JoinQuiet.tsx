/**
 * R-1023 (ledger ON-B; owner-approved member prototype ef9e5b51 v1796836800-d909, screen joinW, his board pick
 * "Quiet list" 6 Dec 12:09; design note docs/designs/R-1023.md section 3): "Join your gym" in one step on Android
 * once signed in. Centred gym logo, "Join <gym>", the Plus line; one grouped card with the Name row (opens to First
 * name / Last name) and the Phone row (+91, 10-digit mobile); the caption; one "Additional benefits" switch with
 * "Review benefits"; "Not your gym? Other ways to start"; then "Join and verify with WhatsApp" at the bottom.
 * The check runs FIRST and the join waits for its proof (gymFirstApi.startJoinVerify).
 * Verified (from Find my gym with a fresh proof, InviteScreen): the phone row is locked "✓ Verified" and the button is
 * "Join <gym>". R-1059: Android AND iPhone, on the welcome and for the app's own joins (InviteScreen, host 'app').
 * join-one-journey B2 (host 'app'): no gym had the number that she verified in Find my gym: it is filled in, and while it
 * stays, a small line says that she does not need WhatsApp again and the button is "Join <gym>" too.
 */
import { mobileInput } from '@forgeai/theme';
import NetInfo from '@react-native-community/netinfo';
import { Image } from 'expo-image';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, Switch, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { pictureUrl } from '@/cloud/picture';
import { HelpVideoButton, HelpVideoRow } from '@/components/HelpVideoRow';
import { Card, PrimaryButton } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { WholeWordsText } from '@/components/WholeWordsText';
import { tap } from '@/lib/haptics';
import { gymInitial, previewErrorText, type GymPreview } from '@/shop/gym';
import { memberAccessNow } from '@/plan/memberPlanStore';
import { apiPreview } from '@/shop/gymApi';
import { GymNotFoundCard } from '@/shop/GymNotFoundCard';
import { withSwitch, type SharingChoice } from '@/shop/joinSharing';
import { AgreeBox, FeatureSwitch, sheetText } from '@/shop/TermsSheetParts';
import { useTermsAgreement } from '@/shop/useTermsAgreement';
import { isLightLook } from '@/theme/brandTokens';
import { color, radius, space, type } from '@/theme/tokens';

import { GYM_FIRST_WORDS } from '../gymFirst';
import { joinAsksWhatsApp, joinFormClosed, keptProof, keptProofEnds, numberAsked, setVerifyNumber, startBackFind, startJoinVerify, useGymFirst, type VerifyHost } from '../gymFirstApi';
import { allBenefitsOn, benefitsSummary, gotNoAnswer, JOIN_QUIET_WORDS as W, joinQuietFace, joinQuietNetStep, joinQuietRetryMs, joinQuietStack, keptNumberFill, lateNameFill, nameCheck, setAllBenefits } from '../joinQuiet';
import { JOIN_VERIFIED_WORDS, VERIFY_LINES } from '../joinVerified';
import { plusWords } from '../plusWords';
import { isOffline } from '../signFirst';
import { tapQuestions } from '../tapQuestions';
import { backWords, type WelcomeBack } from '../welcomeBack';
import { verifyNumber } from '@/shop/verifyMembership';
import { useBackOnline } from '@/shop/useBackOnline';
import { joinFeatures, joinFeaturesStart } from './GymFirstJoin';
import { VerifyTapButton } from './VerifyTapButton';
import { TextLink } from './WelcomeParts';
import { WithPadDone } from '@/components/NumberPadDone';
import { phoneBoxProps } from '@/components/phoneBox';

/** NetInfo's answer; null when it could not be read (then the phone counts as online: isOffline). */
async function readNet() {
  try {
    return await NetInfo.fetch();
  } catch (e) {
    console.warn('[join-quiet] could not read the network state', e);
    return null;
  }
}

type Look = { state: 'loading' } | { state: 'found'; gym: GymPreview } | { state: 'none' } | { state: 'failed'; words: string };

export interface JoinQuietProps {
  /**
   * The gym's join code. R-1061 (scenario H): null in welcome-back mode when no code came back (the usual reinstall,
   * D33): no gym preview; "Verify with WhatsApp" proves the number and then finds her gym by it (startBackFind).
   */
  code: string | null;
  /** The name row's start (joinQuiet.quietStartName). */
  start: { first: string; last: string };
  /** The name came from Google: "From your Google account." before the one-letter line. */
  fromGoogle: boolean;
  onOtherWays: () => void;
  /** verify-tap-answers (D2): WhatsApp is opening and the app is still here (useVerifyHere): the page stays and waits. */
  here: boolean;
  /**
   * Verified state (InviteScreen, from Find my gym): the number shown "98765 43210" and the join itself. `mobile` goes
   * in the number box when the page opens: when the proof ends, she sees her number there and not an empty box.
   */
  verified?: { shown: string; mobile?: string; onJoin: (name: { first: string; last: string }, choice: SharingChoice) => Promise<string | null> } | null;
  /** R-1059 (J2): who drew it: the welcome, or the app's own join (InviteScreen: a QR, a typed code, the door). */
  host?: VerifyHost;
  /** join-one-journey A4: `then` and `from` of the app's join page (joinQuiet.heldRoute), kept with the held join. */
  route?: { then?: string; from?: string };
  /** R-1059 (J2): a check before the WhatsApp step (the app's join: an under-18 profile never joins); words stop it. */
  beforeJoin?: () => Promise<string | null>;
  /** R-1059 (D1, B3): "Verify later": never a join; the host remembers the gym for the Gym tab door. */
  onLater?: (gymName: string, names?: { first: string; last: string }) => void;
  /** R-1061 (SPEC d2): welcome-back mode: her photo, "Welcome back, <first>", no "Not your gym?" link. */
  back?: WelcomeBack | null;
  /** R-1061 (J8): the restore has really finished (else "We are bringing your workouts back to this phone."). */
  restored?: boolean;
  /** R-1055 (D8): the gym's name once the preview found it, so the host's Android Back can say "Verify later" with it. */
  onGymName?: (gymName: string) => void;
  /** onboarding-signup-fixes D10: the name boxes as typed, so the host's Back can remember them with the gym. */
  onNames?: (names: { first: string; last: string }) => void;
  /** R-1428: the app's own join draws the video button beside its back arrow; it rests while this page is at work. */
  onWait?: (waits: boolean) => void;
}

/** Centred gym logo (64, rounded, the gym's own tone; first letter when no logo), as the prototype's qhead. */
function QuietLogo({ gym }: { gym: GymPreview }) {
  const [failed, setFailed] = useState(false);
  const logo = gym.brand?.logoUrl && !failed ? gym.brand.logoUrl : null;
  return (
    <View
      style={{ width: 64, height: 64, borderRadius: radius.lg, backgroundColor: gym.brand?.bg ?? color.surfaceSunken, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {logo ? (
        <Image source={{ uri: pictureUrl(logo) }} contentFit="contain" style={{ width: 52, height: 52 }} onError={() => setFailed(true)} accessibilityIgnoresInvertColors />
      ) : (
        <Text style={{ fontFamily: type.display, fontSize: 28, color: gym.brand?.accent ?? color.accent }}>{gymInitial(gym.gymName)}</Text>
      )}
    </View>
  );
}

/** R-1061: no gym code and no photo: her first initial in a round tile (the gym's logo is not known yet). */
function BackInitial({ name }: { name: string }) {
  return (
    <View
      style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: color.accentSoft, alignItems: 'center', justifyContent: 'center' }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="join-quiet-back-initial"
    >
      <Text style={{ fontFamily: type.display, fontSize: 28, color: color.accent }}>{gymInitial(name || 'M')}</Text>
    </View>
  );
}

/** Welcome-back head (SPEC d2): her profile photo, round, 64; the gym logo if it will not load. */
function BackPhoto({ uri, fallback }: { uri: string; fallback: ReactNode }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <>{fallback}</>;
  return (
    <Image
      source={{ uri: pictureUrl(uri) }}
      contentFit="cover"
      style={{ width: 64, height: 64, borderRadius: 32 }}
      onError={() => setFailed(true)}
      accessibilityIgnoresInvertColors
      testID="join-quiet-back-photo"
    />
  );
}

export function JoinQuiet({ code, start, fromGoogle, onOtherWays, here, verified = null, host = 'welcome', route, beforeJoin, onLater, back = null, restored = true, onGymName, onNames, onWait }: JoinQuietProps) {
  const plus = plusWords(Platform.OS === 'ios', undefined, memberAccessNow().why === 'gift');
  const head = back ? backWords(back, restored) : null;
  const held = useGymFirst((s) => s.held);
  const number = useGymFirst((s) => s.number);
  const storeError = useGymFirst((s) => s.error);
  const keep = held && code && held.code.toUpperCase() === code.toUpperCase() ? held : null;
  // join-one-journey B2: the app's own join: the number that she verified a moment ago (its proof still counts).
  const keptMobile = host === 'app' && !verified && code ? (keptProof(code)?.mobile ?? null) : null;
  // The line "You do not need WhatsApp again" and the button "Join <gym>": on both hosts, by the rule of the join itself.
  const noWhatsApp = !verified && !!code && !joinAsksWhatsApp(code, number);
  // Design check, 24 Dec 2026: a verified number is not asked to verify again: the title is "Join <gym>". It changes one
  // way only, so the page does not jump while she types another number.
  const [joinFace, setJoinFace] = useState(noWhatsApp);
  if (noWhatsApp && !joinFace) setJoinFace(true);
  useEffect(() => {
    const fill = keptNumberFill(useGymFirst.getState().number, verified?.mobile ?? keptMobile);
    if (fill) setVerifyNumber(fill);
    // One time, when the page opens: a box that she empties to type another number stays empty.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The next join page, and the next person on this phone, never find this number in the box.
  useLayoutEffect(() => joinFormClosed, []);
  // Back just after the button: a tap that still waits (the 18+ tick, the age) stops, so no join starts with its page closed.
  const closed = useRef(false);
  useLayoutEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
    };
  }, []);
  // The proof ends 15 minutes after the phone got it: the page is drawn again then, and the button names WhatsApp.
  const [, drawAgain] = useState(0);
  const proofEnds = noWhatsApp && code ? keptProofEnds(code) : null;
  useEffect(() => {
    if (proofEnds == null) return;
    const t = setTimeout(() => drawAgain((n) => n + 1), Math.max(0, proofEnds - Date.now()) + 100);
    return () => clearTimeout(t);
  }, [proofEnds]);
  const win = useWindowDimensions();
  const stack = joinQuietStack(win.width, win.fontScale);

  const [look, setLook] = useState<Look>({ state: 'loading' });
  const [offline, setOffline] = useState(false);
  const [first, setFirst] = useState(keep?.first ?? start.first);
  const [last, setLast] = useState(keep?.last ?? start.last);
  const [nameOpen, setNameOpen] = useState(() => !(keep?.first ?? start.first).trim() || !(keep?.last ?? start.last).trim());
  // R-1081 F397 (design D1): the real Google sign-in marks the account signed in before its name arrives, so this
  // screen often draws with an empty `start`. Take the late name into a box that is still empty and that the member
  // has never typed in; a held join's name (keep) wins. nameOpen is left as it is.
  const typedFirst = useRef(false);
  const typedLast = useRef(false);
  useEffect(() => {
    const held = keep != null;
    setFirst((f) => lateNameFill({ current: f, incoming: start.first, typed: typedFirst.current, held }));
    setLast((l) => lateNameFill({ current: l, incoming: start.last, typed: typedLast.current, held }));
    // keep is read for its presence only; the late name is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start.first, start.last]);
  const [choice, setChoice] = useState<SharingChoice>(() => keep?.choice ?? joinFeaturesStart(Platform.OS));
  const [featOpen, setFeatOpen] = useState(false);
  const [more, setMore] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** A tap at work; a ref, so a second tap in the same frame does nothing. */
  const working = useRef(false);
  /** verify-tap-answers (D1): this tap opens WhatsApp. */
  const [opens, setOpens] = useState(false);
  /** The page waits: nothing starts a second time, and the number stays the one that she verifies. */
  const wait = busy || here;
  useEffect(() => onWait?.(wait), [wait, onWait]);
  const [error, setError] = useState<string | null>(null);
  /** D4: words that were there when the page opened stand at the number box; after a tap they stand at the button. */
  const [tapped, setTapped] = useState(false);
  /** D4: a missing name: the words stand under the name boxes, and the first empty box gets the focus. */
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameAsk, setNameAsk] = useState(0);
  const firstBox = useRef<TextInput>(null);
  const lastBox = useRef<TextInput>(null);
  useEffect(() => {
    if (nameAsk === 0) return;
    (first.trim() ? lastBox : firstBox).current?.focus();
    // One time for each tap; the boxes are open by then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nameAsk]);
  // F590: "Use another number" brings this box back empty, with the cursor in it.
  const askNumber = useGymFirst((s) => s.askNumber);
  const numberBox = useRef<TextInput>(null);
  useEffect(() => {
    if (!askNumber || here || !numberBox.current) return;
    numberAsked();
    numberBox.current.focus();
  }, [askNumber, here]);
  const terms = useTermsAgreement('join');
  const features = joinFeatures(Platform.OS);
  const keys = features.map((f) => f.key);

  // U1023: `run` drops the answer of an older look (a newer one started, or the screen closed); `used` = the looks made
  // by itself; `noAnswer` = the last look got no answer, so its card is up.
  const run = useRef(0);
  const used = useRef(0);
  const noAnswer = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** 'fresh' = the screen opened, "Try again", or the phone is back online. 'quiet' = by itself: the card stays up meanwhile. */
  const ask = useCallback(async (how: 'fresh' | 'quiet' = 'fresh'): Promise<void> => {
    const mine = ++run.current;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    noAnswer.current = false;
    if (how === 'fresh') {
      used.current = 0;
      setLook({ state: 'loading' });
    }
    const net = await readNet();
    if (mine !== run.current) return;
    if (isOffline(net)) {
      setOffline(true);
      return;
    }
    setOffline(false);
    // R-1061: no gym code in back mode: nothing to preview; the restored gym name (if any) stands in for the words.
    if (!code) {
      setLook({ state: 'found', gym: { gymName: back?.gymName ?? '', joinCode: '', brand: null } });
      return;
    }
    const r = await apiPreview(code);
    if (mine !== run.current) return;
    if (!r.ok) {
      // A preview that failed while the phone went offline is the offline card, not a server error (note 3e).
      const now = await readNet();
      if (mine !== run.current) return;
      if (isOffline(now)) {
        setOffline(true);
        return;
      }
      setLook({ state: 'failed', words: previewErrorText(r.error) });
      noAnswer.current = gotNoAnswer(r.error.kind);
      const wait = joinQuietRetryMs(r.error.kind, used.current);
      if (wait === null) return;
      used.current += 1;
      timer.current = setTimeout(() => void ask('quiet'), wait);
    } else setLook(r.data ? { state: 'found', gym: r.data } : { state: 'none' });
  }, [code, back?.gymName]);

  useEffect(() => {
    void ask();
    return () => {
      run.current += 1;
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [ask]);

  const foundName = look.state === 'found' ? look.gym.gymName : '';
  useEffect(() => {
    onGymName?.(foundName);
    // onGymName is the host's setter; the name is the only trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foundName]);
  // D10: the host's Back remembers the typed name with the gym (name only; the number never leaves this screen).
  useEffect(() => {
    onNames?.({ first: first.trim(), last: last.trim() });
    // onNames is the host's setter; the boxes are the only trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first, last]);

  // Offline after the screen showed (gap G7): the offline card. Back online, the screen asks again by itself
  // (joinQuietNetStep): one short "unreachable" from iOS on Home and back no longer leaves the card up for good.
  const offlineShown = useRef(false);
  offlineShown.current = offline;
  useEffect(() => {
    const stop = NetInfo.addEventListener((st) => {
      const step = joinQuietNetStep(offlineShown.current, st, noAnswer.current);
      if (step === 'offline') setOffline(true);
      else if (step === 'back') void ask();
      else if (step === 'again') void ask('quiet');
    });
    return () => stop();
  }, [ask]);

  const face = joinQuietFace({ look: look.state, offline, verified: verified != null });
  // join-one-journey B3: the verified look too: a refused or offline join comes back to it with the engine's words.
  const shownError = error ?? storeError;
  useBackOnline(shownError, () => {
    setError(null);
    useGymFirst.setState({ error: null });
  });

  const join = async (): Promise<void> => {
    if (working.current || wait || look.state !== 'found') return;
    setTapped(true);
    setOpens(false);
    setError(null);
    setNameError(null);
    // The words of the last try go too, or they would jump from the number box to the button.
    useGymFirst.setState({ error: null });
    const nameWords = nameCheck(first, last);
    if (nameWords) {
      setNameOpen(true);
      setNameError(nameWords);
      setNameAsk((n) => n + 1);
      return;
    }
    // D10: the number first, with the way on ("or tap Verify later") where that link shows.
    const typed = verifyNumber(number);
    if (!verified && !typed.ok) return onLater ? setError(JOIN_VERIFIED_WORDS.phoneError) : setError(typed.error);
    working.current = true;
    setBusy(true);
    try {
      const asked = await tapQuestions(() => closed.current, [() => terms.check(), () => beforeJoin?.() ?? null]);
      if (asked.kind === 'closed') return;
      if (asked.kind === 'words') return setError(asked.words);
      setOpens(!verified && !keep?.joined && joinAsksWhatsApp(code, number));
      if (verified) {
        const words = await verified.onJoin({ first: first.trim(), last: last.trim() }, choice);
        if (words) setError(words);
        return;
      }
      if (!code) {
        await startBackFind({ gymName: back?.gymName ?? null, first: first.trim(), last: last.trim(), choice });
        return;
      }
      await startJoinVerify({ code, gymName: look.gym.gymName, first: first.trim(), last: last.trim(), choice, ...route }, host);
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  if (face === 'loading') {
    return (
      <View style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xxl }} testID="join-quiet-finding">
        <ActivityIndicator color={color.accent} />
        <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }}>{GYM_FIRST_WORDS.finding}</Text>
      </View>
    );
  }
  if (face === 'offline' || face === 'failed') {
    return (
      <View testID={face === 'offline' ? 'join-quiet-offline' : 'join-quiet-failed'}>
      <Card style={{ gap: space.md }}>
        {face === 'offline' ? (
          <View style={{ gap: space.xs }}>
            <WholeWordsText accessibilityRole="header" style={{ fontFamily: type.display, fontSize: type.size.h2, color: color.ink }}>
              {W.offlineTitle}
            </WholeWordsText>
            <Text style={sheetText()}>{W.offlineBody}</Text>
          </View>
        ) : (
          <InlineError message={look.state === 'failed' ? look.words : null} />
        )}
        <PrimaryButton label={W.tryAgain} onPress={() => void ask()} testID="join-quiet-try-again" />
        <TextLink label={W.notYourGym} onPress={onOtherWays} testID="join-quiet-other-ways" />
      </Card>
      </View>
    );
  }
  if (face === 'none' || look.state !== 'found') {
    return (
      <View style={{ gap: space.md }}>
        <GymNotFoundCard code={code ?? ''} onClose={onOtherWays} />
        <TextLink label={W.notYourGym} onPress={onOtherWays} testID="join-quiet-other-ways" />
      </View>
    );
  }

  const gym = look.gym;
  const light = isLightLook();
  const fullName = [first.trim(), last.trim()].filter(Boolean).join(' ');
  const group = { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, overflow: 'hidden' } as const;
  const row = { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 52, paddingHorizontal: space.md } as const;
  // At least 64 wide (the rows line up), never narrower than its word: a fixed 64 broke "Name" and "Phone" mid-word
  // at the largest text on a 360 dp phone (run 48984323076).
  const key = { fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink, minWidth: 64, flexShrink: 0 } as const;
  const small = { fontFamily: type.body, fontSize: type.size.caption, lineHeight: 17, color: color.inkMuted } as const;
  const sep = <View style={{ height: 1, backgroundColor: color.border, marginLeft: space.md }} />;
  const box = {
    backgroundColor: color.surfaceSunken,
    borderWidth: 1,
    borderColor: color.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: 10,
    minHeight: 48,
    color: color.ink,
    fontFamily: type.body,
    fontSize: type.size.body,
  } as const;
  const anyOn = allBenefitsOn(choice, keys);

  return (
    <View style={{ flexGrow: 1, gap: space.lg }} testID={verified ? 'join-quiet-verified' : 'join-quiet'}>
      <View style={{ alignItems: 'center', gap: space.sm, paddingTop: space.sm }}>
        {/* R-1428: the app's own join has it on the row of the back arrow; the welcome has no such row. */}
        {verified || host === 'app' ? null : (
          <View style={{ position: 'absolute', top: space.sm, right: 0, zIndex: 1 }}>
            <HelpVideoButton kind="join" spot="quiet" busy={wait} />
          </View>
        )}
        {back?.photoUrl ? (
          <BackPhoto uri={back.photoUrl} fallback={code ? <QuietLogo gym={gym} /> : <BackInitial name={back.firstName} />} />
        ) : code ? (
          <QuietLogo gym={gym} />
        ) : (
          <BackInitial name={back?.firstName ?? ''} />
        )}
        <WholeWordsText accessibilityRole="header" style={{ fontFamily: type.display, fontSize: type.size.h1, color: color.ink, textAlign: 'center', marginTop: space.sm }} testID={head ? 'join-quiet-back-title' : undefined}>
          {/* R-1081 F399 (D3): not verified, not back: "Verify your gym membership..." (iPhone: no Plus words, L8). */}
          {head ? head.title : verified || joinFace ? W.title(gym.gymName) : plus.verifyTitle}
        </WholeWordsText>
        {head ? (
          <Text style={{ fontFamily: type.body, fontSize: type.size.body, lineHeight: 22, color: color.inkSecondary, textAlign: 'center', maxWidth: 300 }} testID="join-quiet-back-line">
            {head.body}
          </Text>
        ) : verified ? (
          <Text style={{ fontFamily: type.body, fontSize: type.size.body, lineHeight: 22, color: color.inkSecondary, textAlign: 'center', maxWidth: 300 }} testID="join-quiet-lead">
            {W.verifiedPre}
            <Text style={{ fontFamily: type.bodySemi, color: color.accent }}>{plus.verified}</Text>
            {W.verifiedPost}
          </Text>
        ) : joinFace && !plus.verifyAccent ? null : (
          <Text style={{ fontFamily: type.body, fontSize: type.size.body, lineHeight: 22, color: color.inkSecondary, textAlign: 'center', maxWidth: 300 }} testID="join-quiet-lead">
            {plus.verifyLeadPre(gym.gymName)}
            {plus.verifyAccent ? <Text style={{ fontFamily: type.bodySemi, color: color.accent }}>{plus.verifyAccent}</Text> : null}
            {plus.verifyLeadPost}
          </Text>
        )}
      </View>

      <View style={group}>
        <Pressable
          onPress={() => setNameOpen((o) => !o)}
          accessibilityRole="button"
          accessibilityState={{ expanded: nameOpen }}
          accessibilityLabel={`${W.nameRow}, ${fullName || W.addName}`}
          style={row}
          testID="join-quiet-name-row"
        >
          <Text style={key}>{W.nameRow}</Text>
          <Text style={{ flex: 1, fontFamily: fullName ? type.body : type.bodySemi, fontSize: type.size.body, color: fullName ? color.inkSecondary : color.accent, textAlign: 'right' }} numberOfLines={2}>
            {fullName || W.addName}
          </Text>
          <Text style={{ color: color.inkFaint, fontSize: 18, transform: [{ rotate: nameOpen ? '90deg' : '0deg' }] }}>{'›'}</Text>
        </Pressable>
        {nameOpen ? (
          <View style={{ paddingHorizontal: space.md, paddingBottom: space.md, gap: space.sm }}>
            <View style={{ flexDirection: stack.names ? 'column' : 'row', gap: space.sm }}>
              <View style={{ flex: stack.names ? 0 : 1, minWidth: 0, gap: space.xs }}>
                <Text style={small}>{W.firstLabel}</Text>
                <TextInput
                  ref={firstBox}
                  editable={!wait}
                  value={first}
                  onChangeText={(t) => {
                    typedFirst.current = true;
                    setFirst(t.slice(0, 40));
                    setError(null);
                    setNameError(null);
                  }}
                  autoCapitalize="words"
                  autoComplete="given-name"
                  textContentType="givenName"
                  placeholder={W.firstHint}
                  placeholderTextColor={color.inkFaint}
                  accessibilityLabel={W.firstLabel}
                  testID="join-quiet-first"
                  style={box}
                />
              </View>
              <View style={{ flex: stack.names ? 0 : 1, minWidth: 0, gap: space.xs }}>
                <Text style={small}>{W.lastLabel}</Text>
                <TextInput
                  ref={lastBox}
                  editable={!wait}
                  value={last}
                  onChangeText={(t) => {
                    typedLast.current = true;
                    setLast(t.slice(0, 40));
                    setError(null);
                    setNameError(null);
                  }}
                  autoCapitalize="words"
                  autoComplete="family-name"
                  textContentType="familyName"
                  placeholder={W.lastHint}
                  placeholderTextColor={color.inkFaint}
                  accessibilityLabel={W.lastLabel}
                  testID="join-quiet-last"
                  style={box}
                />
              </View>
            </View>
            <InlineError message={nameError} />
            <Text style={small}>{fromGoogle ? W.nameNoteGoogle : W.nameNote}</Text>
          </View>
        ) : null}
        {sep}
        {verified ? (
          <View style={row} testID="join-quiet-phone-verified">
            <Text style={key}>{W.phoneRow}</Text>
            <Text style={{ flex: 1, fontFamily: type.body, fontSize: type.size.body, color: color.inkSecondary }}>{verified.shown}</Text>
            <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.goodText }}>{W.verified}</Text>
          </View>
        ) : (
          <View style={stack.phone ? { paddingHorizontal: space.md, paddingTop: space.sm } : row}>
            {/* Large text on a narrow phone: "Phone" on its own line so "10-digit mobile" is never cut (joinQuietStack) */}
            <Text style={key}>{W.phoneRow}</Text>
            <View style={{ flex: stack.phone ? 0 : 1, flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.inkMuted }}>{W.prefix}</Text>
              <WithPadDone screen="join-quiet" testID="join-quiet-done">
                {(barId) => (
                  <TextInput
                    ref={numberBox}
                    value={number}
                    editable={!wait}
                    onChangeText={(t) => {
                      if (wait) return;
                      setVerifyNumber(mobileInput(number, t));
                      setError(null);
                    }}
                    {...phoneBoxProps()}
                    returnKeyType="done"
                    blurOnSubmit
                    inputAccessoryViewID={barId}
                    placeholder={W.phoneHint}
                    placeholderTextColor={color.inkFaint}
                    accessibilityLabel={`${W.phoneRow}, ${W.phoneHint}`}
                    testID="join-quiet-phone"
                    style={{ flex: 1, minHeight: 48, color: color.ink, fontFamily: type.body, fontSize: type.size.body }}
                  />
                )}
              </WithPadDone>
            </View>
          </View>
        )}
      </View>

      <View style={{ gap: space.xs, marginTop: -space.sm }}>
        {noWhatsApp ? (
          <Text style={small} testID="join-quiet-proof-kept">
            {W.proofKept}
          </Text>
        ) : null}
        <InlineError message={tapped ? null : shownError} />
        <Text style={small} testID="join-quiet-caption">
          {verified ? W.captionVerified : W.caption}
        </Text>
        {/* D22, J7: what the number is for; it never promises the number as a way to sign in. */}
        {verified ? null : (
          <Text style={small} testID="join-quiet-privacy">
            {code && gym.gymName ? VERIFY_LINES.gym(gym.gymName) : VERIFY_LINES.find}
          </Text>
        )}
      </View>

      <View style={group}>
        <View style={[row, { minHeight: 64, paddingVertical: 10 }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{W.benefits}</Text>
            <Text style={[small, { marginTop: 2 }]} testID="join-quiet-benefits-summary">
              {benefitsSummary(choice, keys)}
            </Text>
          </View>
          <Switch
            value={anyOn}
            // The tap has taken the name and the choices: a change now would not reach the gym (verify-tap-answers review).
            disabled={wait}
            accessibilityLabel={W.allSwitch}
            onValueChange={(v) => {
              tap();
              setChoice((c) => setAllBenefits(c, keys, v));
            }}
            trackColor={light ? { false: '#C4C7CE', true: color.accent } : { false: color.inkDisabled, true: color.accentDeep }}
            thumbColor={light ? '#FAFAFA' : anyOn ? color.accentBright : color.inkSecondary}
            ios_backgroundColor={light ? '#C4C7CE' : color.inkDisabled}
            testID="join-quiet-benefits-all"
          />
        </View>
        {sep}
        <Pressable
          onPress={() => setFeatOpen((o) => !o)}
          accessibilityRole="button"
          accessibilityState={{ expanded: featOpen }}
          style={[row, { minHeight: 48 }]}
          testID="join-quiet-review"
        >
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>{`${featOpen ? W.hide : W.review} ${featOpen ? '▴' : '▾'}`}</Text>
        </Pressable>
        {featOpen ? (
          <View style={{ paddingHorizontal: space.md, paddingBottom: space.md, gap: space.sm }}>
            {features.map((f) => (
              <FeatureSwitch
                key={f.key}
                id={f.key}
                title={f.title}
                more={f.more}
                value={choice[f.key]}
                disabled={wait}
                onChange={(on) => setChoice((c) => withSwitch(c, f.key, on))}
                open={more === f.key}
                onToggle={() => setMore((m) => (m === f.key ? null : f.key))}
              />
            ))}
            <Text style={[sheetText(), { color: color.inkMuted }]}>{W.stay}</Text>
          </View>
        ) : null}
      </View>

      {/* D3: the 18+ box only when this phone has no tick yet (SignFirst normally took it). */}
      {terms.ask ? (
        <AgreeBox
          agreed={terms.ticked}
          onChange={(v) => {
            terms.tick(v);
            setError(null);
          }}
        />
      ) : null}

      {/* SPEC d2: no "Not your gym? Other ways to start" in welcome-back mode. */}
      {back ? null : (
        <View style={{ alignItems: 'center' }}>
          <TextLink label={W.notYourGym} onPress={onOtherWays} testID="join-quiet-other-ways" />
        </View>
      )}

      <View style={{ marginTop: 'auto', paddingTop: space.sm, gap: space.xs }}>
        <VerifyTapButton
          label={verified ? W.buttonVerified(gym.gymName) : noWhatsApp ? W.title(gym.gymName) : back ? JOIN_VERIFIED_WORDS.backButton : W.button}
          onPress={() => void join()}
          busy={wait}
          opensWhatsApp={opens || here}
          error={tapped ? shownError : null}
          testID="join-quiet-go"
        />
        {/* D1: "Verify later" never joins (the old join-first link is gone). */}
        {!verified && onLater ? (
          <View style={{ alignItems: 'center' }}>
            <TextLink label={noWhatsApp ? JOIN_VERIFIED_WORDS.joinLater : JOIN_VERIFIED_WORDS.later} onPress={() => onLater(gym.gymName, { first: first.trim(), last: last.trim() })} testID="join-quiet-later" />
          </View>
        ) : null}
      </View>
      {/* R-1334: how to join, in Hindi: the last thing on the page, while she still has to join. */}
      {verified ? null : <HelpVideoRow kind="join" spot="quiet" busy={wait} />}
    </View>
  );
}
