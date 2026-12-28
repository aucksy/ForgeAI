/**
 * F203 (owner, 14 Nov 2026, R-493): the welcome's "Continue with your phone number" screen body. The member types
 * their number and first name and taps "Verify with WhatsApp": WhatsApp opens with a ready message to MettleUp's
 * number (the live 'member' check; they send it, we send nothing). Back in the app, it waits for the message, then
 * asks the gym server who this proven number is (0093): "We found you: trainer at Iron Gym." with "Join Iron Gym",
 * or a short list when several gyms know it. "Join <gym>" hands the pick to the welcome (onPicked), which keeps the
 * gym's code exactly as "Join my gym" does and goes on to the 3 setup questions; the gym's join screen opens after.
 * Not found: "Set up the app" (as "Use without an account") or "Try another number". Skip: back to the first screen.
 * R-587 (owner, 15 Nov 2026): a MEMBER the gym knows goes straight into the gym (phoneSignInApi.goStraightIn): one
 * gym found as a member = no tap at all; several gyms = the member's tap on that gym joins it at once. No 3 setup
 * questions, no gym join screen. The gym's own people (owner, trainer, desk) keep "Join <gym>" and the old path. So
 * the join can happen here, the "I'm 18 or older ... terms" box (shop/JoinAgreement) sits above "Check with
 * WhatsApp" until it was ticked once on this phone (the same saved tick as Continue with Google).
 * QA builds with the 'phoneSignIn' stand-in answer at once with the made-up result a qa-signin link set (said on
 * screen). Shared code: Android and iPhone alike (WhatsApp opens the same way on both).
 * F237 (owner, 25 Nov 2026, R-627): the proven number also signs in to the member's MettleUp account, so their
 * workouts are saved on MettleUp ("Saving your workouts to your number…"); on a new phone they come back, and a
 * saved profile sets the app up without the 3 questions. This step never blocks the gym: a failure shows one line
 * ("Your backup is not on yet…") and the gym search goes on. Skipped when already signed in, and in QA stand-ins.
 */
import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { mobileInput } from '@forgeai/theme';
import { ActivityIndicator, AppState, Linking, Platform, Text, TextInput, View } from 'react-native';

import { pictureUrl } from '@/cloud/picture';
import { Card, GhostButton, PrimaryButton } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { tinyDateWithYear, todayISO } from '@/lib/date';
import { ACCOUNT_WORDS, welcomeRefusal } from '@/cloud/accountWords';
import { useOneAtATime } from '@/onboarding/oneAtATime';
import { PHONE_ACCOUNT_WORDS } from '@/cloud/phoneAccount';
import { useMemberAccess } from '@/plan/memberPlanStore';
import { firstNameOf, mobile10, opensByItself, stateWords, whatsAppLink, type CheckStart } from '@/shop/findGym';
import { afterFailedSearch, checkStatus, dropLooseProof, proofForSearch, startCheck } from '@/shop/findGymApi';
import { gymInitial } from '@/shop/gym';
import { JoinAgreement } from '@/shop/JoinAgreement';
import { joinStartChoice, withSwitch, type SharingChoice } from '@/shop/joinSharing';
import { FeatureSwitch, sheetText } from '@/shop/TermsSheetParts';
import { choiceToSave, REASK_WORDS, shownFeatures } from '@/shop/termsReask';
import { useBackOnline } from '@/shop/useBackOnline';
import { useTermsAgreement, type TermsAgreement } from '@/shop/useTermsAgreement';
import { useAccount } from '@/store/accountStore';
import { useRestoreAsk } from '@/cloud/restoreAsk';
import { color, radius, space, type } from '@/theme/tokens';

