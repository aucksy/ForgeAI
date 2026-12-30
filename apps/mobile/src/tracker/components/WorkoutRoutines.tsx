/**
 * Redesign R4 — the Workout tab under the Up next card, in Hevy's layout (PLAN §2 items 3–8):
 *
 *   + Start empty workout
 *   Routines                                  [new folder]
 *   [New routine]  [Explore]
 *   ▸ Push Pull Legs (6)   Following            ⋯
 *       Push 1   Next                           ⋯
 *       Bench Press, Incline Dumbbell Press, …
 *       [ Start routine ]
 *
 * The rules (open/shut, tags, menus, moves, where a new routine goes, the delete questions) are
 * in `lib/workoutTab.ts`; every write goes through the existing queued repos (folderRepo,
 * routineRepo, planState) and keeps their safety rules: a delete asks first, a new or copied
 * routine never joins the followed plan by itself (RP-08), the followed folder stays first.
 * Reorder: press and hold a routine, then drag it within its folder (15 Oct 2026, as Hevy does;
 * DragList). The routine ⋯ keeps Move up / Move down / Move to folder… (moving between folders).
 */
import { DragGrip } from './DragGrip';
import { DragList } from './DragList';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { AppState, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Icon, LoadError, Skeleton, askConfirm, type IconName } from '@/components/ui';
import { Badge } from '@/components/LookBadge';
import { InlineError } from '@/components/ui/InlineError';
import { todayISO } from '@/lib/date';
import { START_FAILED, holdAtLeast, runGuarded } from '@/lib/guardedAction';
import { tap } from '@/lib/haptics';
import { readWithRetry } from '@/lib/retryRead';
import { tell } from '@/lib/tell';
import { useRereadWhenFailed } from '@/lib/useRereadWhenFailed';
import { countWord } from '@/lib/words';
import { showIfRoutineLimit } from '@/plan/routineLimitPrompt';
import { useGymFresh } from '@/shop/gymFresh';
import { fromGymLine, keptLine } from '@/shop/gymPlans';
import { useGymShop } from '@/shop/gymStore';
import { accentTint } from '@/theme/tint';
import { color, radius, space, type } from '@/theme/tokens';

import {
  createFolder,
  deleteFolder,
  folderOfRoutine,
  followFolder,
  moveRoutine,
  renameFolder,
  reorderFolders,
  unfollowFolder,
  type Folder,
  type RoutineFull,
} from '../db/folderRepo';
import { createRoutine, deleteRoutine, duplicateRoutine, reorderRoutines } from '../db/routineRepo';
import {
  deleteFolderQuestion,
  deleteRoutineQuestion,
  exerciseLine,
  folderA11y,
  folderMenu,
  folderTag,
  folderTitle,
  isFolderOpen,
  movedFolderOrder,
  movedRoutineOrder,
  moveTargets,
  newRoutineTarget,
  routineA11y,
  routineMenu,
  routineTag,
  type FolderAction,
  type RoutineAction,
  type UpNextRef,
} from '../lib/workoutTab';
import { moveEasyWeek, setEasyWeeks, type PlanNow } from '../services/planState';
import { syncGymPlans } from '../services/gymPlansSync';
import { countRoutines } from '../lib/firstRoutine';
import { ROUTINES_FIRST_CAP, routinesLayout, withRoutines } from '../lib/bodyPartCard';
import { planCard, planCardLine, planLanding, type PlanCardInput } from '../lib/makePlan';
import { getSessionSummary } from '../services/finishSummary';
import type { MakePlanStart } from '../services/makeMyPlan';
import { takePendingRoutineSave } from '../services/routineOffer';
import { pruneSavedFrom, readSavedFrom, savedFromLine, writeSavedFrom } from '../services/routineFromWorkout';
import { saveFirstRoutine } from '../services/saveFirstRoutine';
import { startedRoutineIds } from '../db/startKinds';
import { forgetWorkoutFolders, getWorkoutFolders } from '../services/workoutFolders';
import { askAboutOpenWorkout, openActiveWorkout } from '../services/workoutStart';
import { useActiveWorkout } from '../store/activeWorkoutStore';
import { useFolderOpen } from '../store/folderOpenStore';
import { useSavedPlan } from '../store/savedPlanStore';
import { BodyPartCard } from './BodyPartCard';
import { MakePlanCard } from './MakePlanCard';
import { NotSavedCard } from './NotSavedCard';
import { FolderPickerSheet } from './FolderPickerSheet';
import { NameSheet } from './NameSheet';
import { ShareRoutineSheet } from './ShareRoutineSheet';
import { Glyph } from './TrackerGlyph';
import { SheetRow, TrackerSheet } from './TrackerSheet';
import { WholeWordsText } from '@/components/WholeWordsText';

/**
 * At this text size and up, side-by-side buttons stack (200 % text never squeezes a label). UAT A-04 (30 Oct
 * 2026): at large text (1.3) on a 360 dp phone "New routine" wrapped and "Find a plan" did not; stacked, both fit.
 */
const STACK_AT_FONT_SCALE = 1.3;
/** Two RN Modals swapping in the same frame can drop the second on Android. */
const SHEET_SWAP_MS = 260;

