/**
 * Active workout — the live logging screen (full-screen over the tabs).
 *
 * Phase 1: the left button now MINIMISES (the workout keeps running; a bar above
 * the tabs brings it back) and "Discard workout" moves to a quiet link under the
 * exercises, as in Hevy. A new record pops up at the top. Supersets scroll to the
 * next exercise. Finishing a changed routine workout offers to update the routine.
 */
import { useKeepAwake } from 'expo-keep-awake';
import { useFocusEffect, useIsFocused, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import type { ScrollView as ScrollViewType } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DangerLink } from '@/components/DangerLink';
import { EmptyState, GhostButton, Icon, IconButton, PrimaryButton, Screen, askConfirm } from '@/components/ui';
import { UndoBarSpot } from '@/components/UndoBarSpot';
import { nearWorkoutSaved } from '@/shop/nearCheckInRun';
import { NearLine } from '@/shop/NearLine';
import { useDashboard } from '@/store/dashboardStore';
import { color, radius, space, type } from '@/theme/tokens';


import { SessionGoneError } from '@/tracker/db/sessionEdit';
import { EditSessionHeader } from '@/tracker/components/EditSessionHeader';
import { WorkoutPhotos } from '@/tracker/components/WorkoutPhotos';
import { EasyWeekNote } from '@/tracker/components/EasyWeekNote';
import { WatchStartCard } from '@/tracker/components/WatchStartCard';
import { ElapsedClock } from '@/tracker/components/ElapsedClock';
import { LiveTotal } from '@/tracker/components/LiveTotal';
import { liveTotalDateISO, liveTotalShowsFor } from '@/tracker/services/liveTotal';
import { buttonLabel, headerScrolls } from '@/tracker/lib/narrowWindow';
import { EntryBar, useEntryBar } from '@/tracker/components/EntryBar';
import { DragList, type DragWrap } from '@/tracker/components/DragList';
import { autoScrollStep, edgeSpeed } from '@/tracker/lib/dragOrder';
import { scrollIntoSight } from '@/tracker/lib/scrollIntoSight';
import { ExerciseLogCard } from '@/tracker/components/ExerciseLogCard';
import { RecordToast } from '@/tracker/components/RecordToast';
import { RestTimerBar } from '@/tracker/components/RestTimerBar';
import { Glyph } from '@/tracker/components/TrackerGlyph';
import { FeedbackHeaderButton } from '@/components/feedback/FeedbackButton';
import { FinishSheet, type FinishChoice } from '@/tracker/components/FinishSheet';
import { SheetRow, TrackerSheet } from '@/tracker/components/TrackerSheet';
import { PAUSE_WORDS, type PauseState } from '@/tracker/services/workoutPause';
import { getRoutine } from '@/tracker/db/routineRepo';
import { autoSpanText, COUNT_IT, defaultWorkoutName, editLeftOutText, idlePauseNote, untickedSavedCounts } from '@/tracker/services/finishCheck';
import { prefillLine, readRemembered, showPrefillLine, START_BLANK, START_BLANK_A11Y } from '@/tracker/services/emptyWorkoutMemory';
import { copiedText } from '@/tracker/services/setEntry';
import { bounceEmptyWorkout } from '@/tracker/services/workoutStart';
import { holdRoutineOffer, holdRoutineSave, routineUpdateOffer } from '@/tracker/services/routineOffer';
import { finishSaveChoice, type FinishSaveChoice } from '@/tracker/services/finishSaveChoice';
import { holdTargetsMet, workoutTargetsMet } from '@/tracker/services/targetsMet';
import { ensureRestAlertPermission } from '@/tracker/services/workoutAlerts';
import { phoneUses24Hour } from '@/tracker/services/restCard';
import { loadTargets, querySignature, targetQuery, useTargets } from '@/tracker/store/targetStore';
import { useUnits } from '@/lib/useUnits';
import { goBack } from '@/lib/goBack';
import { draftToRichSets, hasWorkingSet, withoutUntickedSaved } from '@/tracker/services/draftSets';
import { resumeExerciseKey } from '@/tracker/lib/resumeExercise';
import { isCorrecting, useActiveWorkout } from '@/tracker/store/activeWorkoutStore';
import { showsFirstSetHint } from '@/tracker/lib/firstSetHint';
import { getWorkoutCounts } from '@/tracker/services/upNextService';
import { todayISO } from '@/lib/date';
import { useRestTimer } from '@/tracker/store/restTimerStore';
import { useTrackerPrefs } from '@/tracker/store/trackerPrefsStore';
import { usePlateSetupFor } from '@/tracker/store/plateSetupStore';
import { gymPlatesFor } from '@/tracker/services/plateMath';
import { useWorkoutUi } from '@/tracker/store/workoutUiStore';
import { tell } from '@/lib/tell';
import { usePinnedBarEnd } from '@/components/ui/Screen';

/**
 * Finish before any set is logged: a calm neutral pill with readable words (design critique,
 * Oct 2026). The orange button at 45 % opacity read as dark brown on brown, well under 4.5:1.
 * Grey text on the raised surface is about 7.7:1. Not a button yet, so nothing happens on a tap;
 * a screen reader hears it as a dimmed button with its words.
 */
function NotYetButton({ label }: { label: string }) {
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityState={{ disabled: true }}
      accessibilityLabel={label}
      style={{
        // R-1047: 56 dp, as the Finish button it stands in for at the end of the list.
        minHeight: 56,
        paddingVertical: space.sm,
        paddingHorizontal: space.xxl,
        borderRadius: radius.pill,
        backgroundColor: color.surfaceRaised,
        borderWidth: 1,
        borderColor: color.border,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.sm,
      }}
    >
      <Icon name="check" size={19} color={color.inkSecondary} />
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={{ flexShrink: 1, fontFamily: type.bodyBold, fontSize: 16, letterSpacing: 0.2, color: color.inkSecondary }}
      >
        {label}
      </Text>
    </View>
  );
}

