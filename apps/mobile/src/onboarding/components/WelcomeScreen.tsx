/**
 * First-run welcome — Phase O2 (W1), rebuilt in Audit Phase 7 as 3 calm steps (D12 = A):
 *
 *   1. Your name (+ an optional mobile number, any country)
 *   2. kg or lb
 *   3. Your goal and experience → Start training
 *
 * Rendered by the root layout INSTEAD of the navigator when no profile row exists,
 * so the tabs never mount with someone else's data behind them and an erase can
 * return here with no restart and no navigation race.
 *
 * SH-10 / SH-26: the number no longer blocks the start and no country's rule is assumed.
 * SH-17: a missing or wrong answer is written under its own field, scrolled into view, and
 * spoken by the screen reader — never only a buzz. Every answer can be changed in Profile.
 * The step logic is pure (`../welcomeSteps`); the demo and the "Coming from Hevy or Strong?"
 * pick behave exactly as before. Under Next: "Have a gym code? Join your gym" (WelcomeGymCode), then
 * "Continue with Google" for a gym member coming back (WelcomeGoogle; R-106: shown once a gym code
 * waits, and only in a build that can sign in).
 * R-123 (owner, 25 Oct 2026: "There is no option on welcome page to restore backup"): right under
 * Next, "Restore from a backup" (a member back after a reinstall, a new phone, or from the old
 * ForgeAI app: everything comes back in one go, and the app opens on it) and "Bring workouts from
 * Hevy or Strong" (to the Hevy / Strong pick further down).
 * R-131 (owner, 25 Oct 2026: "three organized sections... very well organized and simple"): the first
 * view is now the START view, before the 3 steps: (1) "Sign in with Google" (WelcomeGoogle: finds the
 * Drive backup and offers it), (2) "Do you train at a gym?" (the gym code), (3) "Already have workouts?"
 * (a backup file, Hevy, Strong), then "Start fresh" → step 1, and "Load demo data instead" at the bottom.
 * Back from step 1 returns here.
 * R-273 / R-277 (owner, 1-2 Nov 2026: "Google login should be primary, and then there can be two buttons";
 * design approved with RPE): the start view is now ONE hero screen: the MettleUp logo, a still picture of a
 * logged bench press (WelcomeSetCard), "Get stronger every week", the orange "Continue with Google"
 * (WelcomeGoogle, unchanged behaviour), "Join my gym" and "Bring workouts" (each its own screen, below),
 * "Use without an account" (→ step 1, as "Start fresh" was) and "Load demo data instead".
 *   - "Join my gym": scan the poster or type the gym code (WelcomeGymCode; kept like an invite link, the
 *     gym's join screen opens after setup), then "Join <gym>" → step 1.
 *   - "Bring workouts": From Hevy / From Strong (the import opens after Start training, as before) and
 *     "A MettleUp backup" (the "Restore from a backup" view, RestoreBackupPanel).
 * R-587 (owner, 15 Nov 2026): with the phone sign-in on (phoneSignIn.PHONE_SIGN_IN_ON), the first screen shows only
 * "Continue with phone number" and an "Other ways to start" link; the link opens every other way in underneath
 * (welcomeStart.startButtons), each working exactly as before. A found member who goes straight into the gym
 * The bench press example card (R-277 WelcomeSetCard) is gone from this screen (owner, 15 Nov 2026: "drop the
 * sign-in card"): the first welcome screen already shows one. A found member who goes straight into the gym
 * (phoneSignInApi.goStraightIn) sees "Opening <gym>..." here until the app opens, also when the gym's colours draw
 * this screen afresh.
 * R-917 (owner-approved prototype, 5 Dec 2026): a gym code waiting opens the gym's join screen first (R-1059: JoinQuiet),
 * then "Verify your gym membership" (shop/VerifyMembership; found = straight into the app on the Gym tab). "Verify
 * later" / "Skip for now" ask "Skip backup?" when not signed in, then the 2 setup questions (the name is known);
 * signed in, they open the Workout tab with no questions (G27). With no code, the first button is "Join my gym", then
 * "Other ways to start" (L9, D11: the old returning-member link is gone). The flow's state lives in
 * gymFirstApi.useGymFirst.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { anyCountryMobileInput } from '@forgeai/theme';
import {
  AccessibilityInfo,
  ActivityIndicator,
  AppState,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import NetInfo from '@react-native-community/netinfo';

import { accountOffered } from '@/cloud/accountGate';
import { driveRestoreHere } from '@/cloud/googleHere';
import { hasQaGoogleStandIn } from '@/cloud/qaGoogle';
import { isAccountBuild } from '@/cloud/config';
import { isDriveConfigured } from '@/cloud/drive';
import { RestoreBackupPanel } from '@/components/settings/BackupFilePanels';
import { useGymShop } from '@/shop/gymStore';
import { useAccount } from '@/store/accountStore';
import { useScreenBottomInset } from '@/components/ui/Screen';
import { ConfirmSheet, Icon, IconButton, PrimaryButton, Screen, Sheet } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { MettleUpLogo } from '@/components/brand/MettleUpLogo';
import { success, thud } from '@/lib/haptics';
import { useSettings } from '@/store/settingsStore';
import { chart, color, motion, radius, space, type } from '@/theme/tokens';
import { tint } from '@/theme/tint';
import type { Goal, UnitSystem } from '@/types/models';

import { choosePendingImport, type SwitchApp } from '@/tracker/components/SwitcherCard';

import { countOwnWorkouts, holdsOwnData } from '../db/dataActions';
import type { Experience, OnboardingDraft } from '../form';
import { validateOnboarding, welcomeDraft } from '../form';
import { useOnboarding } from '../store/onboardingStore';
import { readWelcomeResume, saveWelcomeResume } from '../welcomeResume';
import {
  firstStep,
  nextStep,
  previousStep,
  skipForNowAction,
  stepLabel,
  stepOf,
  stepCount,
  stepProblem,
  welcomeFieldOf,
  type WelcomeField,
  type WelcomeProblem,
  type WelcomeStep,
} from '../welcomeSteps';
import { AccountStuck, SetupNotSaved } from './AccountStuck';
import { ErasedNote } from './ErasedNote';
import { RadioList, type RadioOption } from './RadioList';
import { backupFileLinkShown, finishSetupNote, SIGN_IN } from '../phoneSignIn';
import { finishStraightIn, keepWelcomeBack, usePhoneSignInShown, useStraightIn } from '../phoneSignInApi';
import { JOIN_VERIFIED_WORDS, laterPlan } from '../joinVerified';
import { showLaterNote } from '../laterNote';
import { savePendingGym } from '../pendingGym';
import { useBackSettling } from '../welcomeBackMark';
import { backPickWaiting } from '../backPick';
import { BACK_FIND_WORDS, backWords, welcomeBackOf, type WelcomeBack } from '../welcomeBack';
import { peekPendingInvite, takePendingInvite } from '@/shop/pendingInvite';
import { welcomeGymChecked, welcomeGymKept } from '../welcomeGym';
import { accountLineShown, DEMO_OVER_OWN_DATA, keptWorkoutsLine, START_WORDS, startButtons, type StartButton } from '../welcomeStart';
import { welcomeGoogleShown, WelcomeGoogle } from './WelcomeGoogle';
import { useWaitingGym, WelcomeGymCode } from './WelcomeGymCode';
import { BackRow, OrangePill, OutlinePill, SubHeading, TextLink } from './WelcomeParts';
import { WelcomePhone } from './WelcomePhone';
import { qaGoogleExtra, SignFirst } from './SignFirst';
import { JoinQuiet } from './JoinQuiet';
import { useVerifyHere } from './WaCheckWaiting';
import { JOIN_QUIET_WORDS, laterFirstName, quietJoinShown, quietStartName, welcomeJoinView } from '../joinQuiet';
import { accountCounts, firstScreen, isOffline } from '../signFirst';
import { ACCOUNT_WAIT_MS, accountWaitStuck } from '../accountWait';
import { GYM_FIRST_WORDS } from '../gymFirst';
import { backToNumber, backTryAnother, clearJoined, dropBackFind,dropHeldJoin, joinBackFound, letGoIfGone, restartVerify, resumeHeld, resumeJoined, saveSetupAgain, showBackupNoteOnce, useGymFirst } from '../gymFirstApi';
import { backPressAction, backStepOf, type BackStep } from '@/shop/comeBack';
import { numberTakenButtons } from '../numberTaken';
import { NumberTaken } from './NumberTaken';
import { shownNumber } from '@/shop/verifyMembership';
import { NamedGhost, VerifyMembership } from '@/shop/VerifyMembership';
import { useTermsAgreement, type TermsAgreement } from '@/shop/useTermsAgreement';
import { phoneBackupWords } from '@/cloud/ageRule';
import { WholeWordsText } from '@/components/WholeWordsText';
import { WithPadDone } from '@/components/NumberPadDone';
import { phoneBoxProps } from '@/components/phoneBox';

const GOAL_OPTIONS: readonly RadioOption<Goal>[] = [
  { id: 'muscle', label: 'Build muscle' },
  { id: 'fat_loss', label: 'Lose fat' },
  { id: 'strength', label: 'Get stronger' },
  { id: 'general', label: 'General fitness' },
];

const EXPERIENCE_OPTIONS: readonly RadioOption<Experience>[] = [
  { id: 'beginner', label: 'New to lifting' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
];

// The same choice as Profile → Units ("kg, km" / "lb, miles").
const UNIT_OPTIONS: readonly RadioOption<UnitSystem>[] = [
  { id: 'metric', label: 'Kilograms', caption: 'kg and km' },
  { id: 'imperial', label: 'Pounds', caption: 'lb and miles' },
];

const STEP_TEXT: Record<WelcomeStep, { title: string; sub: string }> = {
  0: {
    title: 'Welcome to MettleUp',
    sub: 'Three quick questions and you are training. Every number in here will be one you lifted.',
  },
  // UAT 1 Nov 2026: whole sentences, and no app word ("Targets") a first-time member has not met yet.
  1: { title: 'Kilograms or pounds?', sub: 'The app shows every weight in the one you pick. You can change it in Profile.' },
  2: { title: 'Your goal and experience', sub: 'Your answers set the weights and reps the app suggests. You can change them in Profile.' },
};

// Read when drawn: gym branding repaints the tokens.
const inputStyle = () => ({
  backgroundColor: color.surfaceSunken,
  borderWidth: 1,
  borderColor: color.borderStrong,
  borderRadius: radius.md,
  paddingHorizontal: space.md,
  paddingVertical: 12,
  minHeight: 48,
  color: color.ink,
  fontFamily: type.body,
  fontSize: type.size.body,
}) as const;

// Read when drawn: gym branding repaints the tokens.
const overline = () => ({
  fontFamily: type.bodySemi,
  fontSize: type.size.caption,
  color: color.inkMuted,
  letterSpacing: 1.1,
  textTransform: 'uppercase',
  marginBottom: space.sm,
}) as const;

/**
 * The line under a field. Spoken by `showProblem`'s announcement each time it is shown — no
 * live region as well, or TalkBack would say it twice (one mechanism: `shouldAnnounce`).
 */