/** Hevy's new-folder icon: a folder with a plus, drawn like the app's icons (24×24, 1.8 stroke). */
function FolderPlus({ size = 24, tint = color.ink }: { size?: number; tint?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3.5 7.2a1.7 1.7 0 0 1 1.7-1.7h4.2l2 2.2h7.4a1.7 1.7 0 0 1 1.7 1.7v8.4a1.7 1.7 0 0 1-1.7 1.7H5.2a1.7 1.7 0 0 1-1.7-1.7Z"
        stroke={tint}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Path d="M12 10.6v5.2M9.4 13.2h5.2" stroke={tint} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

/** Hevy's dark filled buttons ("+ Start Empty Workout", "New Routine", "Explore"). */
function TileButton({ label, icon, onPress, a11y, half, testID }: { label: string; icon: IconName; onPress: () => void; a11y?: string; half?: boolean; testID?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      testID={testID}
      style={({ pressed }) => ({
        // Side by side, the two share the row equally; stacked (or alone), each sizes to its label.
        ...(half ? { flexGrow: 1, flexBasis: 0 } : null),
        minHeight: 52,
        paddingHorizontal: space.md,
        paddingVertical: space.sm,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: color.border,
        backgroundColor: pressed ? color.surfaceRaised : color.surface,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
      })}
    >
      <Icon name={icon} size={20} color={color.ink} />
      <Text style={{ flexShrink: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{label}</Text>
    </Pressable>
  );
}

/** The ⋯ button: 48 dp, named for what it is about. */
function MoreButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
      testID="workout-routines-press"
    >
      <Glyph name="more" size={22} color={color.inkSecondary} />
    </Pressable>
  );
}

/**
 * F438 (owner direction 19 Dec 2026, R-1103 #13, LAB ONLY until his yes on real pictures): a member with 2 saved
 * routines or more sees them first, as short rows (name, exercises, Start), at most 3 until "See all" is tapped.
 */
function CompactRoutine({
  r,
  first,
  onOpen,
  onStart,
  fromLine = null,
}: {
  r: RoutineFull;
  first: boolean;
  onOpen: () => void;
  onStart: () => void;
  /** F438 part B: "You did these exercises on Monday." for a routine saved from a workout, until started once. */
  fromLine?: string | null;
}) {
  const empty = r.exercises.length === 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.md, paddingRight: space.sm, paddingVertical: space.xs, borderTopWidth: first ? 0 : 1, borderTopColor: color.border }}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={fromLine ? `${routineA11y(r, null)}. ${fromLine}` : routineA11y(r, null)}
        accessibilityHint="Shows the routine"
        style={({ pressed }) => ({ flex: 1, minHeight: 52, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
        testID="workout-compact-open"
      >
        <Text numberOfLines={1} style={{ fontFamily: type.heading, fontSize: type.size.body, color: color.ink }}>{r.name}</Text>
        <Text numberOfLines={1} style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted }}>{exerciseLine(r)}</Text>
        {fromLine ? (
          <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary }}>{fromLine}</Text>
        ) : null}
      </Pressable>
      <Pressable
        onPress={onStart}
        accessibilityRole="button"
        accessibilityLabel={empty ? `Add exercises to ${r.name}` : `Start routine ${r.name}`}
        style={({ pressed }) => ({
          minHeight: 44,
          paddingHorizontal: space.md,
          borderRadius: radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? color.accentSoft : empty ? 'transparent' : accentTint(0.1),
          borderWidth: 1,
          borderColor: empty ? color.borderStrong : color.accent,
        })}
        testID="workout-compact-start"
      >
        <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: empty ? color.ink : color.accentBright }}>{empty ? 'Add' : 'Start'}</Text>
      </Pressable>
    </View>
  );
}

function RoutineCard({
  r,
  tag,
  error,
  onOpen,
  onStart,
  onMore,
  canDrag = false,
  fromLine = null,
}: {
  r: RoutineFull;
  tag: 'Next' | null;
  error: string | null;
  onOpen: () => void;
  onStart: () => void;
  onMore: () => void;
  /** Two routines or more in the folder: the bar at the top says press, hold and drag. */
  canDrag?: boolean;
  /** F438 part B: "You did these exercises on Monday." for a routine saved from a workout, until started once. */
  fromLine?: string | null;
}) {
  const empty = r.exercises.length === 0;
  return (
    <View style={{ backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: tag ? accentTint(0.45) : color.border, padding: space.md, gap: space.sm }}>
      {canDrag ? <DragGrip style={{ marginTop: -space.xs, marginBottom: -space.xs }} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.xs }}>
        <Pressable
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel={fromLine ? `${routineA11y(r, tag)}. ${fromLine}` : routineA11y(r, tag)}
          accessibilityHint="Shows the routine"
          style={{ flex: 1, minHeight: 48, justifyContent: 'center', gap: 2 }}
          testID="workout-routines-open"
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm }}>
            <Text style={{ flexShrink: 1, fontFamily: type.heading, fontSize: type.size.body, color: color.ink }}>{r.name}</Text>
            {tag ? <Badge label={tag} tone="accent" /> : null}
          </View>
          <Text numberOfLines={1} style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted }}>
            {exerciseLine(r)}
          </Text>
          {fromLine ? (
            <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary }}>{fromLine}</Text>
          ) : null}
        </Pressable>
        <MoreButton label={`More for ${r.name}`} onPress={onMore} />
      </View>
      <Pressable
        onPress={onStart}
        accessibilityRole="button"
        accessibilityLabel={empty ? `Add exercises to ${r.name}` : `Start routine ${r.name}`}
        style={({ pressed }) => ({
          minHeight: 48,
          paddingVertical: space.sm,
          paddingHorizontal: space.md,
          borderRadius: radius.md,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? color.accentSoft : empty ? 'transparent' : accentTint(0.1),
          borderWidth: 1,
          borderColor: empty ? color.borderStrong : color.accent,
        })}
        testID="workout-routines-start"
      >
        <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: empty ? color.ink : color.accentBright, textAlign: 'center' }}>
          {empty ? 'Add exercises' : 'Start routine'}
        </Text>
      </Pressable>
      <InlineError message={error} />
    </View>
  );
}