import { GYM_FIRST_WORDS } from '../gymFirst';
import {
  goesStraightIn,
  foundBody,
  QA_WAIT_ID,
  qaWaitStart,
  foundLine,
  notFoundCard,
  plusLine,
  restoredFrom,
  type Restored,
  severalLine,
  SIGN_IN,
  SIGN_IN_NAME_ERROR,
  SIGN_IN_PHONE_ERROR,
  signInFindWords,
  signInProblemWords,
  straightInMatch,
  type SignInMatch,
} from '../phoneSignIn';
import { findMe, goStraightIn, notePicked, qaSignInAccount, qaSignInAnswer, qaSignInWait, straightInHeld } from '../phoneSignInApi';
import { EraseForAnother } from './EraseForAnother';
import { TextLink } from './WelcomeParts';
import { useOnboarding } from '../store/onboardingStore';
import { serverSaid, startSaid } from '../waCheckTrack';
import { VerifyTapButton } from './VerifyTapButton';
import { useWaCheck, WaCheckWaiting } from './WaCheckWaiting';
import { WithPadDone } from '@/components/NumberPadDone';
import { phoneBoxProps } from '@/components/phoneBox';

type Step =
  | { kind: 'form' }
  | { kind: 'waiting'; start: CheckStart }
  | { kind: 'saving' }
  | { kind: 'checking' }
  | { kind: 'found'; matches: SignInMatch[]; proof: string | null }
  | { kind: 'entering'; gymName: string }
  | { kind: 'none' };

const POLL_MS = 3000;
/** F237: the longest the gym search waits for the backup step. */
const BACKUP_WAIT_MS = 20_000;

/** Read when drawn: gym branding repaints the tokens. */
const inputStyle = () =>
  ({
    backgroundColor: color.surfaceSunken,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    minHeight: 48,
    color: color.ink,
    fontFamily: type.bodyMedium,
    fontSize: type.size.body,
  }) as const;

/**
 * R-917 issue B: the Optional features a straight-in join saves. Which gym is not known before the check, so busy
 * machines shows; a gym that has it off gets it saved off after the join (phoneSignInApi.dropHiddenMachines). PURE.
 */
export function phoneJoinFeatures(os: string) {
  return shownFeatures({ os, machinesOn: true });
}