function FieldError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <Text
      style={{
        fontFamily: type.bodyMedium,
        fontSize: type.size.sub,
        color: color.criticalText,
        marginTop: space.xs,
        lineHeight: 19,
      }}
    >
      {message}
    </Text>
  );
}

function Hint({ children }: { children: string }) {
  return (
    <Text style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted, marginTop: space.xs, lineHeight: 17 }}>
      {children}
    </Text>
  );
}

/** A row of the "Bring workouts" screen: a letter or icon tile, the name, one line on how, and a chevron. */
function BringRow({
  tile,
  tileFg,
  tileBg,
  label,
  hint,
  picked,
  onPress,
}: {
  tile: string | 'backup';
  tileFg: string;
  tileBg: string;
  label: string;
  hint: string;
  picked?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={picked != null ? { selected: picked } : undefined}
      style={({ pressed }) => ({
        minHeight: 76,
        borderWidth: 1,
        borderColor: picked ? color.accent : color.border,
        borderRadius: 18,
        backgroundColor: color.surface,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingHorizontal: space.lg,
        paddingVertical: 14,
        opacity: pressed ? 0.7 : 1,
      })}
      testID="welcome-screen-press"
    >
      <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: tileBg, alignItems: 'center', justifyContent: 'center' }}>
        {tile === 'backup' ? (
          <Icon name="clock" size={22} color={tileFg} />
        ) : (
          <Text style={{ fontFamily: type.display, fontSize: 18, color: tileFg }}>{tile}</Text>
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: type.bodyBold, fontSize: 16, color: color.ink }}>{label}</Text>
        <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted, lineHeight: 18 }}>{hint}</Text>
      </View>
      <Icon name={picked ? 'check' : 'chevron-right'} size={18} color={picked ? color.accent : color.inkFaint} />
    </Pressable>
  );
}

/**
 * The start view's screens (the 3 setup steps and the backup-file view are separate). F203: 'phone' = "Continue
 * with your phone number" (only while its switch is on: phoneSignIn.PHONE_SIGN_IN_ON, or a QA build's test link).
 */
type StartView = 'main' | 'gym' | 'bring' | 'phone';

/** What a screen reader says when a start screen opens. */
function viewTitle(v: StartView): string {
  return v === 'gym' ? START_WORDS.gymTitle : v === 'bring' ? START_WORDS.bringTitle : v === 'phone' ? SIGN_IN.title : START_WORDS.title;
}

