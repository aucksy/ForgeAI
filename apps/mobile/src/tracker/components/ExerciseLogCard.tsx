/**
 * One exercise inside the active workout.
 *
 * Phase 1 — calmer, Hevy-style card:
 *  - ONE "more" button holds the occasional tools (note, warm-up sets, plate
 *    calculator, superset, remove). The body part is the tag under the name (R-673 7g),
 *    so the menu no longer repeats it (R-637 G5). The card body is just the exercise,
 *    its note, its rest time, the set table and "Add set".
 *  - R-637 (owner, 28 Nov 2026): under the name, "Previous: …" on the left and the rest
 *    button on the right; tap it to change the rest for this exercise (remembered for
 *    next time). It is the only way to the rest picker. In a superset the button shows
 *    the rest after each round, the one that really runs, and sets it for every exercise
 *    of the superset (R-637 G5).
 *  - Notes carry forward from the last workout with this exercise.
 *  - Sets that beat the member's history get a medal as they are ticked.
 * Phase 4: "Swap exercise" in the menu — for this workout only, before a set is ticked,
 * to one that fits the plan's equipment and sore areas. The routine stays as it is.
 */
import { useRouter } from 'expo-router';

import { explainLocked } from '@/plan/locked';
import { canUseNow, useMemberAccess } from '@/plan/memberPlanStore';
import { suggestionLockedLine } from '@/plan/planWords';
import { onIphone } from '@/lib/onIphone';
import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PixelRatio, Pressable, Text, TextInput, View } from 'react-native';
import type { LayoutChangeEvent, TextInput as TextInputType } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import { GhostButton, Icon, askConfirm } from '@/components/ui';
import { textScaleCap } from '@/components/ui/a11y';
import { Badge } from '@/components/LookBadge';
import type { BadgeProps } from '@/components/ui';
import { getExerciseById } from '@/db/repos/exerciseRepo';
import { tap } from '@/lib/haptics';
import { useUnits } from '@/lib/useUnits';
import { color, radius, space, type } from '@/theme/tokens';
import { columnHeads, LOAD_MODE_LABEL, LOAD_MODES, repsPerSide, weightIsEach } from '@/tracker/engine/logTypes';
import { rowTargetFill, targetBadge, targetLine, type ProgressionTarget } from '@/tracker/engine/progression';
import { planStartLine } from '@/tracker/lib/planStart';
import { tell } from '@/lib/tell';
import { fmtInt, fmtWeight, kgToDisplay, weightUnit } from '@/lib/format';

import { exerciseIdsForKeys } from '../db/folderRepo';
import { memberStepKg } from '../lib/memberStep';
import { supersetLabel } from '../lib/superset';
import { restButtonLook, restSavedLine, supersetRestOf } from '../lib/restButton';
import { alternativesFor, type Alternative } from '../plans/builder';
import { swapContextFor } from '../services/plansService';
import { earlierCards, liveRecordFlags } from '../services/liveRecords';
import { currentExerciseKey } from '../services/liveCard';
import { DROP_NEXT_LINE, dropNextLine, effectiveRestSec, fmtRest } from '../services/restRules';
import { computeWarmups, warmupBarFor } from '../services/warmupMath';
import { moveKind, supersetChoices } from '../services/workoutOrder';
import { carriesToAny } from '../lib/carryOver';
import { beatRows, canAddDropSet, fillForSet, prevForSet, startFromSourceOf, useActiveWorkout, waitsForNumbers } from '../store/activeWorkoutStore';
import type { DraftExercise } from '../store/activeWorkoutStore';
import { toISO, todayISO } from '@/lib/date';
import { useRestTimer } from '../store/restTimerStore';
import { useTrackerPrefs } from '../store/trackerPrefsStore';
import { useWorkoutUi } from '../store/workoutUiStore';
import { answerStepBack } from '../store/targetStore';
import { showStepBack, stepBackAsk } from '../lib/stepBack';
import { ExerciseDemoSheet } from './ExerciseDemoSheet';
import { ExerciseThumb } from './ExerciseThumb';
import { HoldTimerSheet } from './HoldTimerSheet';
import { PlateCalcSheet } from './PlateCalcSheet';
import { RestPickerSheet } from './RestPickerSheet';
import { cardSourceLine, shownSourceText } from '../lib/previousSource';
import {
  beatPlan,
  GREEN_LINE_BREAK,
  kgLiveLine,
  kgProgress,
  boxHead,
  boxNews,
  glueParts,
  kgTickKey,
  lineGreen,
  liveBox,
  liveBoxLine,
  spokenBox,
  liveBoxShows,
  liveWhy,
  previousBoxOnCard,
  previousPlan,
  repLiveLine,
  seenAfterOpen,
  targetWhy,
  whyText,
  stayedPlan,
  type LiveBox,
  type Why,
} from '../lib/kgTarget';
import { splitTips, tipBox } from '../lib/tipClose';
import { TotalHead } from './TotalHead';
import { WhyIcon } from './WhyIcon';
import { afterTick, CardWidthContext, SetRow, useRowLayout } from './SetRow';
import { DragGrip } from './DragGrip';
import { MachineDetailsRow } from './MachineDetailsRow';
import { machineFieldsOf, machineKindOf } from '../engine/cardioMachine';
import type { DragWrap } from './DragList';
import { rpeTickDelayMs, shouldAutoTick } from '../lib/rpeTick';
import { Skeleton } from '@/components/ui/Skeleton';
import { useReduceMotion } from '@/components/ui/useReduceMotion';
import { RpeSheet } from './RpeSheet';
import { SetTypeSheet } from './SetTypeSheet';
import { SupersetSheet } from './SupersetSheet';
import { SwapSheet } from './SwapSheet';
import { Glyph } from './TrackerGlyph';
import { MenuRow, TrackerSheet } from './TrackerSheet';

const cap = (s: string): string => (s.length === 0 ? s : s.charAt(0).toUpperCase() + s.slice(1));

// A word only when the weight changes — same words as the chat card.
const BADGE_TONE: Record<NonNullable<ReturnType<typeof targetBadge>>, BadgeProps['tone']> = {
  Up: 'accent',
  Lighter: 'warn',
};


type SheetName = 'menu' | 'rest' | 'plates' | 'superset' | 'counting' | 'demo' | 'swap' | null;

/** Dumbbell-style exercises get the "Counting" choice (how the typed weight counts). */
function hasCountingChoice(ex: Pick<DraftExercise, 'equipment' | 'logType' | 'loadMode'>): boolean {
  if ((ex.logType ?? 'weight_reps') !== 'weight_reps') return false;
  return ex.equipment !== 'barbell' || (ex.loadMode ?? 'one') !== 'one';
}

/** No tip closed on this exercise (one list for all, so the card is not drawn again for nothing). */
const NO_KEYS: readonly string[] = [];

/** R-1154 (X8): the X beside an open tip: 16 dp drawn, 48 x 48 dp to touch. */
function TipClose({ name, onClose }: { name: string; onClose: () => void }) {
  return (
    <Pressable
      onPress={onClose}
      hitSlop={16}
      accessibilityRole="button"
      accessibilityLabel="Close this tip"
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
      testID={`target-tip-close-${name}`}
    >
      <Icon name="close" size={16} color={color.inkMuted} />
    </Pressable>
  );
}

/**
 * Memoised: the store rebuilds only the edited exercise, so editing one card leaves
 * the others with identical props. Holds only while the caller keeps
 * `existingGroups` and `target` referentially stable (active.tsx does).
 */