export default function ActiveWorkoutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // R-934: the phone's bottom bar room this page keeps itself (0 where the round button's strip holds it).
  // TF-030: the pinned bar ends flush on R-872's strip (it keeps its own gap); else above the bar.
  const barEnd = usePinnedBarEnd();

  const active = useActiveWorkout((s) => s.active);
  const startedAt = useActiveWorkout((s) => s.startedAt);
  const planDayId = useActiveWorkout((s) => s.planDayId);
  // A Repeat of a routine's workout carries the routine's id without a plan day (A5, 13 Oct audit).
  const routineId = useActiveWorkout((s) => s.routineId);
  const ownRoutineId = planDayId || routineId || null;
  const workoutName = useActiveWorkout((s) => s.workoutName);
  // Phase 4: an easy week of the followed plan (half the sets, the same weights).
  const easyWeek = useActiveWorkout((s) => s.easyWeek);
  // Phase 4: members who log RPE see this plan week's effort on the Target.
  const logsRpe = useTrackerPrefs((s) => s.advancedSets);
  // "Previous values" (Settings → Workouts): the choice this workout started with (13 Oct 2026
  // review fix: frozen, so the Target reads the same workouts as PREVIOUS); an older draft
  // without one follows the setting.
  const settingPreviousFrom = useTrackerPrefs((s) => s.previousFrom);
  const frozenPreviousFrom = useActiveWorkout((s) => s.previousFrom);
  const previousFrom = frozenPreviousFrom ?? settingPreviousFrom;
  const exercises = useActiveWorkout((s) => s.exercises);
  const committing = useActiveWorkout((s) => s.committing);
  // 15 Oct 2026 (pause the workout, as Hevy): tap the duration → "Pause Workout Timer".
  const pausedAt = useActiveWorkout((s) => s.pausedAt);
  const pausedTotalMs = useActiveWorkout((s) => s.pausedTotalMs);
  const pauses = useActiveWorkout((s) => s.pauses);
  const pause = useMemo<PauseState>(() => ({ pausedAt, pausedTotalMs, pauses }), [pausedAt, pausedTotalMs, pauses]);
  const paused = pausedAt != null;
  const pausedAuto = useActiveWorkout((s) => s.pausedAuto);
  const autoSpan = useActiveWorkout((s) => s.autoSpan);
  const countAutoPause = useActiveWorkout((s) => s.countAutoPause);
  // R-436: the "Start blank" line (emptyWorkoutMemory.showPrefillLine).
  const prefillShown = useActiveWorkout((s) => showPrefillLine(s));
  const clearEmptyPrefill = useActiveWorkout((s) => s.clearEmptyPrefill);
  // F438 (owner pick A): the line names the day of the remembered workout ("We added the exercises you did on Monday.").
  const [prefillAt, setPrefillAt] = useState<number | null>(null);
  useEffect(() => {
    if (!prefillShown) return undefined;
    let alive = true;
    readRemembered()
      .then((w) => {
        if (alive && w) setPrefillAt(w.at);
      })
      .catch((e: unknown) => console.warn('[ForgeErr] remembered workout: its day could not be read', e));
    return () => {
      alive = false;
    };
  }, [prefillShown]);
  const pauseNote = pausedAuto && pausedAt != null ? idlePauseNote(pausedAt, Date.now(), phoneUses24Hour()) : PAUSE_WORDS.note;
  const pauseWorkout = useActiveWorkout((s) => s.pauseWorkout);
  const resumeWorkout = useActiveWorkout((s) => s.resumeWorkout);
  const [timerMenu, setTimerMenu] = useState(false);
  const finish = useActiveWorkout((s) => s.finish);
  const discard = useActiveWorkout((s) => s.discard);
  // Phase W4 — the same screen doubles as the editor for a saved workout.
  const editingSessionId = useActiveWorkout((s) => s.editingSessionId);
  const editDateISO = useActiveWorkout((s) => s.editDateISO);
  const editNotes = useActiveWorkout((s) => s.editNotes);
  const dayType = useActiveWorkout((s) => s.dayType);
  const setEditDate = useActiveWorkout((s) => s.setEditDate);
  const setEditDayType = useActiveWorkout((s) => s.setEditDayType);
  const setEditNotes = useActiveWorkout((s) => s.setEditNotes);
  const setEditDuration = useActiveWorkout((s) => s.setEditDuration);
  const editEndedAt = useActiveWorkout((s) => s.editEndedAt);
  // Phase 3 packet C: "Log a past workout" uses this same editor for a NEW workout.
  const pastLog = useActiveWorkout((s) => s.pastLog);
  const setEditStartTime = useActiveWorkout((s) => s.setEditStartTime);
  const editOriginalDateISO = useActiveWorkout((s) => s.editOriginalDateISO);
  const saveEdits = useActiveWorkout((s) => s.saveEdits);
  const lastDeleted = useActiveWorkout((s) => s.lastDeleted);
  const undoDelete = useActiveWorkout((s) => s.undoDelete);
  const dismissUndo = useActiveWorkout((s) => s.dismissUndo);
  // "Copy to sets below" (the entry bar): its Undo.
  const lastCopy = useActiveWorkout((s) => s.lastCopy);
  const undoCopy = useActiveWorkout((s) => s.undoCopy);
  const dismissCopy = useActiveWorkout((s) => s.dismissCopy);
  // R-637 round 2 (finding 13): a picked rest says what was kept, with Undo.
  const lastRest = useActiveWorkout((s) => s.lastRest);
  const undoRest = useActiveWorkout((s) => s.undoRest);
  const dismissRest = useActiveWorkout((s) => s.dismissRest);
  // The entry bar on the keyboard (a set box has the cursor). It shows only while the keyboard is open.
  // R-1047 (13 Dec 2026): Finish is no longer in a bottom bar; it sits at the end of the list.
  const entry = useEntryBar();
  const loadRestDefault = useRestTimer((s) => s.loadDefault);
  const defaultRestSec = useRestTimer((s) => s.defaultSec);
  // R-1047: the bottom bar keeps its top gap only while something is in it (a rest, an undo line, the entry bar).
  const resting = useRestTimer((s) => s.endsAt != null);

  // Phase 2 (LW-02): Finish opens a calm sheet first; nothing is saved until it says so.
  const [finishOpen, setFinishOpen] = useState(false);
  // F438 part B (design D11): the save choice and the routine's name, worked out on the Finish tap before the sheet
  // opens and fixed while it is open.
  const [saveOffer, setSaveOffer] = useState<FinishSaveChoice>({ saveChoice: false, defaultName: null });
  const opening = useRef(false);
  // LW-10: the routine's own name is the workout's default name — also on a Repeat of a
  // routine's workout (13 Oct 2026 audit, A5: it asked a name there).
  const [routineName, setRoutineName] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setRoutineName(null);
    if (ownRoutineId) {
      void getRoutine(ownRoutineId)
        .then((r) => {
          if (alive) setRoutineName(r?.name ?? null);
        })
        .catch(() => undefined);
    }
    return () => {
      alive = false;
    };
  }, [ownRoutineId]);

  // Keep the screen awake and load the rest-timer default while logging. The rest
  // timer is NOT cleared on leaving this screen any more — minimising keeps it
  // running; the presence service clears it when the workout actually ends.
  useKeepAwake();
  useEffect(() => {
    void loadRestDefault();
  }, [loadRestDefault]);

  // First workout: ask for notification permission (rest alerts on a locked phone).
  useEffect(() => {
    if (!editingSessionId && !pastLog) void ensureRestAlertPermission();
  }, [editingSessionId, pastLog]);

  // Tell the notification handler this screen is already open (no duplicate push).
  useEffect(() => {
    useWorkoutUi.getState().setScreenOpen(true);
    return () => useWorkoutUi.getState().setScreenOpen(false);
  }, []);

  // Superset hand-off: bring the next exercise into view.
  const scrollRef = useRef<ScrollViewType>(null);
  const cardY = useRef<Record<string, number>>({});
  // A newly added exercise: bring its card into view once it has a position (the list
  // never scrolled, so a fourth card landed below the fold, out of sight).
  const knownKeys = useRef<Set<string> | null>(null);
  const scrollToNew = useRef<string | null>(null);
  // R-145 (owner, 27 Oct 2026): coming back to a live workout ("Resume workout", the workout bar,
  // the notification) opens on the exercise in progress, not the top. Worked out once, on opening.
  const resumeTo = useRef<string | null | undefined>(undefined);
  if (resumeTo.current === undefined) {
    const st = useActiveWorkout.getState();
    resumeTo.current = isCorrecting(st) ? null : resumeExerciseKey(st.exercises);
  }
  useEffect(() => {
    const keys = exercises.map((e) => e.key);
    const known = knownKeys.current;
    if (known) {
      // R-436/R-444 (0.77.0 UAT pictures rel-r444-11, rel-r436-a1): the remembered empty-workout cards land
      // just after the screen opens; they are not the member's own add, so the list stays at the top with
      // "We added the exercises you did on <day>." in view (it scrolled to the last card).
      const pre = new Set(useActiveWorkout.getState().emptyPrefill ?? []);
      const added = keys.filter((k) => !known.has(k) && !pre.has(k));
      if (added.length > 0) scrollToNew.current = added[added.length - 1];
    }
    knownKeys.current = new Set(keys);
  }, [exercises]);
  const scrollTo = useWorkoutUi((s) => s.scrollTo);
  useEffect(() => {
    if (!scrollTo) return;
    // Review (15 Oct 2026): worked out now (the list's top + the card's place in it), never a
    // stored position that a note above the list could have moved.
    const row = rowY.current[scrollTo.exKey];
    const y = row != null ? listTop.current + row : cardY.current[scrollTo.exKey];
    if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
  }, [scrollTo]);

  // 15 Oct 2026 (owner, in the gym): press and hold an exercise's name row, then drag it. While a
  // card is held every card shows only its name row (Hevy), and the held card is kept under the
  // finger as the cards around it shrink: `desired` is the scroll at which its new (short) place
  // sits where the finger is; the ScrollView may not reach it (top, or a short list), so the
  // held card is moved by what is left (`dragShift` = actual scroll - desired), on every scroll.
  const reorderExercises = useActiveWorkout((s) => s.reorderExercises);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const dragShift = useSharedValue(0);
  const scrollY = useRef(0);
  const listTop = useRef(0);
  const rowY = useRef<Record<string, number>>({});
  // F438 build (20 Dec 2026, iPhone try-out 50607538547, picture step-283): on iPhone the keyboard covered the set box
  // that had the cursor, so the member could not see the number they typed (a tap on the next box hit a key: "2031").
  // Android moves the box up by itself. When the iPhone keyboard has opened, the list scrolls that box above it.
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const sub = Keyboard.addListener('keyboardDidShow', (e) => {
      const box = TextInput.State?.currentlyFocusedInput?.();
      if (!box) return;
      // 0.86.0 (22 Dec 2026): the list ends above the keyboard (the bottom bar is between them), so its own end counts.
      const reveal = (listBottom: number): void =>
        box.measureInWindow((_x, y, _w, h) => {
          const by = scrollIntoSight(y + h, e.endCoordinates.screenY, listBottom);
          if (by > 0) scrollRef.current?.scrollTo({ y: scrollY.current + by, animated: true });
        });
      const list = scrollRef.current?.getNativeScrollRef?.();
      if (!list) return reveal(Number.NaN);
      list.measureInWindow((_x: number, top: number, _w: number, h: number) => reveal(h > 0 ? top + h : Number.NaN));
    });
    return () => sub.remove();
  }, []);
  // R-725: `placed` once the list is scrolled to `desired`; scroll events before that are the fold's, not ours.
  const lift = useRef<{ key: string; screenY: number; desired: number | null; placed: boolean } | null>(null);
  // Review (15 Oct 2026): the scroll could not always reach `desired` (near the top it is below 0;
  // a short list cannot scroll far), and the held card was then drawn away from its slot — letting
  // go without moving dropped it elsewhere. A blank spacer above (`padTop`) and below (`padBottom`)
  // the list while a card is held lets the scroll reach it, so the card sits on its slot.
  const [dragPad, setDragPad] = useState({ top: 0, bottom: 0 });
  // R-705 (19g): the bottom bar's measured width, so Finish keeps one line in a narrow window.
  const [barW, setBarW] = useState(0);
  const { fontScale, height: winH, width: winW } = useWindowDimensions();
  // R-705 (19g): in a short window (the phone forced sideways) the clock and total scroll with the list, so the
  // sets keep the room. On the switch the list moves by the header's height: the member still sees the same set.
  const headerInList = headerScrolls(winH);
  const headerH = useRef(0);
  const wasInList = useRef(headerInList);
  useEffect(() => {
    if (wasInList.current === headerInList) return;
    wasInList.current = headerInList;
    const dy = headerH.current > 0 ? headerH.current + space.md : 0;
    if (!dy) return;
    const y = Math.max(0, scrollY.current + (headerInList ? dy : -dy));
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ y, animated: false }));
  }, [headerInList]);
  const viewH = useRef(0);
  // R-725 (F283 + A-64, 30 Nov 2026): the list's box on screen, the held card's finger, each row's
  // height, the top spacer and the auto-scroll's frame, for scrolling the list while a card is held.
  const box = useRef({ top: 0, h: 0 });
  // Feel review (1 Dec 2026): the room the held card has inside the list, measured from its own top at the lift in the
  // list's frame (DragList `edges`): it stops at the list's edges. Its folded top sits `lift.screenY` below the list's
  // top, so it may go up by that much and down to the list's height. Screen places were tried first and stopped the
  // card 290 px short of the bottom on the cloud phone (run 46489844636).
  const dragEdges = useSharedValue({ top: 0, bottom: 0 });
  // The card just let go: brought into view once the full cards are laid out (`settleScroll`).
  const settleTo = useRef<{ key: string; since: number; t: ReturnType<typeof setTimeout> | null } | null>(null);
  // The finger's place and its highest (`lo`) and lowest (`hi`) place since the lift, on screen.
  const finger = useRef({ on: false, y: 0, lo: 0, hi: 0 });
  const rowH = useRef<Record<string, number>>({});
  const liveKeys = useRef<string[]>([]);
  const padTop = useRef(0);
  const autoFrame = useRef<number | null>(null);
  const autoAt = useRef(0);
  const measureBox = useCallback(() => {
    scrollRef.current?.getNativeScrollRef?.()?.measureInWindow((_x: number, y: number, _w: number, h: number) => {
      if (h > 0) box.current = { top: y, h };
    });
  }, []);
  const stopAutoScroll = useCallback(() => {
    if (autoFrame.current != null) cancelAnimationFrame(autoFrame.current);
    autoFrame.current = null;
    autoAt.current = 0;
  }, []);
  useEffect(() => stopAutoScroll, [stopAutoScroll]);
  const fixLift = useCallback(() => {
    const l = lift.current;
    if (!l || l.desired != null) return;
    const y = rowY.current[l.key];
    if (y == null) return;
    const raw = listTop.current + y - l.screenY;
    const top = Math.max(0, -raw);
    const desired = raw + top;
    l.desired = desired;
    padTop.current = top;
    // R-725 (A-64): never the scroll remembered from before the cards folded (it can be stale, and the
    // held card was then drawn, and dropped, far from the finger). The planned place counts.
    dragShift.value = 0;
    const vh = viewH.current || box.current.h;
    if (vh > 0) dragEdges.value = { top: -l.screenY, bottom: vh - l.screenY };
    setDragPad({ top, bottom: desired > 0 ? desired + viewH.current : 0 });
    measureBox();
    // After the spacers are drawn. A scroll that cannot reach it still reports its real place (onScroll).
    requestAnimationFrame(() => {
      if (lift.current !== l) return;
      scrollRef.current?.scrollTo({ y: desired, animated: false });
      scrollY.current = desired;
      dragShift.value = 0;
      l.placed = true;
    });
  }, [dragShift, dragEdges, measureBox]);
  // R-725 (F283): while the held card's finger is near the list's top or bottom edge (or past it), the
  // list scrolls by itself, faster nearer the edge (dragOrder.edgeSpeed), only as far as the list's
  // first and last cards; the held card keeps under the finger because its shift follows the scroll.
  const autoStep = useCallback(
    (now: number) => {
      autoFrame.current = null;
      const l = lift.current;
      if (!l || l.desired == null || !l.placed) return;
      const b = box.current;
      // The height as laid out now (the keyboard closing at the lift can still be growing the box).
      const h = viewH.current || b.h;
      if (h > 0 && dragEdges.value.bottom !== h - l.screenY) dragEdges.value = { top: -l.screenY, bottom: h - l.screenY };
      const f = finger.current;
      // Up only once the finger went up from its lowest place since the lift, down only once it went down from its
      // highest: lifting a card near an edge never scrolls by itself, and coming back to that edge does.
      const speed = edgeSpeed(f.y, f.y - f.hi, b.top, b.top + h) || edgeSpeed(f.y, f.y - f.lo, b.top, b.top + h);
      if (speed === 0) {
        autoAt.current = 0;
        return;
      }
      const dt = autoAt.current ? now - autoAt.current : 16;
      autoAt.current = now;
      let end = 0;
      for (const k of liveKeys.current) {
        const ry = rowY.current[k];
        if (ry != null) end = Math.max(end, ry + (rowH.current[k] ?? 0));
      }
      const first = listTop.current + padTop.current;
      const lo = Math.min(l.desired, Math.max(0, first - space.md));
      const hi = Math.max(l.desired, first + end + space.md - h);
      const y = autoScrollStep(scrollY.current, speed, dt, lo, hi);
      if (y === scrollY.current) {
        autoAt.current = 0;
        return;
      }
      scrollRef.current?.scrollTo({ y, animated: false });
      scrollY.current = y;
      dragShift.value = y - l.desired;
      autoFrame.current = requestAnimationFrame(autoStep);
    },
    [dragShift, dragEdges],
  );
  const onDragMove = useCallback(
    (y: number, travelled: number) => {
      const f = finger.current;
      if (!f.on) {
        const start = y - travelled;
        finger.current = { on: true, y, lo: Math.min(start, y), hi: Math.max(start, y) };
      } else {
        finger.current = { on: true, y, lo: Math.min(f.lo, y), hi: Math.max(f.hi, y) };
      }
      if (autoFrame.current == null && lift.current?.placed) autoFrame.current = requestAnimationFrame(autoStep);
    },
    [autoStep],
  );
  const onLift = useCallback(
    (key: string) => {
      // Review: the cards fold, so a box being typed in goes — close the keyboard first.
      Keyboard.dismiss();
      // A new hold before the last drop's scroll: that scroll is dropped (it would move the list under the finger).
      if (settleTo.current?.t != null) clearTimeout(settleTo.current.t);
      settleTo.current = null;
      lift.current = { key, screenY: listTop.current + (rowY.current[key] ?? 0) - scrollY.current, desired: null, placed: false };
      finger.current = { on: false, y: 0, lo: 0, hi: 0 };
      dragShift.value = 0;
      dragEdges.value = { top: 0, bottom: 0 };
      measureBox();
      setDragKey(key);
    },
    [dragShift, dragEdges, measureBox],
  );
  // The cards are short now: place the held one (its own layout usually comes first; this is
  // the fallback when its place did not change).
  useEffect(() => {
    if (!dragKey) return;
    const t = setTimeout(fixLift, 90);
    return () => clearTimeout(t);
  }, [dragKey, fixLift]);
  // Feel review (1 Dec 2026, pictures r725-08 and r725-11): the moved card was scrolled to 150 ms after the drop,
  // from its place among the FOLDED cards (the full cards were not drawn yet), so the member saw another card. Now
  // the scroll waits until the cards stop moving (each row's new place pushes it on), at most about a second.
  const settleScroll = useCallback(() => {
    const s = settleTo.current;
    if (!s) return;
    if (s.t != null) clearTimeout(s.t);
    const wait = Math.max(0, Math.min(200, 1200 - (Date.now() - s.since)));
    s.t = setTimeout(() => {
      if (settleTo.current !== s) return;
      settleTo.current = null;
      useWorkoutUi.getState().requestScroll(s.key);
    }, wait);
  }, []);
  useEffect(
    () => () => {
      if (settleTo.current?.t != null) clearTimeout(settleTo.current.t);
    },
    [],
  );
  const onSettle = useCallback(() => {
    const key = lift.current?.key ?? null;
    lift.current = null;
    stopAutoScroll();
    padTop.current = 0;
    dragShift.value = 0;
    setDragPad({ top: 0, bottom: 0 });
    setDragKey(null);
    // Back to full cards: bring the moved one into view once it has its new place.
    if (key) {
      if (settleTo.current?.t != null) clearTimeout(settleTo.current.t);
      settleTo.current = { key, since: Date.now(), t: null };
      settleScroll();
    }
  }, [dragShift, stopAutoScroll, settleScroll]);
  const onRowLayout = useCallback(
    (key: string, y: number, h: number) => {
      rowY.current[key] = y;
      rowH.current[key] = h;
      const abs = listTop.current + y;
      cardY.current[key] = abs;
      if (scrollToNew.current === key) {
        scrollToNew.current = null;
        scrollRef.current?.scrollTo({ y: Math.max(0, abs - 8), animated: true });
      }
      if (resumeTo.current === key) {
        resumeTo.current = null;
        // After the list's own place is known (the scroll request adds it to the row's place).
        setTimeout(() => useWorkoutUi.getState().requestScroll(key), 120);
      }
      if (lift.current?.key === key && dragKeyRef.current === key) fixLift();
      if (settleTo.current && !lift.current) settleScroll();
    },
    [fixLift, settleScroll],
  );
  const dragKeyRef = useRef<string | null>(null);
  dragKeyRef.current = dragKey;

  // Coach targets — the progressive-overload prescription, one per CARD (Packet C). Derived
  // (SQLite only), never persisted in the draft. A swapped-in exercise keeps a Target (TG-06),
  // a Counting change re-reads it in the new counting (TG-03), Profile → Units recomputes it
  // and its "why" in the new unit (TG-04). Starting a routine stores them WITH the cards
  // (TG-11), so this only loads what is missing or out of date. Empty for Start-Empty.
  const units = useUnits();
  // Oct 2026: "Weight jumps", "Rep range" and the gym's plates change the Targets at once. Review
  // fix: the plates count only once the member set up Plates and bars (the default = his own steps).
  const weightJump = useTrackerPrefs((s) => s.weightJump);
  const repRangeChoice = useTrackerPrefs((s) => s.repRange);
  // F194: "Machine and cable steps" (Plates and bars) changes a machine's or cable's Target at once.
  const machineStep = useTrackerPrefs((s) => s.machineStep);
  const plateSetup = usePlateSetupFor(units);
  const targetQ = targetQuery(planDayId, exercises, {
    easy: easyWeek,
    effort: logsRpe,
    units,
    previousFrom,
    jump: weightJump,
    repRange: repRangeChoice,
    gym: gymPlatesFor(plateSetup, units),
    machineStep,
    // R-698 (H2 = a): cards with no routine row get a Target too, from the workouts PREVIOUS reads; never while
    // correcting a saved workout or logging a past one.
    historyRoutineId: ownRoutineId,
    loose: !isCorrecting({ editingSessionId, pastLog }),
  });
  const targetSig = querySignature(targetQ);
  const targetQRef = useRef(targetQ);
  targetQRef.current = targetQ;
  useEffect(() => {
    void loadTargets(targetQRef.current);
  }, [targetSig]);
  const targets = useTargets((s) => s.targets);

  // Auto-dismiss the undo snackbar after a few seconds.
  useEffect(() => {
    if (!lastDeleted) return;
    const id = setTimeout(() => dismissUndo(), 4000);
    return () => clearTimeout(id);
  }, [lastDeleted, dismissUndo]);

  // We navigate away explicitly on finish/discard; suppress the safety redirect then.
  const leaving = useRef(false);
  // Packet E: when the Add exercise picker was last opened (double-tap guard).
  const addOpenedAt = useRef(0);

  // Nothing in progress (e.g. deep-linked with no draft) — bounce to the tab. Review fix: only
  // while this screen is in front. Under another screen (a "Discard and start new" from a past
  // workout opened on top of this one) it waits; the start then comes back here with a workout.
  const focused = useIsFocused();
  useEffect(() => {
    if (bounceEmptyWorkout({ active, leaving: leaving.current, focused })) router.dismissTo('/workout');
  }, [active, focused, router]);

  // Exactly what a save would write — the same helper the store commits through,
  // so the button can never enable on a set the save then silently drops.
  // C1-4: an edit leaves out the saved sets the member unticked (the line over Save says so).
  const canFinish = hasWorkingSet(draftToRichSets(withoutUntickedSaved(exercises)));
  // Correcting the past: an edit of a saved workout, or a past workout being logged.
  const isEditing = isCorrecting({ editingSessionId, pastLog });
  const leftOut = isEditing ? editLeftOutText(untickedSavedCounts(exercises)) : null;
  // R-705 (19c): the running total shows under the clock (a working set is ticked), so the clock drops its caption.
  const totalShown = useMemo(() => liveTotalShowsFor(exercises, isEditing), [exercises, isEditing]);
  const primaryLong = isEditing ? (pastLog ? 'Save workout' : 'Save changes') : 'Finish workout';

  // Distinct superset groups in this workout (for the per-card chooser). Memoised on a
  // primitive key, NOT on `exercises`: the store replaces that array on every keystroke,
  // so a plain dep would hand every card a fresh array and defeat their React.memo.
  const groupsKey = exercises.map((e) => e.supersetGroup ?? '').join(',');
  const dragItems = useMemo(() => exercises.map((ex) => ({ id: ex.key, ex })), [exercises]);
  liveKeys.current = dragItems.map((d) => d.id);
  const existingGroups = useMemo(
    () =>
      [
        ...new Set(exercises.map((e) => e.supersetGroup).filter((g): g is number => g != null)),
      ].sort((a, b) => a - b),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [groupsKey],
  );
  // F438 (D9): the member's very first workout (no finished workout before) shows "Do your set, then tap this box."
  // on the first set of the first card, until any set is ticked (then not again in this workout). Read once.
  const [finishedTotal, setFinishedTotal] = useState<number | null>(null);
  useEffect(() => {
    if (isCorrecting(useActiveWorkout.getState())) return undefined;
    let alive = true;
    getWorkoutCounts(todayISO())
      .then((c) => {
        if (alive) setFinishedTotal(c.total);
      })
      .catch((e: unknown) => console.warn('[ForgeErr] first-set hint: the workout count could not be read', e));
    return () => {
      alive = false;
    };
  }, []);
  const anyTicked = useActiveWorkout((s) => s.exercises.some((e) => e.sets.some((x) => x.done)));
  const hintGone = useRef(false);
  if (anyTicked) hintGone.current = true;
  const firstSetHint = !hintGone.current && showsFirstSetHint({ finishedTotal, correcting: isEditing, anyTicked });
  const firstKey = exercises[0]?.key ?? null;

  const renderCard = useCallback(
    (item: { id: string; ex: (typeof exercises)[number] }, wrap: DragWrap) => (
      <ExerciseLogCard
        exercise={item.ex}
        existingGroups={existingGroups}
        target={targets.get(item.ex.key) ?? null}
        compact={dragKey != null}
        wrapHandle={wrap}
        canDrag={exercises.length > 1}
        firstSetHint={firstSetHint && item.ex.key === firstKey}
      />
    ),
    [existingGroups, targets, dragKey, exercises.length, firstSetHint, firstKey],
  );

  const onDiscard = (): void => {
    const back = (): void => {
      leaving.current = true;
      // Leaving an edit returns to the workout it came from, unchanged. A discarded past log goes
      // back to the page that opened it — Calendar, with its "Log a past workout" (redesign R3;
      // before it, History's own tab) — or to Profile when nothing is behind it. (It used to
      // replace this page with Profile, dropping Calendar: phone test run 38144864717, part N.)
      const sessionId = editingSessionId;
      const wasPast = pastLog;
      void discard().then(() => {
        if (sessionId) router.replace({ pathname: '/session/[id]', params: { id: sessionId } });
        else if (wasPast) goBack(router, '/profile');
        else router.replace('/workout');
      });
    };
    if (isEditing) {
      // HI-07: leaving an edit (✕ or Back) asks first; an edit is never left open behind.
      void askConfirm(
        pastLog
          ? {
              title: 'Discard this workout?',
              body: 'Nothing is saved. Your history stays as it was.',
              confirmLabel: 'Discard',
              cancelLabel: 'Keep editing',
              destructive: true,
            }
          : {
              title: 'Discard changes?',
              body: 'Your edits will be thrown away. The saved workout stays as it was.',
              confirmLabel: 'Discard',
              cancelLabel: 'Keep editing',
              destructive: true,
            },
      ).then((ok) => {
        if (ok) back();
      });
      return;
    }
    void askConfirm({
      title: 'Discard workout?',
      body: 'This workout and its sets will be deleted. This cannot be undone.',
      confirmLabel: 'Discard',
      cancelLabel: 'Keep logging',
      destructive: true,
    }).then((ok) => {
      if (ok) back();
    });
  };

  // HI-07: Android Back on the editor asks "Discard changes?" instead of leaving the edit open
  // as "a workout in progress". (A live workout's Back still minimises it.)
  const onDiscardRef = useRef(onDiscard);
  onDiscardRef.current = onDiscard;
  useFocusEffect(
    useCallback(() => {
      if (!isEditing) return undefined;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (leaving.current || useActiveWorkout.getState().committing) return true;
        onDiscardRef.current();
        return true;
      });
      return () => sub.remove();
    }, [isEditing]),
  );

  const onSaveEdits = async (): Promise<void> => {
    if (useActiveWorkout.getState().committing) return; // ignore double-tap while saving
    leaving.current = true;
    try {
      const wasPast = useActiveWorkout.getState().pastLog;
      const id = await saveEdits();
      if (!id) {
        leaving.current = false;
        void tell(
          'Nothing to save',
          wasPast
            ? 'Type at least one set to save this workout.'
            : 'A workout needs at least one set. To get rid of it entirely, discard these changes and delete the workout instead.',
        );
        return;
      }
      // Saved. Nothing past this point may report failure. HI-14: go straight to the saved
      // workout — Home catches up in the background (as after Finish), so the emptied editor
      // is never on screen while it refreshes.
      router.replace({ pathname: '/session/[id]', params: { id } });
      void useDashboard.getState().refresh().catch(() => undefined);
      if (!useActiveWorkout.getState().lastSaveReconciled) {
        void tell(
          wasPast ? 'Workout saved' : 'Changes saved',
          'Your records will catch up the next time you log or edit a workout.',
        );
      }
    } catch (err) {
      if (err instanceof SessionGoneError) {
        // Deleted from elsewhere while this draft sat open — there is nothing to
        // save back to. Drop the draft rather than leave an editor that can only fail.
        leaving.current = true;
        await discard();
        void tell('Workout deleted', 'This workout was deleted, so your changes were discarded.');
        router.dismissTo('/profile');
        return;
      }
      leaving.current = false;
      void tell(
        'Could not save',
        'Something went wrong saving your changes. The workout is unchanged — tap Save to try again.',
      );
    }
  };

  const openFinish = async (): Promise<void> => {
    if (opening.current) return;
    opening.current = true;
    try {
      const d = useActiveWorkout.getState();
      // A slow (over 300 ms) or failed read opens the sheet as today (finishSaveChoice logs "[finish] save choice").
      const offer = await finishSaveChoice({
        routineId: d.routineId,
        planDayId: d.planDayId,
        editing: isEditing,
        workoutName: d.workoutName,
        startedAt: d.startedAt ?? Date.now(),
        exercises: d.exercises,
      });
      setSaveOffer(offer);
      setFinishOpen(true); // LW-02: ask first, save on the sheet
    } finally {
      opening.current = false;
    }
  };

  const onPrimary = (): void => {
    if (isEditing) void onSaveEdits();
    else if (canFinish && !committing) void openFinish();
  };

  // A Repeat starts with its source's name (it has no routine of its own on screen).
  const defaultName = defaultWorkoutName(routineName ?? workoutName, startedAt ?? Date.now());
  const finishing = useRef(false);
  // F438 part B: with the save choice the Name box holds the routine's name ("Chest & Arms").
  const sheetName = saveOffer.saveChoice && saveOffer.defaultName ? saveOffer.defaultName : defaultName;

  const onFinish = async (choice: FinishChoice): Promise<void> => {
    // A double tap never saves twice (the store also guards with `committing`).
    if (finishing.current || useActiveWorkout.getState().committing) return;
    finishing.current = true;
    // What was on screen at finish — the store resets once the commit lands.
    const before = useActiveWorkout.getState();
    // Phase 4: an easy week has half the sets on purpose — never offer to save that into
    // the routine.
    const routinePlanDayId = before.easyWeek ? null : before.planDayId;
    // LW-11: work the routine question out NOW, while the workout is still on screen; the
    // summary asks it. Nothing waits between the save and the summary.
    const offer = await routineUpdateOffer(routinePlanDayId, before.exercises).catch(() => null);
    // R-673 (7h): every target box reached? Worked out on the screen's own cards before the store resets.
    let met = false;
    try {
      met = workoutTargetsMet(before.exercises, useTargets.getState().targets, before.easyWeek);
    } catch (e) {
      console.warn('[ForgeErr] finish: could not check the targets', e);
    }
    leaving.current = true;
    try {
      const savedName = choice.name.trim() ? choice.name : sheetName;
      const id = await finish(choice.note.trim() ? choice.note.trim() : null, {
        keepUnticked: choice.keepUnticked,
        endedAt: choice.endedAt,
        name: savedName,
      });
      if (id) {
        // R-1208: the visit by location, in the background: never waited for, never throws.
        nearWorkoutSaved(before.startedAt);
        if (offer) holdRoutineOffer(id, offer);
        // F438 part B (design D4): the summary makes the routine, after the workout is saved.
        if (choice.saveRoutine) await holdRoutineSave(id, savedName.trim());
        holdTargetsMet(id, met);
        setFinishOpen(false);
        router.replace({ pathname: '/session/finish', params: { id } });
        // Home catches up in the background — it never holds the summary back.
        void useDashboard.getState().refresh().catch(() => undefined);
      } else {
        leaving.current = false;
        void tell('Nothing to save', 'Tick at least one set before finishing.');
      }
    } catch {
      // Commit rolled back atomically (nothing saved) — let the user retry.
      leaving.current = false;
      void tell('Could not save', 'Something went wrong saving your workout. Your sets are still here — tap Finish to try again.');
    } finally {
      finishing.current = false;
    }
  };

  // LW-11: once Finish has saved, the summary replaces this screen. Never show the emptied
  // workout ("0m 00s", Add exercise, Discard) on the way out.
  if (!active && leaving.current) return <Screen scroll={false}>{null}</Screen>;

  // R-705 (19g): the clock row and the running total, one block: above the list, or its first item in a short window.
  const header = (
    <View
      onLayout={(e) => {
        headerH.current = e.nativeEvent.layout.height;
      }}
    >
      {/* header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: space.md,
        }}
      >
        {/* R-705 (19g): the side buttons never shrink; in a narrow window the clock gives way. */}
        <View style={{ flexShrink: 0 }}>
          {isEditing ? (
            // Phase 7: one way to leave — the back arrow (it asks before throwing edits away); an × never deletes.
            <IconButton icon="chevron-left" onPress={onDiscard} accessibilityLabel="Go back" testID="active-go-back" />
          ) : (
            <Pressable
              onPress={() => goBack(router, '/workout')}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Minimise workout. It keeps running."
              style={{
                width: 44,
                height: 44,
                borderRadius: radius.pill,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: color.surfaceRaised,
                borderWidth: 1,
                borderColor: color.border,
              }}
              testID="active-minimise-workout-it-keeps-running"
            >
              <Glyph name="chevron-down" size={22} color={color.ink} />
            </Pressable>
          )}
        </View>
        {/* R-1047 (approved card layout, 13 Dec 2026): the clock and, under it, the running total share the centre
            column, so the top bar is one row and the list starts higher. */}
        <View style={{ flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center' }}>
          {/* Owns its own 1 Hz tick — the rest of this tree no longer re-renders per second. */}
          {isEditing ? (
            // v0.28.1: an old workout being edited has no running clock (it counted from its start, days ago).
            <Text style={{ fontFamily: type.mono, fontSize: type.size.caption, color: color.inkMuted, letterSpacing: 1.2 }}>
              {pastLog ? 'PAST WORKOUT' : 'EDITING'}
            </Text>
          ) : (
            // R-705 (19c): its caption steps aside once the running total shows under it. (19g): keyed on the window
            // width, so its shrink-to-fit words fit again after a turn (Android fits them once).
            <ElapsedClock key={winW} startedAt={startedAt} pause={pause} onPress={() => setTimerMenu(true)} caption={!totalShown} testID="elapsed-clock-press" />
          )}
          {/* R-688 (F225): the running total, as Hevy (kg lifted and sets of the working sets Save keeps). */}
          <LiveTotal
            exercises={exercises}
            dateISO={liveTotalDateISO(startedAt ?? Date.now(), editDateISO)}
            correcting={isEditing}
            inBar
          />
        </View>
        {/* LW-02: no second ✓ up here — the one Finish button sits at the end of the list (R-1047). Keeps the clock centred.
            R-149: the feedback button lives in that 42 dp slot here (clear of ticks, rest timer, Finish). */}
        <View style={{ flexShrink: 0 }}>
          <FeedbackHeaderButton screen="session/active" />
        </View>
      </View>
    </View>
  );

  return (
    <Screen scroll={false}>
      {headerInList ? null : header}

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={insets.top + 8}
      >
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: space.md, paddingBottom: space.xl }}
          scrollEventThrottle={16}
          onLayout={(e) => {
            viewH.current = e.nativeEvent.layout.height;
            if (lift.current) measureBox();
          }}
          onScroll={(e) => {
            // R-725: while the list scrolls itself the loop owns the place (a late event is an older one), and
            // from the lift until the list is placed the events are the fold's (the place is set when placed).
            if (autoFrame.current != null || (lift.current != null && !lift.current.placed)) return;
            const y = e.nativeEvent.contentOffset.y;
            scrollY.current = y;
            const l = lift.current;
            if (l && l.desired != null) dragShift.value = y - l.desired;
          }}
        >
          {headerInList ? header : null}
          {isEditing ? (
            <EditSessionHeader
              title={pastLog ? 'Logging a past workout' : 'Editing a saved workout'}
              dateISO={editDateISO ?? ''}
              dayType={dayType}
              notes={editNotes ?? ''}
              durationMin={
                editEndedAt != null && startedAt != null
                  ? Math.max(1, Math.round((editEndedAt - startedAt) / 60_000))
                  : null
              }
              startedAt={startedAt}
              storedDateISO={editOriginalDateISO ?? editDateISO ?? ''}
              onStartTimeChange={setEditStartTime}
              onDateChange={setEditDate}
              onDurationChange={setEditDuration}
              onDayTypeChange={setEditDayType}
              onNotesChange={setEditNotes}
            />
          ) : null}
          {/* 15 Oct 2026: a saved workout's photos (Hevy: media in Edit Workout). Saved the moment
              they are picked — not part of the edit, so Discard does not take them back. */}
          {editingSessionId && !pastLog ? <WorkoutPhotos sessionId={editingSessionId} /> : null}

          {/* R-248: the first workout start with a watch that lacks the app offers it, once. */}
          <WatchStartCard startedAt={startedAt} editing={isEditing} />

          {/* 15 Oct 2026: while paused, one line says so and what a tick does. */}
          {paused && !isEditing ? (
            <View
              accessible
              accessibilityRole="text"
              accessibilityLabel={pauseNote}
              style={{
                paddingHorizontal: space.md,
                paddingVertical: space.sm,
                borderRadius: radius.md,
                backgroundColor: color.surfaceRaised,
                borderWidth: 1,
                borderColor: color.border,
              }}
            >
              <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkSecondary }}>{pauseNote}</Text>
            </View>
          ) : null}

          {/* Forgotten Finish (review): the time the app left out, and a way to count it. */}
          {autoSpan && !paused && !isEditing ? (
            <View
              style={{
                paddingHorizontal: space.md,
                paddingVertical: space.sm,
                gap: space.sm,
                borderRadius: radius.md,
                backgroundColor: color.surfaceRaised,
                borderWidth: 1,
                borderColor: color.border,
              }}
            >
              <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkSecondary }}>
                {autoSpanText(autoSpan, Date.now(), phoneUses24Hour())}
              </Text>
              <GhostButton label={COUNT_IT} accessibilityLabel="Count the paused time in the workout" onPress={countAutoPause} />
            </View>
          ) : null}

          {/* Phase 4: the followed plan's easy week — the fact on screen, the why behind the i */}
          {easyWeek && !isEditing ? <EasyWeekNote /> : null}

          {/* R-436: pre-filled from the last empty workout — one line and a way back to blank,
              until the first tick. */}
          {prefillShown && !isEditing && prefillAt != null ? (
            <View
              testID="empty-prefill-line"
              style={{
                paddingHorizontal: space.md,
                paddingVertical: space.sm,
                gap: space.sm,
                borderRadius: radius.md,
                backgroundColor: color.surfaceRaised,
                borderWidth: 1,
                borderColor: color.border,
              }}
            >
              <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkSecondary }}>{prefillLine(prefillAt, Date.now())}</Text>
              <GhostButton label={START_BLANK} accessibilityLabel={START_BLANK_A11Y} onPress={clearEmptyPrefill} />
            </View>
          ) : null}

          {!active ? null : exercises.length === 0 ? (
            <EmptyState
              icon="dumbbell"
              title="Add your first exercise"
              body="Pick an exercise to start logging sets."
            />
          ) : (
            <View
              onLayout={(e) => {
                listTop.current = e.nativeEvent.layout.y;
              }}
            >
              {dragPad.top > 0 ? <View style={{ height: dragPad.top }} /> : null}
              <DragList
                items={dragItems}
                gap={space.md}
                handle
                renderItem={renderCard}
                onReorder={(keys, moved) => reorderExercises(keys, moved)}
                onLift={onLift}
                onSettle={onSettle}
                onRowLayout={onRowLayout}
                shift={dragShift}
                onDragMove={onDragMove}
                edges={dragEdges}
              />
              {dragPad.bottom > 0 ? <View style={{ height: dragPad.bottom }} /> : null}
            </View>
          )}
          {/* R-705 (19g): "+ Exercise" when "Add exercise" would wrap in a narrow window; it still says the long words. */}
          <GhostButton
            label={buttonLabel('Add exercise', barW, fontScale, 'ghost')}
            accessibilityLabel="Add exercise"
            icon="plus"
            onPress={() => {
              // A double tap opens one picker, not two stacked.
              const now = Date.now();
              if (now - addOpenedAt.current < 1000) return;
              addOpenedAt.current = now;
              router.push('/session/add-exercise');
            }}
          />
          {/* R-1047 (approved card layout, 13 Dec 2026): Finish (or Save) sits at the end of the list, after Add
              exercise, full width and 56 dp tall, as Hevy and Strong place it. It no longer takes a pinned row under
              every set; the "left out" line stays right above it. */}
          {leftOut ? (
            <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, textAlign: 'center' }}>
              {leftOut}
            </Text>
          ) : null}
          {canFinish || committing ? (
            <PrimaryButton
              // R-705 (19g): "Finish" when "Finish workout" cannot fit one line (a narrow window); the long words are spoken.
              label={buttonLabel(primaryLong, barW, fontScale)}
              testID="finish-workout"
              accessibilityLabel={primaryLong}
              icon="check"
              loading={committing}
              disabled={committing}
              onPress={onPrimary}
              minHeight={56}
            />
          ) : (
            <NotYetButton
              label={isEditing ? (pastLog ? 'Type a set to save' : 'Keep at least one set') : 'Log a set to finish'}
            />
          )}
          {!isEditing ? (
            <View style={{ paddingVertical: space.xs }}>
              <DangerLink label="Discard workout" onPress={onDiscard} />
            </View>
          ) : null}
        </ScrollView>
        {isEditing ? null : <NearLine />}
        <RecordToast />

        {/* rest timer · undo lines (the entry bar while typing in a set). R-1047: Finish is at the end of the list. */}
        {/* With the keyboard open the screen already ends at its top: no room for the nav bar. */}
        <View
          onLayout={(e) => setBarW(Math.round(e.nativeEvent.layout.width))}
          style={{
            paddingTop: resting || lastDeleted || lastCopy || lastRest || entry ? space.md : 0,
            paddingBottom: entry ? space.sm : barEnd,
          }}
        >
          <RestTimerBar />
          {lastDeleted ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: space.lg,
                paddingVertical: space.md,
                marginBottom: space.sm,
                borderRadius: radius.lg,
                backgroundColor: color.surfaceRaised,
                borderWidth: 1,
                borderColor: color.border,
              }}
            >
              <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkSecondary }}>
                Set removed
              </Text>
              <Pressable onPress={() => undoDelete()} hitSlop={8} testID="active-undo">
                <Text style={{ fontFamily: type.bodyBold, fontSize: type.size.sub, color: color.accent }}>Undo</Text>
              </Pressable>
            </View>
          ) : null}
          {lastCopy ? (
            <View style={{ marginBottom: space.sm }}>
              <UndoBarSpot
                key={lastCopy.id}
                message={copiedText(lastCopy.count)}
                onAction={undoCopy}
                onDismiss={() => dismissCopy(lastCopy.id)}
              />
            </View>
          ) : null}
          {lastRest ? (
            <View style={{ marginBottom: space.sm }}>
              <UndoBarSpot key={lastRest.id} message={lastRest.text} onAction={undoRest} onDismiss={() => dismissRest(lastRest.id)} />
            </View>
          ) : null}
          {entry ? <EntryBar model={entry} /> : null}
        </View>
      </KeyboardAvoidingView>
      {!isEditing && startedAt != null ? (
        <FinishSheet
          visible={finishOpen}
          exercises={exercises}
          startedAt={startedAt}
          pause={pause}
          defaultName={sheetName}
          // A routine's workout keeps the routine's name: no Name box (owner, 13 Oct 2026).
          askName={!routineName}
          saveChoice={saveOffer.saveChoice}
          defaultRestSec={defaultRestSec}
          saving={committing}
          onFinish={(choice) => void onFinish(choice)}
          onClose={() => setFinishOpen(false)}
          autoSpan={autoSpan}
          onCountAutoPause={countAutoPause}
        />
      ) : null}
      {/* 15 Oct 2026: the workout timer's menu (Hevy: tap the duration). */}
      {!isEditing ? (
        <TrackerSheet
          visible={timerMenu}
          title={PAUSE_WORDS.sheetTitle}
          subtitle={PAUSE_WORDS.runningHint}
          onClose={() => setTimerMenu(false)}
        >
          {paused ? (
            <SheetRow
              label={PAUSE_WORDS.resume}
              leading={<Glyph name="play" size={20} color={color.accent} />}
              onPress={() => {
                resumeWorkout();
                setTimerMenu(false);
              }}
            />
          ) : (
            <SheetRow
              label={PAUSE_WORDS.pause}
              leading={<Glyph name="pause" size={20} color={color.accent} />}
              onPress={() => {
                pauseWorkout();
                setTimerMenu(false);
              }}
            />
          )}
        </TrackerSheet>
      ) : null}
    </Screen>
  );
}
