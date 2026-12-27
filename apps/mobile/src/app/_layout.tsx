import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { Stack, router, usePathname, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandOpening } from '@/components/BrandOpening';
import { FeedbackButtonHost } from '@/components/feedback/FeedbackButton';
import { GymIconOfferHost } from '@/shop/GymIconOffer';
import { RestoreChoiceHost } from '@/components/RestoreChoiceHost';
import { VerifyPromptHost } from '@/shop/VerifyPromptHost';
import { LaterNoteHost } from '@/onboarding/components/LaterNoteHost';
import { KeyboardRoom, useKeyboardFrame } from '@/components/KeyboardRoom';
import { logScreenCrash, ScreenCrashFallback, ScreenErrorBoundary } from '@/components/ScreenErrorBoundary';
import { SaveProblemBanner } from '@/components/SaveProblemBanner';
import { ConfirmHost } from '@/components/ui';
import { NearCheckInHost } from '@/shop/NearCheckInHost';
import { startUnitSync } from '@/lib/useUnits';
import { FEATURES } from '@/lib/features';
import { screenStrip } from '@/lib/feedbackButton';
import { bottomHeldBelow } from '@/lib/screenBottom';
import { PageFront } from '@/components/ui/PageFront';
import { ScreenBottomHeld } from '@/components/ui/Screen';
import { useFeedbackButton } from '@/lib/feedbackButtonStore';
import { reportCaught } from '@/lib/reportCaught';
import { useCloud } from '@/store/cloudStore';
import { startCloudCopy } from '@/cloud/copySync';
import { WorkoutPresenceHost } from '@/tracker/components/WorkoutPresenceHost';
import { phoneAfterLookChange } from '@/tracker/phone/phoneSync';
import { photoBackupAtStart } from '@/tracker/services/photoBackup';
import { setDraftReadStandIn, useActiveWorkout } from '@/tracker/store/activeWorkoutStore';
import { BootErrorScreen } from '@/onboarding/components/BootErrorScreen';
import { WelcomeScreen } from '@/onboarding/components/WelcomeScreen';
import { RestoreSignIn } from '@/onboarding/components/RestoreSignIn';
import { gateDue, gatedStatus, type RestoreGateState } from '@/onboarding/restoreGate';
import { askRestoreGate, restoreGateWelcomeSeen, useRestoreGate } from '@/onboarding/restoreGateRun';
import { UpgradeSignIn } from '@/onboarding/components/UpgradeSignIn';
import { askUpgrade, upgradeDue, upgradeWelcomeSeen, useUpgradeAsk, type UpgradeView } from '@/onboarding/upgradeAskRun';
import { isAccountBuild } from '@/cloud/config';
import { hasQaGoogleStandIn } from '@/cloud/qaGoogle';
import { applyQaSignInLink } from '@/onboarding/phoneSignInApi';
import { keepQaGoogle, qaGoogleFromUrl } from '@/cloud/qaGoogle';
import { applyQaVideosLink } from '@/lib/helpVideosStore';
import { hasDraftStandIn, qaDraftRead } from '@/tracker/services/qaDraft';
import { setSlowReads } from '@/db';
import { START_SLOW_MS } from '@/lib/firstView';
import { slowReads, steadyBuild } from '@/lib/qaSteady';
import { noteFirstShown, splashWatch, useFirstShown, type SplashNow, type SplashWatch } from '@/lib/splashGate';
import { applyQaWatchLink } from '@/tracker/services/qaWatch';
import { useOnboarding, type BootStatus } from '@/onboarding/store/onboardingStore';
import { refreshGymIfDue, refreshGymNow } from '@/shop/gymActions';
import { requestGymSection } from '@/shop/gymSectionRequest';
import { checkInCodeFromUrl } from '@/shop/checkIn';
import { startGymShortcutSync } from '@/shop/gymShortcut';
import { startNoticeTaskSync } from '@/shop/noticeTaskSync';
import { startPlanSync } from '@/plan/planSync';
import { startGymAddedYou } from '@/shop/gymAddedYouApi';
import { BACK_PICK_PATH, backPickWaiting } from '@/onboarding/backPick';
import { afterSetupPath, keepsLinkPage, takeWelcomeDone } from '@/onboarding/connectGym';
import { joinPathAtStart } from '@/onboarding/joinAtStart';
import { takeImportChosen } from '@/tracker/services/switcher';
import { applyProvenPhone, deviceProvenDeps } from '@/onboarding/provenPhone';
import { applyGymName, deviceGymNameDeps } from '@/onboarding/gymNameFill';
import { hasQaPlanStandIn } from '@/plan/memberPlan';
import { useGymShop } from '@/shop/gymStore';
import { afterTermsPage, resetTermsFirst, termsPageUp, whenTermsPageCloses } from '@/shop/termsFirst';
import { claimStartupSheets, resetStartupSheets } from '@/shop/termsTickRun';
import { useAccount } from '@/store/accountStore';
import {
  isJoinPage,
  keepGymCodeFromPlay,
  qaReferrerFromUrl,
  qaReferrerHold,
  QA_REFERRER_KEY,
  REFERRER_AGAIN_MS,
  REFERRER_DONE_KEY,
  REFERRER_READ_KEY,
  REFERRER_SPIN_MS,
  referrerPlace,
  type ReferrerAnswer,
} from '@/shop/installReferrer';
import { getStoredAccount } from '@/cloud/accountMeta';
import { appCheckWaiting, applyQaFindLink, noteFinding, takeLandOnGym, takeLandVerified, useGymFirst } from '@/onboarding/gymFirstApi';
import { readPendingGym, savePendingGym } from '@/onboarding/pendingGym';
import { apiPreview } from '@/shop/gymApi';
import { showVerifiedNote } from '@/shop/verifiedNote';
import {
  inviteCodeFromUrl,
  peekPendingInvite,
  pendingInviteFrom,
  pendingSaved,
  restorePendingLinks,
  setPendingCheckIn,
  setPendingInvite,
  takePageTook,
  peekPendingCheckIn,
  takePendingCheckIn,
  takePendingInvite,
  whenLinksKept,
} from '@/shop/pendingInvite';
import { phoneNative } from '@/tracker/phone/native';