export const ExerciseLogCard = memo(function ExerciseLogCard({
  exercise,
  target: given,
  compact = false,
  wrapHandle,
  canDrag = false,
  firstSetHint = false,
}: {
  exercise: DraftExercise;
  /** Distinct superset groups in the whole workout (kept for callers; the chooser reads the store). */
  existingGroups: number[];
  /** Progressive-overload prescription for this exercise (v2 engine); null when
   *  the exercise isn't part of the plan day (Start-Empty / ad-hoc add). */
  target?: ProgressionTarget | null;
  /** 15 Oct 2026: a card is being dragged — show only the name row (picture, name, badges). */
  compact?: boolean;
  /** 15 Oct 2026: wraps the name row so press-and-hold there drags the card (DragList handle). */
  wrapHandle?: DragWrap;
  /** Two exercises or more: the bar at the top of the card says press, hold and drag (owner). */
  canDrag?: boolean;
  /** F438: the member's very first workout: the first set row points at its tick box (lib/firstSetHint.ts). */
  firstSetHint?: boolean;
}) {
  const addSet = useActiveWorkout((s) => s.addSet);
  const removeExercise = useActiveWorkout((s) => s.removeExercise);
  const insertWarmupSets = useActiveWorkout((s) => s.insertWarmupSets);
  const addDropSet = useActiveWorkout((s) => s.addDropSet);
  // R-638: the sets whose rest was skipped for the drop set after them (they show "Drop set next · no rest").
  // A string, so the card redraws only when that list changes.
  const dropNextKeys = useActiveWorkout((s) => {
    const correcting = s.editingSessionId != null || s.pastLog;
    const me = s.exercises.find((e) => e.key === exercise.key);
    return me ? me.sets.filter((x) => dropNextLine(s.exercises, me.key, x.key, correcting) != null).map((x) => x.key).join('|') : '';
  });
  // R-951 (F230, owner 18 Nov 2026): the exercise the member is doing now stands out (an accent edge and a light tint),
  // by the same rule as the watch and the notification (`currentExerciseKey`). Never while correcting the past.
  // A boolean, so a card redraws only when it gains or loses the mark.
  const isCurrent = useActiveWorkout((s) => s.editingSessionId == null && !s.pastLog && currentExerciseKey(s.exercises) === exercise.key);
  const setSupersetGroup = useActiveWorkout((s) => s.setSupersetGroup);
  const setExerciseNote = useActiveWorkout((s) => s.setExerciseNote);
  const pickRestSec = useActiveWorkout((s) => s.pickRestSec);
  const setRoundRest = useActiveWorkout((s) => s.setRoundRest);
  const noteRest = useActiveWorkout((s) => s.noteRest);
  const setSetType = useActiveWorkout((s) => s.setSetType);
  const setRpe = useActiveWorkout((s) => s.setRpe);
  const toggleDone = useActiveWorkout((s) => s.toggleDone);
  const deleteSetWithUndo = useActiveWorkout((s) => s.deleteSetWithUndo);
  const setLoadMode = useActiveWorkout((s) => s.setLoadMode);
  const swapExercise = useActiveWorkout((s) => s.swapExercise);
  // Packet E: move up / down (LW-12), pair into a superset (LW-26).
  const moveExercise = useActiveWorkout((s) => s.moveExercise);
  const pairSuperset = useActiveWorkout((s) => s.pairSuperset);
  // Correcting a saved workout: its sets are all ticked, so no swap there (as before).
  // Correcting the past (an edit or a past log): no swap-for-today, no rest timer (HI-08).
  const editing = useActiveWorkout((s) => s.editingSessionId != null || s.pastLog);
  // R-1287: the numbers of a reopened workout are still read: no Target and no hint in the rows until all of them are there.
  const numbersWait = useActiveWorkout(waitsForNumbers);
  const target = numbersWait ? null : given;
  // F56 (R-461): on the free part of MettleUp Plus there is no suggested weight; one quiet line says where it is.
  const plusLocked = !useMemberAccess().all;
  const router = useRouter();
  // Phase 4: an easy week stays out of records — no medals on its sets.
  const easyWeek = useActiveWorkout((s) => s.easyWeek);
  const completeTimedSet = useActiveWorkout((s) => s.completeTimedSet);
  // Phase 3 review: the same lift on a card higher up counts toward this card's medals.
  // Shallow-compared, so a card re-renders only when one of those cards changes.
  const earlier = useActiveWorkout(useShallow((s) => earlierCards(s.exercises, exercise.key)));
  const defaultRest = useRestTimer((s) => s.defaultSec);
  // R-637 G5 (c): in a superset, the rest after each round (the last exercise's), for the button on every card.
  const roundRest = useActiveWorkout(useShallow((s) => supersetRestOf(s.exercises, exercise.key)));
  const showRpe = useTrackerPrefs((s) => s.advancedSets);
  // v0.27.0: the column heads (KG / LB, KM / MI) and the Target line follow Profile → Units.
  const units = useUnits();

  const [sheet, setSheet] = useState<SheetName>(null);
  // R-638: one "Add drop set" per opening of the menu (a second tap while it closes adds nothing).
  const dropTapped = useRef(false);
  useEffect(() => {
    if (sheet === 'menu') dropTapped.current = false;
  }, [sheet]);
  const [restSaveError, setRestSaveError] = useState<string | null>(null);
  // R-637 G5 + feel pilot (29 Nov 2026): the rest button's drawn width, so the source + rest part of the row moves
  // under the superset chip when it cannot keep the rest button AND about "Previous: 22 Feb" beside the chip.
  const [restW, setRestW] = useState(0);
  // G5 code review (29 Nov 2026): the row's own width, so that floor never passes it (at font 2.0 the rest button was
  // drawn past the card's edge), and the letters grow only as far as caption text may (the app's 1.6 cap).
  const [rowW, setRowW] = useState(0);
  const onRowLayout = useCallback((e: { nativeEvent: { layout: { width: number } } }) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    setRowW((old) => (old === w ? old : w));
  }, []);
  const captionScale = Math.min(PixelRatio.getFontScale(), textScaleCap(type.size.caption));
  const [typeFor, setTypeFor] = useState<string | null>(null);
  const [rpeFor, setRpeFor] = useState<string | null>(null);
  const reduceMotion = useReduceMotion();
  const [timerFor, setTimerFor] = useState<string | null>(null);
  const [showWhy, setShowWhy] = useState(false);
  const [swapOptions, setSwapOptions] = useState<Alternative[]>([]);
  /** R-750: the move whose numbers the swap sheet's switch would carry (null = no switch). */
  const [carryFrom, setCarryFrom] = useState<string | null>(null);

  // Phase 2: how this exercise is logged and counted (older drafts: weight × reps, as typed).
  const logType = exercise.logType ?? 'weight_reps';
  const loadMode = exercise.loadMode ?? 'one';
  const distUnit = exercise.distUnit ?? 'km';
  const heads = columnHeads(logType, loadMode, distUnit);
  // F64: the machine boxes this exercise shows under each set (none for anything but a machine).
  const machineFields = machineFieldsOf(machineKindOf({ catalogKey: exercise.catalogKey, name: exercise.name, logType }));

  // Two RN Modals swapping in the same frame can drop the second on Android —
  // let the first finish sliding out.
  const openAfterMenu = (next: SheetName): void => {
    setSheet(null);
    setTimeout(() => setSheet(next), 260);
  };

  const group = exercise.supersetGroup ?? null;
  // Read only while the menu / chooser is open (the card re-renders as it opens), so typing on
  // another card never re-renders this one.
  const moves =
    sheet === 'menu'
      ? (() => {
          const list = useActiveWorkout.getState().exercises;
          return { up: moveKind(list, exercise.key, -1), down: moveKind(list, exercise.key, 1) };
        })()
      : null;
  const ssChoices = sheet === 'superset' ? supersetChoices(useActiveWorkout.getState().exercises, exercise.key) : null;
  const onMove = (dir: -1 | 1): void => {
    setSheet(null);
    moveExercise(exercise.key, dir);
    // Bring the moved card into view once it has its new place.
    setTimeout(() => useWorkoutUi.getState().requestScroll(exercise.key), 320);
  };

  // Item 8 (as in Hevy): the name opens the exercise's page (history and how-to). The workout
  // screen stays underneath, exactly as it was. A double tap opens one page.
  const lastOpen = useRef(0);
  const openExercisePage = (): void => {
    const now = Date.now();
    if (now - lastOpen.current < 1000) return;
    lastOpen.current = now;
    // R-141: from the live workout, the page's chart starts on the kg lifted per workout.
    router.push({ pathname: '/exercise/[id]', params: { id: exercise.exerciseId, from: 'workout' } });
  };

  // Note — local text (pushed to the store), synced back on external change.
  const noteRef = useRef<TextInputType>(null);
  const [noteText, setNoteText] = useState(exercise.note ?? '');
  const [noteOpen, setNoteOpen] = useState(!!exercise.note?.trim());
  useEffect(() => {
    if ((exercise.note ?? '') !== noteText) setNoteText(exercise.note ?? '');
    if (exercise.note?.trim()) setNoteOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise.note]);

  // Target weight + rep goal for the set rows' hints (null off-plan). Memoised so the
  // rows (and SetRow's memo) keep identity while the target is unchanged.
  const fillTarget = useMemo(() => (target ? rowTargetFill(target) : null), [target]);
  // U-M8: the RPE tick fills from the target as it is WHEN it fires, not when the RPE was picked.
  const fillTargetRef = useRef(fillTarget);
  fillTargetRef.current = fillTarget;
  // The Target line says "each" / "per side" when the columns do.
  // OWNER-INBOX #19: a first time whose routine gives a starting weight says that weight.
  const firstPlan = exercise.sets.find((s) => !s.isWarmup && s.setType !== 'drop')?.plan;
  const startLine = target ? planStartLine(target, firstPlan, (kg) => `${fmtWeight(kg, units)}${weightIsEach(loadMode) ? ' each' : ''}`) : null;
  const line = target ? (startLine ?? targetLine({ ...target, each: weightIsEach(loadMode), perSide: repsPerSide(loadMode) })) : null;

  // R-306 / R-308 (owner, 3 Nov 2026): a stuck lift asks before going lighter (gone once a set of it is
  // ticked); a lighter Target says why in one line.
  const anyTicked = exercise.sets.some((s) => s.done);
  const kgWords = (kg: number): string => `${fmtWeight(kg, units)}${weightIsEach(loadMode) ? ' each' : ''}`;
  const ask = showStepBack(target, anyTicked) ? stepBackAsk(target.stepBack, kgWords) : null;

  // OWNER-INBOX #9: the kg to beat and what the open sets need (decision 2 A: at most 2 extra reps a
  // set; it never blocks anything). Last time = this card's own PREVIOUS sets, drops left out.
  // R-60: a move with no kilos gets the same line in reps.
  // R-1154 (S5): with "Suggest my next weight and reps" off there is no Target; the box shows the previous total alone.
  const suggestNext = useTrackerPrefs((s) => s.suggestNext);
  const previousOnly = !target && !editing && !easyWeek && previousBoxOnCard(!plusLocked, suggestNext, exercise);
  // R-1287: a grey plate stands in the place of the box while the numbers are read, so the rows do not jump when it comes.
  const boxComes =
    numbersWait &&
    (previousOnly || (!plusLocked && suggestNext !== false)) &&
    exercise.sets.some((s) => !s.done && !s.isWarmup && s.setType !== 'drop');
  const workingSets = exercise.sets.filter((s) => !s.isWarmup && s.setType !== 'drop').length;
  const kgPlanned = useMemo(
    () =>
      target
        ? beatPlan(target, exercise.previousSets.filter((p) => p.setType !== 'drop'))
        : previousOnly
          ? previousPlan(exercise.previousSets, workingSets, logType)
          : null,
    [target, exercise.previousSets, previousOnly, workingSets, logType],
  );

  // Working weight = first entered working set, else today's Target, else last session's first working set.
  const firstWorking = exercise.sets.find((s) => !s.isWarmup && s.weightKg != null);
  const workingWeight = firstWorking?.weightKg ?? fillTarget?.weightKg ?? exercise.previousSets[0]?.weightKg ?? null;

  // R-637 G5 (c, feel review 30 Nov 2026): the first card of a superset said "Rest 0:30" though no rest runs after
  // it (the round goes on to the partner). A superset card shows the rest that runs after the round instead.
  // The accent colour means one thing only: a rest chosen for this exercise (or this superset), never "running".
  const ownRest = roundRest ? roundRest.restSec : (exercise.restSec ?? null);
  const restSec = effectiveRestSec({ restSec: ownRest }, defaultRest);
  const restIsCustom = ownRest != null;
  const restWord = roundRest ? 'Round rest' : 'Rest';
  const restLook = restButtonLook(restIsCustom);
  // R-673 (7g): the body part, shown once, as the tag under the name (round 3: inside the name link).
  const bodyPart = exercise.muscleLabel || exercise.muscleGroup ? exercise.muscleLabel ?? cap(exercise.muscleGroup) : null;
  const restSpoken = roundRest
    ? restSec > 0 ? `Rest timer after each round ${fmtRest(restSec)}. Change` : 'Rest timer after each round off. Change'
    : restSec > 0 ? `Rest timer ${fmtRest(restSec)}. Change` : 'Rest timer off. Change';

  // Per-row derived values, memoised on the exercise object (rebuilt only on edit).
  const rows = useMemo(() => {
    const flags = easyWeek ? new Map<string, never>() : liveRecordFlags(exercise, earlier);
    let working = 0;
    let warm = 0;
    let drops = 0;
    // R-576: a working row's place in today's plan (drop rows take none), as the reasons number the sets.
    let place = 0;
    return exercise.sets.map((s) => {
      const planNo = !s.isWarmup && s.setType !== 'drop' ? ++place : null;
      // PREVIOUS is prevForSet() itself, so display + auto-fill agree: a working row by
      // WORKING-set ordinal (previousSets excludes warm-ups), a warm-up row by warm-up order
      // (previousWarmups, last time's warm-ups of the same workout).
      let label: string;
      // LW-27: how a screen reader names the row ("set 2", "warm-up 1", "drop set 1"); R-660 (2.4): rows 1, D, 2.
      let spoken: string;
      const previous: DraftExercise['previousSets'][number] | null = prevForSet(exercise, s.key);
      if (s.isWarmup) {
        label = 'W';
        warm += 1;
        spoken = `warm-up ${warm}`;
      } else if (s.setType === 'drop') {
        drops += 1;
        label = 'D';
        spoken = `drop set ${drops}`;
      } else {
        working += 1;
        label = String(working);
        spoken = `set ${label}`;
      }
      // R-512 (owner, 14 Nov 2026): no "Set 2 was very hard, so ..." / "felt easy, so ..." line under the rows,
      // and how hard a set felt no longer moves the rows after it (fillForSet).
      return { set: s, label, spoken, planNo, previous, fill: fillForSet(exercise, s.key, fillTarget), record: flags.get(s.key) ?? null };
    });
    // R-1154 (S3): fillForSet reads suggestNext from the store, so the rows are worked out again when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise, fillTarget, earlier, easyWeek, suggestNext, numbersWait]);
  const exerciseRef = useRef(exercise);
  exerciseRef.current = exercise;

  // #9: the line starts from what each row hints (never disagreeing with the rows), see kgProgress.
  // Phone runs 39095656699 / 39095657897 (part UR): worked out on every keystroke, the line grew from
  // one to two lines while a weight was typed, the card moved under the box, and keys were lost. It
  // is now worked out only when a set is ticked, unticked, added or removed (kgTickKey), and holds
  // at most two lines: nothing moves while the member types.
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const tickKey = kgTickKey(rows.map((r) => ({ weightKg: r.set.weightKg, reps: r.set.reps, done: r.set.done, isWarmup: r.set.isWarmup, setType: r.set.setType })));
  const kgLine = useMemo(() => {
    if (!kgPlanned || numbersWait) return null;
    // R-576 rule 2: today's target is the rows' own hints added up (beatRows), so the box and rows agree.
    const br = beatRows(exerciseRef.current, fillTarget);
    // R-673 (7f): set 1 ticked at the old weight: the box follows that weight (no planned-lower day).
    const plan = br ? stayedPlan({ ...kgPlanned, total: br.target }, br.notStepped === true) : kgPlanned;
    const g = kgProgress(
      plan,
      rowsRef.current.map((r) => ({ weightKg: r.set.weightKg, reps: r.set.reps, done: r.set.done, isWarmup: r.set.isWarmup, setType: r.set.setType, hintKg: r.fill?.weightKg, hintReps: r.fill?.reps })),
    );
    const totalFmt = (kg: number) => `${fmtInt(Math.round(kgToDisplay(kg, units)))} ${weightUnit(units)}`;
    // R-516 (owner, 14 Nov 2026, "build it"): while a working set is open, the box is "Previous total:
    // 840 kg · Today's target: 880 kg" over a bar with "720 kg done · 160 kg to go" (no "Next set" words: the
    // row shows them). Every set ticked: the finished line below (green R-498 words), as before.
    const box: LiveBox | null = liveBoxShows(g) ? liveBox(plan, g, totalFmt, kgWords) : null;
    // R-576: open rows topped up after a short set (R-304) say so, and so does a target the sets left cannot reach.
    const topped = rowsRef.current.flatMap((r) => (r.planNo != null && (br?.extra.get(r.set.key) ?? 0) > 0 ? [r.planNo] : []));
    // R-660 (2.1): a planned set turned into a drop set leaves the target. R-673 item 6 (owner, 29 Nov 2026):
    // no sentence says so; the number is simply right.
    const live: Why[] = box
      ? liveWhy({ sets: topped, most: Math.max(0, ...(br ? [...br.extra.values()] : [])), short: br?.short === true, ticked: rowsRef.current.some((r) => r.set.done && !r.set.isWarmup) })
      : [];
    return {
      box,
      live,
      stayed: br?.notStepped === true,
      // Owner, 12 Nov 2026 (R-454): totals never say "each" ("Done: 0 of 1,800 kg", "1,800 kg done ·
      // Previous: 1,720 kg · +80 kg"); "each" stays on the per-set weight (KG EACH, "Suggested: 40 kg each").
      text: box
        ? `${box.head}${GREEN_LINE_BREAK}${box.done}`
        : plan.reps
          ? repLiveLine(plan, g)
          : kgLiveLine(plan, g, totalFmt, (kg) => fmtWeight(kg, units)),
      // Owner, 12 Nov 2026: ONE rule for kilos and reps: green once every working set is ticked and the
      // total is at least last time's (more or the same), `lineGreen`.
      beaten: lineGreen(plan, g),
    };
    // rows are read through the ref on purpose: only tickKey (ticks, adds, removes) moves the line.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kgPlanned, fillTarget, tickKey, units, loadMode, numbersWait]);
  // R-576 (owner, 15 Nov 2026): why this target is unusual, in plain words: the live ones first (a row topped up
  // after a short set is what matters mid-workout), then the plan's, or the Target's own (no box: an easy week,
  // another version, a hold after a long break ...).
  const why: Why[] = useMemo(
    () => (kgPlanned ? [...(kgLine?.live ?? []), ...(stayedPlan(kgPlanned, kgLine?.stayed === true).why ?? [])] : target ? targetWhy(target) : []),
    [kgPlanned, kgLine, target],
  );
  // R-707 (owner O-08, O-09, O-12): a reason about the whole exercise is one note in the box, never an "i" on every
  // set; a reason about some sets only sits behind the box's "i" (R-1052, 14 Dec 2026: no "i" on the set numbers);
  // once every working set is ticked the box shows only the result. The open box says only why (the rows show the plan).
  const working = rows.filter((r) => r.planNo != null);
  const [seenWhy, setSeenWhy] = useState<string | null>(null);
  // R-1154 (F352): a tip the member closed with the X waits behind the "i", for this exercise in every workout.
  const closedKeys = useTrackerPrefs((s) => s.closedTips[exercise.exerciseId]) ?? NO_KEYS;
  const finished = working.length > 0 && working.every((r) => r.set.done);
  const boxed = tipBox(
    why,
    closedKeys,
    target,
    {
      workingSets: working.length,
      doneSets: working.flatMap((r) => (r.set.done ? [r.planNo!] : [])),
      finished,
      seenKey: seenWhy,
    },
    (w) => whyText(w, (kg) => fmtWeight(kg, units)),
  );
  // R-732 (F286, owner's gym note 28 Nov 2026): with no live total box, the box's top line is only what the set rows
  // cannot show, each thing once: the reason note when there is one ("You did 65, 40. That's plenty: try Pistol
  // Squat next ..."), else the short news (a first time, another version). Nothing to say: no box. A box that only
  // holds the "i" (reasons about some sets) keeps the plan line.
  const plainHead = !kgLine && target && line ? boxHead(boxNews(target, line, startLine != null, fillTarget != null && !fillTarget.pickWeight), boxed.notes) : null;
  const plainTop = plainHead ? (plainHead.head ?? (boxed.showI ? line : null)) : null;
  const boxNotes = plainHead?.head != null ? plainHead.notes : boxed.notes;
  // A note on top reads as a note (ink, never cut), as it did under the plan line.
  const headIsNote = plainHead?.head != null && plainHead.note;
  // The live box's head (R-1047: one sentence with its heading, see the Text below); never a note on top.
  const oneLineHead = kgLine?.box != null && !headIsNote;
  // The "i" stands out until its reasons are opened; a new reason (a set came up short) stands out again.
  const iconState = boxed.state;
  // R-1154 (X6): the words under the totals: the open tips, then the reasons about some sets once the "i" opened them.
  const tipLines = [...boxNotes, ...(showWhy ? boxed.more : [])];
  // The "i" shows while something still waits behind it, so it stands beside the X only when a tip is open and a
  // reason about some sets waits.
  const showI = boxed.closedKeys.length > 0 || (boxed.more.length > 0 && !showWhy);
  // R-1154 (X10): in the live box the "i" stands on the done line, so the head keeps the full width.
  const doneLine = kgLine?.box != null;
  const openAllTips = (): void => {
    tap();
    useTrackerPrefs.getState().openTips(exercise.exerciseId, boxed.closedKeys);
    if (boxed.waits) setShowWhy(true);
    setSeenWhy((prev) => seenAfterOpen(prev, boxed.key));
  };
  const closeAllTips = (): void => {
    tap();
    useTrackerPrefs.getState().closeTips(exercise.exerciseId, boxed.openKeys);
    setShowWhy(false);
  };
  // R-707 review: once no reason about some sets is left (its sets were ticked), they close, so a later reason
  // never arrives already open.
  const noneWait = !boxed.waits;
  useEffect(() => {
    if (noneWait) setShowWhy(false);
  }, [noneWait]);
  // R-498: a green line with a previous workout comes as two lines (kgTarget `greenLines`); the rest is one.
  const greenSplit = kgLine?.beaten ? kgLine.text.split(GREEN_LINE_BREAK) : [];
  const greenHead = greenSplit.length === 2 ? greenSplit[0] : null;
  const greenSub = greenSplit.length === 2 ? greenSplit[1] : null;

  // 13 Oct 2026: the rows' widths for this phone and text size; RPE shows at every width.
  // R-690 (F284): laid out for this card's own measured width, handed to its rows too (CardWidthContext), so a
  // window width left at a sideways value after a turn can no longer squeeze the KG and REPS boxes.
  const [cardW, setCardW] = useState(0);
  const onCardLayout = useCallback((e: LayoutChangeEvent): void => {
    const w = Math.round(e.nativeEvent.layout.width);
    setCardW((prev) => (prev === w ? prev : w));
  }, []);
  const rowLayout = useRowLayout(logType, cardW);
  // Where PREVIOUS comes from ("Previous: 3 Oct · Push 1A"); R-637: done only in another workout, the
  // same words naming that workout ("Previous: 3 Oct · Legs B"). Information only.
  const sourceLine = useMemo(
    () => cardSourceLine(exercise, units),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [exercise.previousSets, exercise.lastFrom, exercise.elsewhere, exercise.startFrom, exercise.logType, exercise.loadMode, exercise.distUnit, units],
  );
  const onOpenType = useCallback((setKey: string) => setTypeFor(setKey), []);
  const onOpenRpe = useCallback((setKey: string) => setRpeFor(setKey), []);
  const onOpenTimer = useCallback((setKey: string) => setTimerFor(setKey), []);
  const typeSet = typeFor ? exercise.sets.find((s) => s.key === typeFor) ?? null : null;
  const rpeSet = rpeFor ? exercise.sets.find((s) => s.key === rpeFor) ?? null : null;
  // Review: the set went while its RPE sheet was open — forget it, so an Undo cannot reopen the sheet.
  useEffect(() => {
    if (rpeFor && !rpeSet) setRpeFor(null);
  }, [rpeFor, rpeSet]);
  const timerRow = timerFor ? rows.find((r) => r.set.key === timerFor) ?? null : null;
  const timerGoal = timerRow ? timerRow.set.durationSec ?? timerRow.fill?.durationSec ?? null : null;

  // "Try a harder / easier version": switch this card to the linked exercise, while
  // nothing has been ticked yet (logged sets stay with the exercise they were done on).
  const version = target?.version ?? null;
  // LW-31: also after a tick (the ticked sets stay with this exercise; see swapExercise).
  const canSwitch = version?.id != null && !editing;
  // R-1154 (X7): the switch stands under the tip that names the version, and closes with it.
  const versionTip = why.some((w) => w.kind === 'said') ? splitTips(why, closedKeys, target).open.some((w) => w.kind === 'said') : boxed.closedKeys.length === 0;
  const showSwitch = canSwitch && !finished && versionTip;
  const onSwitch = async (): Promise<void> => {
    if (!version?.id) return;
    const next = await getExerciseById(version.id).catch(() => null);
    if (!next) {
      void tell('Not in your library', `${version.name} is not in your exercise library.`);
      return;
    }
    const ok = await swapExercise(exercise.key, next).catch(() => false);
    if (!ok) void tell('Could not switch', 'Please try again.');
  };

  // Phase 4: swap for today. LW-31: also after a tick, and for the member's own exercises
  // (they have no library matches: the full picker opens instead).
  const canSwapToday = !editing;
  const openSwapPicker = (): void => {
    router.push({ pathname: '/session/add-exercise', params: { swap: exercise.key } });
  };
  const onOpenSwap = async (): Promise<void> => {
    const key = exercise.catalogKey;
    if (!key) {
      openSwapPicker();
      return;
    }
    const st = useActiveWorkout.getState();
    const ctx = await swapContextFor(st.planDayId).catch(() => null);
    const exclude = st.exercises.flatMap((e) => (e.catalogKey ? [e.catalogKey] : []));
    const alts = alternativesFor(key, {
      level: ctx?.level ?? 'intermediate',
      exclude,
      equipment: ctx?.equipment ?? 'gym',
      sore: ctx?.sore ?? [],
      avoid: ctx?.avoid ?? [],
    });
    // R-750: the switch only when this card has numbers to carry AND at least one choice would get them (G5 B1: never a
    // switch that does nothing, e.g. Push-Up -> a decline push-up, or a press -> a plank).
    const day = st.startedAt != null ? toISO(new Date(st.startedAt)) : todayISO();
    const src = startFromSourceOf(exercise, day);
    const carries = src != null && carriesToAny(src, alts.map((a) => a.key), { units, todayISO: day });
    setCarryFrom(carries && src ? src.name : null);
    setSwapOptions(alts);
    setSheet('swap');
  };
  const onPickSwap = async (a: Alternative, carry: boolean): Promise<void> => {
    setSheet(null);
    const id = (await exerciseIdsForKeys([a.key]).catch(() => new Map<string, string>())).get(a.key);
    const next = id ? await getExerciseById(id).catch(() => null) : null;
    if (!next) {
      void tell('Could not swap', 'Please try again.');
      return;
    }
    const ok = await swapExercise(exercise.key, next, { startFrom: carry }).catch(() => false);
    if (!ok) void tell('Could not swap', 'Please try again.');
  };

  const confirmRemove = (): void => {
    void askConfirm({
      title: 'Remove exercise?',
      body: `Remove ${exercise.name} and its sets from this workout.`,
      confirmLabel: 'Remove',
      destructive: true,
    }).then((ok) => {
      if (ok) removeExercise(exercise.key);
    });
  };

  const onWarmup = (): void => {
    if (workingWeight == null || workingWeight <= 0) {
      void tell('Set a working weight first', 'Enter a weight on a working set, then add warm-up sets.');
      return;
    }
    // C3-15: a barbell's warm-ups never go under the empty bar, and use the gym's plates.
    const w = computeWarmups(workingWeight, memberStepKg(exercise, useTrackerPrefs.getState().machineStep), undefined, warmupBarFor(exercise.equipment, units));
    if (w.length > 0) insertWarmupSets(exercise.key, w);
  };

  const onNote = (t: string): void => {
    setNoteText(t);
    setExerciseNote(exercise.key, t);
  };

  // R-1064 (night run 15 Dec 2026, U637): whether the chip-and-rest row draws. One value for the row and for the
  // head's pull below it, so the two never drift apart.
  const cardRowShown = !(group == null && !(sourceLine && !compact) && editing);
  return (
    <CardWidthContext.Provider value={cardW}>
    <View
      onLayout={onCardLayout}
      style={{
        // R-951 (F230): the current card has an accent edge. R-1047 (approved card layout, 13 Dec 2026): a 1.5 dp
        // accent edge on the normal card surface (no tint). The padding takes back the extra border so nothing
        // inside moves; a superset keeps its 3 dp left bar.
        backgroundColor: color.surface,
        borderRadius: 20,
        borderWidth: isCurrent ? CURRENT_EDGE : 1,
        borderColor: isCurrent ? color.accent : color.border,
        borderLeftWidth: group != null ? 3 : isCurrent ? CURRENT_EDGE : 1,
        borderLeftColor: group != null || isCurrent ? color.accent : color.border,
        padding: isCurrent ? space.lg + 1 - CURRENT_EDGE : space.lg,
        paddingLeft: space.lg + (group != null ? 3 : 1) - (group != null ? 3 : isCurrent ? CURRENT_EDGE : 1),
        gap: space.sm,
      }}
    >
      {/* header — the small picture opens the moving demo (never autoplays here) */}
      {(wrapHandle ?? noWrap)(
      // R-1064 (night run 15 Dec 2026, U637 red): Android cuts a child's tap box to its parent's box. So the head takes
      // the pulls its children used to take: up 8 dp for the drag bar (the bar stays inside the hold area) and, when the
      // chip-and-rest row shows on a full card, 8 dp back from the card's gap below it (the row's 48 dp tap boxes stay
      // inside the head; before, the head ended 8 dp above them and cut them to 40 dp). The card looks the same.
      <View style={{ marginTop: canDrag ? -space.sm : 0, marginBottom: cardRowShown && !compact ? -space.sm : 0 }}>
      {/* Inside the hold area (the name row's wrap), so holding the bar itself lifts the card. */}
      {canDrag ? <DragGrip style={{ marginBottom: space.sm - space.xs }} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
        <ExerciseThumb
          catalogKey={exercise.catalogKey ?? null}
          name={exercise.name}
          // R-1047 (approved card layout, 13 Dec 2026): 48 dp, the height of the name link beside it.
          size={48}
          testID="exercise-thumb-show-how-to-do"
          media={{ uri: exercise.mediaUri ?? null, type: exercise.mediaType ?? null }}
          onPress={() => setSheet('demo')}
        />
        <View style={{ flex: 1 }}>
          {/* R-637 round 3 (C5): the name and the body-part tag under it are one link, at least 48 dp tall itself.
              Round 2 used a hitSlop, but on Android a touch outside the parent's box never reaches the child. */}
          <Pressable
            onPress={openExercisePage}
            accessibilityRole="link"
            accessibilityLabel={`${exercise.name}${isCurrent ? ', doing now' : ''}. Open its history and how-to`}
            style={{ alignSelf: 'flex-start', maxWidth: '100%', minHeight: 48, minWidth: 48, justifyContent: 'center' }}
            testID="exercise-log-card-open-its-history-and-how-to"
          >
            <Text numberOfLines={2} style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
              {exercise.name}
            </Text>
            {/* R-673 (7g, owner 29 Nov 2026): the muscle tag is back under the name (gone since R-637). Round 3: its
                own stop for TalkBack, so the body part is still read out inside the name link. */}
            {bodyPart ? (
              <View style={{ flexDirection: 'row', marginTop: 4 }} testID="card-muscle-tag" accessible accessibilityLabel={bodyPart}>
                <Badge label={bodyPart} tone="accent" />
              </View>
            ) : null}
          </Pressable>
        </View>
        <Pressable
          onPress={() => setSheet('menu')}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`More for ${exercise.name}`}
          style={{
            width: 36,
            height: 36,
            borderRadius: radius.pill,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: color.surfaceRaised,
            borderWidth: 1,
            borderColor: color.border,
          }}
          testID="exercise-log-card-more-for"
        >
          <Glyph name="more" size={20} color={color.inkSecondary} />
        </Pressable>
      </View>
      {/* R-637 (owner, 28 Nov 2026, approved design v5; replaces the R-359 row): one row under the picture and
          the name, from the card's left edge: [Superset chip] "Previous: 21 Nov · Push 1A" ... [Rest 2:00 pencil].
          The source text takes up to two lines (R-673 7g: one line cut "Previous: 29 Nov · Eveni…"), then ends
          in "…"; the rest button keeps its size and never wraps under it. */}
      {/* R-1047 (approved card layout, 13 Dec 2026): the row tucks 4 dp under the name row and gives 8 dp back to the
          card's gap below it, so it reads as a 24 dp line while the rest button keeps its 48 dp tall target. */}
      {/* Night run 14 Dec 2026 (U637, 360 dp, text 1.3): when the rest button wraps under the Superset chip, the row's
          height left out the gap between its two lines, so the rest button's 48 dp target was cut to 40 dp (its
          bottom 8 dp took no taps). No gap between lines: each 48 dp target already holds its own air. */}
      {/* R-1064: the 8 dp given back to the card's gap is now the head's own margin (above), not this row's. */}
      {!cardRowShown ? null : (
      <View onLayout={onRowLayout} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.sm, rowGap: 0, marginTop: -space.xs }}>
        {group != null ? (
          <Pressable
            onPress={() => setSheet('superset')}
            accessibilityRole="button"
            accessibilityLabel="Edit superset"
            // Round 3 (C5): the 23 dp chip sits in a 48 dp tall target of its own (no hitSlop past the row).
            style={{ flexShrink: 0, minHeight: 48, minWidth: 48, justifyContent: 'center' }}
            testID="exercise-log-card-edit-superset"
          >
            <Badge label={`Superset ${supersetLabel(group)}`} tone="neutral" />
          </Pressable>
        ) : null}
        {/* The source + rest part: it takes the rest of the line, but never less than the rest button plus room for
            "Previous: 22 Feb" (about 9 letters wide at this text size); with less room it moves under the chip. */}
        <View
          style={{
            flexGrow: 1,
            flexBasis: 0,
            minWidth: Math.min(rowW || Number.MAX_SAFE_INTEGER, restW + (sourceLine && !compact ? Math.round(type.size.caption * SOURCE_MIN_EM * captionScale) : 0)),
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.sm,
          }}
        >
        {/* 13 Oct 2026: where PREVIOUS comes from. */}
        {sourceLine && !compact ? (
          <Text
            accessibilityLabel={sourceLine.spoken}
            numberOfLines={sourceLine.maxLines ?? 2}
            style={{ flexShrink: 1, fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted }}
          >
            {shownSourceText(sourceLine.text)}
          </Text>
        ) : null}
        {editing ? null : (
        <Pressable
          onPress={() => setSheet('rest')}
          onLayout={(e) => {
            const w = Math.ceil(e.nativeEvent.layout.width);
            if (w !== restW) setRestW(w);
          }}
          accessibilityRole="button"
          // Spoken: `Rest timer ${fmtRest(restSec)}. Change` / 'Rest timer off. Change'; in a superset
          // "Rest timer after each round 0:30. Change" (restSpoken above).
          accessibilityLabel={restSpoken}
          // Round 3 (C5): a 48 dp tall target of its own holds the 32 dp pill; no hitSlop past the row.
          style={{ marginLeft: 'auto', flexShrink: 0, minHeight: 48, justifyContent: 'center' }}
          testID="exercise-log-card-set-sheet"
        >
          <View
            style={{
              minHeight: 32,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: space.xs,
              // R-1047 (approved card layout, 13 Dec 2026): no fill and no border (R-707's filled pill is gone); the
              // clock icon, the pencil and the 48 dp target say "button". The colour keeps its meaning: accent only
              // when the member chose this rest, the default rest in normal text.
            }}
          >
            <Icon name="clock" size={13} color={color[restLook.ink]} />
            {/* "Rest 2:00" / "Rest off" in two pieces, so no text on the card equals a rest picker choice
                ("Rest 2:00") drawn over it; the button is found and spoken by its label above.
                In a superset: "Round rest 0:30" / "Round rest off" (R-637 G5 c). */}
            <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: color[restLook.ink] }}>{restWord}</Text>
            <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: color[restLook.ink] }}>
              {restSec > 0 ? fmtRest(restSec) : 'off'}
            </Text>
            <Glyph name="pencil" size={12} color={color[restLook.ink]} />
          </View>
        </Pressable>
        )}
        </View>
      </View>
      )}
      </View>,
      )}

      {/* 15 Oct 2026: while a card is held to drag, every card shows only its name row. */}
      {compact ? null : (
      <>
      {/* note — carries forward to the next workout with this exercise */}
      {noteOpen ? (
        <TextInput
          ref={noteRef}
          value={noteText}
          onChangeText={onNote}
          onBlur={() => {
            if (!noteText.trim()) setNoteOpen(false);
          }}
          placeholder="Note, e.g. seat height 6"
          placeholderTextColor={color.inkFaint}
          multiline
          accessibilityLabel={`Note for ${exercise.name}`}
          style={{
            minHeight: 36,
            borderRadius: radius.sm,
            backgroundColor: color.surfaceSunken,
            borderWidth: 1,
            borderColor: color.border,
            paddingHorizontal: space.md,
            paddingTop: 8,
            paddingBottom: 8,
            fontFamily: type.body,
            fontSize: type.size.sub,
            color: color.inkSecondary,
          }}
        />
      ) : null}

      {/* coach target (Phase C1) — inline prescription, tap for the why. R-73 (owner, 22 Oct 2026: "this
          yellow color target suggestion is static ... if your suggestion is right there in the grayed out
          boxes already, then why do I need that part?"): with kilos (or reps) to beat, the box shows the
          live line instead — done so far and what the open sets need — and turns green once every set is
          done at last time's total or more (owner, 12 Nov 2026, `lineGreen`). R-1154: each tip has an X, and a
          closed one stays one tap away (ⓘ). */}
      {boxComes ? <Skeleton width="100%" height={70} radius={radius.sm} /> : null}
      {(target && line && (kgLine || plainTop)) || (previousOnly && kgLine) ? (
        // R-1154 (X8): the box is a plain View with no press and no label. On an iPhone a control inside an accessible
        // block cannot be reached or found, so the words are two accessible blocks (the totals, the tips) and the X, the
        // "i" and Switch stand beside them, never inside.
        <View
          style={{
            gap: 4,
            borderRadius: radius.sm,
            // R-707 (owner O-08: he did not like the green finished box): the same quiet box as before the last
            // tick; the green tick and the green words say "beaten".
            backgroundColor: color.surfaceSunken,
            borderWidth: 1,
            borderColor: color.border,
            paddingHorizontal: space.md,
            paddingVertical: 8,
          }}
        >
          <View style={doneLine ? undefined : { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
            {/* R-951 (family fix): the live box's "Target 1,000 kg" is the TOTAL; spoken after "Target 60 kg · 10, 9, 7"
                it said "Target" twice for two different things, so a screen reader hears "Total target 1,000 kg". A top
                line that is not the plan (a note, "This is an easy week.") is spoken after it.
                R-951 (lint R-874): the box's own name, per exercise. An iPhone test cannot see the words inside this
                accessible block; it reads the block by this name (its spoken label). */}
            <View
              accessible
              accessibilityLabel={`${target && line ? `Target ${line}.` : ''}${kgLine ? ` ${spokenBox(kgLine.text.split(GREEN_LINE_BREAK).join('. '), true, kgLine.box?.titleOn)}.` : plainTop && plainTop !== line ? ` ${plainTop}` : ''}`.trim()}
              style={{ gap: 4, ...(doneLine ? {} : { flex: 1 }) }}
              testID={`target-box-${exercise.name}`}
            >
              {/* TG-10: the whole Target, wrapping onto a second or third line at large text —
                  never "42.5 kg each · aim f…". 13 Oct 2026 (owner: the pill sat low and the ⓘ high):
                  ◎, the words and the pill share ONE vertical centre with even 8 dp gaps; when the words
                  wrap, the others centre on the whole block. The ⓘ stands beside this block (R-1154). */}
              {/* R-951 (feel review): the box says once that its numbers are every set added up, in the quiet style
                  of the SET / PREVIOUS heads; the spoken label opens with the same words (spokenBox). R-957 (owner, 10 Dec
                  2026: "applied everywhere"): in every state of the box, also after the last set ("Done: 850 of 990 kg",
                  "Previous total beaten!"), never only while a set is open. A kg or reps line never has a note on top. */}
              {/* R-1047 (approved card layout, 13 Dec 2026): in the live box the heading opens the head's own sentence. */}
              {kgLine != null && !oneLineHead ? <TotalHead /> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                {/* R-1047 G5 (feel review 14 Dec 2026): the approved live box has no ◎ before its one sentence, so
                    "TOTAL OF ALL SETS:" starts on the same edge as "0 kg done" under it. Other states keep ◎ / ✓. */}
                {oneLineHead ? null : (
                  <Icon name={kgLine?.beaten ? 'check' : 'target'} size={14} color={kgLine?.beaten ? color.goodText : color.accentBright} />
                )}
                <Text
                  style={{
                    flex: 1,
                    flexShrink: 1,
                    fontFamily: headIsNote ? type.bodyMedium : type.bodySemi,
                    fontSize: type.size.sub,
                    color: kgLine?.beaten ? color.goodText : headIsNote ? color.ink : color.accentBright,
                  }}
                  // R-516: line 1 may wrap at 360 dp and a large text size; never cut. R-732: nor a note on top.
                  // R-1047 (approved card layout, 13 Dec 2026; replaces R-951 F349's one-line shrink): the live box's line
                  // is "TOTAL OF ALL SETS: Previous 980 kg · Target 1,000 kg" at full size; it wraps only after the colon or
                  // at the "·" (liveBoxLine), never shrinks and is never cut.
                  numberOfLines={kgLine?.box || headIsNote ? undefined : greenHead != null ? 5 : 3}
                  // R-1047 (tap lint R-874): no hidden name here. This text sits in the accessible box, so an iPhone test
                  // cannot see a name on it; phone tests (sub-uat-r454-line) read the box's own name, target-box-*,
                  // whose spoken label holds these same words.
                >
                  {oneLineHead && kgLine?.box ? (
                    <>
                      {/* R-1154 (W3): on a weight-change day the heading stands on the done line: a weight is no total. */}
                      {kgLine.box.titleOn === 'head' ? (
                        <>
                          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: color.inkMuted, letterSpacing: 0.4 }}>
                            {liveBoxLine(kgLine.box.head).title}
                          </Text>{' '}
                        </>
                      ) : null}
                      <Text style={{ fontFamily: type.bodyBold }}>{liveBoxLine(kgLine.box.head).words}</Text>
                    </>
                  ) : kgLine?.box ? (
                    kgLine.box.head
                  ) : greenHead != null ? (
                    <>
                      {/* R-498 (owner, 14 Nov 2026): the shout first, big and bold ("Previous total beaten!
                          +200 kg"), then both totals, small and a little faded ("Done 1,650 kg · Previous 1,450 kg"). */}
                      <Text style={{ fontFamily: type.bodyBold, fontSize: type.size.body }}>{greenHead}</Text>
                      {GREEN_LINE_BREAK}
                      <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkSecondary }}>{greenSub}</Text>
                    </>
                  ) : kgLine ? (
                    kgLine.text
                  ) : (
                    plainTop
                  )}
                </Text>
                {target && !kgLine && targetBadge(target) ? (
                  <Badge label={targetBadge(target)!} tone={BADGE_TONE[targetBadge(target)!]} />
                ) : null}
              </View>
              {/* R-516: the progress bar (orange on a darker track, thin, rounded) and what is done / to go. Full once
                  the target is passed ("+40 kg over target"). The words wrap at a large text size, never cut. */}
              {/* R-1047 (approved card layout, 13 Dec 2026): what is done / to go first, then the bar under it. */}
              {kgLine?.box ? (
                <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkSecondary, paddingRight: showI ? 32 : 0 }}>
                  {kgLine.box.titleOn === 'done' ? (
                    <>
                      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: color.inkMuted, letterSpacing: 0.4 }}>
                        {liveBoxLine(kgLine.box.head).title}
                      </Text>{' '}
                    </>
                  ) : null}
                  {/* R-1154 (W8): it breaks only at the "·". */}
                  {glueParts(kgLine.box.done)}
                </Text>
              ) : null}
            </View>
            {/* The totals block ends here. */}
            {/* R-1154 (X1, X6): the "i" brings a closed tip back, and opens the reasons about some sets only. X10: on the
                done line it takes no room from the head. */}
            {showI ? (
              <Pressable
                onPress={openAllTips}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Show the tip again"
                style={({ pressed }) => [{ opacity: pressed ? 0.6 : 1 }, doneLine ? { position: 'absolute', right: 0, bottom: 0 } : { marginTop: -3 }]}
                testID={`target-tip-open-${exercise.name}`}
              >
                {/* No name of its own: an iPhone hides a name inside a button. Tests read target-tip-open-*. */}
                <WhyIcon state={iconState} open={false} />
              </Pressable>
            ) : null}
            {headIsNote ? <TipClose name={exercise.name} onClose={closeAllTips} /> : null}
          </View>
          {kgLine?.box ? (
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{ height: 6, borderRadius: radius.pill, backgroundColor: color.borderStrong, overflow: 'hidden' }}
            >
              <View
                testID={`target-bar-${exercise.name}`}
                style={{ width: `${Math.round(kgLine.box.share * 1000) / 10}%`, height: 6, borderRadius: radius.pill, backgroundColor: color.accentBright }}
              />
            </View>
          ) : null}
          {/* R-576 / R-707: why the target is unusual, in the box itself: the tips, then the reasons about some sets once
              the "i" opened them. R-1154 (X1): one X on their first line closes them all. The plan itself is never told
              again here: the rows show it (owner O-09, O-12). */}
          {tipLines.length > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
              <View accessible accessibilityLabel={tipLines.join(' ')} style={{ flex: 1, gap: 2 }} testID={`target-reason-${exercise.name}`}>
                {tipLines.map((w) => (
                  <Text key={w} style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.ink, lineHeight: 18 }}>
                    {w}
                  </Text>
                ))}
              </View>
              {headIsNote ? null : <TipClose name={exercise.name} onClose={closeAllTips} />}
            </View>
          ) : null}
          {showSwitch && version ? (
            <Pressable
              onPress={() => void onSwitch()}
              hitSlop={7}
              accessibilityRole="button"
              accessibilityLabel={`Switch to ${version.name}`}
              style={{
                marginTop: 4,
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.xs,
                alignSelf: 'flex-start',
                paddingHorizontal: space.md,
                minHeight: 34,
                borderRadius: radius.pill,
                backgroundColor: color.accentSoft,
              }}
            >
              <Glyph name="swap" size={16} color={color.accent} />
              <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>
                Switch to {version.name}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {/* R-308: a stuck lift asks first: Try the lighter weight today, or Stay. Inline, never a pop-up. */}
      {ask ? (
        <View
          style={{
            gap: space.sm,
            borderRadius: radius.sm,
            backgroundColor: color.surfaceSunken,
            borderWidth: 1,
            borderColor: color.border,
            paddingHorizontal: space.md,
            paddingVertical: space.sm,
          }}
        >
          <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 18 }}>{ask.text}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            <Pressable
              onPress={() => {
                tap();
                answerStepBack(exercise.key, exercise.exerciseId, 'tried');
              }}
              hitSlop={7}
              accessibilityRole="button"
              accessibilityLabel={ask.tryLabel}
              style={{ paddingHorizontal: space.md, minHeight: 34, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: color.accentSoft }}
              testID="exercise-log-card-button"
            >
              <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>{ask.tryLabel}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                tap();
                answerStepBack(exercise.key, exercise.exerciseId, 'declined');
              }}
              hitSlop={7}
              accessibilityRole="button"
              accessibilityLabel={ask.stayLabel}
              style={{ paddingHorizontal: space.md, minHeight: 34, justifyContent: 'center', borderRadius: radius.pill, borderWidth: 1, borderColor: color.border }}
              testID="exercise-log-card-button-2"
            >
              <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkSecondary }}>{ask.stayLabel}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {plusLocked && !target && !editing && !compact && exercise.previousSets.length > 0 ? (
        <Pressable
          onPress={() => void explainLocked('weightSuggestions', () => router.push('/plus'))}
          accessibilityRole="button"
          accessibilityLabel={suggestionLockedLine(onIphone())}
          hitSlop={8}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 32, paddingHorizontal: space.xs, opacity: pressed ? 0.6 : 1 })}
          testID="exercise-log-card-explain-locked"
        >
          <Icon name="target" size={14} color={color.inkMuted} />
          <Text style={{ flex: 1, fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted }}>{suggestionLockedLine(onIphone())}</Text>
        </Pressable>
      ) : null}
      {/* R-65 / R-73: the live kg line now sits in the Target box above (green by `lineGreen`). A plan with
          no Target line to hold it (never today) shows it here. */}
      {kgLine && !(target && line) && !previousOnly ? (
        <Text numberOfLines={2} style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: kgLine.beaten ? color.goodText : color.inkSecondary, paddingHorizontal: space.xs }}>
          {kgLine.text}
        </Text>
      ) : null}

      {/* the set table; on a phone under 400 dp it reaches into the card's padding (rowLayout.bleed).
          R-1047 (approved card layout, 13 Dec 2026): rows 4 dp apart (they were 8). */}
      <View style={{ gap: space.xs, marginHorizontal: -rowLayout.bleed }}>
        {/* column header — the words say what to type ("KG EACH" = one dumbbell); the same widths
            and gaps as the set rows (useRowLayout). Two lines rather than cut off at a large text size.
            R-705 (19g, run 46353337796): Android fits a shrink-to-fit text once, so after the phone turned the
            heads kept their upright sizes ("PREVIO" cut at full size, KG and REPS tiny). The key redraws them
            whenever the columns change width, so they fit again. */}
        <View
          key={`${rowLayout.setW}:${rowLayout.prevW}:${rowLayout.inputW}`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: rowLayout.gap, paddingHorizontal: rowLayout.padX }}
        >
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[colHead(), { width: rowLayout.setW, textAlign: 'center' }]}>
            SET
          </Text>
          {rowLayout.prevCell ? (
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
              style={[colHead(), { width: rowLayout.prevW, marginHorizontal: rowLayout.prevGap - rowLayout.gap }]}
            >
              PREVIOUS
            </Text>
          ) : null}
          {heads.distance ? <Text {...headFit} style={[colHead(), colFlex]}>{heads.distance}</Text> : null}
          {heads.weight ? <Text {...headFit} style={[colHead(), colFlex]}>{heads.weight}</Text> : null}
          {heads.reps ? <Text {...headFit} style={[colHead(), colFlex]}>{heads.reps}</Text> : null}
          {heads.time ? <Text {...headFit} style={[colHead(), colFlex]}>{heads.time}</Text> : null}
          {logType === 'time' ? <View style={{ width: rowLayout.checkW }} /> : null}
          {rowLayout.rpeCell ? (
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[colHead(), { width: rowLayout.rpeW, textAlign: 'center' }]}>
              RPE
            </Text>
          ) : null}
          <View style={{ width: rowLayout.checkW, alignItems: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Icon name="check" size={14} color={color.inkMuted} />
          </View>
        </View>

        {rows.map((r, i) => (
          <Fragment key={r.set.key}>
          <SetRow
            exKey={exercise.key}
            set={r.set}
            label={r.label}
            previous={r.previous}
            fill={r.fill}
            record={r.record}
            onOpenType={onOpenType}
            onOpenRpe={onOpenRpe}
            logType={logType}
            distUnit={distUnit}
            onOpenTimer={logType === 'time' ? onOpenTimer : undefined}
            exName={exercise.name}
            spoken={r.spoken}
          />
          {/* F438: in the member's very first workout, a callout under the first set points up at its tick box. */}
          {firstSetHint && i === 0 ? (
            <View
              testID="first-set-hint"
              accessibilityLiveRegion="polite"
              style={{ alignItems: 'flex-end', paddingRight: rowLayout.padX, marginTop: 2, marginBottom: space.xs }}
            >
              <View
                style={{
                  width: 0,
                  height: 0,
                  marginRight: Math.max(0, rowLayout.checkW / 2 - 7),
                  borderLeftWidth: 7,
                  borderRightWidth: 7,
                  borderBottomWidth: 8,
                  borderLeftColor: 'transparent',
                  borderRightColor: 'transparent',
                  borderBottomColor: color.accent,
                }}
              />
              <View style={{ maxWidth: '90%', backgroundColor: color.accent, borderRadius: radius.md, paddingHorizontal: space.sm, paddingVertical: space.xs }}>
                <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: color.onAccent }}>Do your set, then tap this box.</Text>
              </View>
            </View>
          ) : null}
          {/* R-638: no rest after this set, because its drop set is next; say so where the rest would show. */}
          {dropNextKeys !== '' && dropNextKeys.split('|').includes(r.set.key) ? (
            <Text
              style={{
                paddingLeft: rowLayout.padX + rowLayout.setW + rowLayout.gap,
                paddingVertical: 2,
                fontFamily: type.body,
                fontSize: type.size.caption,
                color: color.inkMuted,
              }}
            >
              {DROP_NEXT_LINE}
            </Text>
          ) : null}
          {/* F64: a treadmill's speed and incline, a bike's / rower's level — only on those machines. */}
          {machineFields.length > 0 ? (
            <MachineDetailsRow
              exKey={exercise.key}
              setKey={r.set.key}
              machine={r.set.machine}
              fields={machineFields}
              spoken={r.spoken}
              insetLeft={rowLayout.padX + rowLayout.setW + rowLayout.gap}
            />
          ) : null}
          </Fragment>
        ))}
      </View>

      <View style={{ marginTop: space.xs }}>
        <GhostButton label="Add set" icon="plus" onPress={() => addSet(exercise.key)} />
      </View>

      </>
      )}

      {/* ---- sheets ---- */}
      <TrackerSheet visible={sheet === 'menu'} title={exercise.name} onClose={() => setSheet(null)}>
        <View style={{ gap: 2 }}>
          {/* R-637 G5 (a, feel review 30 Nov 2026): no body-part line here any more. The muscle tag is back under
              the name (R-673 7g), so the menu showed the body part a second time. */}
          <MenuRow
            label={noteOpen ? 'Edit note' : 'Add note'}
            leading={<Glyph name="pencil" size={20} color={color.accent} />}
            onPress={() => {
              setSheet(null);
              setNoteOpen(true);
              setTimeout(() => noteRef.current?.focus(), 300);
            }}
          />
          {logType === 'weight_reps' ? (
            <MenuRow
              label="Add warm-up sets"
              leading={<Icon name="plus" size={20} color={color.accent} />}
              onPress={() => {
                setSheet(null);
                onWarmup();
              }}
            />
          ) : null}
          {/* R-638 (approval item 4b, 29 Nov 2026): one empty drop row after the last set. */}
          {canAddDropSet(exercise, compact) ? (
            <MenuRow
              label="Add drop set"
              leading={<Icon name="plus" size={20} color={color.accent} />}
              onPress={() => {
                setSheet(null);
                if (dropTapped.current) return;
                dropTapped.current = true;
                addDropSet(exercise.key);
              }}
            />
          ) : null}
          {hasCountingChoice(exercise) ? (
            <MenuRow
              label="Counting"
              value={LOAD_MODE_LABEL[loadMode].title}
              leading={<Glyph name="scale-split" size={20} color={color.accent} />}
              onPress={() => openAfterMenu('counting')}
            />
          ) : null}
          {exercise.equipment === 'barbell' && logType === 'weight_reps' ? (
            <MenuRow
              label="Plate calculator"
              leading={<Icon name="dumbbell" size={20} color={color.accent} />}
              onPress={() => {
                // F56 (R-461): the plate calculator is part of MettleUp Plus.
                if (!canUseNow('calculators')) {
                  setSheet(null);
                  void explainLocked('calculators', () => router.push('/plus'));
                  return;
                }
                openAfterMenu('plates');
              }}
            />
          ) : null}
          {moves?.up ? (
            <MenuRow
              label={moves.up === 'superset' ? 'Move superset up' : 'Move up'}
              leading={<Glyph name="chevron-up" size={20} color={color.accent} />}
              onPress={() => onMove(-1)}
            />
          ) : null}
          {moves?.down ? (
            <MenuRow
              label={moves.down === 'superset' ? 'Move superset down' : 'Move down'}
              leading={<Glyph name="chevron-down" size={20} color={color.accent} />}
              onPress={() => onMove(1)}
            />
          ) : null}
          <MenuRow
            label="Superset"
            value={group != null ? supersetLabel(group) : undefined}
            leading={<Icon name="zap" size={20} color={color.accent} />}
            onPress={() => openAfterMenu('superset')}
          />
          {canSwapToday ? (
            <MenuRow
              label="Swap exercise"
              value="This workout"
              leading={<Glyph name="swap" size={20} color={color.accent} />}
              onPress={() => {
                setSheet(null);
                setTimeout(() => void onOpenSwap(), 260);
              }}
            />
          ) : null}
          <MenuRow
            label="Remove exercise"
            danger
            leading={<Glyph name="trash" size={20} color={color.criticalText} />}
            onPress={() => {
              setSheet(null);
              setTimeout(confirmRemove, 260);
            }}
          />
        </View>
      </TrackerSheet>

      <RestPickerSheet
        visible={sheet === 'rest'}
        title={roundRest ? 'Rest after each round' : 'Rest timer'}
        subtitle={
          roundRest && group != null
            ? `For Superset ${supersetLabel(group)} in this workout. Each exercise keeps its own rest.`
            : `For ${exercise.name}. Saved for next time.`
        }
        value={ownRest}
        defaultSec={defaultRest}
        error={restSaveError}
        onChoose={(sec) => {
          setRestSaveError(null);
          if (roundRest && group != null) {
            // R-637 review item 2 (owner choice A, 30 Nov 2026): a round rest is for this workout and this superset
            // only; each exercise keeps its own saved rest. Round 2 (finding 13): one line says so, with Undo.
            const keys = new Set(roundRest.keys.split('\n'));
            const before = useActiveWorkout.getState().exercises.find((e) => keys.has(e.key) && e.roundRestSec !== undefined)?.roundRestSec;
            setRoundRest(exercise.key, sec);
            setSheet(null);
            if (sec !== roundRest.restSec) {
              noteRest(restSavedLine({ sec, defaultSec: defaultRest, round: true }), {
                kind: 'round',
                exKey: exercise.key,
                roundRestSec: before,
              });
            }
            return;
          }
          // Phase 2 (RT-11): close only once it is kept for next time; else say so, calmly. Round 3 (C1, C2): the
          // store shows the "Rest 2:00 saved" line (never in a past workout, where nothing is saved), and its Undo
          // puts back the exercise's own saved rest.
          void pickRestSec(exercise.key, sec, restSavedLine({ sec, defaultSec: defaultRest })).then((kept) => {
            if (!kept) {
              setRestSaveError("Couldn't save it for next time. It applies to this workout.");
              return;
            }
            setSheet(null);
          });
        }}
        onClose={() => {
          setRestSaveError(null);
          setSheet(null);
        }}
      />
      <PlateCalcSheet visible={sheet === 'plates'} initialKg={workingWeight ?? 0} onClose={() => setSheet(null)} />
      <SwapSheet
        visible={sheet === 'swap'}
        name={exercise.name}
        options={swapOptions}
        note="For this workout only. Your routine stays."
        onClose={() => setSheet(null)}
        onPick={(a, carry) => void onPickSwap(a, carry)}
        carryFrom={carryFrom}
        onPickAny={() => {
          setSheet(null);
          setTimeout(openSwapPicker, 260);
        }}
      />
      <SupersetSheet
        visible={sheet === 'superset'}
        currentGroup={group}
        pairWith={ssChoices?.pairWith ?? []}
        join={ssChoices?.join ?? []}
        onPair={(other) => {
          pairSuperset(exercise.key, other);
          setSheet(null);
        }}
        onJoin={(g) => {
          setSupersetGroup(exercise.key, g);
          setSheet(null);
        }}
        onLeave={() => {
          setSupersetGroup(exercise.key, null);
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
      <SetTypeSheet
        visible={typeSet != null}
        set={typeSet}
        onType={(t) => {
          if (typeSet) setSetType(exercise.key, typeSet.key, t);
          // 15 Oct 2026: RPE has its own sheet, so a type choice applies and closes at once.
          setTypeFor(null);
        }}
        onRemove={() => {
          if (typeSet) deleteSetWithUndo(exercise.key, typeSet.key);
          setTypeFor(null);
        }}
        onClose={() => setTypeFor(null)}
      />
      <RpeSheet
        visible={rpeSet != null}
        rpe={rpeSet?.rpe ?? null}
        who={rpeSet ? `${exercise.name}, ${rows.find((r) => r.set.key === rpeSet.key)?.spoken ?? 'set'}` : ''}
        onPick={(v) => {
          if (!rpeSet) return;
          setRpe(exercise.key, rpeSet.key, v);
          // 15 Oct 2026 (owner, in the gym: "rest timer should start right after tapping rpe value...
          // no need to tap the checkmark again"): an RPE on a set not yet ticked also ticks it —
          // the same tick as the ✓ (its grey hint fills empty boxes) and the same rest. A set with
          // nothing to fill keeps its RPE and stays unticked.
          if (v == null || rpeSet.done) return;
          const exKey = exercise.key;
          const setKey = rpeSet.key;
          // 17 Oct 2026 (owner): the member must SEE the tick. It waits for the sheet to slide
          // away, then the ✓ turns green with a pop, then the rest starts (lib/rpeTick.ts).
          setTimeout(() => {
            const ex = useActiveWorkout.getState().exercises.find((e) => e.key === exKey);
            const now = ex?.sets.find((s) => s.key === setKey);
            if (!ex || !shouldAutoTick(now)) return;
            // U-M8 (v0.47.0 review): the fill is worked out from the set as it is NOW, so numbers
            // typed during the wait are the ones ticked, never the older grey hint.
            const missing = toggleDone(exKey, setKey, fillForSet(ex, setKey, fillTargetRef.current));
            if (!missing) {
              tap();
              useWorkoutUi.getState().popTick(exKey, setKey);
              afterTick(exKey, setKey);
              return;
            }
            // 16 Oct 2026 audit (C1-6): nothing to fill — the row says what is missing and puts the
            // cursor there ("Add the weight first"), as a tap on ✓ does. It used to close silently.
            useWorkoutUi.getState().showRowNote(exKey, setKey, missing);
          }, rpeTickDelayMs(reduceMotion));
        }}
        onClose={() => setRpeFor(null)}
      />

      {/* Counting — what the typed weight means (Hevy's top complaint). */}
      <TrackerSheet
        visible={sheet === 'counting'}
        title="Counting"
        subtitle={
          editing
            ? `How ${exercise.name} is counted in this workout only. Your other workouts keep theirs.`
            : `How ${exercise.name} is typed and counted from now on. Past workouts keep theirs.`
        }
        onClose={() => setSheet(null)}
      >
        <View style={{ gap: 2 }}>
          {LOAD_MODES.map((m) => (
            <Pressable
              key={m}
              onPress={() => {
                setLoadMode(exercise.key, m);
                setSheet(null);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: m === loadMode }}
              accessibilityLabel={`${LOAD_MODE_LABEL[m].title}. ${LOAD_MODE_LABEL[m].detail}`}
              style={{
                paddingVertical: space.sm,
                paddingHorizontal: space.md,
                borderRadius: radius.md,
                backgroundColor: m === loadMode ? color.accentSoft : 'transparent',
              }}
              testID="exercise-log-card-button-3"
            >
              <Text
                style={{
                  fontFamily: type.bodySemi,
                  fontSize: type.size.body,
                  color: m === loadMode ? color.accent : color.ink,
                }}
              >
                {LOAD_MODE_LABEL[m].title}
              </Text>
              <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, marginTop: 2 }}>
                {LOAD_MODE_LABEL[m].detail}
              </Text>
            </Pressable>
          ))}
        </View>
      </TrackerSheet>

      <HoldTimerSheet
        visible={timerRow != null}
        title={`${exercise.name} · ${timerRow?.label === 'W' ? 'Warm-up' : `Set ${timerRow?.label ?? ''}`}`}
        goalSec={timerGoal}
        onSave={(sec, endedAt) => {
          const key = timerFor;
          setTimerFor(null);
          if (!key) return;
          // R-775: a countdown that ended with the phone locked is dated from its real end, and its
          // rest starts there too (or is already over). Back more than 10 minutes later, the rest rule
          // (watchRestStart) still starts a fresh rest from now, as before this card: a later card.
          completeTimedSet(exercise.key, key, sec, endedAt);
          afterTick(exercise.key, key, endedAt);
        }}
        onClose={() => setTimerFor(null)}
      />

      <ExerciseDemoSheet
        visible={sheet === 'demo'}
        catalogKey={exercise.catalogKey ?? null}
        name={exercise.name}
        media={{ uri: exercise.mediaUri ?? null, type: exercise.mediaType ?? null }}
        onClose={() => setSheet(null)}
      />
    </View>
    </CardWidthContext.Provider>
  );
});

const noWrap: DragWrap = (node) => node;

// Read when drawn: gym branding repaints the tokens.
const colHead = () => ({
  fontFamily: type.bodySemi,
  fontSize: type.size.caption,
  color: color.inkMuted,
  letterSpacing: 0.4,
}) as const;

/** A number column's head: centred over its box, on two lines ("KG / EACH") before it is cut off. */
const colFlex = { flex: 1, textAlign: 'center' } as const;
const headFit = { numberOfLines: 2, adjustsFontSizeToFit: true, minimumFontScale: 0.75 } as const;
/** R-637: the least room the source text keeps beside the superset chip, in letters ("Previous: 22 Feb"). */
const SOURCE_MIN_EM = 9;
/** R-1047 (approved card layout, 13 Dec 2026): the doing-now card's accent edge, in dp (it was 2 with a tint). */
const CURRENT_EDGE = 1.5;