export function WelcomeScreen() {
  const complete = useOnboarding((s) => s.complete);
  const loadDemo = useOnboarding((s) => s.loadDemo);
  const busy = useOnboarding((s) => s.busy);
  const setUnits = useSettings((s) => s.setUnitSystem);
  // R-934: the welcome flow sits outside the navigator, so this is the real bottom inset (the bar's room).
  const bottomInset = useScreenBottomInset();

  // R-131: the start view comes before the 3 steps. R-277: it is three screens (main, gym, bring).
  const [started, setStarted] = useState(false);
  const [view, setView] = useState<StartView>('main');
  const { width, fontScale } = useWindowDimensions();
  // The two outlined buttons sit side by side only where both labels fit on one line.
  const pillsSideBySide = width / Math.max(1, fontScale) >= 340;
  const configured = useAccount((s) => s.configured);
  // R-1054: "signed in" is known only once the account store has read this phone. Nothing else on a gym-link first
  // view loads it (0.84: the old join form stayed for good), so the welcome loads it itself; it draws only after
  // start-up opened the database. Reads the phone only.
  const accountReady = useAccount((s) => s.ready);
  useEffect(() => {
    if (!useAccount.getState().ready) void useAccount.getState().init().catch((e: unknown) => console.warn('[welcome] account check failed', e));
  }, []);
  // F394: that read failed, or gave no answer in 15 s (accountWait): a card with "Try again" and "Sign in again".
  const accountFailed = useAccount((s) => s.failed);
  const [accountGaveUp, setAccountGaveUp] = useState(false);
  const [waitedMs, setWaitedMs] = useState(0);
  const [waitTry, setWaitTry] = useState(0);
  const inGym = useGymShop((s) => s.link != null);
  // F203: "Continue with phone number" (off in store builds: nothing on this screen changes then).
  const phoneOn = usePhoneSignInShown();
  // R-587: "Other ways to start" opened (every other way in shows under the phone button).
  const [othersOpen, setOthersOpen] = useState(false);
  // R-1011: an account signed in on this phone (or SignFirst's sign-in finished: the QA stand-in makes no account).
  const signedInAccount = useAccount((s) => s.account != null);
  const [signFirstPassed, setSignFirstPassed] = useState(false);
  /** F370: SignFirst still works on its sign-in (signFirst.accountCounts). */
  const [signInRuns, setSignInRuns] = useState(false);
  const [owedWay, setOwedWay] = useState<'google' | 'apple' | null>(null);
  // R-1057 D-S3: signed in, the first setup step has no Back (it led to the old start view, which is gone): the
  // sign-in is done, so there is nothing to go back to. Android's Back leaves the app as usual (nothing is lost).
  const signedInHere = signedInAccount || signFirstPassed;
  const accountName = useAccount((s) => s.account?.name ?? null);
  // R-1061 (B4, D21): SignFirst's onDone may carry welcomeBack (builder S): the join screen in welcome-back mode.
  const [back, setBack] = useState<WelcomeBack | null>(null);
  // D34 (integration, final-merge item 3): the app was closed while a welcome-back mark was waiting: it reopens on
  // the same back-mode join screen (never the sign-in screen, never half set up). A join, "Verify later" or Back
  // finishes the mark (finishWelcomeBack). While the mark is read, a signed-in phone does not start the setup steps
  // ('checking'); 'none' = read (a mark, if any, is now in `back`). R-1291: 'settling' = there is a mark, and the server
  // is asked about its account (3 s at most) or the phone is emptied: a spinner and no button, as in the restore gate.
  // Once in each run; `settling` of the store holds the spinner when the gym's colours draw this page afresh meanwhile.
  const [backHold, setBackHold] = useState<'checking' | 'settling' | 'none'>('checking');
  const settling = useBackSettling((s) => s.settling) || backHold === 'settling';
  useEffect(() => {
    void import('../welcomeBackMark')
      .then(async (m) => {
        const mark = await m.readWelcomeBack();
        // R-1291 (fault 1): the gym started this test member again: the page starts new, this one keeps its spinner.
        if (mark && !m.backMarkAnswered()) setBackHold('settling');
        if (mark && (await m.settleBackMark())) return;
        if (mark) setBack(mark.back);
        else {
          // F370: closed before the saved workouts came: "Try again", never the setup questions as if she were new.
          const [{ getMeta }, meta] = await Promise.all([import('@/db'), import('@/cloud/accountMeta')]);
          const way = meta.owedCopyWay(await meta.getStoredAccount(), await getMeta(meta.MERGE_PENDING_KEY));
          if (way) {
            setOwedWay(way);
            setSignInRuns(true);
          }
        }
        if (mark) {
          // R-1299: closed while "Welcome back" took the place of the setup questions: the kept answers do not win.
          resumeTouched.current = true;
          setStarted(false);
          setDraft(welcomeDraft());
          void saveWelcomeResume(null);
        }
        setBackHold('none');
      })
      .catch((e: unknown) => {
        console.warn('[welcome] could not read a waiting welcome back', e);
        // Never a stuck wait: the signed-in member goes on to the setup steps.
        setBackHold('none');
      });
  }, []);
  // R-1023: Google's name parts from SignFirst (the Quiet list's name row starts with them).
  const [googleName, setGoogleName] = useState<{ first: string | null; last: string | null } | null>(null);
  // R-1011: NetInfo's latest answer (isOffline: "unknown" counts as online).
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const stop = NetInfo.addEventListener((st) => setOffline(isOffline(st)));
    return () => stop();
  }, []);
  // R-587: a found member is being taken straight into the gym.
  const entering = useStraightIn((s) => s.gymName);
  // R-587 review (G1): joined straight in, but the setup was not saved: the 3 questions, with why.
  const needsSteps = useStraightIn((s) => s.needsSteps);
  const saveFailed = useStraightIn((s) => s.saveFailed);
  const saving = useStraightIn((s) => s.saving === true);
  const [stepsNote, setStepsNote] = useState<string | null>(null);
  /** R-998 feel review: the phone check brought the account back: no Google restore under "Welcome back". */
  const [phoneCameBack, setPhoneCameBack] = useState(false);
  // R-998 (F335): "Bring your workouts" opened from the phone screen's backup-file link goes Back to the phone screen.
  const [bringBack, setBringBack] = useState<StartView>('main');
  // R-917: joined on this welcome, verify next (kept in the store and on the phone: a redraw or a killed app keeps it).
  const joined = useGymFirst((s) => s.joined);
  const held = useGymFirst((s) => s.held);
  const joinStep = useGymFirst((s) => s.step);
  // verify-tap-answers (D2): WhatsApp is opening and the app is still here: the join page stays, its button waits.
  // `shownStep` is only for what is drawn; Back and the effects keep the step of the store.
  const here = useVerifyHere();
  const shownStep = here ? 'form' : joinStep;
  // R-917: Play's install referrer is being read on the first start (at most 3 s): "Finding your gym…".
  const finding = useGymFirst((s) => s.finding);
  const playCode = useGymFirst((s) => s.playCode);
  // R-917 (owner 18:50): "Skip backup?" on "Verify later" / "Continue to the app" when not signed in.
  const [skipAsk, setSkipAsk] = useState(false);
  // R-917: "Sign in to back up" opens the phone screen only to sign in (no gym search: the gym is joined).
  const [backupOnly, setBackupOnly] = useState(false);
  const [step, setStep] = useState<WelcomeStep>(0);
  // R-782 item 4: the WhatsApp sign-in gave the name, so step 1 (name and phone) is not shown.
  const [skipName, setSkipName] = useState(false);
  const [draft, setDraft] = useState<OnboardingDraft>(welcomeDraft);
  // Nothing is chosen for the member: step 2 waits for a tap (the pick is saved at once).
  const [units, setPickedUnits] = useState<UnitSystem | null>(null);
  const [problem, setProblem] = useState<WelcomeProblem | null>(null);
  // R-267: the 3 steps' answers are kept on the phone, so a closed app resumes where the member was.
  const resumeRead = useRef(false);
  const resumeTouched = useRef(false);
  useEffect(() => {
    let live = true;
    void readWelcomeResume().then((r) => {
      if (!live) return;
      // Only when the member has not started typing meanwhile.
      if (r && !resumeTouched.current) {
        setDraft(r.draft);
        setPickedUnits(r.units);
        setStarted(true);
        setStep(r.step);
      }
      resumeRead.current = true;
    });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!resumeRead.current) return;
    const t = setTimeout(() => void saveWelcomeResume(started ? { step, units, draft } : null), 400);
    return () => clearTimeout(t);
  }, [started, step, units, draft]);

  const scrollRef = useRef<ScrollView>(null);
  const nameRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  // Where each field sits inside the step body, and where the body sits in the scroll.
  const bodyY = useRef(0);
  const fieldY = useRef<Partial<Record<WelcomeField, number>>>({});
  const at = (field: WelcomeField) => (e: { nativeEvent: { layout: { y: number } } }) => {
    fieldY.current[field] = e.nativeEvent.layout.y;
  };

  const patch = (p: Partial<OnboardingDraft>): void => {
    resumeTouched.current = true;
    setDraft((d) => ({ ...d, ...p }));
    setProblem((cur) => (cur && cur.field in p ? null : cur));
  };

  const errFor = (field: WelcomeField): string | null => (problem && problem.field === field ? problem.message : null);

  // The app's own sheets: this screen renders before the navigator, so there is no ConfirmHost.
  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  const [askDemo, setAskDemo] = useState(false);
  // R-106: the gym code waiting to be joined (WelcomeGymCode); "Continue with Google" is for gym members.
  const gym = useWaitingGym();
  const gymCodeWaiting = gym.code;
  const googleShown = welcomeGoogleShown({ driveReady: isDriveConfigured(), configured, inGym, gymCodeWaiting: gymCodeWaiting != null });
  // "Bring workouts" names Google Drive only when the Google button looks there (not a gym's server copy).
  const driveNoteShown = isDriveConfigured() && !accountOffered({ configured, inGym, gymCodeWaiting: gymCodeWaiting != null }) && driveRestoreHere();
  // R-715: no Google on iPhone, so say how a Drive backup still gets here (a backup file).
  const driveNoteIphone = !driveRestoreHere();
  // Audit Phase 4: a switcher's app — its import opens right after "Start training".
  const [switchApp, setSwitchApp] = useState<SwitchApp | null>(null);
  // R-131: picking Hevy or Strong goes straight on to the 3 steps (the import opens after Start training);
  // tapping the picked one again takes the pick back.
  const pickSwitch = (app: SwitchApp): void => {
    const next = switchApp === app ? null : app;
    setSwitchApp(next);
    choosePendingImport(next);
    if (next) startSteps();
  };
  // A Google restore running: Back and every other button on the start view wait (0.57.1 review).
  const googleBusy = useRef(false);
  /** R-1055 (D8): the gym name the Quiet join screen found, for "Verify later" on Android Back. */
  const quietGym = useRef('');
  /** onboarding-signup-fixes D10: the name typed on the Quiet join screen, kept with the gym on Back (never the number). */
  const quietNames = useRef<{ first: string; last: string } | null>(null);
  /** R-1055 (D8): set while a join step is drawn: Android Back moves her on (never leaves the app mid-join). */
  const joinBack = useRef<(() => boolean) | null>(null);
  const [googleRestoring, setGoogleRestoring] = useState(false);
  const onGoogleBusy = useCallback((b: boolean) => {
    googleBusy.current = b;
    setGoogleRestoring(b);
  }, []);
  // A restore brings the member's own history: a Hevy / Strong pick must not open its import afterwards.
  const forgetSwitch = useCallback(() => {
    setSwitchApp(null);
    choosePendingImport(null);
  }, []);
  // R-123: the "Restore from a backup" view, and where the Hevy / Strong pick sits (to scroll to it).
  const [restoring, setRestoring] = useState(false);
  // A restore running: Back waits (leaving would race it with the welcome's own start).
  const restoreBusy = useRef(false);
  const onRestoreBusy = useCallback((b: boolean) => {
    restoreBusy.current = b;
  }, []);
  // Phase 1 (DS-06): "Remove demo data" keeps the member's own workouts and lands here.
  const [kept, setKept] = useState(0);
  useEffect(() => {
    let live = true;
    countOwnWorkouts()
      .then((n) => {
        if (live) setKept(n);
      })
      .catch((e: unknown) => console.warn('[welcome] could not count the workouts on this phone', e));
    return () => {
      live = false;
    };
  }, []);

  // R-1346: the demo empties the phone, so it is offered only while nothing of the member's own is on it. Not read yet, or
  // not readable, counts as "there is something".
  const [ownData, setOwnData] = useState(true);
  const readOwnData = useCallback(async (): Promise<boolean> => {
    let own = true;
    try {
      own = await holdsOwnData();
    } catch (e) {
      console.warn('[ForgeErr] welcome: could not read if this phone holds own data; the demo is not offered', e);
    }
    setOwnData(own);
    return own;
  }, []);
  useEffect(() => {
    void readOwnData();
  }, [readOwnData]);

  /** Write it under the field, bring the field into view, say it out loud (SH-17). */
  const showProblem = (p: WelcomeProblem): void => {
    setProblem(p);
    thud();
    AccessibilityInfo.announceForAccessibility(p.message);
    // After the line has been laid out, so the field and its message both fit in view.
    requestAnimationFrame(() => {
      const y = fieldY.current[p.field];
      if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, bodyY.current + y - space.lg), animated: true });
      if (p.field === 'name') nameRef.current?.focus();
      else if (p.field === 'phone') phoneRef.current?.focus();
    });
  };

  const goTo = (s: WelcomeStep, skip: boolean = skipName): void => {
    setProblem(null);
    setSaveProblem(null);
    setStep(s);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    AccessibilityInfo.announceForAccessibility(`${stepLabel(s, skip)}. ${STEP_TEXT[s].title}`);
  };

  /** Buttons call this one (a tap's event must never count as "skip"). */
  function startSteps(): void {
    beginSteps(false);
  }

  function beginSteps(skip: boolean): void {
    setSkipName(skip);
    setStarted(true);
    goTo(firstStep(skip), skip);
  }

  // R-917: an app killed while in WhatsApp (or a redraw) opens on the verify step for the joined gym.
  // R-1023: a held Quiet-list join (check first) comes back first; else R-917's "joined, verify next".
  useEffect(() => {
    void resumeHeld().then((h) => {
      if (!h) void resumeJoined();
    });
  }, []);
  // R-917: a gym code Play's referrer kept during the welcome is kept like a link (the join screen opens).
  // join-one-journey A2: once the setup steps started they stay; "Join {gym}" then opens after "Start training".
  useEffect(() => {
    if (playCode && !started && !gym.code && !joined) gym.keep(playCode, null, null);
    // gym.keep only sets state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playCode]);

  /** R-917: verify later: the 2 setup questions (the name is known from the join screen). */
  const stepsAfterJoin = (): void => {
    const first = useGymFirst.getState().joined?.firstName.trim() ?? '';
    if (first) setDraft((d) => (d.name.trim() ? d : { ...d, name: first }));
    beginSteps(first.length > 0 || draft.name.trim().length > 0);
  };
  /**
   * "Verify later" / "Skip for now" on the older verify view: "Skip backup?" first when signing in is possible and not
   * done. Signed in (G27), the welcome ends on the Workout tab with no setup questions. Never joinLater here: she is in
   * the gym already, so "verify anytime to join" would be wrong.
   */
  const verifyLater = (): void => {
    const acc = useAccount.getState();
    // R-1054: the same "signed in" rule as firstScreen (account, or SignFirst passed), so a member who just
    // signed in on SignFirst is never asked "Skip backup?" (Device QA 49219287328, part u1023).
    const next = skipForNowAction({ configured: acc.configured, signedIn: acc.account != null || signFirstPassed });
    if (next === 'skipAsk') return setSkipAsk(true);
    const j = useGymFirst.getState().joined;
    const first = j?.firstName.trim() || quietStartName({ google: googleName, draft: draft.name }).first.trim();
    // F475: "no longer joined": the phone lets that gym go first, and the profile keeps no gym name.
    if (letGoIfGone()) return void finishOnGymTab(first, '');
    void finishOnGymTab(first, j?.gymName ?? '');
  };

  /**
   * R-1059 (B1, B3, laterok): the welcome finishes with the straight-in defaults and the app opens on the Gym tab: no
   * setup questions, no "Skip backup?" (she is signed in). A refused save asks the 2 setup questions as before.
   */
  const finishOnGymTab = async (first: string, gymName: string): Promise<void> => {
    useGymFirst.setState({ landOnGym: true });
    try {
      const r = await finishStraightIn(first, gymName);
      if (r === 'in') {
        clearJoined();
        showBackupNoteOnce();
      }
      else useGymFirst.setState({ landOnGym: false });
    } catch (e) {
      console.warn('[welcome] could not finish after Verify later; asking the questions', e);
      useGymFirst.setState({ landOnGym: false });
      // R-1291 (fault 6): her saved profile is never replaced by the setup questions.
      if (!(await keepWelcomeBack({ firstName: first, gymName, verified: false }))) stepsAfterJoin();
    }
  };
  /** R-1059 (D1, D13): "Verify later" on the join screen never joins; the Gym tab door remembers the gym. */
  // J1: after a restart the sign-in's name is only in the account of this phone.
  const startName = quietStartName({ google: googleName, draft: draft.name.trim() || (accountName ?? '') });
  const joinLater = (gymName: string, names?: { first: string; last: string } | null): void => {
    const h = useGymFirst.getState().held;
    // D10: the typed name (or the held join's) is remembered with the gym, so the door's join screen opens with it.
    const kept = names ?? (h ? { first: h.first, last: h.last } : null);
    const first = laterFirstName({ held: h?.first, typed: names?.first, start: startName.first });
    // "Skip for now" after the proof joined (not on the list, B1): she is in the gym; the Gym tab says the join waits.
    // F475: not when the gym removed the join: the phone lets that gym go first, and the profile keeps no gym name.
    if (h?.joined) return void finishOnGymTab(first, letGoIfGone() ? '' : h.gymName);
    const code = h?.code ?? gymCodeWaiting ?? back?.gymCode ?? '';
    const plan = laterPlan({ held: h, code, gymName, first: kept?.first, last: kept?.last });
    if (plan.dropHeld) dropHeldJoin();
    if (plan.pending.code) void savePendingGym({ joinCode: plan.pending.code, gymName: plan.pending.gymName, first: plan.pending.first, last: plan.pending.last });
    takePendingInvite();
    gym.clear();
    dropBackFind();
    showLaterNote(back ? JOIN_VERIFIED_WORDS.backLaterToast : plan.toast);
    void finishOnGymTab(first, '');
  };

  // R-1061 (scenario H): after a back-mode proof with no gym code: none found or several gyms: the Gym tab door.
  const backFind = useGymFirst((s) => s.backFind);
  const backRoute = backFind?.route?.kind ?? null;
  useEffect(() => {
    if (backRoute !== 'none' && backRoute !== 'pick') return;
    const tried = useGymFirst.getState().triedNumber;
    dropBackFind();
    // Final-merge item 5: several gyms: the app opens Find my gym's "Pick your gym" with the list (_layout reads
    // backPickWaiting), so no toast; the pick note stays only for a list that could not be kept.
    if (backRoute === 'none') showLaterNote(BACK_FIND_WORDS.none(tried ? `+91 ${shownNumber(tried)}` : 'your number'));
    else if (!backPickWaiting()) showLaterNote(BACK_FIND_WORDS.pick);
    void finishOnGymTab(back?.firstName ?? '', '');
    // finishOnGymTab only sets state and calls the store.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backRoute]);

  // R-587 review (G1): read from the store, so it also works on a welcome rebuilt by the gym's colours.
  useEffect(() => {
    if (!needsSteps) return;
    useStraightIn.setState({ needsSteps: null });
    const signedName = needsSteps.firstName.trim();
    if (signedName) setDraft((d) => (d.name.trim() ? d : { ...d, name: signedName }));
    setStepsNote(finishSetupNote(needsSteps.gymName));
    beginSteps(signedName.length > 0);
    // beginSteps only sets state; the store change is the one trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsSteps]);

  const backToStart = (): void => {
    setProblem(null);
    setSaveProblem(null);
    setStarted(false);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    AccessibilityInfo.announceForAccessibility(viewTitle(view));
  };

  /** One of the start view's three screens. */
  const goView = (v: StartView): void => {
    if (googleBusy.current) return;
    setSaveProblem(null);
    setView(v);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    AccessibilityInfo.announceForAccessibility(viewTitle(v));
  };

  /** J3: the gym whose join page she left with "Not your gym?"; Back on "Join your gym" opens that page again. */
  const leftGym = useRef<{ code: string; name: string } | null>(null);
  /** Back on "Join your gym". */
  const leaveGymView = (): void => {
    const l = leftGym.current;
    leftGym.current = null;
    if (l && peekPendingInvite() == null) gym.keep(l.code, null, l.name || null);
    goView('main');
  };
  /** J3: "Continue without a gym": no code is kept, also one that she just typed; the setup goes on with no gym. */
  const goWithoutGym = (): void => {
    leftGym.current = null;
    gym.clear();
    if (!back) return goView('main');
    // Welcome back: her saved profile opens the app, with no gym and no word about one.
    dropBackFind();
    void finishOnGymTab(startName.first, '');
  };

  // Android back walks back through the steps; on the first step it leaves as usual.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // R-1291: only the spinner is on the page: Back waits, as every button.
      if (settling) return true;
      if (restoring) {
        if (!restoreBusy.current) setRestoring(false);
        return true;
      }
      if (!started) {
        // R-587: a found member is being joined to the gym: Back waits.
        if (useStraightIn.getState().gymName != null) return true;
        // R-1291: "We could not save your setup": Back does the same as "Try again"; one save at a time.
        if (useStraightIn.getState().saveFailed) {
          void saveSetupAgain();
          return true;
        }
        // R-1055 (D8): a join step moves her on: Verify later, Start again, Skip for now; checking waits.
        if (joinBack.current) return joinBack.current();
        // "Join my gym" / "Bring workouts" go back to the main screen.
        if (view !== 'main') {
          if (view === 'gym') leaveGymView();
          else goView(view === 'bring' ? bringBack : 'main');
          return true;
        }
        // R-587: an opened "Other ways to start" closes first.
        if (othersOpen && kept === 0) {
          setOthersOpen(false);
          return true;
        }
        // A Google restore running holds Back; otherwise the start view leaves as usual.
        return googleBusy.current;
      }
      if (useOnboarding.getState().busy) return true;
      const prev = previousStep(step, skipName);
      // D-S3: signed in, the first step leaves the app as usual (no start view behind it).
      if (prev == null && signedInHere) return false;
      if (prev == null) backToStart();
      else goTo(prev);
      return true;
    });
    return () => sub.remove();
    // goTo and backToStart only touch setters and refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, skipName, restoring, started, view, othersOpen, kept, signedInHere, settling]);

  const onNext = (): void => {
    const p = stepProblem(step, draft, units);
    if (p) {
      showProblem(p);
      return;
    }
    goTo(nextStep(step));
  };

  const onStart = async (): Promise<void> => {
    if (busy) return;
    const p = stepProblem(2, draft, units);
    if (p) {
      showProblem(p);
      return;
    }
    const result = validateOnboarding(draft, units ?? 'metric');
    if (!result.ok) {
      // Only reachable for an answer on an earlier step: go there and point at it.
      const back = stepOf(result.field);
      // R-782: a name the sign-in gave that fails the check shows step 1 again, counted as a step.
      if (back < firstStep(skipName)) {
        setSkipName(false);
        goTo(back, false);
      } else if (back !== step) goTo(back);
      showProblem({ field: welcomeFieldOf(result.field), message: result.message });
      return;
    }
    setSaveProblem(null);
    try {
      await complete(result.value);
      // R-917: the welcome is done; a "joined, verify next" waits no more (the Gym tab's card offers it).
      // F475: a gym that is gone goes only here after "Skip backup?": its colours draw this page again, and an open
      // question or step would be lost.
      letGoIfGone();
      clearJoined();
      void saveWelcomeResume(null);
      success();
    } catch {
      thud();
      // Spoken once, by InlineError's own announcement when the line appears.
      setSaveProblem("Couldn't save your details. Please try again.");
    }
  };

  const onLoadDemo = async (): Promise<void> => {
    if (busy || googleBusy.current) return;
    setSaveProblem(null);
    // Read again: a restore on this page may have brought something since.
    if (await readOwnData()) setSaveProblem(DEMO_OVER_OWN_DATA);
    else setAskDemo(true);
  };

  const confirmDemo = async (): Promise<void> => {
    setAskDemo(false);
    if (await readOwnData()) {
      setSaveProblem(DEMO_OVER_OWN_DATA);
      return;
    }
    if (useOnboarding.getState().busy) return; // re-check: the sheet sat open
    // A "From Hevy / Strong" pick is for starting with their own history, not the demo.
    choosePendingImport(null);
    void loadDemo().catch(() => {
      thud();
      setSaveProblem("Couldn't load the demo. Please try again.");
    });
  };

  const text = STEP_TEXT[step];
  // R-587: the ways in this first screen shows (only the phone and "Other ways to start" until that is opened).
  // R-1011 (note 3f): no Google button under "Other ways to start" once an account is signed in.
  const shown = startButtons({ phoneOn, others: othersOpen || kept > 0, googleShown: googleShown && !signedInAccount, ownData });
  // R-1011 (note 3a): Android signs in first where today's gym-code join, "Finding your gym" or start view shows.
  const firstView = firstScreen({
    iphone: !driveRestoreHere(),
    // R-1054: the build's own config, at once (the store's `configured` waited for a load nothing ran on a gym link).
    // A QA build has no Google client id; its 'googleSignIn' stand-in answers the Google tap, so the cloud phone sees SignFirst.
    canSignIn: isAccountBuild() || hasQaGoogleStandIn(qaGoogleExtra()),
    // F394: after "Sign in again" the view no longer waits for the read; the sign-in writes the account.
    accountReady: accountReady || accountGaveUp,
    signedIn: accountCounts({ account: signedInAccount, passed: signFirstPassed, running: signInRuns, gymCode: gymCodeWaiting != null }),
    othersChosen: othersOpen,
    keptWorkouts: kept,
    offline,
    // D20: only a test build (QA stand-in) keeps the old start view behind "Other ways to start".
    qaBuild: hasQaGoogleStandIn(qaGoogleExtra()),
  });
  // F394: 15 s from the moment the wait shows, and again from each "Try again".
  const accountWaiting = !started && firstView === 'wait';
  useEffect(() => {
    if (!accountWaiting) return;
    setWaitedMs(0);
    const t = setTimeout(() => setWaitedMs(ACCOUNT_WAIT_MS), ACCOUNT_WAIT_MS);
    return () => clearTimeout(t);
  }, [accountWaiting, waitTry]);
  const accountStuck = accountWaitStuck({ ready: accountReady, failed: accountFailed, waitedMs });
  const retryAccount = (): void => {
    setWaitedMs(0);
    setWaitTry((n) => n + 1);
    void useAccount.getState().init().catch((e: unknown) => console.warn('[welcome] account check failed again', e));
  };
  const has = (b: StartButton): boolean => shown.includes(b);
  // Integration (R-1057 + R-1059): S's firstScreen says 'steps' once signed in (J's branch said 'today'). J's join
  // screen and back mode show after the sign-in screen, so both views count as "past the sign-in screen".
  const pastSignIn = firstView === 'today' || firstView === 'steps';
  // R-1023 (note 3a, G2 A2): the Quiet list once signed in; a held join keeps it (also after a redraw).
  // R-1059 (B2, D1): on Android AND iPhone, after the sign-in screen; the join waits for the proof.
  const joinViewOf = (at: typeof joinStep) =>
    welcomeJoinView({
      held: held != null,
      joinedOld: joined != null,
      step: at,
      quiet: pastSignIn && quietJoinShown({ android: true, signedIn: signedInAccount || signFirstPassed, code: gymCodeWaiting ?? back?.gymCode ?? null }),
    });
  const joinView = joinViewOf(joinStep);
  const shownJoinView = joinViewOf(shownStep);
  // R-1061 (J5): welcome-back mode with a gym code joins THAT gym (verify first).
  const quietCode = held?.code ?? gymCodeWaiting ?? back?.gymCode ?? null;
  // D20 (step 8): signed in and not set up, with no gym join, "Finding your gym" or other screen in front: the setup
  // steps start at once (the name is skipped when it is known). The old start view never shows.
  // F370: the phone number screen signs in too, and then searches her gym: it stays until she leaves it.
  const otherView = (view === 'phone' && phoneOn) || view === 'gym' || view === 'bring';
  const stepsNow =
    firstView === 'steps' &&
    !started &&
    !otherView &&
    backHold === 'none' &&
    !settling &&
    back == null &&
    entering == null &&
    !restoring &&
    !joined &&
    !(joinView === 'quiet' && quietCode) &&
    !gymCodeWaiting &&
    !finding;
  useEffect(() => {
    if (stepsNow) beginSteps(draft.name.trim().length > 0);
    // beginSteps only sets state; stepsNow is the one trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepsNow]);
  // R-1055 (D8): Android Back on a join step (iPhone: the welcome is the first screen, so there is no swipe-back here).
  const backMovesOn = (step: BackStep, onLater: () => void): boolean => {
    const a = backPressAction({ where: 'joinW', step });
    if (a === 'startAgain') restartVerify();
    // 1b (design E10, F426): the not-on-list card goes back to the number step, never into the app.
    else if (a === 'form') backToNumber();
    else if (a === 'later' || a === 'skip' || a === 'continue') onLater();
    return true;
  };
  // R-917 (iPhone trials 47681488808, 47690579465, TF-032): "Verify your gym membership" takes the place of the join
  // form in the same scroll, which kept its place: on a small iPhone she saw the middle of the card, never its title.
  // Every other step change here goes back to the top; this one too, and it says the new title out loud.
  // verify-tap-answers (D3): when that page comes, on both of its branches, and never because a join is held: the tap
  // on the button does that, and the page would jump away from her finger.
  const joinVerifyShown = !started && !otherView && joined != null && shownJoinView !== 'quiet';
  const backVerifyShown = !started && !otherView && back != null && !quietCode && !joined && pastSignIn && backFind?.route?.kind !== 'taken' && backFind?.route?.kind !== 'verified' && shownStep !== 'form';
  const verifyPage = joinVerifyShown && joined ? `join ${joined.code}` : backVerifyShown ? 'back' : null;
  useEffect(() => {
    if (!verifyPage) return;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    const heldGym = useGymFirst.getState().held?.gymName;
    const joinTitle = heldGym ? JOIN_QUIET_WORDS.title(heldGym) : GYM_FIRST_WORDS.verifyTitle;
    const title = backVerifyShown && back ? backWords(back, true).title : joinTitle;
    const say = () => AccessibilityInfo.announceForAccessibility(title);
    // The page often comes while WhatsApp covers the app: the title is said when she is back, not over WhatsApp.
    if (AppState.currentState === 'active') return say();
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      sub.remove();
      say();
    });
    return () => sub.remove();
    // The page that comes is the only trigger; the rest is read for its words.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verifyPage]);
  joinBack.current =
    started || otherView
      ? null
      : joined && joinView !== 'quiet'
        ? () => backMovesOn(backStepOf({ step: joinStep, comeBack: useGymFirst.getState().comeBack, joiningAgain: useGymFirst.getState().joiningAgain }), held ? () => joinLater(joined.gymName) : verifyLater)
        : joinView === 'quiet' && quietCode
          ? () => backMovesOn('form', () => joinLater(quietGym.current, quietNames.current))
          : back && !quietCode && !joined && pastSignIn
            ? () => backMovesOn(backFind?.route?.kind === 'taken' ? 'taken' : backFind?.route ? 'form' : joinStep, () => joinLater(''))
            : null;
  // R-910: say that signing in saves body weight (privacy notice), only under a button that signs in to an account.
  const accountLine = accountLineShown(shown, accountOffered({ configured, inGym, gymCodeWaiting: gymCodeWaiting != null }));

  if (settling) {
    return (
      <Screen scroll={false}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} testID="restore-settling">
          <ActivityIndicator size="large" color={color.accent} accessibilityLabel="Loading" />
        </View>
      </Screen>
    );
  }

  // R-587: the join drew this screen afresh in the gym's colours; the phone screen's own line went with it.
  if (entering != null && !(view === 'phone' && phoneOn)) {
    return (
      <Screen scroll={false}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md }}>
          <ActivityIndicator color={color.accent} />
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink, textAlign: 'center' }}>{SIGN_IN.opening(entering)}</Text>
        </View>
      </Screen>
    );
  }

  if (restoring) {
    return (
      <Screen>
        <View style={{ marginBottom: space.lg }}>
          <BackRow onPress={() => !restoreBusy.current && setRestoring(false)} />
        </View>
        <WholeWordsText accessibilityRole="header" style={{ fontFamily: type.display, fontSize: type.size.h1, color: color.ink, letterSpacing: -0.5 }}>
          {START_WORDS.restoreFile}
        </WholeWordsText>
        <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkSecondary, marginTop: 4, marginBottom: space.xl, lineHeight: 19 }}>
          Back after a while, or on a new phone? Pick the backup file you saved. Your workouts, routines, measurements, photos, profile and settings come back, and MettleUp opens on them.
        </Text>
        <RestoreBackupPanel
          welcome
          onBusy={onRestoreBusy}
          onRestored={() => {
            forgetSwitch();
            return useOnboarding.getState().boot();
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll={false}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: space.xxl + bottomInset }}
        >
          {!started && saveFailed ? (
            <Animated.View key="notSaved" entering={FadeIn.duration(motion.base)} style={{ flexGrow: 1 }}>
              {/* ---------------------------------------------------------------- R-1291 the setup could not be saved */}
              <SetupNotSaved onRetry={() => void saveSetupAgain()} busy={saving} />
            </Animated.View>
          ) : !started && view === 'phone' && phoneOn ? (
            <Animated.View key="phone" entering={FadeIn.duration(motion.base)} style={{ gap: space.xl }}>
              {/* ---------------------------------------------------------------- F203 "Continue with your phone number" */}
              <BackRow
                testID="welcome-phone-back"
                onPress={() => {
                  setBackupOnly(false);
                  goView('main');
                }}
              />
              <SubHeading title={SIGN_IN.title} body={SIGN_IN.intro} />
              {/* R-1081 (1b lab run 50477761863): ONE 18+ box on the phone view. The phone form draws it; the Google part
                  under it reads the same tick (OneTermsBox), so either button goes on once it is ticked. */}
              <OneTermsBox>
                {(terms) => (
                  <>
                    <WelcomePhone
                      agreement={terms}
                      // The box sits near the top of this view. Not animated: a tap on a moving box is lost.
                      onNeedTick={() => scrollRef.current?.scrollTo({ y: 0, animated: false })}
                      backupOnly={backupOnly}
                      initialName={draft.name}
                      onPicked={(m, first) => {
                        // Exactly as a code typed on "Join my gym": kept, then the gym's join screen after setup.
                        const checked = welcomeGymChecked(m.joinCode, { gymName: m.gymName });
                        gym.keep(m.joinCode, checked.keep ? checked.line : null, m.gymName);
                        if (!draft.name.trim() && first) patch({ name: first });
                        // R-782 item 4: the name was typed on this screen, so step 1 (name and phone) is not asked again.
                        beginSteps(Boolean(draft.name.trim() || first));
                      }}
                      onSetUp={(typedName) => {
                        if (!draft.name.trim() && typedName) patch({ name: typedName });
                        beginSteps(Boolean(draft.name.trim() || typedName));
                      }}
                      onSkip={() => {
                        setBackupOnly(false);
                        goView('main');
                      }}
                      onCameBack={setPhoneCameBack}
                      onBackupFile={backupFileLinkShown(driveRestoreHere()) ? () => {
                        setBringBack('phone');
                        goView('bring');
                      } : undefined}
                    />
                    {/* R-587 review (G2): a member on a new phone gets their workouts back from Google, as before; the phone
                        number stays the main button. L9 (onboarding-signup-fixes D11): shown directly, no
                        returning-member link in front of it. */}
                    {googleShown && !phoneCameBack ? (
                      <WelcomeGoogle
                        small
                        agreement={terms}
                        backupOnly={backupOnly}
                        onName={(n) => (draft.name.trim() ? undefined : patch({ name: n }))}
                        gymCodeWaiting={gymCodeWaiting != null}
                        keptWorkouts={kept}
                        onBusy={onGoogleBusy}
                        onBeforeRestore={forgetSwitch}
                        onContinue={backupOnly ? stepsAfterJoin : startSteps}
                      />
                    ) : null}
                  </>
                )}
              </OneTermsBox>
            </Animated.View>
          ) : !started && view === 'gym' ? (
            <Animated.View key="gym" entering={FadeIn.duration(motion.base)} style={{ gap: space.xl }}>
              {/* ---------------------------------------------------------------- R-277 "Join my gym" */}
              <BackRow onPress={leaveGymView} testID="welcome-gym-back" />
              <SubHeading title={START_WORDS.gymTitle} body={START_WORDS.gymBody} />
              {/* R-917: the kept code opens the gym's join screen now (gym first), not after the setup questions. */}
              <WelcomeGymCode gym={gym} onJoin={() => goView('main')} />
              {signedInHere ? <OutlinePill label={START_WORDS.noGym} onPress={goWithoutGym} testID="welcome-gym-none" /> : null}
            </Animated.View>
          ) : !started && view === 'bring' ? (
            <Animated.View key="bring" entering={FadeIn.duration(motion.base)} style={{ gap: space.xl }}>
              {/* ---------------------------------------------------------------- R-277 "Bring workouts" */}
              <BackRow onPress={() => goView(bringBack)} testID="welcome-bring-back" />
              <SubHeading title={START_WORDS.bringTitle} body={START_WORDS.bringBody} />
              <View style={{ gap: space.md }}>
                {/* Audit Phase 4: the pick opens the import right after "Start training"; it goes straight on to
                    step 1. Tapping the picked one again takes the pick back (R-131). */}
                <BringRow
                  tile="H"
                  tileFg={chart.series[1]}
                  tileBg={tint(chart.series[1], 0.16)}
                  label={START_WORDS.fromHevy}
                  hint={START_WORDS.fromHevyHint}
                  picked={switchApp === 'hevy'}
                  onPress={() => pickSwitch('hevy')}
                />
                <BringRow
                  tile="S"
                  tileFg={chart.series[4]}
                  tileBg={tint(chart.series[4], 0.16)}
                  label={START_WORDS.fromStrong}
                  hint={START_WORDS.fromStrongHint}
                  picked={switchApp === 'strong'}
                  onPress={() => pickSwitch('strong')}
                />
                {/* R-123: the backup file ("Restore from a backup"). */}
                <BringRow
                  tile="backup"
                  tileFg={color.accent}
                  tileBg={color.accentSoft}
                  label={START_WORDS.fromBackup}
                  hint={START_WORDS.fromBackupHint}
                  onPress={() => setRestoring(true)}
                />
              </View>
              {driveNoteShown ? (
                <Text style={{ fontFamily: type.body, fontSize: 14, color: color.inkMuted, lineHeight: 21 }}>{START_WORDS.driveNote}</Text>
              ) : null}
              {driveNoteIphone ? (
                <Text style={{ fontFamily: type.body, fontSize: 14, color: color.inkMuted, lineHeight: 21 }}>{START_WORDS.driveNoteIphone}</Text>
              ) : null}
            </Animated.View>
          ) : joinVerifyShown && joined ? (
            <Animated.View key="verify" entering={FadeIn.duration(motion.base)} style={{ gap: space.xl, paddingTop: space.lg }}>
              {/* ---------------------------------------------------------------- R-917 verify after the join; R-1023
                  a held join's waiting / checking / not-on-list cards under "Join <gym>" (G2 B10/B11) */}
              <VerifyMembership gymName={joined.gymName} onLater={held ? () => joinLater(joined.gymName) : verifyLater} title={held ? JOIN_QUIET_WORDS.title(joined.gymName) : undefined} />
            </Animated.View>
          ) : !started && shownJoinView === 'quiet' && quietCode ? (
            <Animated.View key="quiet" entering={FadeIn.duration(motion.base)} style={{ flexGrow: 1, paddingTop: space.lg }}>
              {/* ---------------------------------------------------------------- R-1023 the Quiet list (R-1059: both phones) */}
              <JoinQuiet
                key={quietCode}
                code={quietCode}
                start={startName}
                fromGoogle={googleName?.first != null}
                here={here}
                onLater={joinLater}
                onGymName={(n) => {
                  quietGym.current = n;
                }}
                onNames={(n) => {
                  quietNames.current = n;
                }}
                back={back}
                onOtherWays={() => {
                  // "Not your gym? Other ways to start": the held join, its check and the code go.
                  // J3: "Join your gym" opens (scan, type a code, go on without a gym). The view that this link opened
                  // before is in test builds only, so a member got the setup questions with no way to choose.
                  // Back brings her gym and her typed name back (leaveGymView).
                  leftGym.current = { code: quietCode, name: quietGym.current };
                  const n = quietNames.current;
                  if (!draft.name.trim() && n?.first.trim()) patch({ name: `${n.first.trim()} ${n.last.trim()}`.trim() });
                  dropHeldJoin();
                  gym.clear();
                  goView('gym');
                }}
              />
            </Animated.View>
          ) : !started && back && !quietCode && !joined && pastSignIn ? (
            <Animated.View key="backFind" entering={FadeIn.duration(motion.base)} style={{ flexGrow: 1, paddingTop: space.lg }}>
              {/* ---------------------------------------------------------------- R-1061 welcome back, no gym code (H) */}
              {backFind?.route?.kind === 'taken' ? (
                <NumberTaken
                  shown={`+91 ${shownNumber(useGymFirst.getState().triedNumber)}`}
                  // Back mode: she is signed in to her restored account, so moving accounts is a Settings step (moveLine).
                  buttons={numberTakenButtons(Math.max(1, back.workouts))}
                  onAnother={backTryAnother}
                  onLater={() => joinLater('')}
                />
              ) : backFind?.route?.kind === 'verified' ? (
                <JoinQuiet
                  key={`found-${backFind.route.gym.joinCode}`}
                  code={backFind.route.gym.joinCode}
                  start={{ first: backFind.first, last: backFind.last }}
                  fromGoogle={googleName?.first != null}
                  here={here}
                  onOtherWays={() => joinLater('')}
                  otherWaysLabel={JOIN_VERIFIED_WORDS.skipForNow}
                  verified={{ shown: `+91 ${shownNumber(useGymFirst.getState().triedNumber)}`, onJoin: joinBackFound }}
                />
              ) : backVerifyShown ? (
                <VerifyMembership gymName={back.gymName || BACK_FIND_WORDS.yourGym} title={backWords(back, true).title} onLater={() => joinLater('')} />
              ) : (
                <JoinQuiet
                  key="back-no-code"
                  code={null}
                  start={startName}
                  fromGoogle={googleName?.first != null}
                  here={here}
                  onLater={joinLater}
                  back={back}
                  onOtherWays={() => joinLater('')}
                  otherWaysLabel={JOIN_VERIFIED_WORDS.skipForNow}
                />
              )}
            </Animated.View>
          ) : !started && firstView === 'wait' && accountStuck ? (
            <Animated.View key="accountStuck" entering={FadeIn.duration(motion.base)} style={{ flexGrow: 1 }}>
              <AccountStuck onRetry={retryAccount} onSignIn={() => setAccountGaveUp(true)} />
            </Animated.View>
          ) : !started && firstView === 'wait' ? (
            // R-1054: a moment while the account store reads this phone (signed in or not decides the first view).
            <View key="wait" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md }} testID="welcome-account-wait">
              <ActivityIndicator color={color.accent} />
            </View>
          ) : !started && firstView !== 'today' && firstView !== 'steps' ? (
            <Animated.View key="signFirst" entering={FadeIn.duration(motion.base)} style={{ flexGrow: 1 }}>
              {/* ---------------------------------------------------------------- R-1011 sign in first (Android) */}
              <SignFirst
                code={gymCodeWaiting ?? null}
                finding={finding}
                offline={firstView === 'offline'}
                onOffline={setOffline}
                onRunning={setSignInRuns}
                owedWay={owedWay}
                onDone={(d) => {
                  // Read at this moment: a slow sign-in can answer after she started setup and typed her own name.
                  const known = d.name.full;
                  if (known) {
                    resumeTouched.current = true;
                    setDraft((now) => (now.name.trim() ? now : { ...now, name: known }));
                  }
                  if (d.name.first) setGoogleName({ first: d.name.first, last: d.name.last });
                  setSignFirstPassed(true);
                  setSignInRuns(false);
                  setOwedWay(null);
                  const wb = welcomeBackOf(d);
                  setBack(wb);
                  // R-1299: the answer came while she did the setup steps, and she has a saved profile with a gym: "Welcome
                  // back" takes their place (they hid it), so she never fills in what the account knows already.
                  if (wb) {
                    setStarted(false);
                    scrollRef.current?.scrollTo({ y: 0, animated: false });
                  }
                  // R-1061 (scenario H): back with no gym code draws the back-mode join screen too; its WhatsApp proof
                  // finds her gym by her number (gymFirstApi.startBackFind). No longer straight to the Gym tab door.
                  // F370: the setup steps (d.kind 'setup') start by themselves (stepsNow): never over a gym code that came
                  // while she signed in, and never a second time after a late answer.
                  // D15/D25, join-one-journey A3: iPhone with no gym code: the setup steps, then the app opens Find my
                  // gym in its "Find your gym" form (onboarding/joinAtStart, from the account itself).
                  // D-S15 / final-merge item 2: back mode (d.kind 'back') shows JoinQuiet in back mode (setBack above);
                  // a join, "Verify later" or Back finishes it through finishWelcomeBack().
                }}
                onPhone={() => goView('phone')}
                onOtherWays={() => {
                  setOthersOpen(true);
                  // D-S23: "Other ways to start" exists only in test builds (D20, S7): a phone set up that way is a
                  // test phone that chose no account, so the once-only upgrade ask never shows on its next start.
                  void import('@/db')
                    .then(async (db) => db.setMeta((await import('../upgradeAsk')).UPGRADE_SEEN_KEY, 'test-other-ways'))
                    .catch((e: unknown) => console.warn('[welcome] could not mark the upgrade ask', e));
                }}
                onOfflineStart={startSteps}
              />
            </Animated.View>
          ) : !started && finding ? (
            <View key="finding" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md }} testID="welcome-finding">
              <ActivityIndicator color={color.accent} />
              <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }}>{GYM_FIRST_WORDS.finding}</Text>
            </View>
          ) : !started && firstView === 'steps' ? (
            // D20 (step 8): signed in, the setup steps open in a moment (never the old start view).
            <View key="steps-wait" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md }} testID="welcome-steps-wait">
              <ActivityIndicator color={color.accent} />
            </View>
          ) : !started ? (
            <Animated.View key="start" entering={FadeIn.duration(motion.base)} style={{ flexGrow: 1 }} testID="welcome-main">
              {/* ---------------------------------------------------------------- R-277 main screen */}
              <View style={{ minHeight: 48, justifyContent: 'center' }}>
                <MettleUpLogo height={26} />
              </View>

              {/* R-587 (coordinator, 16 Nov 2026): the title sits under the logo, no empty band above it; the room left
                  goes between the words and the buttons, which stay at the bottom within the thumb's reach. */}
              <View style={{ flexGrow: 1, justifyContent: 'flex-start', gap: 18, paddingTop: space.xxl, paddingBottom: space.xl }}>
                <View style={{ gap: space.sm }}>
                  <WholeWordsText accessibilityRole="header" style={{ fontFamily: type.display, fontSize: 32, lineHeight: 38, color: color.ink, letterSpacing: -0.3 }}>
                    {START_WORDS.title}
                  </WholeWordsText>
                  <Text style={{ fontFamily: type.body, fontSize: 16, color: color.inkMuted, lineHeight: 23 }}>{START_WORDS.sub}</Text>
                </View>
              </View>

              <View style={{ gap: space.md }}>
                {/* R-704: right after a full erase, "Everything erased." for a few seconds, just above the buttons
                    (over the empty gap; it takes no taps). */}
                <ErasedNote style={{ position: 'absolute', bottom: '100%', left: 0, right: 0, marginBottom: space.md }} />
                {kept > 0 ? (
                  <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 19 }}>{keptWorkoutsLine(kept)}</Text>
                ) : null}
                {/* A gym code (typed earlier, or a gym's link opened before setup) waits for after setup. */}
                {gymCodeWaiting ? (
                  <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 19 }}>
                    {gym.line ?? welcomeGymKept(gymCodeWaiting)}
                  </Text>
                ) : null}

                {/* F203 / R-587: with its switch on, the phone number is the one orange button, and every other way
                    in waits under "Other ways to start". Off: exactly as before (welcomeStart.startButtons). */}
                {/* R-917 (prototype welcomeMain): "Join my gym" first. L9 (D11): no returning-member link. */}
                {has('joinGymMain') ? (
                  <View pointerEvents={googleRestoring ? 'none' : 'auto'} style={{ opacity: googleRestoring ? 0.5 : 1 }}>
                    <OrangePill label={START_WORDS.joinGym} onPress={() => goView('gym')} testID="welcome-join-gym" />
                  </View>
                ) : null}
                {has('otherWays') ? <TextLink label={SIGN_IN.otherWays} onPress={() => setOthersOpen(true)} /> : null}
                {/* Google: finds the member's Drive backup and offers it (gym members: the server copy). A build
                    that cannot sign in has no Google button: "Use without an account" is the orange one. */}
                {has('google') ? (
                  // R-587: with the phone button above it, Google's own 18+ box keeps clear of that button, so it
                  // does not read as the phone button's box.
                  <View style={phoneOn ? { marginTop: space.lg } : null}>
                    <WelcomeGoogle
                      small={phoneOn}
                      onName={(n) => (draft.name.trim() ? undefined : patch({ name: n }))}
                      gymCodeWaiting={gymCodeWaiting != null}
                      keptWorkouts={kept}
                      onBusy={onGoogleBusy}
                      onBeforeRestore={forgetSwitch}
                      onContinue={startSteps}
                    />
                  </View>
                ) : has('useWithout') ? (
                  <OrangePill label={START_WORDS.useWithout} onPress={startSteps} />
                ) : null}
                {accountLine ? (
                  <Text testID="welcome-account-line" style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 19 }}>
                    {START_WORDS.accountLine}
                  </Text>
                ) : null}

                {/* While a Google restore runs, nothing else here can start (a demo or a second restore would mix data). */}
                <View pointerEvents={googleRestoring ? 'none' : 'auto'} style={{ gap: space.sm, opacity: googleRestoring ? 0.5 : 1 }}>
                  {has('joinGym') ? (
                    <View style={{ flexDirection: pillsSideBySide ? 'row' : 'column', gap: space.md }}>
                      <View style={pillsSideBySide ? { flex: 1 } : null}>
                        <OutlinePill label={START_WORDS.joinGym} icon="dumbbell" onPress={() => goView('gym')} />
                      </View>
                      <View style={pillsSideBySide ? { flex: 1 } : null}>
                        <OutlinePill label={START_WORDS.bringWorkouts} icon="import" onPress={() => { setBringBack('main'); goView('bring'); }} testID="welcome-bring-workouts-pair" />
                      </View>
                    </View>
                  ) : null}
                  {has('bringWorkouts') && !has('joinGym') ? (
                    <OutlinePill label={START_WORDS.bringWorkouts} icon="import" onPress={() => { setBringBack('main'); goView('bring'); }} testID="welcome-bring-workouts" />
                  ) : null}
                  {has('useWithoutLink') ? <TextLink label={START_WORDS.useWithout} onPress={startSteps} /> : null}
                  {/* For showing MettleUp off (it asks first). The phone tests' way into a filled app. */}
                  {has('demo') ? <TextLink label="Load demo data instead" testID="welcome-load-demo" faint onPress={() => void onLoadDemo()} /> : null}
                  <InlineError message={saveProblem} />
                </View>
              </View>
            </Animated.View>
          ) : (
          <>
          {/* ---------------------------------------------------------------- header */}
          <View style={{ marginBottom: space.xl }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 }}>
              {previousStep(step, skipName) == null && signedInHere ? (
                // D-S3: no Back on the first step once signed in; the step label keeps the row's height.
                null
              ) : (
                <IconButton
                  icon="chevron-left"
                  size={48}
                  accessibilityLabel="Back"
                  onPress={() => {
                    const prev = previousStep(step, skipName);
                    if (prev == null) backToStart();
                    else goTo(prev);
                  }}
                  testID="welcome-screen-back"
                />
              )}
              <View style={{ flex: 1 }} />
              <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: color.inkMuted }}>{stepLabel(step, skipName)}</Text>
            </View>
            {/* Three bars: done and current lit (the step label above says the same in words). */}
            <View
              style={{ flexDirection: 'row', gap: space.xs, marginTop: space.md }}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {Array.from({ length: stepCount(skipName) }, (_, i) => (
                <View
                  key={i}
                  style={{
                    flex: 1,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: i <= step - firstStep(skipName) ? color.accent : color.border,
                  }}
                />
              ))}
            </View>
            <WholeWordsText
              accessibilityRole="header"
              style={{ fontFamily: type.display, fontSize: type.size.h1, color: color.ink, letterSpacing: -0.5, marginTop: space.lg }}
            >
              {text.title}
            </WholeWordsText>
            <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkSecondary, marginTop: 4, lineHeight: 19 }}>
              {text.sub}
            </Text>
          </View>

          {/* ---------------------------------------------------------------- the step */}
          <Animated.View
            key={step}
            entering={FadeIn.duration(motion.base)}
            onLayout={(e) => {
              bodyY.current = e.nativeEvent.layout.y;
            }}
          >
            {stepsNote && step === firstStep(skipName) ? (
              <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 20, color: color.ink, marginBottom: space.lg }}>
                {stepsNote}
              </Text>
            ) : null}
            {step === 0 ? (
              <>
                <View onLayout={at('name')} style={{ marginBottom: space.lg }}>
                  <Text style={overline()}>Your name</Text>
                  <TextInput
                    ref={nameRef}
                    value={draft.name}
                    onChangeText={(t) => patch({ name: t })}
                    placeholder="e.g. Rahul Sharma"
                    placeholderTextColor={color.inkMuted}
                    accessibilityLabel="Your name"
                    autoCapitalize="words"
                    autoCorrect={false}
                    autoComplete="name"
                    textContentType="name"
                    returnKeyType="next"
                    blurOnSubmit={false}
                    onSubmitEditing={() => phoneRef.current?.focus()}
                    maxLength={80}
                    style={[inputStyle(), errFor('name') ? { borderColor: color.criticalText } : null]}
                  />
                  <FieldError message={errFor('name')} />
                </View>

                <View onLayout={at('phone')} style={{ marginBottom: space.lg }}>
                  <Text style={overline()}>Mobile number · optional</Text>
                  <WithPadDone screen="welcome-form">
                    {(barId) => (
                      <TextInput
                        ref={phoneRef}
                        value={draft.phone}
                        // R-580: an Indian number keeps only its 10 digits ("+91 98765 43210" -> 9876543210); a number
                        // with another country's "+" code stays as typed (any country, SH-26), at most 24 characters.
                        onChangeText={(t) => patch({ phone: anyCountryMobileInput(draft.phone, t) })}
                        placeholder="e.g. +91 98765 43210"
                        placeholderTextColor={color.inkMuted}
                        accessibilityLabel="Mobile number, optional"
                        {...phoneBoxProps()}
                        inputAccessoryViewID={barId}
                        returnKeyType="done"
                        onSubmitEditing={onNext}
                        style={[inputStyle(), errFor('phone') ? { borderColor: color.criticalText } : null]}
                      />
                    )}
                  </WithPadDone>
                  <FieldError message={errFor('phone')} />
                  {/* R-691 S26 (G2 promises 2, R-631 D5 A; G5 review fix): only true facts, the same words as Your
                      profile. The labels stay as before R-691 (G5 13c). It no longer says the member can take the
                      number back (a gym that has it keeps it), nor the Find my gym sentence (that page is shut while
                      MettleUp Plus is off). NEEDS THE
                      OWNER'S YES before release (privacy wording). */}
                  <Hint>{`Any country. It is kept on this phone, and ${phoneBackupWords(Platform.OS === 'ios' ? 'ios' : 'android')}.`}</Hint>
                </View>

                {kept > 0 ? (
                  <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, marginBottom: space.lg, lineHeight: 19 }}>
                    Your {kept} workout{kept === 1 ? ' is' : 's are'} still here. Add your details to carry on.
                  </Text>
                ) : null}

                <PrimaryButton testID="onboard-next" label="Next" onPress={onNext} />

                {/* R-131: a Hevy / Strong pick made on the start view; Back takes it back there. */}
                {switchApp ? (
                  <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, marginTop: space.md, lineHeight: 19 }}>
                    Your {switchApp === 'hevy' ? 'Hevy' : 'Strong'} workouts and routines come in right after you tap Start training.
                  </Text>
                ) : null}
              </>
            ) : null}

            {step === 1 ? (
              <>
                <View onLayout={at('units')} style={{ marginBottom: space.xl }}>
                  <RadioList
                    options={UNIT_OPTIONS}
                    selectedId={units}
                    invalid={errFor('units') != null}
                    onSelect={(u) => {
                      setPickedUnits(u);
                      setUnits(u);
                      setProblem(null);
                    }}
                  />
                  <FieldError message={errFor('units')} />
                </View>
                <PrimaryButton testID="onboard-next" label="Next" onPress={onNext} />
              </>
            ) : null}

            {step === 2 ? (
              <>
                <View onLayout={at('goal')} style={{ marginBottom: space.xl }}>
                  <Text style={overline()} accessibilityRole="header">
                    Your goal
                  </Text>
                  <RadioList
                    options={GOAL_OPTIONS}
                    selectedId={draft.goal}
                    invalid={errFor('goal') != null}
                    onSelect={(goal) => patch({ goal })}
                  />
                  <FieldError message={errFor('goal')} />
                </View>
                <View onLayout={at('experience')} style={{ marginBottom: space.xl }}>
                  <Text style={overline()} accessibilityRole="header">
                    Experience
                  </Text>
                  <RadioList
                    options={EXPERIENCE_OPTIONS}
                    selectedId={draft.experience}
                    invalid={errFor('experience') != null}
                    onSelect={(experience) => patch({ experience })}
                  />
                  <FieldError message={errFor('experience')} />
                </View>
                {switchApp ? (
                  <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, marginBottom: space.md, lineHeight: 19 }}>
                    Your {switchApp === 'hevy' ? 'Hevy' : 'Strong'} workouts and routines come in right after you start.
                  </Text>
                ) : null}
                <PrimaryButton
                  label={busy ? 'Setting up…' : 'Start training'}
                  icon="dumbbell"
                  loading={busy}
                  onPress={() => void onStart()}
                  testID="welcome-screen-start"
                />
                <View style={{ marginTop: space.md }}>
                  <InlineError message={saveProblem} />
                </View>
              </>
            ) : null}
          </Animated.View>
          </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      {/* R-917 (owner 18:50, prototype v3): "Skip backup?" on the gym paths' "Verify later" / "Continue to the app". */}
      <Sheet
        visible={skipAsk}
        title={GYM_FIRST_WORDS.skipTitle}
        onClose={() => setSkipAsk(false)}
        footer={
          <View style={{ gap: space.sm }}>
            <PrimaryButton
              label={GYM_FIRST_WORDS.skipSignIn}
              onPress={() => {
                setSkipAsk(false);
                setBackupOnly(true);
                goView('phone');
              }}
              testID="welcome-skip-sign-in"
            />
            <NamedGhost
              testID="welcome-skip-anyway"
              label={GYM_FIRST_WORDS.skipAnyway}
              onPress={() => {
                setSkipAsk(false);
                stepsAfterJoin();
              }}
            />
          </View>
        }
      >
        <Text style={{ fontFamily: type.body, fontSize: type.size.body, color: color.inkSecondary, lineHeight: 22 }} testID="welcome-skip-backup">
          {GYM_FIRST_WORDS.skipBody}
        </Text>
      </Sheet>
      <ConfirmSheet
        visible={askDemo}
        title="Load demo data?"
        body="Fills the app with a sample member and 13 weeks of made-up training, for showing MettleUp off. You can remove it any time."
        confirmLabel="Load demo"
        onConfirm={() => void confirmDemo()}
        onCancel={() => setAskDemo(false)}
      />
    </Screen>
  );
}

/**
 * R-1081 (1b lab run 50477761863): one 18+ tick for the phone view, made when the view opens (so a tick kept from
 * earlier hides the box, as before) and shared by the phone form and the Google part under it.
 */
function OneTermsBox({ children }: { children: (terms: TermsAgreement) => ReactNode }) {
  const terms = useTermsAgreement('phone');
  return <>{children(terms)}</>;
}