/** The link the app was started with is read once per run: an erase later must not bring it back. */
let launchLinkRead = false;
/** R-917 / R-912: Play's install referrer is asked once per run, at EVERY start (welcome or set up), not only the welcome. */
let referrerAsked = false;
/**
 * R-1103 lab round 2b (the whole "stuck on the join link" family): the welcome showed in this run. Set on every
 * switch to the welcome, taken once when the app opens. Unlike takeWelcomeDone (which phone sign-in, welcome back and
 * a restore take for themselves), every way out of the welcome leaves it set, so the app always moves to the Workout
 * tab and never stays on a join link screen the router opened at the start.
 */
let welcomeSeen = false;
/** R-1103 lab round 2b: a join or check-in link reached the app (the router opened its screen); taken with welcomeSeen. */
let linkOpened = false;

/** The page on screen (PathNote), so a code from Play never opens over a join. */
let pathNow = '/';

/** An open workout, or one not read back yet (unknown counts as open). */
const workoutOpen = (): boolean => {
  const w = useActiveWorkout.getState();
  return w.active || !w.hydrated;
};
/** A code from Play found a workout open: it opens when the workout ends. */
let playInviteWaits = false;

/**
 * join-one-journey A2: the ONE place that opens "Join {gym}" for a waiting code: the 600 ms start step, a late answer
 * of Play and the end of a workout. It takes the code, so whoever comes second finds none and the screen never opens
 * twice. A code from Play never opens over a workout; a tapped link opens as always. Returns the opened code.
 * R-1140 (F348): never over "We've updated our terms": the code stays, also on the phone, until that page has closed.
 */
function openWaitingInvite(): string | null {
  if (termsPageUp()) return null;
  if (pendingInviteFrom() === 'play' && workoutOpen()) {
    playInviteWaits = true;
    return null;
  }
  playInviteWaits = false;
  const code = takePendingInvite();
  if (code) router.push(`/j/${code}`);
  return code;
}

/** When Play last gave no real answer (null = it answered, or it was not asked yet). */
let playAskedLate: number | null = null;
let playAsking = false;

/** "To the Gym tab" (design A2): only the card "Join {gym}" on the Gym tab; no screen opens. False = not saved. */
async function playCodeToGymTab(code: string): Promise<boolean> {
  const linked = useGymShop.getState().link?.joinCode ?? null;
  if (linked && linked.toUpperCase() === code.toUpperCase()) return true;
  // The card needs an account: without one nothing opens, and Play is asked again at the next start.
  if (!(await getStoredAccount())) return false;
  if (await readPendingGym(linked != null)) return true;
  const r = await apiPreview(code);
  if (!r.ok) return false;
  // No gym has this code (any more): nothing to remember, and nothing to ask again.
  if (r.data) await savePendingGym({ joinCode: code, gymName: r.data.gymName });
  return true;
}

/** A late code from Play, a second after its place was chosen: over a join that opened meanwhile it is only the card. */
function openPlayInvite(): void {
  const g = useGymFirst.getState();
  if (pendingInviteFrom() === 'play' && (g.held != null || g.joined != null || isJoinPage(pathNow))) {
    const code = takePendingInvite();
    if (code) void playCodeToGymTab(code).catch((e: unknown) => console.warn('[ForgeErr] play referrer: the Gym tab card', e));
    return;
  }
  openWaitingInvite();
}

// R-1140 (F348): the terms page has closed: the gym page or the check-in page that waited opens. On the welcome no code
// is taken: it opens at the next start step.
whenTermsPageCloses(() => {
  if (useOnboarding.getState().status !== 'ready') return;
  openPlayInvite();
  const checkIn = takePendingCheckIn();
  if (checkIn) router.push(`/c/${checkIn}`);
});

/** Puts a gym code from Play where it belongs (referrerPlace). True only when the phone keeps it. */
async function keepPlayCode(code: string, tap: 'fresh' | 'unknown', oldMark: boolean): Promise<boolean> {
  const setUp = useOnboarding.getState().status === 'ready';
  const g = useGymFirst.getState();
  const place = referrerPlace({
    codeWaiting: peekPendingInvite() != null,
    joinBusy: g.held != null || g.joined != null || (setUp && isJoinPage(pathNow)),
    setUp,
    oldMark,
    tap,
    code,
    linkedGymCode: useGymShop.getState().link?.joinCode ?? null,
  });
  switch (place) {
    case 'linkWins':
    case 'nothing':
      return true;
    case 'gymTab':
      return playCodeToGymTab(code);
    case 'welcome':
      setPendingInvite(code, 'play');
      noteFinding(false, code);
      return pendingSaved();
    case 'open':
      // A gym waits on the Gym tab already ("Verify later"): that is her answer, so nothing opens by itself.
      if (await readPendingGym(false)) return true;
    // falls through
    case 'switch':
      // Another gym's code opens the join screen in its switch state ("Switch to" / "Stay at"), never a silent move.
      setPendingInvite(code, 'play');
      // After the first screen has drawn (Play can answer before the navigator is up).
      setTimeout(openPlayInvite, 1000);
      return pendingSaved();
  }
}

/**
 * QA builds only (the cloud emulator has no Play): the stand-in of a mettleup://qa-referrer launch link, or the one kept
 * by hold=1 (then the app can be closed and opened from its icon, with no link). 'held' = saved now, ask nothing.
 */
async function qaPlayStandIn(): Promise<(() => Promise<ReferrerAnswer | null>) | 'held' | null> {
  if (!hasQaPlanStandIn(Constants.expoConfig?.extra)) return null;
  const launch = await Linking.getInitialURL().catch((e: unknown) => {
    console.warn('[ForgeErr] QA referrer: could not read the launch link', e);
    return null;
  });
  const hold = qaReferrerHold(launch, true);
  if (hold === 'keep') {
    await AsyncStorage.setItem(QA_REFERRER_KEY, JSON.stringify({ url: launch, asked: 0 }));
    return 'held';
  }
  if (hold === 'drop') await AsyncStorage.removeItem(QA_REFERRER_KEY);
  else if (qaReferrerFromUrl(launch, Date.now(), true)) {
    let asked = 0;
    return () => Promise.resolve(qaReferrerFromUrl(launch, Date.now(), true, asked++));
  }
  if (!(await AsyncStorage.getItem(QA_REFERRER_KEY))) return null;
  return async () => {
    const kept = JSON.parse((await AsyncStorage.getItem(QA_REFERRER_KEY)) ?? '{}') as { url?: string; asked?: number };
    const asked = kept.asked ?? 0;
    await AsyncStorage.setItem(QA_REFERRER_KEY, JSON.stringify({ url: kept.url, asked: asked + 1 }));
    return qaReferrerFromUrl(kept.url, Date.now(), true, asked);
  };
}