export function WelcomePhone({
  initialName,
  onPicked,
  onSetUp,
  onSkip,
  backupOnly = false,
  onBackupFile,
  onCameBack,
  agreement: sharedAgreement,
  onNeedTick,
}: {
  /** The name the welcome already has (Google, or typed), so the box starts filled. */
  initialName: string;
  /** "Join <gym>": the welcome keeps the gym's code and goes on to the setup questions. */
  onPicked: (m: SignInMatch, firstName: string) => void;
  /** "Set up the app" after nothing was found: the setup questions, as "Use without an account". */
  /** R-782 item 4: gets the name typed here, so the welcome does not ask for it again. */
  onSetUp: (name: string) => void;
  onSkip: () => void;
  /**
   * R-917 (owner 18:50, "Skip backup?" -> "Sign in to back up"): the member already joined their gym; this check only
   * signs in (the backup), then the setup questions (onSetUp). No gym search, no join, no feature switches.
   */
  backupOnly?: boolean;
  /**
   * R-998 (F335): iPhone only (no Google there): "Used Google on your old phone? Bring your workouts from a backup file"
   * opens Bring your workouts. Shown only on the form and the not-found card, never while a check runs (G2 A2).
   */
  onBackupFile?: () => void;
  /** R-998 feel review: told when the account brought something back, so the welcome hides its other ways back. */
  onCameBack?: (cameBack: boolean) => void;
  /**
   * R-1081 (1b lab run 50477761863): the 18+ tick this form shares with the Google part under it on the phone view, so
   * the screen has ONE box and either button reads the same tick. Omitted = this form's own.
   */
  agreement?: TermsAgreement;
  /** Verify was tapped with no 18+ tick: the welcome shows the box again (it can sit a screen above the button). */
  onNeedTick?: () => void;
}) {
  const [step, setStep] = useState<Step>({ kind: 'form' });
  const [phone, setPhone] = useState('');
  const [name, setName] = useState(() => firstNameOf(initialName));
  const [error, setError] = useState<string | null>(null);
  useBackOnline(error, () => setError(null)); // B13
  // The 18+ words are drawn under the 18+ box, not by the button a screen below it.
  const [tickError, setTickError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** verify-tap-answers (D1): this tap opens WhatsApp. */
  const [opens, setOpens] = useState(false);
  const tap = useOneAtATime();
  const [qa, setQa] = useState(false);
  /** F237: one line about the backup (brought back, or not on yet). Never blocks the gym. */
  const [backupLine, setBackupLine] = useState<string | null>(null);
  /** R-1132: the backup was refused, because this phone holds another person's workouts (or only data): the erase link shows. */
  const [refused, setRefused] = useState<{ noWorkouts: boolean } | null>(null);
  /** R-998: what the number's account brought back (workouts, a saved profile); null = nothing. Redraws the not-found card. */
  const [restored, setRestored] = useState<Restored | null>(null);
  const cameBackRef = useRef(onCameBack);
  cameBackRef.current = onCameBack;
  useEffect(() => {
    cameBackRef.current?.(restored != null);
  }, [restored]);
  const asking = useRef(false);
  const plusOn = useMemberAccess().why !== 'off';
  const ownAgreement = useTermsAgreement('phone');
  const agreement = sharedAgreement ?? ownAgreement;
  // R-917 issue B: the switches start ON (owner, 18:35 IST); one not shown is never saved on.
  const features = phoneJoinFeatures(Platform.OS);
  const [sharing, setSharing] = useState<SharingChoice>(() => joinStartChoice({ trainers: true, machines: true, messages: features.some((f) => f.key === 'messages') }));
  const [open, setOpen] = useState<string | null>(null);
  const sharingRef = useRef(sharing);
  sharingRef.current = sharing;
  // Read when the gym answers (a change of the boxes while waiting is fine).
  const typed = useRef({ name: '' });
  typed.current = { name };
  const typedPhone = useRef('');
  typedPhone.current = phone;

  /** F237: the proven number signs in to the member's MettleUp account (their backup). Never throws, never blocks. */
  const backUp = useCallback(async (proof: string, first: string): Promise<void> => {
    const acc = useAccount.getState();
    if (!acc.configured || acc.account) return;
    const mobile = mobile10(typedPhone.current);
    if (!mobile) return;
    setStep({ kind: 'saving' });
    setRefused(null);
    const done = acc
      .signIn({ phone: { proof, firstName: first, mobile10: mobile } })
      .then((r) => {
        setRestored(restoredFrom(r, useAccount.getState().welcomeProfile != null));
        if (r.kind === 'signed-in') {
          // Brought back: how many. Nothing to bring back: saved from now on. The copy could not be read: why.
          const ok = r.broughtBack > 0 || r.note == null || r.note === ACCOUNT_WORDS.broughtBack(0) || r.note === ACCOUNT_WORDS.welcomeNothing;
          setBackupLine(r.broughtBack > 0 ? r.note : ok ? PHONE_ACCOUNT_WORDS.savingOk : r.note);
        } else if (r.kind === 'error' && r.refused && !backupOnly) {
          // Not in backupOnly: she joined her gym here a moment ago, and the erase would take that too.
          setRefused({ noWorkouts: r.noWorkouts === true });
          setBackupLine(welcomeRefusal(r.noWorkouts === true));
        } else if (r.kind === 'error') setBackupLine(`${r.words} ${PHONE_ACCOUNT_WORDS.backupOff}`);
      })
      .catch((e: unknown) => {
        console.warn('[phone sign-in] the backup step failed', e);
        setBackupLine(PHONE_ACCOUNT_WORDS.backupOff);
      });
    // Review (25 Nov): a slow network must never hold the gym back. After 20 s the gym search goes on; the backup
    // carries on by itself and its line shows when it ends.
    await Promise.race([done, new Promise<void>((r) => setTimeout(r, BACKUP_WAIT_MS))]);
    // R-680: the member is choosing "Restore" or "Don't restore": the gym search waits for the answer (no timer on a
    // question the member is reading).
    if (useRestoreAsk.getState().open) await done;
  }, [backupOnly]);

  /** "Set up the app": a profile saved on MettleUp opens the app as theirs; otherwise the 3 questions. */
  const setUp = async (): Promise<void> => {
    const saved = useAccount.getState().welcomeProfile;
    if (!saved) return onSetUp(typed.current.name.trim());
    try {
      await useOnboarding.getState().complete(saved);
      await useAccount.getState().takeSavedProfile();
    } catch (e) {
      console.warn('[phone sign-in] the saved profile could not set the app up; asking the questions', e);
      onSetUp(typed.current.name.trim());
    }
  };

  /** R-587: a found member goes straight into the gym. Not joined: the card again, with why. */
  const enter = useCallback(
    async (m: SignInMatch, proof: string | null): Promise<void> => {
      const first = firstNameOf(typed.current.name);
      setError(null);
      setStep({ kind: 'entering', gymName: m.gymName });
      // Never the number: the form promises it is not kept (R-587 review G5).
      const r = await goStraightIn(m, first, proof, choiceToSave(sharingRef.current, features));
      // 'steps': the welcome screen opens the 3 questions from the store (useStraightIn.needsSteps), also when the
      // gym's colours rebuilt it and this screen is gone (R-587 review, G1).
      if (r === 'in' || r === 'steps') return;
      setError(r.words);
      setStep({ kind: 'found', matches: [m], proof });
    },
    [],
  );

  const search = useCallback(async (proof: string, first: string): Promise<void> => {
    setStep({ kind: 'checking' });
    const a = await findMe(proof, first);
    if (!a.ok) {
      // M1: her WhatsApp arrived and only the search failed: the proof waits for her next tap (goOnce).
      afterFailedSearch(proof, mobile10(typedPhone.current), a.problem);
      setError(signInFindWords(a.problem));
      setStep({ kind: 'form' });
      return;
    }
    dropLooseProof(proof);
    setError(null);
    const found = straightInMatch(a.matches);
    // R-917 A5: never straight into a gym other than the one whose code waits; the member's tap decides.
    const straight = found && !straightInHeld(found.joinCode) ? found : null;
    if (straight) {
      await enter(straight, proof);
      return;
    }
    setStep(a.matches.length > 0 ? { kind: 'found', matches: a.matches, proof } : { kind: 'none' });
  }, [enter]);

  // R-974: one check per tap (the busy flag is React state; two taps in one frame both passed it).
  const goOnce = async (stillHere: () => boolean): Promise<void> => {
    const mobile = mobile10(phone);
    if (!mobile) return setError(SIGN_IN_PHONE_ERROR);
    const first = firstNameOf(name);
    if (!first) return setError(SIGN_IN_NAME_ERROR);
    setOpens(false);
    setBusy(true);
    setError(null);
    setTickError(null);
    try {
      // R-587: a found member may be joined to the gym at once, so the 18+ and terms box comes first.
      const notAgreed = await agreement.check();
      if (notAgreed) {
        setTickError(notAgreed);
        onNeedTick?.();
        return;
      }
      if (qaSignInWait()) {
        // R-658 QA only: the real waiting screen with a made-up code and no server (said on screen).
        setQa(true);
        setOpens(true);
        const start = qaWaitStart(Date.now());
        setStep({ kind: 'waiting', start });
        openWa(start);
        return;
      }
      const stand = qaSignInAnswer();
      if (stand) {
        setQa(true);
        // R-998 QA only (&acct=1): as if the number's account brought 12 workouts back (said on screen: test build).
        setRestored(qaSignInAccount() ? { workouts: 12, profile: false } : null);
        const standFound = straightInMatch(stand);
        const straight = standFound && !straightInHeld(standFound.joinCode) ? standFound : null;
        if (straight) {
          await enter(straight, null);
          return;
        }
        setStep(stand.length > 0 ? { kind: 'found', matches: stand, proof: null } : { kind: 'none' });
        return;
      }
      const kept = proofForSearch(mobile);
      if (kept) {
        await backUp(kept, first);
        if (backupOnly) return onSetUp(name.trim());
        await search(kept, first);
        return;
      }
      setOpens(true);
      const r = await startCheck(mobile, 'signin');
      // R-974: the screen closed while the server answered: WhatsApp never opens over the screen the member moved to.
      if (!stillHere()) return;
      if (!r.ok) return setError(signInProblemWords(r.problem));
      setNoAnswer(false);
      startSaid(r.start.id, r.start);
      setStep({ kind: 'waiting', start: r.start });
      // R-1403: no message can arrive: WhatsApp stays closed, and the card says so.
      if (!opensByItself(r.start)) return setOpenedAt(null);
      openWa(r.start);
    } finally {
      setBusy(false);
    }
  };
  const go = (): Promise<void> => tap.go(goOnce);

  // Waiting for the member's message: ask every few seconds while the app is open, and at once when it comes back.
  const waiting = step.kind === 'waiting' ? step.start : null;
  // R-658: back from WhatsApp, "Checking your number…" at once; after 20 s with nothing, "not got it yet".
  const [noAnswer, setNoAnswer] = useState(false);
  // R-1081 F422: when this screen last opened WhatsApp ("Opening WhatsApp…" until the app leaves, at most 4 s).
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const openWa = (s: CheckStart): void => {
    setOpenedAt(Date.now());
    openWhatsApp(s);
  };
  const { phase, here } = useWaCheck(waiting, error, openedAt);
  // verify-tap-answers (D2): the form stays until the app has left for WhatsApp, and its button waits. The number stays
  // the one that she verifies: it is read again when the proof arrives.
  const formShown = step.kind === 'form' || here;
  // F590: "Use another number" brings the box back empty, with the cursor in it.
  const [askNumber, setAskNumber] = useState(0);
  const numberBox = useRef<TextInput>(null);
  useEffect(() => {
    if (askNumber > 0) numberBox.current?.focus();
  }, [askNumber]);
  const wait = busy || here;
  useEffect(() => {
    // The QA made-up check (R-658) asks no server: the screen just waits.
    if (!waiting || waiting.id === QA_WAIT_ID) return;
    let live = true;
    const look = async (): Promise<void> => {
      if (asking.current || !live) return;
      asking.current = true;
      try {
        const s = await checkStatus(waiting.id);
        if (!live) return;
        serverSaid(waiting.id, s);
        // R-658: no answer at all (no internet) is said calmly at the 20 seconds, never "check that it was sent".
        setNoAnswer(!s);
        if (!s) return;
        if (s.state === 'verified' && s.proof) {
          live = false;
          await backUp(s.proof, firstNameOf(name));
          if (backupOnly) {
            onSetUp(typed.current.name.trim());
            return;
          }
          await search(s.proof, firstNameOf(name));
          return;
        }
        // Verified without a proof: another screen took it already. Start again.
        setError(s.state === 'verified' ? stateWords('expired') : stateWords(s.state, s.hint));
      } finally {
        asking.current = false;
      }
    };
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void look();
    }, POLL_MS);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') void look();
    });
    return () => {
      live = false;
      clearInterval(timer);
      sub.remove();
    };
    // `name` is read when the proof arrives; a change while waiting is fine.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, search, backUp]);

  const pick = (m: SignInMatch, proof: string | null): void => {
    // R-587: a member's tap joins at once; the gym's own people go on to the setup and the gym's join screen.
    // R-917 A5: a code for another gym waits: the old path (the code of the gym tapped is kept, then its join screen).
    if (goesStraightIn(m) && !straightInHeld(m.joinCode)) {
      void enter(m, proof);
      return;
    }
    notePicked(m, proof);
    onPicked(m, firstNameOf(name));
  };

  const restart = (): void => {
    setError(null);
    // R-998 review: a second number must not inherit the first one's "Welcome back".
    setRestored(null);
    setStep({ kind: 'form' });
  };

  /** F590: "Use another number": the form again, with an empty number box and the cursor in it. */
  const typeAnother = (): void => {
    restart();
    setPhone('');
    setAskNumber((n) => n + 1);
  };

  const body = { fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary } as const;
  const small = { fontFamily: type.body, fontSize: type.size.caption, lineHeight: 17, color: color.inkMuted } as const;
  // R-587 review: a label above each box (it wraps at a large text size and stays while typing).
  const label = { fontFamily: type.bodySemi, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary } as const;
  const heading = { fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink } as const;

  return (
    <View style={{ gap: space.lg }} testID="welcome-phone">
      {qa ? <Text style={{ ...body, fontFamily: type.bodySemi, color: color.accent }}>{SIGN_IN.testBuild}</Text> : null}

      {formShown ? (
        <Card style={{ gap: space.sm }}>
          <Text style={label}>{SIGN_IN.phoneLabel}</Text>
          <WithPadDone screen="welcome-phone">
            {(barId) => (
              <TextInput
                ref={numberBox}
                value={phone}
                editable={!wait}
                onChangeText={(t) => {
                  if (wait) return;
                  // R-580: the keyboard's own-number suggestion ("+91 98765 43210") becomes the 10 digits. No
                  // maxLength: it cut a long autofill before this line saw it; mobileInput is the limit.
                  setPhone(mobileInput(phone, t));
                  setError(null);
                }}
                {...phoneBoxProps()}
                inputAccessoryViewID={barId}
                placeholder={SIGN_IN.phoneHint}
                placeholderTextColor={color.inkFaint}
                accessibilityLabel={SIGN_IN.phoneLabel}
                testID="welcome-phone-number"
                style={inputStyle()}
              />
            )}
          </WithPadDone>
          <Text style={[label, { paddingTop: space.xs }]}>{SIGN_IN.nameLabel}</Text>
          <TextInput
            value={name}
            onChangeText={(t) => {
              setName(t);
              setError(null);
            }}
            autoCapitalize="words"
            autoComplete="given-name"
            textContentType="givenName"
            maxLength={40}
            placeholder={SIGN_IN.nameHint}
            placeholderTextColor={color.inkFaint}
            accessibilityLabel={SIGN_IN.nameLabel}
            testID="welcome-phone-name"
            style={inputStyle()}
          />
          {agreement.ask ? (
            <JoinAgreement
              agreed={agreement.ticked}
              onChange={(v) => {
                agreement.tick(v);
                setError(null);
                setTickError(null);
              }}
            />
          ) : null}
          <InlineError message={tickError} />
          {backupOnly ? null : (
            <View style={{ paddingTop: space.sm }} testID="welcome-phone-features">
              <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkSecondary }}>{REASK_WORDS.featuresLabel}</Text>
              {features.map((f) => (
                <FeatureSwitch
                  key={f.key}
                  id={f.key}
                  title={f.title}
                  more={f.more}
                  value={sharing[f.key]}
                  onChange={(on) => setSharing((c) => withSwitch(c, f.key, on))}
                  open={open === f.key}
                  onToggle={() => setOpen((o) => (o === f.key ? null : f.key))}
                />
              ))}
              <Text style={[sheetText(), { color: color.inkMuted }]}>{REASK_WORDS.stay}</Text>
            </View>
          )}
          <VerifyTapButton label={SIGN_IN.go} busy={wait} opensWhatsApp={opens || here} error={error} onPress={() => void go()} testID="welcome-phone-go" />
          <Text style={small}>{SIGN_IN.how}</Text>
          <Text style={small}>{SIGN_IN.privacy}</Text>
          <GhostButton label={SIGN_IN.skip} onPress={onSkip} />
        </Card>
      ) : null}

      {step.kind === 'waiting' && !here ? (
        <WaCheckWaiting
          phase={phase}
          start={step.start}
          title={SIGN_IN.waitingTitle}
          body={SIGN_IN.waitingBody}
          error={error}
          noAnswer={noAnswer}
          openLabel={SIGN_IN.openWhatsApp}
          startAgainLabel={SIGN_IN.startAgain}
          onOpen={() => openWa(step.start)}
          onStartAgain={restart}
          typedNumber={mobile10(phone)}
          accountCheck
          onUseAnother={typeAnother}
          testID="welcome-phone-waiting"
        />
      ) : null}

      {step.kind === 'saving' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }} accessibilityLiveRegion="polite">
          <ActivityIndicator color={color.accent} />
          <Text style={{ ...body, color: color.ink }}>{GYM_FIRST_WORDS.checking}</Text>
        </View>
      ) : null}

      {backupLine && step.kind !== 'saving' ? (
        <Text accessibilityLiveRegion="polite" testID="welcome-phone-backup" style={{ ...body, color: color.ink }}>
          {backupLine}
        </Text>
      ) : null}
      {refused && backupLine && (step.kind === 'form' || step.kind === 'found' || step.kind === 'none') ? (
        <EraseForAnother
          noWorkouts={refused.noWorkouts}
          onErased={() => {
            setRefused(null);
            setBackupLine(null);
            setStep({ kind: 'form' });
          }}
          onFailed={setBackupLine}
        />
      ) : null}

      {step.kind === 'checking' ? <Text style={body}>{SIGN_IN.checking}</Text> : null}

      {step.kind === 'entering' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }} accessibilityLiveRegion="polite">
          <ActivityIndicator color={color.accent} />
          <Text style={{ ...body, color: color.ink }}>{SIGN_IN.opening(step.gymName)}</Text>
        </View>
      ) : null}

      {step.kind === 'found' ? (
        <>
          {step.matches.length > 1 ? <Text style={{ ...body, color: color.ink }}>{severalLine(step.matches.length)}</Text> : null}
          <InlineError message={error} />
          {step.matches.map((m) => {
            const plus = plusLine(m, plusOn);
            const plan = m.role !== 'member' ? '' : m.pass ? SIGN_IN.pass : m.endsOn ? SIGN_IN.ends(tinyDateWithYear(m.endsOn, todayISO())) : '';
            return (
              <Card key={m.gymId} style={{ gap: space.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                  <GymTile match={m} />
                  <Text accessibilityRole="header" style={{ ...heading, flex: 1 }}>
                    {foundLine(m)}
                  </Text>
                </View>
                <Text style={body}>{foundBody(m)}</Text>
                {plan ? <Text style={small}>{plan}</Text> : null}
                {plus ? <Text style={small}>{plus}</Text> : null}
                <PrimaryButton label={SIGN_IN.join(m.gymName)} onPress={() => pick(m, step.proof)} testID="welcome-phone-pick" />
              </Card>
            );
          })}
          <GhostButton label={SIGN_IN.skip} onPress={onSkip} />
        </>
      ) : null}

      {step.kind === 'none' ? (
        // R-998: right after the member's workouts came back this said "We did not find your number": now "Welcome back".
        <NotFound card={notFoundCard(restored)} heading={heading} body={body} onSetUp={() => void setUp()} onTryAgain={restart} />
      ) : null}

      {onBackupFile && (formShown || step.kind === 'none') ? (
        <TextLink label={SIGN_IN.backupFile} onPress={onBackupFile} testID="welcome-phone-backup-file" />
      ) : null}
    </View>
  );
}