export function WorkoutRoutines({
  up,
  active,
  plan,
  refreshKey,
  startGuard,
  onStartEmpty,
  cardSize,
  onPickNext,
  onChanged,
  helpVideo,
  helpButton,
  makePlan,
}: {
  /** Where Up next comes from — for the "Following" / "Up next" and "Next" tags. */
  up: UpNextRef;
  /** A workout (or an edit) is open: "Start empty workout" hides; Resume is on the card above. */
  active: boolean;
  /** The followed plan's week (easy weeks), as the Up next card reads it. */
  plan: PlanNow | null;
  /** Read again when this changes (the tab's own refresh). */
  refreshKey: number;
  /** The tab's one start guard: Up next's Start and a routine's Start never run together. */
  startGuard: MutableRefObject<boolean>;
  onStartEmpty: () => void;
  /** F438: the body-part card's size (full on top for members who pick by body part; slim under Up next; null until the reads answer: nothing drawn). */
  cardSize: 'full' | 'slim' | null;
  /** F438: "Next" on the body-part card (opens Pick exercises). */
  onPickNext: () => void;
  /** Something that can change Up next was saved (follow, delete, a move…): read it again. */
  onChanged: () => void;
  /** R-1334: the Hindi workout video's row: once, under the body-part card, or under the two buttons of the short layout. */
  helpVideo?: ReactNode;
  /** R-1428: the small video button: in the body-part card's title line, or beside "Routines" once a routine is saved. */
  helpButton?: ReactNode;
  /** F649 (R-1406): what "We make your workout plan" needs: the finished workouts, the Profile's goal (null until read), and whether a read of the tab gave up. */
  makePlan: { finished: PlanCardInput['finished']; start: MakePlanStart | null; failedAt: number; onOpen: () => void };
}) {
  const router = useRouter();
  // R-946: one New routine per tap (see onNewRoutine).
  const newRoutineBusy = useRef(false);
  // R-1141: two quick taps on "Duplicate routine" make one copy (the menu still slides away when the copy is saved).
  const copying = useRef(false);
  const { fontScale } = useWindowDimensions();
  const stack = fontScale >= STACK_AT_FONT_SCALE;
  const startFromPlanDay = useActiveWorkout((s) => s.startFromPlanDay);
  const hydrate = useActiveWorkout((s) => s.hydrate);
  const saved = useFolderOpen((s) => s.open);
  const setOpen = useFolderOpen((s) => s.setOpen);
  // F649 (R-1406): the plan that was saved a moment ago, until this tab has read it.
  const savedId = useSavedPlan((s) => s.folderId);
  const savedFollow = useSavedPlan((s) => s.follow);
  const savedAt = useSavedPlan((s) => s.at);

  const [folders, setFolders] = useState<Folder[] | null>(null);
  // F438 lab: the short routine list shows every routine after "See all".
  const [showAll, setShowAll] = useState(false);
  /** When the newest read of the routines failed (ms); 0 = it was fine. */
  const [loadFailedAt, setLoadFailedAt] = useState(0);
  const loadFailed = loadFailedAt > 0;
  const [startError, setStartError] = useState<{ id: string; message: string } | null>(null);
  const [folderFor, setFolderFor] = useState<Folder | null>(null);
  const [routineFor, setRoutineFor] = useState<{ folder: Folder; routine: RoutineFull } | null>(null);
  const [easyFor, setEasyFor] = useState<Folder | null>(null);
  const [moveFor, setMoveFor] = useState<{ folder: Folder; routine: RoutineFull } | null>(null);
  const [naming, setNaming] = useState<{ mode: 'new' } | { mode: 'rename'; folder: Folder } | null>(null);
  const [picking, setPicking] = useState(false);
  const [sharing, setSharing] = useState<{ folder: string | null; routines: RoutineFull[] } | null>(null);
  // F438 part B (task 4.2): the "Monday’s workout" card is up (it takes the place of the empty line). F186's guided
  // first-routine card is no longer drawn here (owner question 1, pick A, 18 Dec 2026; its code stays).
  const [guideOn, setGuideOn] = useState(false);
  // F438 part B (task 4.1): routine id -> the day of the workout it was saved from, until it is started once.
  const [savedFrom, setSavedFrom] = useState<Record<string, string>>({});

  const reload = useCallback(() => {
    let alive = true;
    // Phone test run 38144864717: a read that failed for a moment at app start left
    // "Couldn't load your routines" up; it is tried again (300 ms, 1 s, 2.5 s) before that shows.
    readWithRetry(getWorkoutFolders, { wanted: () => alive })
      .then((list) => {
        if (!alive) return;
        setFolders(list);
        setLoadFailedAt(0);
        if (useFolderOpen.persist.hasHydrated()) useFolderOpen.getState().prune(list.map((f) => f.id));
      })
      .catch(() => {
        // Keep folders already on screen; with none, the section shows "Couldn't load".
        if (alive) setLoadFailedAt(Date.now());
      });
    return () => {
      alive = false;
    };
    // refreshKey: the tab asks for a fresh read (a new day, a change made here).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  useFocusEffect(reload);

  // F438 part B (tasks 4.1, design D4, D5): on each open, a save held from "Save as routine and finish" whose summary
  // never opened (the app was closed) is made now, once, with no card; then the "saved from a workout" days are read
  // and the routines started since are dropped from them.
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      void (async () => {
        const held = await takePendingRoutineSave();
        if (held) {
          try {
            const data = await getSessionSummary(held.sessionId);
            if (data) {
              await saveFirstRoutine(data, held.name);
              if (alive) {
                forgetWorkoutFolders();
                onChanged();
              }
            }
          } catch (e) {
            console.warn('[routines] pending save', e);
          }
        }
        const map = await readSavedFrom();
        const ids = Object.keys(map);
        const started = ids.length > 0 ? await startedRoutineIds(ids) : [];
        const kept = pruneSavedFrom(map, started);
        if (Object.keys(kept).length !== ids.length) await writeSavedFrom(kept);
        if (alive) setSavedFrom(kept);
      })().catch((e: unknown) => console.warn('[routines] could not read the saved-from days', e));
      return () => {
        alive = false;
      };
      // refreshKey: the tab asks for a fresh read; onChanged is the tab's stable callback.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshKey]),
  );
  // Still failed: read again when the app is back in front, or after the next save.
  useRereadWhenFailed(folders == null && loadFailed, reload);

  /** After a write: forget the kept list, read it and Up next again. */
  const changed = (): void => {
    forgetWorkoutFolders();
    onChanged();
  };

  // OWNER-INBOX #6: workout plans the member's gym sent arrive as folders (at most every 10 min).
  const gymLink = useGymShop((st) => st.link);
  // R-1136: the gym's pop-up said that a plan changed: ask again at once, also with this tab open under the pop-up.
  const planNews = useGymFresh((s) => s.workout_plan);
  useFocusEffect(
    useCallback(() => {
      // R-946: back on this screen, New routine may be tapped again.
      newRoutineBusy.current = false;
      let alive = true;
      const ask = (): void => {
        void syncGymPlans(gymLink).then((did) => {
          if (alive && did) changed();
        });
      };
      ask();
      // R-1136: the app comes back to the front with this tab open (the 10 minutes still count there).
      const front = AppState.addEventListener('change', (st) => {
        if (st === 'active') ask();
      });
      return () => {
        alive = false;
        front.remove();
      };
      // changed only calls stable setters and the tab's callback.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [gymLink, planNews]),
  );
  const openPlan = (): void => router.push('/plus');
  const failed = (title: string) => (e: unknown): void => {
    // R-721: Basic keeps up to 4 routines of the member's own: the store refused, the pop-up says why.
    if (!showIfRoutineLimit(e, openPlan)) void tell(title, 'Please try again.');
    changed();
  };

  // Two RN Modals swapping in the same frame can drop the second on Android.
  const after = (fn: () => void): void => {
    setFolderFor(null);
    setRoutineFor(null);
    setPicking(false);
    setTimeout(fn, SHEET_SWAP_MS);
  };

  const list = folders ?? [];

  // ------------------------------------------------------------ actions

  const onNewRoutine = async (folderId: string | null): Promise<void> => {
    // R-721 (owner, 30 Nov 2026): Basic keeps up to 4 routines of the member's own (gym routines never count);
    // the store refuses past that and the pop-up says why. MettleUp Plus has no limit.
    // R-946: a double tap made two "New routine"s. The guard holds while the first is made and, once the editor
    // opens, until this screen is back in front (the focus effect above lets go).
    // (Not runGuarded: it logs every refusal as a failure, and the Basic limit is an expected answer.)
    if (newRoutineBusy.current) return;
    newRoutineBusy.current = true;
    try {
      // RP-08: no folder given → "My routines" (not followed), never the plan by itself.
      const id = await createRoutine({ name: 'New routine', dayType: 'full', folderId });
      forgetWorkoutFolders();
      if (folderId) setOpen(folderId, true);
      router.push(`/routines/${id}`);
    } catch (e) {
      newRoutineBusy.current = false;
      if (showIfRoutineLimit(e, openPlan)) return;
      void tell('Could not create routine', 'Please try again.');
    }
  };

  const onNewRoutineButton = (): void => {
    tap();
    const target = newRoutineTarget(list);
    if (target.kind === 'ask') setPicking(true);
    else void onNewRoutine(target.folderId);
  };

  const onStartRoutine = (r: RoutineFull): void => {
    if (r.exercises.length === 0) {
      router.push(`/routines/${r.id}`);
      return;
    }
    void runGuarded(
      startGuard,
      async () => {
        setStartError(null);
        // A workout saved before Android closed the app loads first — Start must not replace it.
        await hydrate();
        // LW-24: a workout already open is never a dead end: Resume it, or discard it and start this.
        if ((await askAboutOpenWorkout()) === 'resume') {
          openActiveWorkout(router);
          return;
        }
        await startFromPlanDay(r.id);
        openActiveWorkout(router);
      },
      () => setStartError({ id: r.id, message: START_FAILED }),
    );
  };

  const moveFolder = (f: Folder, dir: -1 | 1): void => {
    const order = movedFolderOrder(list, f.id, dir);
    if (!order) return;
    // Show the new order at once (the followed folder stays first); a failed save says so.
    const lead = list.filter((x) => x.following);
    const byId = new Map(list.map((x) => [x.id, x]));
    setFolders([...lead, ...order.flatMap((id) => (byId.has(id) ? [byId.get(id) as Folder] : []))]);
    reorderFolders(order).then(changed, failed('Could not save the new order'));
  };

  /** A new order for a folder's routines (Move up / down, or a drag): shown at once, then saved. */
  const reorderWithin = (f: Folder, order: string[]): void => {
    const byId = new Map(f.routines.map((x) => [x.id, x]));
    const routines = order.flatMap((id) => (byId.has(id) ? [byId.get(id) as RoutineFull] : []));
    if (routines.length !== f.routines.length) return;
    setFolders(list.map((x) => (x.id === f.id ? { ...x, routines } : x)));
    // RP-07: in the followed folder the order IS the rotation — Up next reads it again.
    reorderRoutines(order).then(changed, failed('Could not save the new order'));
  };

  const moveWithin = (f: Folder, r: RoutineFull, dir: -1 | 1): void => {
    const order = movedRoutineOrder(f.routines, r.id, dir);
    if (!order) return;
    const byId = new Map(f.routines.map((x) => [x.id, x]));
    const routines = order.flatMap((id) => (byId.has(id) ? [byId.get(id) as RoutineFull] : []));
    setFolders(list.map((x) => (x.id === f.id ? { ...x, routines } : x)));
    // RP-07: in the followed folder the order IS the rotation — Up next reads it again.
    reorderRoutines(order).then(changed, failed('Could not save the new order'));
  };

  const onFolderAction = (f: Folder, action: FolderAction): void => {
    switch (action) {
      case 'rename':
        after(() => setNaming({ mode: 'rename', folder: f }));
        return;
      case 'add':
        after(() => void onNewRoutine(f.id));
        return;
      case 'share':
        after(() => setSharing({ folder: f.name, routines: f.routines }));
        return;
      case 'moveUp':
      case 'moveDown':
        setFolderFor(null);
        moveFolder(f, action === 'moveUp' ? -1 : 1);
        return;
      case 'easy':
        after(() => setEasyFor(f));
        return;
      case 'follow':
        setFolderFor(null);
        setOpen(f.id, true);
        followFolder(f.id, todayISO()).then(changed, failed('Could not follow'));
        return;
      case 'unfollow':
        after(() => {
          void askConfirm({
            title: `Stop following '${f.name}'?`,
            body: 'Up next then comes from the routine you did most recently. Following it again starts its weeks from that day.',
            confirmLabel: 'Stop following',
          }).then((ok) => {
            if (ok) unfollowFolder(f.id).then(changed, failed('Could not save'));
          });
        });
        return;
      case 'delete':
        after(() => {
          const q = deleteFolderQuestion(f);
          void askConfirm({ title: q.title, body: q.body, confirmLabel: 'Delete', destructive: true }).then((ok) => {
            if (ok) deleteFolder(f.id).then(changed, failed('Delete failed'));
          });
        });
        return;
    }
  };

  const onRoutineAction = (f: Folder, r: RoutineFull, action: RoutineAction): void => {
    switch (action) {
      case 'share':
        after(() => setSharing({ folder: null, routines: [r] }));
        return;
      case 'duplicate':
        setRoutineFor(null);
        // RP-08: the copy stays in its folder — unless that is the followed plan, then it goes
        // to "My routines" so Up next's rotation never changes by itself.
        void runGuarded(
          copying,
          () =>
            holdAtLeast(
              700,
              duplicateRoutine(r.id).then(async (newId) => {
                const to = await folderOfRoutine(newId).catch(() => null);
                changed();
                if (to && to.id !== f.id) {
                  setOpen(to.id, true);
                  void tell('Copy saved', `"${r.name} (copy)" is in ${to.name}, so your plan stays as it is.`);
                }
              }, failed('Duplicate failed')),
            ).then(() => undefined),
          () => undefined,
        );
        return;
      case 'edit':
        setRoutineFor(null);
        router.push(`/routines/${r.id}`);
        return;
      case 'moveUp':
      case 'moveDown':
        setRoutineFor(null);
        moveWithin(f, r, action === 'moveUp' ? -1 : 1);
        return;
      case 'moveTo':
        after(() => setMoveFor({ folder: f, routine: r }));
        return;
      case 'delete':
        after(() => {
          const q = deleteRoutineQuestion(r);
          void askConfirm({ title: q.title, body: q.body, confirmLabel: 'Delete', destructive: true }).then((ok) => {
            if (ok) deleteRoutine(r.id).then(changed, failed('Delete failed'));
          });
        });
        return;
    }
  };

  // ------------------------------------------------------------ view

  const buttons = (
    <View style={{ flexDirection: stack ? 'column' : 'row', gap: space.md }}>
      <TileButton half={!stack} label="New routine" icon="list" onPress={onNewRoutineButton} testID="workout-new-routine" />
      <TileButton half={!stack} label="Find a plan" icon="search" a11y="Find a plan" onPress={() => router.push('/programs')} />
    </View>
  );

  const easyFolder = easyFor;
  const easyFollowed = easyFolder?.following === true;

  const fullSize = withRoutines(cardSize, folders ? countRoutines(folders) : null, folders == null && loadFailed);
  // F649 (R-1406, design D1, D14): "We make your workout plan" above the full body-part card. Right after a plan is
  // saved both cards wait until this tab has read it (and, when followed, that a plan is followed).
  const landed = (folders ?? []).some((f) => f.id === savedId) && (!savedFollow || cardSize === 'slim');
  const landing = planLanding({ savedId, savedAt, landed, failedAt: Math.max(loadFailedAt, makePlan.failedAt) });
  useEffect(() => {
    if (savedId != null && !landing) useSavedPlan.getState().seen();
  }, [savedId, landing]);
  const makeCard = planCard({
    size: fullSize,
    routines: folders ? countRoutines(folders) : null,
    active,
    finished: makePlan.finished,
    startKnown: makePlan.start != null,
    landing,
  });
  const bodySize = makeCard === 'wait' ? null : fullSize;
  // F438 lab (owner direction 19 Dec 2026): 2 saved routines or more -> routines first, body parts in one closed row.
  const allRoutines = folders ? folders.flatMap((f) => f.routines) : [];
  // F438 plan B (owner, 19 Dec 2026: "its the plan we finalized"; "we are mixing two different journeys"): one WHOLE
  // Routines section (heading, routine rows, the link, New routine and Find a plan; the folders only after the link).
  // "Train by body part" is one closed row: above it with 1 routine, after the whole section with 2 or more.
  const layout = routinesLayout(bodySize, allRoutines.length, active);
  const tidy = layout !== 'none';
  const shownRoutines = showAll ? allRoutines : allRoutines.slice(0, ROUTINES_FIRST_CAP);

  return (
    <View style={{ gap: space.lg }}>
      {/* F438 (owner yes 19 Dec 2026, R-1103 #13): with 1 saved routine or more, the short card, so the first routine shows. */}
      {makeCard === 'show' && makePlan.start ? (
        <MakePlanCard line={planCardLine(makePlan.start.goal, makePlan.start.askGoal)} onOpen={makePlan.onOpen} />
      ) : null}
      {!active && bodySize && !tidy ? <BodyPartCard size={bodySize} onNext={onPickNext} onStartEmpty={onStartEmpty} underPlan={makeCard === 'show'} help={helpButton} /> : null}
      {!active && bodySize && !tidy ? helpVideo : null}
      {layout === 'bodyFirst' ? <BodyPartCard size="closed" onNext={onPickNext} onStartEmpty={onStartEmpty} /> : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginTop: space.xs }}>
        <WholeWordsText accessibilityRole="header" style={{ flexShrink: 1, fontFamily: type.display, fontSize: type.size.h2, color: color.ink }}>
          Routines
        </WholeWordsText>
        {!active && bodySize && tidy ? helpButton : null}
        {tidy ? (
          <Pressable
            onPress={() => {
              tap();
              setShowAll((v) => !v);
            }}
            accessibilityRole="button"
            accessibilityState={{ expanded: showAll }}
            accessibilityLabel={showAll ? 'Show less' : allRoutines.length > ROUTINES_FIRST_CAP ? `See all ${allRoutines.length} routines` : 'See folders'}
            style={({ pressed }) => ({ minHeight: 48, marginLeft: 'auto', justifyContent: 'center', paddingHorizontal: space.xs, opacity: pressed ? 0.6 : 1 })}
            testID="workout-compact-see-all"
          >
            <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.accentBright }}>{showAll ? 'Show less' : allRoutines.length > ROUTINES_FIRST_CAP ? `See all ${allRoutines.length}` : 'See folders'}</Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => {
            tap();
            setNaming({ mode: 'new' });
          }}
          accessibilityRole="button"
          accessibilityLabel="New folder"
          style={({ pressed }) => ({ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
          testID="workout-routines-new-folder"
        >
          <FolderPlus />
        </Pressable>
      </View>

      {tidy && !showAll ? (
        <View style={{ backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, overflow: 'hidden' }}>
          {shownRoutines.map((r, i) => (
            <CompactRoutine
              key={r.id}
              r={r}
              first={i === 0}
              onOpen={() => router.push(`/routines/view/${r.id}`)}
              onStart={() => onStartRoutine(r)}
              fromLine={savedFrom[r.id] ? savedFromLine(savedFrom[r.id], todayISO()) : null}
            />
          ))}
        </View>
      ) : null}
      {tidy ? <InlineError message={startError ? startError.message : null} /> : null}

      {buttons}
      {!active && bodySize && tidy ? helpVideo : null}

      {/* F438 part B: no routines of their own and a workout not saved: "Monday’s workout", Do it again / Save as routine. */}
      <NotSavedCard active={active} refreshKey={refreshKey} onStartEmpty={onStartEmpty} onSaved={changed} onOpenPlus={openPlan} onShows={setGuideOn} />

      {tidy && !showAll ? null : folders == null && loadFailed ? (
        <LoadError what="your routines" onRetry={reload} />
      ) : folders == null ? (
        <View style={{ gap: space.md }}>
          <Skeleton width="100%" height={48} radius={radius.md} />
          <Skeleton width="100%" height={48} radius={radius.md} />
        </View>
      ) : folders.length === 0 ? (
        guideOn ? null : <Text style={{ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 19, color: color.inkSecondary }}>
          No routines yet. Make your own, or explore ready programs.
        </Text>
      ) : (
        <View style={{ gap: space.xs }}>
          {folders.map((f) => {
            const tag = folderTag(f, up);
            const open = isFolderOpen(saved, f, up, folders.length);
            const from = f.settings.fromGym;
            // R-1136: the newest version of the gym's plan kept what the member changed.
            const kept = from && !from.gone ? keptLine(from.keptIn, f.routines) : null;
            return (
              <View key={f.id} style={{ gap: space.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
                  <Pressable
                    onPress={() => {
                      tap();
                      setOpen(f.id, !open);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: open }}
                    accessibilityLabel={folderA11y(f, open, tag, kept)}
                    style={{ flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.sm }}
                    testID="workout-routines-button"
                  >
                    <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
                      <Icon name="chevron-right" size={18} color={color.inkSecondary} />
                    </View>
                    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm }}>
                      <Text numberOfLines={2} style={{ flexShrink: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.inkSecondary }}>
                        {folderTitle(f)}
                      </Text>
                      {tag ? <Badge label={tag} tone="accent" /> : null}
                      {f.settings.fromGym ? (
                        <Text style={{ flexBasis: '100%', fontFamily: type.body, fontSize: type.size.caption, color: f.settings.fromGym.gone ? color.inkMuted : color.accentBright }}>
                          {fromGymLine(f.settings.fromGym)}
                        </Text>
                      ) : null}
                      {kept ? (
                        <Text style={{ flexBasis: '100%', fontFamily: type.body, fontSize: type.size.caption, color: color.accentBright }}>{kept}</Text>
                      ) : null}
                    </View>
                  </Pressable>
                  <MoreButton label={`More for ${f.name}`} onPress={() => setFolderFor(f)} />
                </View>
                {open ? (
                  f.routines.length === 0 ? (
                    <Pressable
                      onPress={() => void onNewRoutine(f.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Add new routine to ${f.name}`}
                      style={({ pressed }) => ({
                        minHeight: 48,
                        borderRadius: radius.md,
                        borderWidth: 1,
                        borderStyle: 'dashed',
                        borderColor: color.borderStrong,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: space.sm,
                        opacity: pressed ? 0.7 : 1,
                        marginBottom: space.sm,
                      })}
                      testID="workout-routines-add-new-routine-to"
                    >
                      <Icon name="plus" size={18} color={color.accent} />
                      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>Add new routine</Text>
                    </Pressable>
                  ) : (
                    <DragList
                      items={f.routines}
                      gap={space.md}
                      style={{ marginBottom: space.sm }}
                      onReorder={(ids) => reorderWithin(f, ids)}
                      renderItem={(r) => (
                        <RoutineCard
                          r={r}
                          tag={routineTag(r, up)}
                          error={startError?.id === r.id ? startError.message : null}
                          onOpen={() => router.push(`/routines/view/${r.id}`)}
                          onStart={() => onStartRoutine(r)}
                          onMore={() => setRoutineFor({ folder: f, routine: r })}
                          canDrag={f.routines.length > 1}
                          fromLine={savedFrom[r.id] ? savedFromLine(savedFrom[r.id], todayISO()) : null}
                        />
                      )}
                    />
                  )
                ) : null}
              </View>
            );
          })}
        </View>
      )}
      {layout === 'routinesFirst' ? <BodyPartCard size="closed" onNext={onPickNext} onStartEmpty={onStartEmpty} /> : null}

      {/* a folder's ⋯ */}
      <TrackerSheet visible={folderFor != null} title={folderFor?.name ?? ''} subtitle={folderFor ? countWord(folderFor.routines.length, 'routine') : undefined} onClose={() => setFolderFor(null)}>
        {folderFor ? (
          <View style={{ gap: 2 }}>
            {folderMenu({ ...folderFor, easyOn: !!folderFor.settings.easy }, list).map((m) => (
              <SheetRow
                key={m.action}
                label={m.label}
                value={m.value}
                danger={m.danger}
                leading={<FolderMenuGlyph action={m.action} />}
                onPress={() => onFolderAction(folderFor, m.action)}
              />
            ))}
          </View>
        ) : null}
      </TrackerSheet>

      {/* a routine's ⋯ */}
      <TrackerSheet visible={routineFor != null} title={routineFor?.routine.name ?? ''} onClose={() => setRoutineFor(null)}>
        {routineFor ? (
          <View style={{ gap: 2 }}>
            {routineMenu(routineFor.folder, routineFor.routine.id, list).map((m) => (
              <SheetRow
                key={m.action}
                label={m.label}
                danger={m.danger}
                leading={<RoutineMenuGlyph action={m.action} />}
                onPress={() => onRoutineAction(routineFor.folder, routineFor.routine, m.action)}
              />
            ))}
          </View>
        ) : null}
      </TrackerSheet>

      {/* Easy weeks… (the folder menu's rows from before, unchanged) */}
      <TrackerSheet
        visible={easyFolder != null}
        title="Easy weeks"
        subtitle="Half the sets, the same weights. Kept out of your records."
        onClose={() => setEasyFor(null)}
      >
        {easyFolder ? (
          <View style={{ gap: 2 }}>
            <SheetRow
              label="Easy week every 6 weeks"
              value={easyFolder.settings.easy ? 'On' : 'Off'}
              leading={<Icon name="heart" size={18} color={color.accent} />}
              onPress={() => {
                const f = easyFolder;
                setEasyFor(null);
                setEasyWeeks(f, !f.settings.easy).then(changed, failed('Could not save'));
              }}
            />
            {easyFollowed && easyFolder.settings.easy && plan && !plan.easy ? (
              <SheetRow
                label="Take an easy week now"
                value="7 days from today"
                leading={<Icon name="heart" size={18} color={color.accent} />}
                onPress={() => {
                  const f = easyFolder;
                  setEasyFor(null);
                  moveEasyWeek(f, 'now').then(changed, failed('Could not save'));
                }}
              />
            ) : null}
            {easyFollowed && plan?.easy ? (
              <SheetRow
                label="Train normally this week"
                leading={<Icon name="dumbbell" size={18} color={color.accent} />}
                onPress={() => {
                  const f = easyFolder;
                  setEasyFor(null);
                  moveEasyWeek(f, 'skip').then(changed, failed('Could not save'));
                }}
              />
            ) : null}
          </View>
        ) : null}
      </TrackerSheet>

      {/* Move to folder… (stands in for dragging a routine into another folder) */}
      <TrackerSheet
        visible={moveFor != null}
        title="Move to folder"
        subtitle={moveFor?.routine.name}
        onClose={() => setMoveFor(null)}
      >
        {moveFor ? (
          <ScrollView style={{ maxHeight: 400 }} nestedScrollEnabled contentContainerStyle={{ gap: 2 }}>
            {moveTargets(list, moveFor.folder.id).map((t) => (
              <SheetRow
                key={t.id}
                label={t.name}
                value={t.following ? 'Your plan' : countWord(t.routines.length, 'routine')}
                leading={<Icon name={t.following ? 'check' : 'list'} size={18} color={color.accent} />}
                onPress={() => {
                  const r = moveFor.routine;
                  setMoveFor(null);
                  setOpen(t.id, true);
                  moveRoutine(r.id, t.id).then(changed, failed('Could not move'));
                }}
              />
            ))}
          </ScrollView>
        ) : null}
      </TrackerSheet>

      {/* New routine with 2+ folders (or one followed): which folder — RP-08 */}
      <FolderPickerSheet
        visible={picking}
        title="Where should the routine go?"
        folders={list}
        onClose={() => setPicking(false)}
        onPick={(folderId) => after(() => void onNewRoutine(folderId))}
      />

      <NameSheet
        visible={naming != null}
        title={naming?.mode === 'rename' ? 'Rename folder' : 'New folder'}
        initial={naming?.mode === 'rename' ? naming.folder.name : ''}
        placeholder="Folder name"
        action={naming?.mode === 'rename' ? 'Save name' : 'Create folder'}
        onClose={() => setNaming(null)}
        onSave={(name) => {
          const n = naming;
          setNaming(null);
          if (!n) return;
          const job = n.mode === 'rename' ? renameFolder(n.folder.id, name) : createFolder(name).then((id) => setOpen(id, true));
          job.then(changed, failed('Could not save'));
        }}
      />

      <ShareRoutineSheet visible={sharing != null} folder={sharing?.folder ?? null} routines={sharing?.routines ?? []} onClose={() => setSharing(null)} />
    </View>
  );
}

function FolderMenuGlyph({ action }: { action: FolderAction }) {
  const c = action === 'delete' ? color.criticalText : color.accent;
  switch (action) {
    case 'rename':
      return <Glyph name="pencil" size={18} color={c} />;
    case 'add':
      return <Icon name="plus" size={18} color={c} />;
    case 'share':
      return <Glyph name="share" size={18} color={c} />;
    case 'moveUp':
      return <Glyph name="chevron-up" size={18} color={c} />;
    case 'moveDown':
      return <Glyph name="chevron-down" size={18} color={c} />;
    case 'easy':
      return <Icon name="heart" size={18} color={c} />;
    case 'follow':
      return <Icon name="check" size={18} color={c} />;
    case 'unfollow':
      return <Icon name="close" size={18} color={c} />;
    case 'delete':
      return <Glyph name="trash" size={18} color={c} />;
  }
}

function RoutineMenuGlyph({ action }: { action: RoutineAction }) {
  const c = action === 'delete' ? color.criticalText : color.accent;
  switch (action) {
    case 'share':
      return <Glyph name="share" size={18} color={c} />;
    case 'duplicate':
      return <Glyph name="list" size={18} color={c} />;
    case 'edit':
      return <Glyph name="pencil" size={18} color={c} />;
    case 'moveUp':
      return <Glyph name="chevron-up" size={18} color={c} />;
    case 'moveDown':
      return <Glyph name="chevron-down" size={18} color={c} />;
    case 'moveTo':
      return <Glyph name="swap" size={18} color={c} />;
    case 'delete':
      return <Glyph name="trash" size={18} color={c} />;
  }
}