/**
 * R-917 / R-912 (F324): read Play's install referrer at this start. On the welcome, a gym code is kept like a link (the
 * join screen opens; "Finding your gym…" while the first ask runs, at most 3 s, only when Play was never read here).
 * join-one-journey A2 (F483): a failed, slow or empty answer is never marked as read; it is asked again after 1, 3 and
 * 8 s, at the next start, and when the app comes back to the front. referrerPlace says what happens with the code.
 * Never throws, never holds the welcome.
 */
async function readPlayReferrer(welcome: boolean): Promise<void> {
  if (Platform.OS !== 'android' || playAsking) return;
  const nat = phoneNative();
  if (!nat?.installReferrer && !nat?.installReferrerDetails && !nat?.installReferrerAnswer) return;
  playAsking = true;
  playAskedLate = null;
  let spin: ReturnType<typeof setTimeout> | null = null;
  try {
    // A link kept from before the app was closed goes before Play.
    await restorePendingLinks();
    if (!useGymShop.persist.hasHydrated()) await useGymShop.persist.rehydrate();
    const done = await AsyncStorage.getItem(REFERRER_DONE_KEY);
    if (welcome && !done && !(await AsyncStorage.getItem(REFERRER_READ_KEY))) {
      noteFinding(true);
      spin = setTimeout(() => noteFinding(false), REFERRER_SPIN_MS);
    }
    const qa = await qaPlayStandIn();
    if (qa === 'held') return;
    const got = await keepGymCodeFromPlay({
      platform: Platform.OS,
      read: nat.installReferrer ? () => nat.installReferrer?.() ?? Promise.resolve(null) : null,
      readDetails: nat.installReferrerDetails ? () => nat.installReferrerDetails?.() ?? Promise.resolve(null) : null,
      readAnswer: qa ?? (nat.installReferrerAnswer ? () => nat.installReferrerAnswer?.() ?? Promise.resolve(null) : null),
      getItem: (k) => AsyncStorage.getItem(k),
      setItem: (k, v) => AsyncStorage.setItem(k, v),
      waiting: peekPendingInvite,
      keep: keepPlayCode,
    });
    if (got === 'later') playAskedLate = Date.now();
  } catch (e) {
    console.warn('[ForgeErr] play referrer at start', e);
    playAskedLate = Date.now();
  } finally {
    if (spin) clearTimeout(spin);
    noteFinding(false);
    playAsking = false;
  }
}

/** Notes the page on screen without drawing the root layout again on every move. */
function PathNote(): null {
  const path = usePathname();
  useEffect(() => {
    pathNow = path;
    // R-1287: a join link or a check-in poster opens its page first: the logo does not wait for the Workout tab.
    if (path !== '/' && path !== '/workout') noteFirstShown();
  }, [path]);
  return null;
}
import { followLook, startAppearance, useAppearance } from '@/theme/appearance';
import { NO_SWIPE_BACK } from '@/lib/swipeBack';
import { workoutPageCovers } from '@/tracker/services/workoutStart';
import { tokenScheme } from '@/theme/brandTokens';
import { dismissOpening, setWorkoutCheck, showWaitingLook, startGymTheme, useGymTheme } from '@/theme/gymTheme';
import { color } from '@/theme/tokens';
import { useAppFonts } from '@/theme/fonts';
import { useIdlePause } from '@/tracker/services/idlePause';

SplashScreen.preventAutoHideAsync().catch(() => {}); // quiet: the logo screen may already be gone; the app starts either way
// R-1132: only a QA build can make the reads of the running workout fail (mettleup://qa-draft). Set before the first read.
if (hasDraftStandIn(Constants.expoConfig?.extra)) setDraftReadStandIn(qaDraftRead);
// R-1287: only a QA build can have slow reads (mettleup://qa-steady). Set before the database opens.
if (steadyBuild()) setSlowReads(slowReads);
// v0.27.0: kg / lb and km / miles — the pure formatters follow Profile → Units.
startUnitSync();
// Gym branding: the joined gym's look (already in the tokens since index.js) follows the gym
// shop's saved link from here on — join, Leave gym, erase (theme/gymTheme.ts). A look the member
// did not ask for waits while a workout is open: the theme sees one through this check.
// An open workout — or one not read back yet (unknown counts as open): never re-draw over it.
setWorkoutCheck(workoutOpen);
startGymTheme();
// Light or dark (9 Nov 2026): the member's choice, else the phone's setting, followed live
// (theme/appearance.ts). A change the member did not make waits while a workout is open.
startAppearance();
// A look that waited for the workout is shown once it ends.
useActiveWorkout.subscribe((s, prev) => {
  if (prev.active && !s.active) followLook(false);
  // join-one-journey A2: a gym code from Play that waited for the workout (or for its read-back) opens now.
  if (playInviteWaits && !workoutOpen()) {
    playInviteWaits = false;
    setTimeout(openPlayInvite, 1000);
  }
});
// A gym logo pinned on the home screen follows the gym (OWNER-INBOX #11).
startGymShortcutSync();
// The gym's new notices pop up on the phone: the background check follows the gym link and the
// "Messages from my gym" switch (shop/noticeTaskSync.ts; the job itself is defined in index.js's import).
startNoticeTaskSync();
// F56 MettleUp Plus (R-461): the free month, the gym and staff unlock, and the watch follow the plan
// (plan/planSync.ts). While the plan is switched off (MEMBER_PLAN_GATE_ON) nothing changes for anyone.
startPlanSync();