/** The not-found card's words (phoneSignIn.notFoundCard) in the same card as before. */
function NotFound({
  card,
  heading,
  body,
  onSetUp,
  onTryAgain,
}: {
  card: { title: string; body: string; button: string };
  heading: object;
  body: object;
  onSetUp: () => void;
  onTryAgain: () => void;
}) {
  return (
    <View testID="welcome-phone-none">
      <Card style={{ gap: space.sm }}>
        <Text accessibilityRole="header" style={heading}>
          {card.title}
        </Text>
        <Text style={body}>{card.body}</Text>
        <PrimaryButton label={card.button} onPress={onSetUp} testID="welcome-phone-set-up" />
        <GhostButton label={SIGN_IN.tryAgain} onPress={onTryAgain} testID="welcome-phone-try-another" />
      </Card>
    </View>
  );
}

/** The found gym's logo on its own background tone, or its first letter in its colour (as the join screen). */
function GymTile({ match }: { match: SignInMatch }) {
  const [failed, setFailed] = useState(false);
  const logo = match.brand?.logoUrl && !failed ? match.brand.logoUrl : null;
  return (
    <View
      style={{
        width: 48,
        height: 48,
        borderRadius: radius.md,
        backgroundColor: match.brand?.bg ?? color.surfaceSunken,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {logo ? (
        <Image source={{ uri: pictureUrl(logo) }} contentFit="contain" style={{ width: 42, height: 42 }} onError={() => setFailed(true)} accessibilityIgnoresInvertColors />
      ) : (
        <Text style={{ fontFamily: type.display, fontSize: 22, color: match.brand?.accent ?? color.accent }}>{gymInitial(match.gymName)}</Text>
      )}
    </View>
  );
}

function openWhatsApp(start: CheckStart): void {
  Linking.openURL(whatsAppLink(start)).catch((e: unknown) => console.warn('[phone sign-in] WhatsApp did not open', e));
}
