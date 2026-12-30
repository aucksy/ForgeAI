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
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';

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
import { Card, GhostButton, Screen, askConfirm } from '@/components/ui';
import { UndoBarSpot } from '@/components/UndoBarSpot';
import { todayISO } from '@/lib/date';
import { runGuarded } from '@/lib/guardedAction';
import { thud } from '@/lib/haptics';
import { hadOldTiles, hadProgressTab, hadShopTab, settleLayoutHint } from '@/lib/layoutHints';
import { takeLinkNotice } from '@/lib/linkNotice';
import { installMetEarlierVersion } from '@/lib/whatsNew';
import { pickNotice, readNoticeRestDay, restNoticesToday, upNextExtra, type NoticeKind } from '@/lib/workoutNotices';
import { useGymShop } from '@/shop/gymStore';
import { readWithRetry } from '@/lib/retryRead';
import { reportCaught } from '@/lib/reportCaught';
import { tell } from '@/lib/tell';
import { useRereadWhenFailed } from '@/lib/useRereadWhenFailed';
import { countWord } from '@/lib/words';
import { useOnboarding } from '@/onboarding/store/onboardingStore';
import { color, space, type } from '@/theme/tokens';

import { EasyWeekNote } from '@/tracker/components/EasyWeekNote';
import { GymWodCard } from '@/tracker/components/GymWodCard';
import { FirstWorkoutVideo } from '@/tracker/components/FirstWorkoutVideo';
import { MuscleTipNote } from '@/tracker/components/MuscleTipNote';
import { SavedWorkoutCard } from '@/tracker/components/SavedWorkoutCard';
import { SwitcherCard, takePendingImport, type SwitchApp } from '@/tracker/components/SwitcherCard';
import { UpNextCard } from '@/tracker/components/UpNextCard';
import { WorkoutRoutines } from '@/tracker/components/WorkoutRoutines';
import { followedFolder, getRoutineAnywhere } from '@/tracker/db/folderRepo';
import { hasGymPlanRoutines, profileIsThere, recentRoutineIds } from '@/tracker/db/startKinds';
import { startsFromRoutines, topCard } from '@/tracker/lib/bodyPartCard';
import { showsImportOffer, startedWords, upNextCard, type UpNextAction, type UpNextToday } from '@/tracker/lib/upNext';
import { offerEarlyEasy } from '@/tracker/plans/effort';
import { stalledLiftsInPlan } from '@/tracker/services/coachTargets';
import { liveCountsLine } from '@/tracker/services/finishCheck';
import { applyMuscleTip, muscleTipFor, undoMuscleTip, type MuscleTip, type MuscleTipDone } from '@/tracker/services/muscleTips';
import { tipUndoLine } from '@/tracker/services/muscleTipUndo';
import { MAKE_PLAN_START_FAILED, readMakePlanStart, type MakePlanStart } from '@/tracker/services/makeMyPlan';
import { getPlanNow, moveEasyWeek, planLine, readPlanGoal, type PlanNow } from '@/tracker/services/planState';
import { getTodayPlan } from '@/tracker/services/todayService';
import { startShownWorkout } from '@/tracker/services/todayStart';
import { getWorkoutCounts, upNextToday } from '@/tracker/services/upNextService';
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

  const active = useActiveWorkout((s) => s.active);
  // LW-23: ticked working sets only — never "6 exercises logged" before anything is logged.
  const countsLine = useActiveWorkout((s) => liveCountsLine(s.exercises));
  const workoutName = useActiveWorkout((s) => s.workoutName);
  const startedAt = useActiveWorkout((s) => s.startedAt);
  const pastLog = useActiveWorkout((s) => s.pastLog);
  const hydrate = useActiveWorkout((s) => s.hydrate);
  const startEmptyRemembered = useActiveWorkout((s) => s.startEmptyRemembered);
  const discard = useActiveWorkout((s) => s.discard);
  // Phase W4: the same draft slot holds an in-progress EDIT of a saved workout.
  const editingSessionId = useActiveWorkout((s) => s.editingSessionId);
  const weeklyGoal = useTrackerPrefs((s) => s.weeklyGoal);
  const demo = useOnboarding((s) => s.demo);

  const [today, setToday] = useState<UpNextToday | null>(null);
  const [following, setFollowing] = useState(false);
  /** R4: the folder Up next comes from (followed, or the folder of the routine done last). */
  const [upFolderId, setUpFolderId] = useState<string | null>(null);
  const [plan, setPlan] = useState<PlanNow | null>(null);
  // R-1143: the days a week that the followed plan states; the member's own weekly goal wins over it.
  const [planGoal, setPlanGoal] = useState<number | null>(null);
  // F438 (D2, D13): how the member starts workouts (the previous 3 finished workouts' routines, a gym trainer's plan),
  // and whether the Up next read has answered. Until both answer, the body-part card slot draws nothing (no flash of
  // the tall card, then the slim row); if they give up, the full card shows.
  const [startKinds, setStartKinds] = useState<'unknown' | 'failed' | { routineIds: (string | null)[]; gymPlan: boolean }>('unknown');
  const [upAnswered, setUpAnswered] = useState(false);
  const [stalled, setStalled] = useState(0);
  const [counts, setCounts] = useState<{ total: number; thisWeek: number } | null>(null);
  // F649 (R-1406): "We make your workout plan": the finished workouts, and the Profile's goal with whether it is asked.
  const [finished, setFinished] = useState<number | 'unknown' | 'failed'>('unknown');
  const [makeStart, setMakeStart] = useState<MakePlanStart | null>(null);
  const [starting, setStarting] = useState(false);
  // R-58: the one muscle tip for the routine up next (most days none), and that routine's id.
  const [tip, setTip] = useState<MuscleTip | null>(null);
  // R-482: after "Add" or "Swap", a short line with Undo (the routine back exactly as it was).
  const [tipUndo, setTipUndo] = useState<{ done: MuscleTipDone; message: string; key: number } | null>(null);
  const [tick, setTick] = useState(0);
  // SH-29: a wrong forgeai:// link lands here with one calm line.
  const [linkNotice, setLinkNotice] = useState<string | null>(null);
  // Release A, A12: which notice cards have something to say, and the day one was last closed.
  const [wants, setWants] = useState<Partial<Record<NoticeKind, boolean>>>({});
  // undefined until read: the notice slot draws nothing before then (0.56.0 review: no flash of a
  // notice closed earlier today).
  const [restDay, setRestDay] = useState<string | null | undefined>(undefined);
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
    const day = todayISO();
    setRestDay(day);
    restNoticesToday(day).catch((e: unknown) => console.warn('[notices] could not save the rest day', e));
  }, []);
  // R-1099 F445 (design W7, critic B3): closing "Your {gym} membership is verified." is closing a fact, not an offer:
  // it never holds the watch, backup and safekeep cards back a day. The card's own want(false) re-picks the notice.
  const verifiedClosed = useCallback(() => undefined, []);
  // Phone test run 38144864717: a read that failed even after its retries (Up next or the week's
  // count) — read again when the app is back in front or after the next save.
  /** When the newest reads of this tab failed (ms); 0 = they were fine. */
  const [readFailedAt, setReadFailedAt] = useState(0);
  const readFailed = readFailedAt > 0;

  // RP-03: a screen left open overnight reads Today again when the phone is back (a new day
  // can mean a new routine); Start always starts the routine on screen.
  const shownDay = useRef(todayISO());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active' && shownDay.current !== todayISO()) setTick((t) => t + 1);
    });
    return () => sub.remove();
  }, []);

  useFocusEffect(
    useCallback(() => {
      void hydrate();
      let alive = true;
      const day = todayISO();
      shownDay.current = day;
      // A read that fails for a moment (at app start) is tried again before the card gives up.
      const retry = { wanted: () => alive };
      let failedNow = false;
      const upNext = readWithRetry(() => getTodayPlan(day), retry)
        .then((tp) => {
          if (!alive) return;
          const up = upNextToday(tp);
          setToday(up);
          setUpAnswered(true);
          setFollowing(tp.following);
          setUpFolderId(tp.folder?.id ?? null);
          // R-58: a calm muscle tip only for the routine up next (never once it is done today).
          const nextId = up.status === 'next' ? up.nextId : null;
          if (!nextId) {
            setTip(null);
            return;
          }
          void getRoutineAnywhere(nextId)
            .then((r) => (r ? muscleTipFor(r, day) : null))
            .then((t) => {
              if (alive) setTip(t && t.routineId === nextId ? t : null);
            })
            .catch((e: unknown) => {
              console.warn('[ForgeErr] muscle tip: the routine could not be read', e);
              if (alive) setTip(null);
            });
        })
        .catch((e: unknown) => {
          failedNow = true;
          reportCaught('workout/up-next-read', e);
          if (!alive) return;
          setToday(null);
          setUpAnswered(true);
          setUpFolderId(null);
        });
      // F438: read with Up next, each time the tab comes into view (phone data only).
      const kinds = readWithRetry(() => Promise.all([recentRoutineIds(3), hasGymPlanRoutines()]), retry)
        .then(([routineIds, gymPlan]) => {
          if (alive) setStartKinds({ routineIds, gymPlan });
        })
        .catch((e: unknown) => {
          failedNow = true;
          reportCaught('workout/start-kinds-read', e);
          if (alive) setStartKinds('failed');
        });
      // R-634: a failed plan read joins the reads tried again (app back to the front, or after the next save).
      const planRead = readWithRetry(getPlanNow, retry)
        .then((p) => {
          if (alive) setPlan(p);
        })
        .catch((e: unknown) => {
          failedNow = true;
          reportCaught('workout/plan-read', e);
          if (alive) setPlan(null);
        });
      const goalRead = readWithRetry(readPlanGoal, retry)
        .then((g) => {
          if (alive) setPlanGoal(g);
        })
        .catch((e: unknown) => {
          failedNow = true;
          reportCaught('workout/plan-goal-read', e);
          if (alive) setPlanGoal(null);
        });
      readWithRetry(stalledLiftsInPlan, retry)
        .then((n) => {
          if (alive) setStalled(n);
        })
        .catch((e: unknown) => {
          // The easy-week offer stays hidden, as before; now it leaves a trace.
          reportCaught('workout/stalled-lifts-read', e);
          if (alive) setStalled(0);
        });
      const week = readWithRetry(() => getWorkoutCounts(day), retry)
        .then((c) => {
          if (alive) {
            setCounts(c);
            setFinished(c.total);
          }
          // Release A: the first launch of this version settles who sees the "it moved" hints.
          void settleMovedHints(c.total > 0);
        })
        .catch((e: unknown) => {
          failedNow = true;
          reportCaught('workout/week-count-read', e);
          if (alive) {
            setCounts(null);
            setFinished('failed');
          }
        });
      // F649: read with the rest, so a goal changed in Profile shows on the card at once.
      const makeRead = readWithRetry(readMakePlanStart, retry)
        .then((m) => {
          if (alive) setMakeStart(m);
        })
        .catch(async (e: unknown) => {
          failedNow = true;
          // This tab still reads once after "Erase all data", when there is no Profile yet: no fault, so no report.
          if (await profileIsThere().catch(() => true)) reportCaught('workout/make-plan-read', e);
          if (alive) setMakeStart(MAKE_PLAN_START_FAILED);
        });
      void Promise.all([upNext, week, planRead, goalRead, kinds, makeRead]).then(() => {
        if (alive) setReadFailedAt(failedNow ? Date.now() : 0);
      });
      void readNoticeRestDay().then((d) => {
        if (alive) setRestDay(d);
      });
      return () => {
        alive = false;
      };
    }, [hydrate, tick]),
  );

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

  const notice = pickNotice({ ...wants, link: linkNotice != null }, restDay, todayISO());

  const editing = active && editingSessionId != null;
  // R-1145: the start of a past workout is the day it was done, not the day it was opened: no "Started".
  const open = active && !editing ? { name: workoutName, countsLine, started: pastLog ? null : startedWords(startedAt, todayISO()) } : null;
  // F438 (D2): the full body-part card shows unless the member starts from routines (a plan, a trainer's plan, or 2
  // of the previous 3 workouts); then Up next stays on top and the card is slim. Reads that gave up: the full card.
  const fullCard =
    typeof startKinds === 'object' ? !startsFromRoutines({ following, recentRoutineIds: startKinds.routineIds, gymPlan: startKinds.gymPlan }) : true;
  const cardSize: 'full' | 'slim' | null = startKinds === 'unknown' || !upAnswered ? null : fullCard ? 'full' : 'slim';
  // F438 (D3): no routine suggestion above a full body-part card (Resume and Resume editing stay).
  const card = topCard(
    upNextCard({
      today,
      open,
      editing,
      weeklyGoal: weeklyGoal ?? planGoal,
      doneThisWeek: counts?.thisWeek ?? null,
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

  // F649: "Make my plan" opens the short questions (one page per tap).
  const onMakePlan = (): void => {
    const now = Date.now();
    if (now - lastPush.current < PUSH_GUARD_MS) return;
    lastPush.current = now;
    router.push('/plan/make');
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
      if (ok) void discard();
    });
  };

  const onAction = (action: UpNextAction): void => {
    thud();
    if (action === 'start') {
      void onStartShown();
      return;
    }
    if (action === 'resume') {
      goActive();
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
    <View style={{ flex: 1 }}>
      <Screen title="Workout" right={<BrandCorner>{planLabel ? <PlanLabel /> : null}</BrandCorner>}>
        <View style={{ gap: space.lg }}>
          {/* R-336: while a newer version exists, the slim orange line sits above everything (no close
              button; it goes when the app is up to date). It replaced the old update card. */}
          <UpdateLine />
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
          <SavedWorkoutCard onOpen={goActive} />

          {card.kind !== 'none' ? (
            <UpNextCard card={card} onAction={onAction} starting={starting}>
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
                          setTip(null);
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
                        setTip(null);
                      }}
                      onSkip={() => {
                        useMuscleTips.getState().mute(tip.group);
                        setTip(null);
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
          {card.discard ? <DangerLink label={card.discard.label} onPress={onDiscard} /> : null}

          {/* Launch audit 3 Nov 2026: no account and no backup, from the 3rd workout: "only on this phone".
              Owner, 4 Nov 2026: below "Up next", so the next workout comes first. */}
          <SafekeepNudgeCard hidden={notice !== 'safekeep'} onWant={want('safekeep')} onDone={noticeClosed} />

          {/* F151: the workout the member's gym set for everyone today (nothing without one, or while a workout is open). */}
          <GymWodCard hidden={active} startGuard={startGuard} refreshKey={tick} />

          {/* F59 "Muscles ready today" + F60 Quick workout: switched off (owner, 5 Nov 2026, R-372). The code stays
              (tracker/components/ReadyCard.tsx, app/ready.tsx, app/quick.tsx) but nothing opens it. */}

          <WorkoutRoutines
            up={{
              folderId: fullCard ? null : upFolderId,
              nextId: !fullCard && (today?.status === 'next' || today?.status === 'doneToday') ? today.nextId : null,
            }}
            active={active}
            plan={following ? plan : null}
            refreshKey={tick}
            startGuard={startGuard}
            onStartEmpty={() => void onStartEmpty()}
            cardSize={cardSize}
            onPickNext={onPickNext}
            onChanged={() => setTick((t) => t + 1)}
            makePlan={{ finished, start: makeStart, failedAt: readFailedAt, onOpen: onMakePlan }}
            helpVideo={<FirstWorkoutVideo active={active} refreshKey={tick} bar />}
            helpButton={<FirstWorkoutVideo active={active} refreshKey={tick} />}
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