/**
 * Last resort: the root layout ITSELF threw while drawing (each screen has its own
 * ScreenErrorBoundary below, so a screen crash never reaches here). expo-router renders this
 * in place of the layout; "Try again" draws it afresh. Stores — and so the live workout
 * draft — are untouched.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    logScreenCrash(error);
    SplashScreen.hideAsync().catch(() => {}); // quiet: the logo screen may already be hidden; the crash itself is logged above
  }, [error]);
  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      <StatusBar style={tokenScheme() === 'light' ? 'dark' : 'light'} />
      <ScreenCrashFallback onRetry={() => void retry()} noNavigation />
    </View>
  );
}

/**
 * R-872 (family fix, 6 Dec 2026): while the round Help button is on, every Stack screen where it shows keeps a clear
 * strip at its bottom (lib/feedbackButton.ts screenStrip: the button, 8 dp above and below, and the phone's bottom
 * inset), so the page, its scroll view and any pinned main button end above it and the button rests inside it, never
 * on a switch, card or row. The tab screens get theirs from the tab bar (TrackerTabBar). No strip while the keyboard
 * is open. The wrapper is the same whether the strip shows or not, so a screen is never rebuilt when the keyboard
 * opens or the setting changes (code review: a changing wrapper dropped the text box's focus). The screen keeps the
 * real safe areas: sheets open from a screen read them for the phone's bottom bar (a screen that also adds the inset
 * itself shows a little more empty room above the strip, written down on the card).
 */
function ButtonStrip({ routeName, children }: { routeName: string; children: ReactElement }) {
  const insets = useSafeAreaInsets();
  const enabled = useFeedbackButton((s) => s.loaded && s.enabled);
  const keyboardOpen = useKeyboardFrame() != null;
  const strip = screenStrip({ routeName, enabled, keyboardOpen, insetBottom: insets.bottom });
  // R-934: the screen's page frame learns whether the strip (or the tab bar) already holds the phone's bottom bar, so
  // its last row clears the bar exactly once. The wrapper never changes shape; only the value flips.
  return (
    <ScreenBottomHeld.Provider value={bottomHeldBelow({ strip, routeName })}>
      <View style={{ flex: 1, backgroundColor: color.bg }}>
        <View style={{ flex: 1 }}>{children}</View>
        {strip > 0 ? <View testID="feedback-strip" pointerEvents="none" style={{ height: strip }} /> : null}
      </View>
    </ScreenBottomHeld.Provider>
  );
}

/** Every screen of the navigator gets its own boundary: one crash never closes the app. */
const screenLayout = ({ children, route }: { children: ReactElement; route: { name: string } }) => (
  <ScreenErrorBoundary>
    <PageFront>
      <ButtonStrip routeName={route.name}>{children}</ButtonStrip>
    </PageFront>
  </ScreenErrorBoundary>
);

