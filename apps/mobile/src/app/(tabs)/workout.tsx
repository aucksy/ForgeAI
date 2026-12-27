/**
 * Workout tab — the app's first screen (redesign R1: Home is gone, its answer lives here).
 *
 * Top: the **Up next** card (PLAN §2 item 2) — a workout in progress (Resume / Discard), else
 * "Up next: Pull 1" with Start and See exercises, "Done today: Push 1 ✓ · Next: Pull 1" with
 * Start Pull 1, the weekly goal line, and the followed plan's easy-week line and choices. It
 * reads the ONE Today answer (`getTodayPlan` — the widgets, reminders, app-icon shortcuts and
 * every Start button read the same). An empty app shows the Hevy / Strong import offer.
 *
 * Below it (redesign R4), Hevy's Workout tab: "+ Start empty workout", the "Routines" heading
 * with its new-folder button, "New routine" and "Explore", then every folder inline with its
 * routine cards (`WorkoutRoutines`). The folder Up next comes from and the routine it names
 * carry small tags; they read the same answer as the card. The Exercise library moved to
 * Profile → Exercises; ready programs and the plan builder are behind Explore.
 */
import Constants from 'expo-constants';
import { useFocusEffect, useIsFocused, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { DangerLink } from '@/components/DangerLink';
import { GymBrandMark } from '@/components/GymBrandMark';
import { BrandCorner } from '@/components/brand/BrandCorner';
import { PlanLabel, usePlanLabelShown } from '@/components/brand/PlanLabel';
import { UpdateLine } from '@/components/UpdateLine';
import { WhatsNewCard } from '@/components/WhatsNewCard';
import { BackupMovedCard } from '@/components/BackupMovedCard';
import { BackupStoppedCard } from '@/components/BackupStoppedCard';
import { SafekeepNudgeCard } from '@/components/SafekeepNudgeCard';
import { PlanEndsCard } from '@/shop/PlanEndsCard';
import { GymAddedYouCard } from '@/shop/GymAddedYouCard';
import { WatchInstallCard } from '@/components/WatchInstallCard';
import { StraightInNoteCard } from '@/onboarding/components/StraightInNoteCard';
import { VerifiedNoteCard } from '@/shop/VerifiedNoteCard';
import { Card, GhostButton, Screen, Skeleton, askConfirm } from '@/components/ui';
import { useCameFromGrey } from '@/components/ui/FadeFromGrey';
import { UndoBarSpot } from '@/components/UndoBarSpot';
import { todayISO } from '@/lib/date';
import { runGuarded } from '@/lib/guardedAction';
import { thud } from '@/lib/haptics';
import { hadOldTiles, hadProgressTab, hadShopTab, settleLayoutHint } from '@/lib/layoutHints';
import { takeLinkNotice } from '@/lib/linkNotice';
import { installMetEarlierVersion } from '@/lib/whatsNew';
import { pickNotice, restNoticesToday, upNextExtra, type NoticeKind } from '@/lib/workoutNotices';
import { useGymShop } from '@/shop/gymStore';
import { reportCaught } from '@/lib/reportCaught';
import { noteFirstShown } from '@/lib/splashGate';
import { tell } from '@/lib/tell';
import { useFirstView } from '@/lib/useFirstView';
import { useNoticeForVisit, useVisitOpen } from '@/lib/useNoticeForVisit';
import { useRereadWhenFailed } from '@/lib/useRereadWhenFailed';
import { useVisit } from '@/lib/useVisit';
import { countWord } from '@/lib/words';
import { useOnboarding } from '@/onboarding/store/onboardingStore';
import { color, radius, space, type } from '@/theme/tokens';

import { EasyWeekNote } from '@/tracker/components/EasyWeekNote';
import { GymWodCard } from '@/tracker/components/GymWodCard';
import { FirstWorkoutVideo } from '@/tracker/components/FirstWorkoutVideo';
import { MuscleTipNote } from '@/tracker/components/MuscleTipNote';
import { SavedWorkoutCard } from '@/tracker/components/SavedWorkoutCard';
import { SwitcherCard, takePendingImport, type SwitchApp } from '@/tracker/components/SwitcherCard';
import { UpNextCard } from '@/tracker/components/UpNextCard';
import { WorkoutRoutines } from '@/tracker/components/WorkoutRoutines';
import { useStartHold } from '@/tracker/components/useStartHold';
import { followedFolder } from '@/tracker/db/folderRepo';
import { startsFromRoutines, topCard } from '@/tracker/lib/bodyPartCard';
import { showsImportOffer, startedWords, upNextCard, type UpNextAction } from '@/tracker/lib/upNext';
import { workoutTabView } from '@/tracker/lib/workoutTabView';
import { offerEarlyEasy } from '@/tracker/plans/effort';
import { liveCountsLine } from '@/tracker/services/finishCheck';
import { applyMuscleTip, undoMuscleTip, type MuscleTipDone } from '@/tracker/services/muscleTips';
import { tipUndoLine } from '@/tracker/services/muscleTipUndo';
import { moveEasyWeek, planLine } from '@/tracker/services/planState';
import { startShownWorkout } from '@/tracker/services/todayStart';
import { upNextToday } from '@/tracker/services/upNextService';
import { useShownGuests, useUpNextGuests } from '@/tracker/services/useUpNextGuests';
import { makePendingRoutine, workoutReads } from '@/tracker/services/workoutFirstView';
import { forgetWorkoutFolders } from '@/tracker/services/workoutFolders';
import { openActiveWorkout } from '@/tracker/services/workoutStart';
import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';
import { useFolderOpen } from '@/tracker/store/folderOpenStore';
import { useTrackerPrefs } from '@/tracker/store/trackerPrefsStore';
import { useMuscleTips } from '@/tracker/store/muscleTipsStore';
import { BubbleRoom } from '@/components/BubbleRoom';

/** How long the "That link didn't work." line stays before it fades on its own. */
const NOTICE_MS = 4000;
/** A second tap this soon after a push is ignored (one tap, one page). */
const PUSH_GUARD_MS = 800;

const NO_DAYS: Record<string, string> = {};

/** Settled once per app run (lib/layoutHints.ts keeps the answer; this only saves the reads). */
let hintsSettled = false;

/**
 * Release A: who sees "Your charts are now in the Progress tab" (Profile; F199: replaced by "Progress is
 * now on your Profile") and "Your gym's shop is
 * here in the Gym tab now" (Gym tab): members who had the old layout. Never throws.
 */
async function settleMovedHints(hasWorkouts: boolean): Promise<void> {
  if (hintsSettled) return;
  hintsSettled = true;
  const met = await installMetEarlierVersion(Constants.expoConfig?.version);
  await settleLayoutHint('progressTab', hadOldTiles({ metEarlierVersion: met, hasWorkouts, demo: useOnboarding.getState().demo }));
  // F199 (R-403): "Progress is now on your Profile" for a member who had the Progress tab.
  await settleLayoutHint('progressInProfile', hadProgressTab({ metEarlierVersion: met, demo: useOnboarding.getState().demo }));
  // The saved gym must be read back first, or a member in a gym would look like one with none.
  if (useGymShop.persist.hasHydrated()) {
    const g = useGymShop.getState();
    await settleLayoutHint('shopInGym', hadShopTab({ metEarlierVersion: met, joined: g.link != null, productCount: g.products.length }));
  } else {
    hintsSettled = false;
  }
}

export default function WorkoutScreen() {
  const router = useRouter();
  const planLabel = usePlanLabelShown();

  const activeNow = useActiveWorkout((s) => s.active);
  // LW-23: ticked working sets only — never "6 exercises logged" before anything is logged.
  const countsLine = useActiveWorkout((s) => liveCountsLine(s.exercises));
  const workoutName = useActiveWorkout((s) => s.workoutName);
  // R-1287: the saved workout that is being opened: known at once, before its sets and numbers.
  const opening = useActiveWorkout((s) => (s.active ? null : s.openingDraft));
  const startedAt = useActiveWorkout((s) => (s.active ? s.startedAt : s.openingDraft?.startedAt ?? null));
  const hydrated = useActiveWorkout((s) => s.hydrated);
  // R-1287: after a tap on Start this page stays as it is until the workout page covers it: one change for one tap.
  const leaving = useStartHold({ active: activeNow, none: hydrated && !activeNow && opening == null, focused: useIsFocused() });
  const active = activeNow && !leaving;
  const savedWorkout = useActiveWorkout((s) => s.savedWorkout);
  const pastLog = useActiveWorkout((s) => s.pastLog);
  const hydrate = useActiveWorkout((s) => s.hydrate);
  const hurryRestore = useActiveWorkout((s) => s.hurryRestore);
  const startEmptyRemembered = useActiveWorkout((s) => s.startEmptyRemembered);
  const discard = useActiveWorkout((s) => s.discard);
  // Phase W4: the same draft slot holds an in-progress EDIT of a saved workout.
  const editingSessionId = useActiveWorkout((s) => s.editingSessionId);
  const weeklyGoal = useTrackerPrefs((s) => s.weeklyGoal);
  const demo = useOnboarding((s) => s.demo);

  // R-1287: all parts of the page are read in one round for each visit and drawn in one update; what is drawn is the one
  // decision of `workoutTabView`. A change made on this page adds 1 to `tick`: everything is read again.
  const [tick, setTick] = useState(0);
  const visit = useVisit();
  const day = todayISO();
  // The guests of the first picture: the notices, the muscle tip, the easy-week offer and "Monday's workout". The page
  // gives them a short moment (NOTICE_GRACE_MS); what comes later waits for the next visit.
  const guests = useUpNextGuests({ visit, tick });
  const [guestsReady, setGuestsReady] = useState(false);
  const [savedRead, setSavedRead] = useState(false);
  const { phase, data, answers, open: drawn, openedAt, reread } = useFirstView(workoutReads(day, guests.tipAsk), { visit, placeKeys: ['up', 'kinds', 'folders', 'restDay'], guestsReady, screen: 'workout' });
  useEffect(() => {
    if (tick > 0) reread();
  }, [tick, reread]);
  /** For the cards with their own read: again after a change here, and on a new day (RP-03: a tab left open overnight). */
  const fresh = Number(day.replace(/-/g, '')) + tick;

  const today = answers.up === 'failed' || !data.up ? null : upNextToday(data.up);
  const following = data.up?.following ?? false;
  /** R4: the folder Up next comes from (followed, or the folder of the routine done last). */
  const upFolderId = answers.up === 'failed' ? null : data.up?.folder?.id ?? null;
  const plan = data.plan ?? null;
  // R-1143: the days a week that the followed plan states; the member's own weekly goal wins over it.
  const planGoal = data.goal ?? null;
  // F438 (D2, D13): how the member starts workouts; a read that gave up: the full card shows.
  const startKinds = answers.kinds === 'failed' ? undefined : data.kinds;
  const counts = data.counts ?? null;
  // Phone test run 38144864717: a read that failed even after its retries — read again when the app is back in front or
  // after the next save.
  const readFailed = ([answers.up, answers.kinds, answers.plan, answers.goal, answers.counts, answers.folders] as const).includes('failed');
  const [starting, setStarting] = useState(false);
  /** R-1287: Start on the Up next card was tapped: its busy sign stays until the workout page is there. */
  const startTapped = useRef(false);
  if (!starting && !leaving) startTapped.current = false;
  /** R-1287: Resume or Discard was tapped while the saved workout opens: it is on its way. */
  const [settling, setSettling] = useState(false);
  // R-58: the one muscle tip for the routine up next (most days none; never once it is done today).
  const { tip, stalled } = useShownGuests(guests, { open: drawn, nextId: today?.status === 'next' ? today.nextId : null, folders: data.folders });
  // R-482: after "Add" or "Swap", a short line with Undo (the routine back exactly as it was).
  const [tipUndo, setTipUndo] = useState<{ done: MuscleTipDone; message: string; key: number } | null>(null);
  // SH-29: a wrong forgeai:// link lands here with one calm line.
  const [linkNotice, setLinkNotice] = useState<string | null>(null);
  // Release A, A12: which notice cards have something to say, and the day one was last closed.
  const [wants, setWants] = useState<Partial<Record<NoticeKind, boolean>>>({});
  const [closedDay, setClosedDay] = useState<string | null>(null);
  // undefined until read: the notice slot draws nothing before then (0.56.0 review: no flash of a
  // notice closed earlier today).
  const restDay = closedDay === day ? closedDay : data.restDay;
  const wantFns = useRef(new Map<NoticeKind, (w: boolean) => void>());
  const want = (kind: NoticeKind): ((w: boolean) => void) => {
    let fn = wantFns.current.get(kind);
    if (!fn) {
      fn = (w: boolean) => setWants((cur) => (cur[kind] === w ? cur : { ...cur, [kind]: w }));
      wantFns.current.set(kind, fn);
    }
    return fn;
  };
  const noticeClosed = useCallback(() => {
    const closed = todayISO();
    setClosedDay(closed);
    restNoticesToday(closed).catch((e: unknown) => console.warn('[notices] could not save the rest day', e));
  }, []);
  // R-1099 F445 (design W7, critic B3): closing "Your {gym} membership is verified." is closing a fact, not an offer:
  // it never holds the watch, backup and safekeep cards back a day. The card's own want(false) re-picks the notice.
  const verifiedClosed = useCallback(() => undefined, []);

  useFocusEffect(
    useCallback(() => {
      void hydrate();
    }, [hydrate]),
  );

  // F438 part B (design D4, D5): on each visit a save held from "Save as routine and finish" whose summary never opened
  // (the app was closed) is made now, once, with no card; the new routine shows at once.
  useEffect(() => {
    if (visit === 0) return;
    void makePendingRoutine().then((made) => {
      if (!made) return;
      forgetWorkoutFolders();
      setTick((t) => t + 1);
    });
  }, [visit]);

  // Release A: the first launch of this version settles who sees the "it moved" hints, after the page is drawn.
  const total = data.counts?.total;
  useEffect(() => {
    if (drawn && total !== undefined) void settleMovedHints(total > 0);
  }, [drawn, total]);

  useRereadWhenFailed(readFailed, () => setTick((t) => t + 1));

  useFocusEffect(
    useCallback(() => {
      const t = takeLinkNotice();
      if (!t) return undefined;
      setLinkNotice(t);
      const timer = setTimeout(() => setLinkNotice(null), NOTICE_MS);
      return () => clearTimeout(timer);
    }, []),
  );

  // Audit Phase 4: a switcher's import (Hevy or Strong) opens from the empty app, and right after
  // the welcome screen when they picked their app there (Home did this before redesign R1).
  const openImport = useCallback(
    (app: SwitchApp) => {
      thud();
      router.push(app === 'strong' ? { pathname: '/import', params: { from: 'strong' } } : '/import');
    },
    [router],
  );
  useFocusEffect(
    useCallback(() => {
      const app = takePendingImport();
      if (app) openImport(app);
    }, [openImport]),
  );

  const editing = active && editingSessionId != null;
  /** R-1287: a workout or an edit is open, or is being opened: its card is on the page before all else. */
  const inHand = active || opening != null;
  const visitOpen = useVisitOpen({ visit, drawn, inHand });
  const allWants = { ...wants, link: linkNotice != null };
  const picked = pickNotice(allWants, restDay, day);
  // A notice takes the place of the wait for the others; under an open workout there is no tip and no "Monday's workout".
  const allGuests = inHand || picked != null || (guests.ready && savedRead);
  useEffect(() => setGuestsReady(allGuests), [allGuests]);
  // R-1334: the count of before a workout is old when that workout ends: no video row after the first Finish.
  const oldCounts = useRef<typeof counts>(null);
  if (inHand) oldCounts.current = counts;
  // R-1145: the start of a past workout is the day it was done, not the day it was opened: no "Started".
  // R-1287: while it opens there is no count: sets ticked while the app was closed are not in it yet.
  const open = (active && !editing) || opening ? { name: opening ? opening.name : workoutName, countsLine: opening ? '' : countsLine, started: pastLog ? null : startedWords(startedAt, todayISO()) } : null;
  // F438 (D2): the full body-part card shows unless the member starts from routines (a plan, a trainer's plan, or 2
  // of the previous 3 workouts); then Up next stays on top and the card is slim. Reads that gave up: the full card.
  const fullCard = startKinds ? !startsFromRoutines({ following, recentRoutineIds: startKinds.routineIds, gymPlan: startKinds.gymPlan }) : true;

  const view = workoutTabView({
    phase,
    msSinceOpen: openedAt > 0 ? Date.now() - openedAt : 0,
    // A list that was read before stays on the page when a later read fails.
    answers: { up: answers.up, kinds: answers.kinds, folders: data.folders ? 'ok' : answers.folders },
    draft: editing ? 'editing' : active ? 'active' : opening ? 'opening' : hydrated ? 'none' : 'reading',
    saved: savedWorkout,
    notice: useNoticeForVisit({ picked, wants: allWants, open: visitOpen }),
    wod: true,
  });
  const notice = view.notice;
  // R-1287: the page, or the card of an open workout, can be seen: the logo of the start may leave.
  useEffect(() => {
    if (view.above) noteFirstShown();
  }, [view.above]);
  // R-1287: only what takes the place of grey shapes fades in; the card of an open workout is there before and stands still.
  const upFades = useCameFromGrey(view.upNext === 'grey');
  const listFades = useCameFromGrey(view.routines === 'bars');
  const cardSize: 'full' | 'slim' | null = view.bodyPart === 'nothing' ? null : fullCard ? 'full' : 'slim';
  // F438 (D3): no routine suggestion above a full body-part card (Resume and Resume editing stay).
  const card = topCard(
    upNextCard({
      today: view.card === 'plan' ? today : null,
      open,
      editing,
      weeklyGoal: weeklyGoal ?? planGoal,
      doneThisWeek: counts?.daysThisWeek ?? null,
      hasWorkouts: counts ? counts.total > 0 : null,
      demo,
    }),
    fullCard,
  );
  const importOffer = showsImportOffer({ hasWorkouts: counts ? counts.total > 0 : null, demo, open, editing });

  const onEasyNow = async (): Promise<void> => {
    try {
      const f = await followedFolder();
      if (f) await moveEasyWeek(f, 'now');
      setTick((t) => t + 1);
    } catch (e) {
      reportCaught('workout/easy-week-now', e);
      void tell('Could not change the week', 'Please try again.');
    }
  };

  const onTrainNormally = async (): Promise<void> => {
    try {
      const f = await followedFolder();
      if (f) await moveEasyWeek(f, 'skip');
      setTick((t) => t + 1);
    } catch (e) {
      reportCaught('workout/easy-week-skip', e);
      void tell('Could not change the week', 'Please try again.');
    }
  };

  // The followed plan's week and easy-week choices (Phase 4) — only for a plan he follows.
  const onRoutine = card.kind === 'next' || card.kind === 'doneToday';
  const week = following && card.kind === 'next' ? planLine(plan) : null;
  const easyNow = following && plan?.easy === true;
  const offerEasy = following && plan != null && offerEarlyEasy({ stalled, easyNow: plan.easy, week: plan.week, lastEasy: plan.lastEasy });
  // Release A, A12: at most ONE extra line inside Up next (the easy week, the offer, or the tip).
  const extra = upNextExtra({ easyNow, offerEasy, tip: tip != null && card.kind === 'next' });

  // RP-25: a double tap never stacks two workout screens — a ref guard on each start, and one
  // guarded way to open the screen (ignored while it is open or was opened a moment ago).
  const startGuard = useRef(false);
  const lastPush = useRef(0);
  const goActive = (): void => void openActiveWorkout(router);
  const startFailed = (): void => void tell('Couldn’t start the workout', 'Please try again.');

  // RP-03 / SH-23: Start starts the routine named on the card, by its id (never worked out
  // again at the tap) — after loading a workout saved before Android closed the app, and asking
  // about an edit left open (the shared Start of `todayStart.ts`).
  const onStartShown = (): Promise<unknown> =>
    runGuarded(
      startGuard,
      async () => {
        startTapped.current = true;
        setStarting(true);
        try {
          await startShownWorkout(router, today?.nextId ?? null);
        } finally {
          setStarting(false);
        }
      },
      startFailed,
    );

  const onStartEmpty = (): Promise<unknown> =>
    runGuarded(
      startGuard,
      async () => {
        await hydrate();
        // R-436: with the exercises of the last empty workout (none remembered: blank).
        // R-444: the workout opens at once; its cards are filled after (never awaited here, never rejects).
        if (!useActiveWorkout.getState().active) void startEmptyRemembered();
        goActive();
      },
      startFailed,
    );

  // F438: "Next" on the body-part card opens Pick exercises (one page per tap).
  const onPickNext = (): void => {
    const now = Date.now();
    if (now - lastPush.current < PUSH_GUARD_MS) return;
    lastPush.current = now;
    router.push('/session/pick');
  };

  // R-1287: "Resume workout" while the saved workout still opens: it opens now, with the numbers that are there. The
  // hurry comes before the guard: a Start that waits for the same workout gets it too.
  const onResume = (): void => {
    if (useActiveWorkout.getState().active) {
      goActive();
      return;
    }
    hurryRestore();
    void runGuarded(
      startGuard,
      async () => {
        setSettling(true);
        try {
          await hydrate();
          if (useActiveWorkout.getState().active) goActive();
          else setTick((t) => t + 1);
        } finally {
          setSettling(false);
        }
      },
      startFailed,
    );
  };

  // A workout that still opens is opened first, then thrown away: the restore can not bring it back afterwards.
  const discardNow = async (): Promise<void> => {
    setSettling(true);
    try {
      hurryRestore();
      await hydrate();
      await discard();
      // The page of before that workout comes back, read again.
      setTick((t) => t + 1);
    } catch (e) {
      reportCaught('workout/discard', e);
    } finally {
      setSettling(false);
    }
  };

  const onDiscard = (): void => {
    const isEdit = useActiveWorkout.getState().editingSessionId != null;
    void askConfirm({
      title: isEdit ? 'Discard changes?' : 'Discard workout?',
      body: isEdit ? 'Your edits will be thrown away. The saved workout stays as it was.' : 'Your in-progress workout will be deleted.',
      confirmLabel: 'Discard',
      cancelLabel: 'Keep',
      destructive: true,
    }).then((ok) => {
      if (ok) void discardNow();
    });
  };

  const onAction = (action: UpNextAction): void => {
    thud();
    if (action === 'start') {
      void onStartShown();
      return;
    }
    if (action === 'resume') {
      onResume();
      return;
    }
    if (action === 'discard') {
      onDiscard();
      return;
    }
    if (action === 'routines') {
      // R4: the routines are right below — open the folder Up next comes from.
      if (upFolderId) useFolderOpen.getState().setOpen(upFolderId, true);
      return;
    }
    const now = Date.now();
    if (now - lastPush.current < PUSH_GUARD_MS) return;
    lastPush.current = now;
    // v0.28.0: the routine opens its preview first (every exercise, then Start).
    router.push('/today');
  };

  // R-721: the PLUS pill under the logo, on this tab only. Passed only when shown: an empty child would move the
  // logo up for everyone (BrandCorner top-aligns when it has children).
  return (
    // R-1287: while the workout page is on its way a second tap here does nothing.
    <View style={{ flex: 1 }} pointerEvents={leaving ? 'none' : 'auto'}>
      <Screen title="Workout" right={<BrandCorner>{planLabel ? <PlanLabel /> : null}</BrandCorner>}>
        <View style={{ gap: space.lg }}>
          {/* R-336: while a newer version exists, the slim orange line sits above everything (no close
              button; it goes when the app is up to date). It replaced the old update card. */}
          <UpdateLine open={visitOpen} ready={view.above} />
          {/* Gym branding: the member's gym, small, under the title (branded gyms only). */}
          <GymBrandMark />
          {/* Release A, A12: ONE notice at a time above Up next (lib/workoutNotices.ts): the answer to
              a link just tapped, then What's new, the backup reminder. */}
          {/* SH-29: a wrong forgeai:// link lands here with one calm line. */}
          {notice === 'link' && linkNotice ? (
            <Pressable
              onPress={() => setLinkNotice(null)}
              accessibilityRole="button"
              accessibilityLabel={`${linkNotice} Dismiss`}
              accessibilityLiveRegion="polite"
              testID="workout-dismiss"
            >
              <Card>
                <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkSecondary }}>{linkNotice}</Text>
              </Card>
            </Pressable>
          ) : null}
          {/* R-1099 F445: a verify that completed (or the desk's add): "Your {gym} membership is verified.", once. */}
          <VerifiedNoteCard hidden={notice !== 'verified'} onWant={want('verified')} onDone={verifiedClosed} />
          {/* R-942: the account sign-in was lost, so the backup stopped: Sign in again, or Not now for 3 days. */}
          <BackupStoppedCard hidden={notice !== 'backupStopped'} onWant={want('backupStopped')} onDone={noticeClosed} />
          {/* R-587 review: straight into the gym: what the app picked for the member, and where to change it. */}
          <StraightInNoteCard hidden={notice !== 'setupGuess'} onWant={want('setupGuess')} onDone={noticeClosed} />
          {/* Once per new version: what changed, in plain words (lib/whatsNew.ts). */}
          <WhatsNewCard hidden={notice !== 'whatsNew'} onWant={want('whatsNew')} onDone={noticeClosed} />
          {/* F239 (R-629): a gym added this member's number: Join (or Switch) and Not now (shop/gymAddedYou.ts). */}
          <GymAddedYouCard hidden={notice !== 'gymAdded'} onWant={want('gymAdded')} onDone={noticeClosed} />
          {/* F67: after the first finished workout, a watch without MettleUp: "Install on watch", once. */}
          <WatchInstallCard
            hidden={notice !== 'watch'}
            onWant={want('watch')}
            onDone={noticeClosed}
            hasWorkouts={counts ? counts.total > 0 : null}
            demo={demo}
          />
          {/* Launch audit 3 Nov 2026: a gym member's plan ends within a week, no renewal on record. */}
          <PlanEndsCard hidden={notice !== 'planEnds'} onWant={want('planEnds')} />
          {/* R-320: a phone with Google Drive linked is told once that backups now go to the MettleUp account. */}
          <BackupMovedCard hidden={notice !== 'backup'} onWant={want('backup')} onDone={noticeClosed} />

          {/* R-1132 (D7b): an earlier workout this phone could not open yet. No notice: nothing hides it, no close button. */}
          {view.savedCard ? <SavedWorkoutCard onOpen={goActive} /> : null}

          {/* R-1287: nobody knows yet what comes here: one grey card in its place, never "Start". */}
          {view.upNext === 'grey' ? <Skeleton width="100%" height={176} radius={radius.lg} /> : null}
          {view.upNext === 'card' && card.kind !== 'none' ? (
            <UpNextCard card={card} onAction={onAction} starting={starting || settling || (leaving && startTapped.current)} fade={upFades}>
              {onRoutine || card.kind === 'emptyPlan' ? (
                <>
                  {week && !easyNow ? (
                    <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted }}>{week}</Text>
                  ) : null}
                  {/* An easy week shows even on a day with no routine to do (trained already). */}
                  {extra === 'easyWeek' ? <EasyWeekNote until={plan?.easyUntil} /> : null}
                  {extra === 'easyWeek' ? <GhostButton label="Train normally this week" icon="dumbbell" onPress={() => void onTrainNormally()} /> : null}
                  {/* R-58 / R-482: one calm tip when the member's routines leave a muscle group untrained, or train a
                      big group far less than the rest (never in an easy week). */}
                  {tip && extra === 'muscleTip' ? (
                    <MuscleTipNote
                      tip={tip}
                      lastNotNow={(useMuscleTips.getState().notNow[tip.group] ?? 0) >= 1}
                      onApply={async (how) => {
                        try {
                          // R-492: tip 2 offers Add (nothing taken out) next to Swap; Undo works for both.
                          const done = await applyMuscleTip(tip, how);
                          guests.tipDone();
                          if (done) {
                            setTipUndo({ done, message: tipUndoLine(tip, done), key: Date.now() });
                          } else {
                            void tell('Your routine has changed', 'Nothing was swapped. Open the routine to change it yourself.');
                          }
                          setTick((t) => t + 1);
                        } catch (e) {
                          console.warn('[ForgeErr] muscle tip: the routine could not be changed', e);
                          void tell(how === 'swap' ? "Couldn't swap it" : "Couldn't add it", 'Please try again.');
                        }
                      }}
                      onNotNow={() => {
                        useMuscleTips.getState().snooze(tip.group, todayISO());
                        guests.tipDone();
                      }}
                      onSkip={() => {
                        useMuscleTips.getState().mute(tip.group);
                        guests.tipDone();
                      }}
                    />
                  ) : null}
                  {extra === 'easyOffer' ? (
                    <View style={{ gap: space.sm }}>
                      <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary }}>
                        {`${countWord(stalled, 'lift')} stuck at the same numbers. An easy week now often gets them moving again.`}
                      </Text>
                      <GhostButton label="Take an easy week now" icon="heart" onPress={() => void onEasyNow()} />
                    </View>
                  ) : null}
                </>
              ) : null}
            </UpNextCard>
          ) : null}
          {/* Packet B: the one destructive style — a red link that asks first. */}
          {view.upNext === 'card' && card.discard ? <DangerLink label={card.discard.label} onPress={onDiscard} disabled={settling} testID="up-next-discard" /> : null}

          {/* Launch audit 3 Nov 2026: no account and no backup, from the 3rd workout: "only on this phone".
              Owner, 4 Nov 2026: below "Up next", so the next workout comes first. */}
          <SafekeepNudgeCard hidden={notice !== 'safekeep'} onWant={want('safekeep')} onDone={noticeClosed} />

          {/* F151: the workout the member's gym set for everyone today (nothing without one, or while a workout is open). */}
          <GymWodCard hidden={!view.wod} startGuard={startGuard} refreshKey={fresh} />

          {/* F59 "Muscles ready today" + F60 Quick workout: switched off (owner, 5 Nov 2026, R-372). The code stays
              (tracker/components/ReadyCard.tsx, app/ready.tsx, app/quick.tsx) but nothing opens it. */}

          <WorkoutRoutines
            folders={data.folders}
            loadFailed={view.routines === 'failed'}
            savedFrom={data.savedFrom ?? NO_DAYS}
            onRetry={() => setTick((t) => t + 1)}
            routines={view.routines}
            bodyPart={view.bodyPart}
            up={{
              folderId: fullCard ? null : upFolderId,
              nextId: !fullCard && (today?.status === 'next' || today?.status === 'doneToday') ? today.nextId : null,
            }}
            active={inHand}
            plan={following ? plan : null}
            refreshKey={fresh}
            startGuard={startGuard}
            onStartEmpty={() => void onStartEmpty()}
            cardSize={cardSize}
            onPickNext={onPickNext}
            onChanged={() => setTick((t) => t + 1)}
            helpVideo={<FirstWorkoutVideo active={inHand} counts={counts === oldCounts.current ? null : counts} />}
            drawn={drawn}
            onSavedRead={setSavedRead}
            fade={{ body: upFades || listFades, list: listFades }}
          />

          {/* F438 (owner, 18 Dec 2026, Preview test): "Coming from Hevy or Strong?" sits at the bottom, after the
              routines; most new members start fresh, so the body-part card and the routines come first. */}
          {importOffer ? <SwitcherCard onPick={openImport} /> : null}
        </View>
        <BubbleRoom />
      </Screen>
      {/* R-482 / R-492: after Add or Swap on a muscle tip, the line with Undo floats at the bottom of the screen,
          just above the tab bar, for about 6 s (UndoBar's clock; a finger on it holds it). It used to sit where the
          tip was, inside the page, so a member who had scrolled down never saw it (phone run 43564289562). */}
      {tipUndo ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: space.screenX, right: space.screenX, bottom: space.md }}>
          <UndoBarSpot
            key={tipUndo.key}
            message={tipUndo.message}
            onAction={() => {
              const { done } = tipUndo;
              setTipUndo(null);
              undoMuscleTip(done)
                .then(() => setTick((t) => t + 1))
                .catch((e: unknown) => {
                  console.warn('[ForgeErr] muscle tip: the change could not be undone', e);
                  void tell("Couldn't undo it", 'Open the routine to change it back.');
                });
            }}
            onDismiss={() => setTipUndo(null)}
          />
        </View>
      ) : null}
    </View>
  );
}