export default function RootLayout() {
  // Loaded or failed — a font failure falls back to the phone's font (SH-02).
  const fontsLoaded = useAppFonts();
  // Phase O2 (W1): NOTHING is seeded on launch any more. A first run with no
  // profile row lands on the welcome flow; the demo seed runs only when the
  // member explicitly asks for it (welcome screen / Settings → Your data).
  const bootStatus = useOnboarding((s) => s.status);
  // R-1054 part B: a phone restored from Android's backup (a stored account, no sign-in on THIS install) signs in
  // first. The gate is asked once, the first time start-up is ready; until it opens, every step below reads the held
  // status 'restore' instead of 'ready', so nothing opens a screen or sheet over the restore screen, and the app (Home)
  // never draws first: the hold is worked out in this same render, before any effect runs.
  const gateView = useRestoreGate((s) => s.view);
  const gateAsked = useRestoreGate((s) => s.asked);
  const gate = gateDue({ status: bootStatus, asked: gateAsked, welcomeSeen: false }) ? 'checking' : gateView;
  const restoreStatus = gatedStatus(bootStatus, gate);
  // R-1058 S2 (D28): a phone used with no account sees the sign-in screen once, with "Not now". Asked after the
  // restore gate opens (R-1054 MUST 1: one ask only); held the same way (the held status 'restore'), so nothing opens
  // over it and Home never draws first.
  const upView = useUpgradeAsk((s) => s.view);
  const upAsked = useUpgradeAsk((s) => s.asked);
  const upHeld = upgradeDue({ status: restoreStatus, restoreOpen: gate === 'open', asked: upAsked }) || (restoreStatus === 'ready' && upView !== 'open');
  const status = upHeld ? 'restore' : restoreStatus;
  // Gym branding: `epoch` changes whenever a gym's colours are written into the theme tokens
  // (a join, Leave gym, an erase); the app below is keyed on it, so every screen — the frozen
  // shared pieces too — draws again from the new values.
  const epoch = useGymTheme((s) => s.epoch);
  const themeReady = useGymTheme((s) => s.ready);
  const opening = useGymTheme((s) => s.opening);

  useEffect(() => {
    (async () => {
      // DS-08 / SH-11: the whole start-up — open the database, run EVERY upgrade step, sync
      // the bundled library, then read. An open or upgrade failure lands on the error screen
      // (status 'error'), never on the app over a half-upgraded database; its "Try again"
      // re-runs all of it (useOnboarding.retry). Never throws.
      await useOnboarding.getState().start();
      // Audit PG-17 / D11: after a fresh install, photos come back from the backup folder; the
      // opt-in copies are kept current. In the background, never in the way of the start-up.
      if (useOnboarding.getState().status === 'ready') void photoBackupAtStart().catch((e) => reportCaught('start/photo-backup', e));
      // R-1054: load the account store once the database is open (its status read needs it), so every screen that
      // asks "can this build sign in / who is signed in" gets the real answer, not only screens that load it first.
      // Reads the phone only; never blocks start-up.
      if (useOnboarding.getState().status === 'ready' && !useAccount.getState().ready)
        void useAccount.getState().init().catch((e: unknown) => console.warn('[ForgeErr] start/account', e));
      // R-680: the app was killed while the restore question was open: it is asked again (welcome screen too).
      if (useOnboarding.getState().status !== 'error')
        void import('@/cloud/restoreAsk')
          .then((m) => m.resumeRestoreAsk())
          .catch((e: unknown) => console.warn('[ForgeErr] restore: could not check for an open question', e));
      // Cloud is fully gated: init() no-ops (and starts NO network watcher)
      // unless a gym is linked, so the offline app makes zero network calls.
      // Gym sync is hidden until its own phase (D4) — not even started then.
      if (FEATURES.gymSync) void useCloud.getState().init();
    })().catch((e: unknown) => console.warn('[ForgeErr] start-up', e));
  }, []);

  // R-1287: start-up gives no answer for START_SLOW_MS: the page "MettleUp is still starting" shows (RootFrame), and fonts
  // that have not answered count as failed (the phone's own font). When start-up answers, the app opens by itself.
  const [startSlow, setStartSlow] = useState(false);
  const [fontsLate, setFontsLate] = useState(false);
  const ready = (fontsLoaded || fontsLate) && status !== 'loading' && themeReady;
  useEffect(() => {
    if (ready) {
      setStartSlow(false);
      return undefined;
    }
    const t = setTimeout(() => {
      setFontsLate(true);
      setStartSlow(true);
    }, START_SLOW_MS);
    return () => clearTimeout(t);
  }, [ready]);
  // R-1287: the logo stays until the first page can be seen, never longer than the limits of lib/splashGate.ts. It leaves
  // in the effect after `splashGone`, so the page is drawn before it goes.
  const [splashGone, setSplashGone] = useState(false);
  const splash = useRef<SplashWatch | null>(null);
  const firstShown = useFirstShown((s) => s.shown);
  const splashNow: SplashNow = {
    ready,
    status,
    signInShown: gate === 'signFirst' || (gate === 'open' && upView === 'ask'),
    firstShown,
    gymOpening: opening != null,
  };
  useEffect(() => {
    splash.current ??= splashWatch(() => setSplashGone(true));
    splash.current.set(splashNow);
    // `splashNow` is made in each draw; its five facts decide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [splashNow.ready, splashNow.status, splashNow.signInShown, splashNow.firstShown, splashNow.gymOpening]);
  useEffect(() => () => splash.current?.stop(), []);
  useEffect(() => {
    if (splashGone) SplashScreen.hideAsync().catch(() => {}); // quiet: the logo screen may already be hidden; nothing is lost
  }, [splashGone]);
  // R-1054 B: asked once per run, when start-up first reaches ready (also after the error screen's "Try again"); the
  // welcome marks it seen (finishing setup never blanks the screen, and the install mark is written).
  useEffect(() => {
    if (bootStatus === 'welcome') restoreGateWelcomeSeen();
    if (gateDue({ status: bootStatus, asked: gateAsked, welcomeSeen: false })) void askRestoreGate(isAccountBuild() || hasQaGoogleStandIn(Constants.expoConfig?.extra));
  }, [bootStatus, gateAsked]);
  // R-1058 S2: the welcome in this run means a phone set up just now: never asked. Else asked once the gate is open.
  useEffect(() => {
    if (bootStatus === 'welcome') upgradeWelcomeSeen();
    if (upgradeDue({ status: restoreStatus, restoreOpen: gate === 'open', asked: upAsked }))
      void askUpgrade(isAccountBuild() || hasQaGoogleStandIn(Constants.expoConfig?.extra));
  }, [bootStatus, restoreStatus, gate, upAsked]);
  // R-1057 (plan 8.6): iPhone, an account signed in with Apple: is the sign-in still allowed? Signs out (workouts stay
  // on this phone) only when Apple says it was taken back. Once per run, after start-up is ready; no-op elsewhere.
  useEffect(() => {
    if (bootStatus !== 'ready' || Platform.OS !== 'ios') return;
    void import('@/cloud/appleSignIn')
      .then((m) => m.checkAppleSignInAtStart())
      .catch((e: unknown) => console.warn('[ForgeErr] start/apple-check', e));
  }, [bootStatus]);
  // The app itself (and its pop-ups) only once the restore gate is open.
  const appOpen = ready && status !== 'restore';
  // #50: ForgeAI's own copy of a signed-in member's workouts (every trigger is a no-op without an account).
  useEffect(() => {
    // R-1054 B (G2 A5): never while the restore screen shows (a copy that found no sign-in would mark "needs sign-in"
    // just before the member signs in).
    if (!ready || status === 'error' || status === 'restore') return;
    return startCloudCopy();
  }, [ready, status]);
  // Forgotten Finish: a workout with no sets for an hour pauses its own timer.
  useIdlePause(ready);
  // F239 (R-629): "A gym added you", checked in the background after the first screen draws (never slows the start).
  useEffect(() => {
    if (ready && status === 'ready') startGymAddedYou();
  }, [ready, status]);
  // R-1099 F445 (design W6): her desk request waits: one fresh read at the start and at each return to the front (at
  // most once a minute); the desk added her -> the Workout tab's verified card.
  useEffect(() => {
    if (!(ready && status === 'ready') || useOnboarding.getState().demo) return;
    let stop: (() => void) | null = null;
    let live = true;
    void import('@/shop/deskAskFront')
      .then((m) => {
        if (live) stop = m.startDeskAskFront();
      })
      .catch((e: unknown) => console.warn('[ForgeErr] desk request: could not start the front read', e));
    return () => {
      live = false;
      stop?.();
    };
  }, [ready, status]);
  // R-764: work that could not be sent (a Health Connect removal, a help rating, a records rebuild) is tried again
  // at start, back in the app and when the internet returns; a gym conversation read in the app lowers its pop-up mark.
  useEffect(() => {
    if (!(ready && status === 'ready')) return;
    void import('@/lib/outboxSenders')
      .then((m) => m.startOutbox())
      .catch((e: unknown) => console.warn('[ForgeErr] outbox: could not start', e));
    void import('@/shop/talkReplyAlerts')
      .then((m) => m.followTalkCount())
      .catch((e: unknown) => console.warn('[ForgeErr] gym reply pop-up: could not follow the count', e));
    // R-1208: check-in by location (it asks for nothing by itself).
    void import('@/shop/nearCheckInRun')
      .then((m) => m.startNearCheckIn())
      .catch((e: unknown) => console.warn('[ForgeErr] near check-in: could not start', e));
  }, [ready, status]);
  // R-630: an unfinished under-18 delete runs again; an age under 18 from before the update gets the sheet once.
  useEffect(() => {
    // R-630 3d: then the terms check (the "terms changed" sheet and the sharing pause), never before it.
    // R-908: once per app open. A second run (the layout drawn again, status back to 'ready') pushed a second sheet.
    if (!(ready && status === 'ready') || !claimStartupSheets()) return;
    void import('@/cloud/under18Ask')
      .then((m) => m.startUnder18Check())
      .catch((e: unknown) => console.warn('[terms] the under-18 check failed', e))
      .then(() => import('@/shop/termsTickRun'))
      .then((m) => m.startTermsCheck())
      .catch((e: unknown) => console.warn('[terms] could not start the terms check', e));
  }, [ready, status]);
  // R-908 G5: back from the background, the terms are checked again (the sheet's words say "next time you open the
  // app"); once per return, never over an open workout. termsTickRun.recheckTermsOnReturn keeps the loop guards.
  useEffect(() => {
    if (!(ready && status === 'ready')) return;
    let away = false;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') {
        away = true;
        return;
      }
      if (s !== 'active' || !away) return;
      away = false;
      const w = useActiveWorkout.getState();
      if (w.active || !w.hydrated) return;
      void import('@/shop/termsTickRun')
        .then((m) => m.recheckTermsOnReturn())
        .catch((e: unknown) => console.warn('[terms] could not check the terms on return', e));
    });
    return () => sub.remove();
  }, [ready, status]);
  // R-908 G2: a new person on this phone (erase or "Delete and start fresh" lands on the welcome; or a sign-out) is
  // checked again by the start-up sheets.
  useEffect(() => {
    if (status === 'welcome') {
      resetStartupSheets();
      welcomeSeen = true;
      resetTermsFirst();
    }
  }, [status]);
  useEffect(
    () =>
      useAccount.subscribe((s, prev) => {
        if (prev.account != null && s.account == null) resetStartupSheets();
      }),
    [],
  );

  useEffect(() => {
    if (!ready) return;
    // R-1287: a gym link or a check-in waits and opens its own page: no extra time for the logo.
    if (peekPendingInvite() != null || peekPendingCheckIn() != null) noteFirstShown();
    // Gym branding: the gym's name and look as they are now (the owner may have changed them).
    // Back while the logo is still up → shown at once; later → the next time the app comes back
    // with no workout open (below). Joined phones only; quiet on failure.
    void refreshGymNow().catch(() => undefined); // quiet: a background refresh of the gym's look; asked again when the app comes back
    // "Message your gym" (0069): the gym's unread replies badge the Gym tab (one small read; hidden without 0069).
    // R-533: and so do the gym's replies in "Ask about your workout" not opened yet (at most every 5 minutes).
    const talkCount = (): void => {
      void import('@/shop/gymTalkSync').then((m) => m.refreshTalkForPhone()).catch(() => undefined); // quiet: a background badge count; read again when the app comes back
      void import('@/shop/askReplySync')
        .then((m) => m.refreshAskForPhone())
        .catch((e: unknown) => console.warn('[ask] could not load the reply count', e));
    };
    talkCount();
    // Back to the foreground: a look that is waiting is shown now (under the gym's logo) unless a
    // workout is open, and the gym is asked again at most about once an hour.
    // Review fix: only after a real time away (a share sheet or picker is not a new visit).
    let awaySince: number | null = null;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') {
        awaySince = Date.now();
        return;
      }
      if (s !== 'active') return;
      const away = awaySince == null ? 0 : Date.now() - awaySince;
      awaySince = null;
      showWaitingLook(away);
      // Light or dark: a phone change that waited for a workout is shown now if none is open.
      followLook(false);
      void refreshGymIfDue().catch(() => undefined); // quiet: a background refresh; asked again on the next return to the app
      talkCount();
    });
    // A new look once the app is up (join, Leave, an owner's change shown): the home-screen
    // widgets and the reminders scheduled with the old colour are drawn again in the new one.
    // (The look the app starts in reaches them through the phone sync's own start.)
    const unwatch = useGymTheme.subscribe((s, prev) => {
      if (s.epoch !== prev.epoch) void phoneAfterLookChange().catch((e) => reportCaught('start/widgets-after-look-change', e));
    });
    return () => {
      sub.remove();
      unwatch();
    };
  }, [ready]);

  // Invite link on a phone that is not set up yet: the welcome flow stands in for the app's
  // screens, so the gym's link is kept (shop/pendingInvite.ts) and its "Join <gym>" screen opens
  // once the welcome flow is done. A screen the link already opened takes the code first.
  useEffect(() => {
    if (status !== 'welcome') return;
    const keep = (url: string | null) => {
      // R-1334, QA builds only: mettleup://qa-videos?join=1&workout=1 sets made-up links for the Hindi help videos.
      if (applyQaVideosLink(url)) return;
      // F203, QA builds only: mettleup://qa-signin switches "Continue with phone number" on for this run.
      // F446, QA builds only: mettleup://qa-watch?watch=... stands in for Wear OS (the watch cards; app/qa-watch after setup).
      if (applyQaWatchLink(url, Constants.expoConfig?.extra)) return;
      // R-1011, QA builds only: mettleup://qa-google?answer=ok|cancel|error sets SignFirst's made-up Google answer.
      if (keepQaGoogle(qaGoogleFromUrl(url), Constants.expoConfig?.extra)) return;
      if (applyQaSignInLink(url)) return;
      // R-917, QA builds only: mettleup://qa-plan?find=found|none sets the verify step's made-up answer on the welcome.
      if (applyQaFindLink(url)) return;
      const code = inviteCodeFromUrl(url);
      if (code) setPendingInvite(code, 'link');
      // QR self check-in: a check-in poster scanned before setup opens "Check in at <gym>" after it.
      const checkIn = checkInCodeFromUrl(url);
      if (checkIn) setPendingCheckIn(checkIn);
      if (code || checkIn) linkOpened = true;
    };
    if (!launchLinkRead) {
      launchLinkRead = true;
      void Linking.getInitialURL().then(keep).catch((e) => reportCaught('start/launch-link', e));
    }
    const sub = Linking.addEventListener('url', ({ url }) => keep(url));
    return () => sub.remove();
  }, [status]);
  // R-966 (F360): a number the gym's WhatsApp check proved on the welcome waits for the profile; written (only into an
  // empty Profile box) on every switch to "ready", so also in the same run as setup. Never throws.
  useEffect(() => {
    // R-966 G5: never into the demo's profile (the number would go when she leaves the demo); it waits instead.
    if (status !== 'ready' || useOnboarding.getState().demo) return;
    void applyProvenPhone(deviceProvenDeps());
    // R-1081 owner bug 21 Dec: the gym link's name fills an empty Profile gym name, so the server copy carries the gym
    // and a sign-in on a new phone opens "Welcome back" with the verify step (D33). Again whenever the link changes.
    const gymName = (): string | null => useGymShop.getState().link?.gymName ?? null;
    const member = (): string | null => useGymShop.getState().link?.memberId ?? null;
    void applyGymName(deviceGymNameDeps(gymName, member));
    return useGymShop.subscribe((s, prev) => {
      const changed = s.link?.gymName !== prev.link?.gymName || s.link?.memberId !== prev.link?.memberId;
      if (changed && !useOnboarding.getState().demo) void applyGymName(deviceGymNameDeps(gymName, member));
    });
  }, [status]);
  // R-917 / R-912: Play's referrer at EVERY start (welcome or set up), once per run (readPlayReferrer).
  useEffect(() => {
    if ((status !== 'welcome' && status !== 'ready') || referrerAsked) return;
    referrerAsked = true;
    void readPlayReferrer(status === 'welcome');
  }, [status]);
  // join-one-journey A2 (F483): Play gave no real answer: asked again when the app comes back to the front, more than a
  // minute later, while the phone is in no gym.
  useEffect(() => {
    if (Platform.OS !== 'android' || (status !== 'welcome' && status !== 'ready')) return;
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active' || playAskedLate == null || Date.now() - playAskedLate <= REFERRER_AGAIN_MS) return;
      if (useGymShop.getState().link) return;
      void readPlayReferrer(status === 'welcome');
    });
    return () => sub.remove();
  }, [status]);
  // join-one-journey S23: an erase on the sign-in screens kept the waiting gym link: the welcome shows that gym again,
  // and Play is asked as on a new phone (the erase removed its marks).
  useEffect(() => {
    whenLinksKept(() => {
      referrerAsked = false;
      const now = useOnboarding.getState().status;
      if (now !== 'welcome') return;
      const code = peekPendingInvite();
      if (code) noteFinding(false, code);
      referrerAsked = true;
      void readPlayReferrer(true);
    });
    return () => whenLinksKept(null);
  }, []);
  useEffect(() => {
    if (status !== 'ready') return;
    let live = true;
    const t = setTimeout(() => {
      // C6-7: a link saved before the app was closed during setup comes back first (never throws).
      void restorePendingLinks().then(() => {
        // R-1140 (F348): the terms page comes first; with none on screen this runs at once.
        afterTermsPage(() => {
          if (!live) return;
          // R-1099 F445 (design W2): verified on the welcome and straight in: the Workout tab with "Your {gym} membership
          // is verified.", once. A several-gyms pick waiting goes on top (its join then lands with the card itself).
          const verifiedAt = takeLandVerified();
          if (verifiedAt !== null) {
            router.replace('/workout');
            if (backPickWaiting()) router.push(BACK_PICK_PATH as never);
            else showVerifiedNote(verifiedAt);
          }
          // "Skip for now" / "Verify later" on the welcome: the app stays on the Workout tab (R-1103 #1 and #9, owner 19 Dec
          // 2026: every way out of the welcome lands on Workout, with no jump to the Gym tab and no verify ask; the Gym
          // tab keeps the request card for when she opens it).
          const landed = takeLandOnGym();
          if (landed) {
            // R-1103 lab round 2 (run 50458427235): an explicit replace, as the verified branch above. With none, the app
            // stayed on the screen the router opened at the start, which is the gym's join link when a QR or link opened
            // the app: "You're already in <gym>" instead of the Workout tab.
            router.replace('/workout');
            // Lab round 2c (run 50473860743): no move to the Gym tab, but when she opens it, it shows "My gym" with
            // her request or verify card, not the Shop a gym with products opens on (the old landing asked the same).
            requestGymSection('gym');
            // Final-merge item 5: back mode found her number at several gyms: "Pick your gym" on top, with the list
            // already found (no second WhatsApp).
            if (backPickWaiting()) router.push(BACK_PICK_PATH as never);
          }
          const code = openWaitingInvite();
          const checkIn = takePendingCheckIn();
          if (checkIn) router.push(`/c/${checkIn}`);
          // R-917 addendum (G2 A2): the phone closed the app during a WhatsApp check on "Verify your gym membership":
          // that screen opens again with its waiting card (a link opened just now goes first).
          if (!code && !checkIn)
            void appCheckWaiting(useGymShop.getState().link?.joinCode ?? null).then((w) => {
              afterTermsPage(() => {
                if (w && live) router.push('/verify-gym' as never);
              });
            });
          // R-1060 (D16, D25; final-merge item 6): straight after "Start training" (the welcome's setup steps), with no
          // gym link waiting: the app stays on the Workout tab, with or without a gym (afterSetupPath). Both phones.
          const justWelcomed = takeWelcomeDone();
          const fromWelcome = welcomeSeen;
          const onLink = linkOpened;
          const pageTook = takePageTook();
          welcomeSeen = false;
          linkOpened = false;
          const importing = takeImportChosen();
          // Review of 1b: `verifiedAt === null`, as the branch above (an empty gym name is still a verified landing).
          if (!landed && verifiedAt === null && !code && !checkIn) {
            if (justWelcomed || fromWelcome) {
              const path = afterSetupPath({ inGym: Boolean(useGymShop.getState().link), importing });
              if (path === '/shop') {
                requestGymSection('gym');
                router.replace('/shop');
              } else if (onLink && !keepsLinkPage(pathNow, useGymShop.getState().link?.joinCode ?? null, pageTook)) {
                // R-1103 lab round 2b: an explicit move, as the two branches above, only when a QR or join link opened
                // its screen under the welcome. Phone sign-in's straight-in, welcome back and a restore leave the welcome
                // with no landing mark, and the router was still on that link's screen ("You're already in <gym>").
                // A join of another gym, or a check-in, stays on screen (keepsLinkPage).
                // With no link the app already opens on the Workout tab, so nothing moves (an import there stays open).
                router.replace('/workout');
              }
            }
          }
          // join-one-journey A4 (S16) and A3 (F481): with no link waiting, a join that the phone closed comes back; else an
          // iPhone account with no gym gets "Find your gym" once (onboarding/joinAtStart).
          if (!code && !checkIn)
            void joinPathAtStart({
              iphone: Platform.OS === 'ios',
              fromWelcome: justWelcomed || fromWelcome,
              onLink,
              landed,
              verified: verifiedAt !== null,
              onJoinPage: isJoinPage(pathNow),
            }).then((path) => {
              afterTermsPage(() => {
                if (path && live) router.push(path as never);
              });
            });
        });
      }).catch((e: unknown) => console.warn('[ForgeErr] opening a waiting gym link', e));
    }, 600);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [status]);

  return (
    <>
      <PathNote />
      <RootFrame key={epoch} ready={ready} startSlow={startSlow} status={status} gate={gate} upView={upView} />
      {ready && opening ? <BrandOpening key={opening.id} opening={opening} onDone={dismissOpening} /> : null}
      {/* R-77: after a join, once the welcome has gone, the gym's home-screen icon is offered. */}
      {appOpen ? <GymIconOfferHost /> : null}
      {/* R-680: "We found your saved workouts" after a sign-in on an empty phone; outside RootFrame so it stays
          on screen while the welcome gives way to the app. */}
      {appOpen ? <RestoreChoiceHost /> : null}
      {/* R-782: the verify-membership pop-up after a join (Android); outside the rebuilt screen. */}
      {appOpen ? <VerifyPromptHost /> : null}
      {/* Item 9: the iPhone's note after "Verify later" (Android uses its system toast); kept across the welcome. */}
      <LaterNoteHost />
    </>
  );
}

/**
 * The app itself. Created afresh whenever the gym's look changes (keyed on the theme's epoch in
 * RootLayout), so nothing keeps a colour from before.
 */
function RootFrame({ ready, startSlow, status, gate, upView }: { ready: boolean; startSlow: boolean; status: BootStatus | 'restore'; gate: RestoreGateState; upView: UpgradeView }) {
  // The status bar's icons: dark on the light look, light on the dark one.
  const bar = useAppearance((s) => s.scheme) === 'light' ? 'dark' : 'light';
  // R-1287: start-up still runs after START_SLOW_MS (a slow upgrade, a read that hangs): the page says so.
  if (!ready && startSlow)
    return (
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: color.bg }}>
        <StatusBar style={bar} />
        <BootErrorScreen slow />
      </GestureHandlerRootView>
    );
  if (!ready) return <View style={{ flex: 1, backgroundColor: color.bg }} />;

  // R-1054 B: a restored phone with no sign-in: the restore screen INSTEAD of the navigator (Home never mounts under
  // it). While the gate is being asked (phone reads only, at most 5 s): the same blank start frame as above.
  if (status === 'restore') {
    return (
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: color.bg }}>
        <StatusBar style={bar} />
        <KeyboardRoom>
          {gate === 'signFirst' ? (
            <RestoreSignIn />
          ) : gate === 'open' && upView === 'ask' ? (
            <UpgradeSignIn />
          ) : (
            <View style={{ flex: 1, backgroundColor: color.bg }} />
          )}
        </KeyboardRoom>
      </GestureHandlerRootView>
    );
  }

  // Rendered INSTEAD of the navigator (not pushed onto it) so the tabs never mount
  // over an empty DB, and an "Erase all data" can drop straight back here.
  // KeyboardRoom: the app draws edge to edge, where Android no longer shrinks the window
  // for the keyboard — it gives every screen the room back (see components/KeyboardRoom).
  if (status === 'welcome' || status === 'error') {
    return (
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: color.bg }}>
        <StatusBar style={bar} />
        <KeyboardRoom>{status === 'welcome' ? (
            // F446 (R-1099): no watch welcome screen and no wait for the watch: the welcome shows at once.
            <WelcomeScreen />
          ) : (
            <BootErrorScreen />
          )}</KeyboardRoom>
      </GestureHandlerRootView>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: color.bg }}>
      <StatusBar style={bar} />
      <KeyboardRoom>
        <Stack
          screenLayout={screenLayout}
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: color.bg },
            animation: 'fade_from_bottom',
          }}
          // R-1287: only now the workout page covers the Workout tab, so the tab may turn (useStartHold).
          screenListeners={({ route }) => ({
            transitionEnd: (e: { data?: { closing: boolean } }) => {
              if (route.name === 'session/active' && e.data?.closing === false) workoutPageCovers();
            },
          })}
        >
          {/* R-715: no edge swipe-back where it would skip the screen's own "are you sure" (iPhone; Android has none). */}
          {NO_SWIPE_BACK.map((name) => (
            // R-1287: Android empties the tab behind while a new page fades in (react-native-screens, ScreenContainer.kt), and
            // on a slow phone that empty tab stood for 0.4 s before the workout. So the workout page comes with no fade there.
            <Stack.Screen key={name} name={name} options={{ gestureEnabled: false, ...(name === 'session/active' && Platform.OS === 'android' ? { animation: 'none' as const } : null) }} />
          ))}
        </Stack>
        <WorkoutPresenceHost />
        {/* R-149: the floating feedback button (testers, from 2 Nov) and its sheet, on every screen. */}
        <FeedbackButtonHost />
        {/* The app's own "Are you sure?" sheet (askConfirm) — mounted once, above every screen. */}
        <ConfirmHost />
        {/* R-1208: the sheet of check-in by location, before the phone's own question. */}
        <NearCheckInHost />
        {/* A failed save (e.g. phone storage full) is shown on every screen of the app. */}
        <SaveProblemBanner />
      </KeyboardRoom>
    </GestureHandlerRootView>
  );
}
