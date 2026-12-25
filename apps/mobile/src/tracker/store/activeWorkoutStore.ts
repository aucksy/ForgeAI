/**
 * Active-workout draft — the in-memory state of a workout being logged.
 *
 * The draft lives ONLY in this store while logging (so add/remove/edit/reorder are
 * free) and is autosaved to the frozen `meta(key,value)` table on every mutation for
 * crash/app-switch recovery. Nothing hits the domain tables until `finish()`, which
 * commits via the frozen `workoutRepo.createSession` + `addSets` (the latter already
 * auto-numbers sets AND runs PR detection). No schema change, no frozen file edited.
 */
import { AppState } from 'react-native';
import { create } from 'zustand';

import {
  clearAllSaveProblems,
  clearSaveProblem,
  reportActionProblem,
  reportSaveProblem,
  retryDelayMs,
} from '@/components/saveProblemStore';
import { getDb, getMeta, setMeta } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';
import {
  getBoundedExerciseHistories,
  getBoundedExerciseHistory,
  getWarmupSets,
  type ExerciseHistoryEntry,
  type HistoryBefore,
  type TrackedSetEntry,
  type WarmupsBySession,
} from '@/tracker/db/exerciseHistory';
import {
  getTrackerExercise,
  getTrackerExercisesByIds,
  setExerciseLoadMode,
  type TrackerExercise,
} from '@/tracker/db/exerciseInfo';
import type { MachineDetails } from '@/tracker/engine/cardioMachine';
import { typedWeight, type DistUnit, type LoadMode, type LogType } from '@/tracker/engine/logTypes';
import { HOLD_STEP_SEC, liftsUp, MAX_EXTRA_REPS, OFF_MAIN_SHARE, type LiftUp, type TargetFill } from '@/tracker/engine/progression';
import { shownTotalNoise } from '@/tracker/lib/kgTarget';
import { buildLadder, floorRungKg, ladderKind } from '@/tracker/engine/weightLadder';
import { memberStepKg } from '@/tracker/lib/memberStep';
import { sameSetHint } from '@/tracker/lib/sameSetHint';
import { buildStartFrom, closeGroupOf, type StartFrom, type StartSide } from '@/tracker/lib/carryOver';
import type { RestTaken } from '@/tracker/engine/restTaken';
import { MUSCLE_LABEL } from '@/tracker/catalog/muscles';
import {
  getCarriedNote,
  getCarriedNotes,
  getNotesFrom,
  getExerciseRestSec,
  getExerciseRestSecs,
  getPriorBests,
  getPriorBestsMany,
  setExerciseRestSec,
} from '@/tracker/db/exercisePrefs';
import { CARD_LOOKBACK, historyScopeOrAll, preferAnywhere, readByScope, routineIdByName, scopeFor, scopeIsStale, type HistoryScope } from '@/tracker/db/historyScope';
import { getWorkoutSourceNames } from '@/tracker/db/workoutSourceNames';
import { bestSetOf } from '@/tracker/lib/previousSource';
import { useRestTimer } from '@/tracker/store/restTimerStore';
import { supersetRestOf, withRoundRest } from '@/tracker/lib/restButton';
import { effectiveRestSec, roundRestOwn, runningRestShift } from '@/tracker/services/restRules';
import type { PriorBests } from '@/tracker/services/liveRecords';
import { getRoutine } from '@/tracker/db/routineRepo';
import { saveSessionEditsUnqueued } from '@/tracker/db/sessionEdit';
import { easySets } from '@/tracker/plans/easyWeek';
import { typesOf, type PlanSet, type PlanSetType } from '@/tracker/plans/routineSets';
import type { RoutineExerciseExtras } from '@/tracker/db/folderRepo';
import { getPlanNow, isEasyForRoutine } from '@/tracker/services/planState';
import { addSetsWithMeta, getSessionSetMeta } from '@/tracker/db/trackerSets';
import { buildEditDraft, previousExcludingSession } from '@/tracker/services/editDraft';
import type { ExerciseKinds, PreviousByExercise } from '@/tracker/services/editDraft';
import { computeEditedTiming, dayDeltaMs } from '@/tracker/services/sessionTiming';
import { NO_PAUSE, pauseAt, pauseFromDraft, resumeAt, savedEnd, type PauseSpan } from '@/tracker/services/workoutPause';
import { withPresentMedia } from '@/tracker/services/photoPaths';
import { rebuildRecordsSoon, withRecordsNote } from '@/tracker/services/prRebuild';
import { checkMinutes, checkStartTime } from '@/tracker/services/editFields';
import { correctionRows, draftToRichSets, hasWorkingSet, isCommittable } from '@/tracker/services/draftSets';
import { cardsToRestore, readRemembered, rememberFromCards, withoutPrefill, writeRemembered } from '@/tracker/services/emptyWorkoutMemory';
import { tickValues, type TickMissing, untypedBox } from '@/tracker/services/setTick';
import {
  applyCopy,
  copyTargets,
  copyValues,
  stepPatch,
  undoCopyRows,
  type CopyBefore,
  type EntryField,
  type EntryValues,
} from '@/tracker/services/setEntry';
import { displayUnits } from '@/lib/units';
import { createSession } from '@/db/repos/workoutRepo';
import { fromISO, toISO, todayISO } from '@/lib/date';
import { uuid } from '@/lib/uuid';
import { getTodaysWorkout } from '@/services/coach';
import { phoneAfterWorkout } from '@/tracker/phone/phoneSync';
// Packet C (TG-03 / TG-06 / TG-08 / TG-11): Targets loaded with the cards, counting conversion.
import { convertCounting } from '@/tracker/engine/logTypes';
import { giveUpTargets, loadTargets, preloadTargets, seedTargets, targetQuery, targetsReady, type TargetQuery } from '@/tracker/store/targetStore';
import { useTrackerPrefs, type PreviousFrom } from '@/tracker/store/trackerPrefsStore';
// Packet E (LW-12 / LW-26 / LW-31): order, supersets and the swap split.
import { dropCard, joinSuperset, moveCard, nextSupersetGroup, swapSplit, tidySupersets } from '@/tracker/services/workoutOrder';
import type { DayType, Exercise, MuscleGroup, SessionDetail } from '@/types/models';

const DRAFT_KEY = 'activeWorkoutDraft';
/** R-1132 (D7): an older running workout no read could reach at the start, kept until a start finds DRAFT_KEY empty. */
const KEPT_DRAFT_KEY = 'activeWorkoutDraftKept';
/** R-1132 (D7): the saved workout is read at once, then again after each of these waits (ms). */
const DRAFT_READ_WAITS_MS: readonly number[] = [300, 1000];

export interface DraftSet {
  key: string;
  /**
   * null = not entered yet (the row shows the PREVIOUS value as a placeholder). The
   * TYPED value: help on an assisted move is positive here and stored negative on save.
   */
  weightKg: number | null;
  reps: number | null;
  /** Phase 2: seconds on a time exercise (null = not entered). */
  durationSec?: number | null;
  /** Phase 2: metres on a distance exercise (null = not entered). */
  distanceM?: number | null;
  isWarmup: boolean;
  done: boolean;
  /**
   * Phase 2 (LW-07): when the row was ticked (epoch ms). Finish offers "ended at the last
   * tick" for a workout left open for hours. Absent on older drafts and unticked rows.
   */
  doneAt?: number;
  /**
   * Review fix (#6): when a number in the row was last typed (epoch ms). Finish's suggested end
   * follows the last thing the member did — a tick OR typing — not only the last tick.
   */
  editedAt?: number;
  /** Advanced (opt-in) set logging — Phase 5b. Optional so older drafts still load. */
  rpe?: number | null;
  /** Working-set variant; warm-up is carried by `isWarmup`, not here. */
  setType?: 'normal' | 'drop' | 'failure';
  /**
   * Phase 1: which fields the tick filled from a hint (not typed). Unticking clears
   * them again — every row with numbers is saved, so a mistaken tick-untick on a
   * blank row must leave it blank.
   */
  autoFilled?: { weight?: boolean; reps?: boolean; duration?: boolean; distance?: boolean };
  /**
   * Editing a saved workout: the set's own counting (logged before the member changed the
   * exercise's counting) — written back unchanged so an edit never re-reads it.
   */
  loadMode?: LoadMode | null;
  /**
   * Editing a saved workout: the row as stored, when it doesn't fit the exercise's type
   * (a timed Hevy row on a weight × reps exercise, reps logged by chat on a timed one).
   * The editor can't show it, so Save writes it back exactly as it was — never drops it.
   */
  keep?: { weightKg: number; reps: number; durationSec?: number | null; distanceM?: number | null };
  /**
   * 16 Oct 2026 audit (C3-20): this set's own numbers in the routine ("80 kg × 8" for a back-off),
   * when the routine gives them. The row hints them before the Target; never written until ticked.
   */
  plan?: { weightKg?: number; reps?: number; durationSec?: number };
  /**
   * 16 Oct 2026 audit (C1-4): editing a saved workout — this row is one of the workout's saved
   * sets (it opens ticked). Unticked by the member, it is left out of the save. Rows added while
   * editing do not carry it: a number typed there is saved as before.
   */
  saved?: true;
  /**
   * F64: a cardio machine's speed (km/h), incline (%) and level for this set, as typed (absent =
   * none). Never a hint or a fill; drafts saved before simply have none.
   */
  machine?: MachineDetails | null;
  /**
   * F73: editing a saved workout — the rest taken before this set when it was logged (absent =
   * not measured). Written back unchanged; a live workout measures it from the ticks at Finish.
   */
  rest?: RestTaken;
}

/** Last time's numbers for one set row, in TYPED form (help positive). */
export interface PrevSet {
  weightKg: number;
  reps: number;
  durationSec?: number | null;
  distanceM?: number | null;
  /**
   * 13 Oct 2026: last time's RPE on a working set (absent = none logged; warm-ups never carry
   * one). PREVIOUS shows it under the numbers when "Track RPE" is on. Never a hint or a fill:
   * `fillForSet` builds its fills afresh, so a tick never copies it.
   */
  rpe?: number;
  /**
   * 16 Oct 2026 audit (C1-3): 'drop' when last time's set was a drop set (absent = a normal or
   * failure set, or a draft saved before). `prevForSet` matches drop rows to last time's drops
   * and every other working row to last time's other sets, so a routine of 3 normal sets never
   * reads last time's drop as its set 2. Never a hint or a fill.
   */
  setType?: 'drop';
  /**
   * T76 (R-358 family): the Counting this set was logged in, ONLY when it differs from the card's
   * ("Weight as typed" last time, "One side at a time" now). Absent = the card's own. The "on last
   * time" line never compares across Countings (records and the kg to beat already do not).
   */
  counting?: LoadMode;
}

/** What a tick fills into a blank row (and what its inputs show greyed). */
export type SetFill = PrevSet;

export interface DraftExercise {
  key: string;
  exerciseId: string;
  name: string;
  muscleGroup: MuscleGroup;
  equipment: Exercise['equipment'];
  /** Weight increment for warm-up rounding. Optional so older persisted drafts load. */
  incrementKg?: number;
  /** Superset grouping (Phase 5c) — same int = same superset. Optional for old drafts. */
  supersetGroup?: number | null;
  /** Per-exercise note (Phase 5c) — persisted on the exercise's first set. */
  note?: string;
  /** Last session's working sets — powers the PREVIOUS column + auto-fill (typed form). */
  previousSets: PrevSet[];
  /**
   * 13 Oct 2026: last time's warm-ups (typed form), from the SAME workout and card as
   * `previousSets` — the warm-up rows' PREVIOUS, matched by warm-up order. Kept apart so nothing
   * that reads working sets (Targets, records, "vs last time") ever sees them. Optional so drafts
   * saved before still load (absent = none).
   */
  previousWarmups?: PrevSet[];
  /**
   * 16 Oct 2026 review (wave 1, item 5): `previousSets` carries the drop marker (`PrevSet.setType`).
   * Absent on a draft saved before the marker existed: there `prevForSet` pairs rows by place.
   */
  prevTyped?: true;
  /**
   * 13 Oct 2026 (idea 1): the workout PREVIOUS comes from — its day and its name (its title,
   * else its routine's name; null = no name) — for the card's "Previous: 3 Oct · Push 1A" line. It
   * is the workout of the "Previous values" scope, as PREVIOUS is. Absent: no previous, or a
   * draft saved before (the line is then left out).
   */
  lastFrom?: { dateISO: string; name: string | null };
  /**
   * 13 Oct 2026 (idea 2): "Same routine" / "Same folder" found nothing for this card, but the
   * exercise was done in another workout — that workout's day, its best working set (typed
   * form, in the card's counting) and (R-637, 28 Nov 2026) its name (title, else routine name;
   * null or absent = none), so the card reads "Previous: 3 Oct · Legs B" as idea 1 does.
   * Information only: never PREVIOUS, a hint, a fill or a Target. Optional (older drafts).
   * R-727 (30 Nov 2026): no longer written. That last time is now PREVIOUS itself (`lastFrom`
   * names it); kept so a draft saved before the update still shows its line.
   */
  elsewhere?: { scope: 'routine' | 'folder'; dateISO: string; set: PrevSet; name?: string | null };
  /**
   * R-727 (F285) review fix: PREVIOUS is the last time ANYWHERE, because this routine (or folder) has none yet, or
   * (F350) its own is over 8 weeks old. On a machine or cable with no Target (before it has loaded, no suggested
   * weights, an edited workout) its weight is never hinted: machines differ between gyms. Optional (older drafts: absent).
   */
  prevElsewhere?: true;
  /** F350: with `prevElsewhere`: this routine has its own workout with the exercise, over 8 weeks old. Absent = it has none. */
  ownIsOld?: true;
  sets: DraftSet[];
  /**
   * Phase 2 — how this exercise is logged and counted. Optional so drafts saved before
   * Phase 2 still load (absent = weight × reps, weight as typed).
   */
  logType?: LogType;
  loadMode?: LoadMode;
  distUnit?: DistUnit;
  /** Catalogue entry (picture, steps, easier/harder versions). */
  catalogKey?: string | null;
  /** The member's own photo or video for this exercise. */
  mediaUri?: string | null;
  mediaType?: 'image' | 'video' | null;
  /** Finer main muscle for the card's tag ("Side shoulders"); absent → the coarse group. */
  muscleLabel?: string;
  /**
   * Phase 1: this exercise's own rest length in seconds. null/absent = the default
   * rest, 0 = no timer. Saved per exercise, so it carries to the next workout.
   */
  restSec?: number | null;
  /**
   * R-637 review items 1-2 (30 Nov 2026): the superset's rest after each round, picked in THIS workout from a
   * card of the superset (set on every exercise of it together; `restRules.roundRestOwn`). Never saved for next
   * time, and it never changes `restSec`. Absent = not picked (the last exercise's own rest is used); null = the
   * default; 0 = no rest. Dropped when the card leaves or joins a superset.
   */
  roundRestSec?: number | null;
  /** Phase 1: best weight / e1RM before this workout, for live record alerts. */
  bests?: PriorBests | null;
  /**
   * R-362 (owner, 5 Nov 2026): this exercise already had its record pop-up in this workout. At
   * most ONE per exercise per workout (any of its cards): later records show only the medal on
   * the set row; Finish still lists every record. Saved with the draft, so a restart or an
   * untick + retick never pops it up again.
   */
  recordToasted?: true;
  /**
   * Phase 1: working set rows when the exercise was put on screen. "Update routine?"
   * only counts a set change when the member added or removed rows — leaving planned
   * sets blank is skipping, not re-planning (Hevy behaves the same way).
   */
  startRows?: number;
  /**
   * Phase 2 (LW-09): the routine's exercise this card was swapped from ("for this workout
   * only. Your routine stays."). "Update routine?" compares the routine against this one.
   */
  swappedFrom?: { exerciseId: string; name: string; card?: number };
  /**
   * R-750 (F249, owner observation O-06): the old move's numbers this card was swapped in with (the swap sheet's
   * "Use my <old move> numbers"). Its line names the old move and day; its hints fill the boxes (and the watch) while
   * the card has no PREVIOUS of its own (`carriedForSet`). Never PREVIOUS, history, records, a Target or a saved set.
   * Absent = none (and on every draft saved before).
   */
  startFrom?: StartFrom;
  /**
   * Review fix (#10): this card's number among the workout's cards of the SAME exercise (heavy
   * Bench 0, back-off 1), given when the card is made and never taken from screen order — so
   * moving back-off above heavy keeps each card's history, Target and saved `card_index`.
   * Absent on drafts saved before (their place on screen decides, as before).
   */
  card?: number;
  /**
   * Phase 2 (LW-31): this card continues the card with this key after a swap mid-exercise (the
   * ticked sets stayed there). "Update routine?" counts the two as one routine exercise.
   */
  splitFrom?: string;
  /**
   * Audit Phase 4 (RP-19): the rows' types when the card came from a routine (warm-up, normal,
   * drop, failure). "Update routine?" saves the types only when the member changed them.
   */
  startTypes?: PlanSetType[];
  /** RP-19: the rest the card started with (from the routine or the exercise); see startTypes. */
  startRestSec?: number | null;
  /** RP-19: the note the card started with (the routine's, else the carried one). */
  startNote?: string | null;
}

/** Phase 2: what the Finish sheet decided. */
export interface FinishOptions {
  /** Save rows that hold numbers but were never ticked (default: leave them out). */
  keepUnticked?: boolean;
  /** When the workout ended (default: now). Kept between its start and now. */
  endedAt?: number | null;
  /** The workout's name (blank: none — history then shows its day type). */
  name?: string | null;
}

interface DraftSnapshot {
  startedAt: number;
  dayType: DayType;
  planDayId: string | null;
  /** See `ActiveWorkoutState.routineId`. Absent on older drafts (they saved '' at Finish). */
  routineId?: string | null;
  workoutName?: string | null;
  /** 13 Oct 2026: the "Previous values" choice frozen at the start (absent: older drafts). */
  previousFrom?: PreviousFrom | null;
  /** Phase 4: started in an easy week of the followed plan. Absent on older drafts. */
  easyWeek?: boolean;
  exercises: DraftExercise[];
  /** Phase W4 — set when this draft is a CORRECTION to an existing session. */
  editingSessionId?: string | null;
  /** Edit mode only: the day the session claims (may be moved by the user). */
  dateISO?: string | null;
  /** Edit mode only: the session's notes. */
  notes?: string | null;
  /** Edit mode only: the session's original end time. */
  endedAt?: number | null;
  /** Edit mode only: the day the session was stored under BEFORE any move. */
  originalDateISO?: string | null;
  /** 15 Oct 2026 (pause the workout): absent on older drafts = never paused. See workoutPause.ts. */
  pausedAt?: number | null;
  pausedTotalMs?: number;
  pauses?: PauseSpan[];
  /** The running pause was started by the app itself after an hour with no sets (idlePauseAt). */
  pausedAuto?: boolean;
  /** The last finished auto-pause (the member can still "Count it"). */
  autoSpan?: PauseSpan | null;
  /** C1-2: the end of the last auto-pause the member counted (absent on older drafts). */
  countedUntil?: number | null;
  /** R-436: started as an empty workout (absent on older drafts = no). */
  startedEmpty?: boolean;
  /** R-436: the cards pre-added from the last empty workout (absent = none). */
  emptyPrefill?: string[] | null;
}

/** "Log a past workout": the routine it was (its id, name and day type). */
export interface PastRoutine {
  id: string;
  name: string;
  dayType: DayType;
}

/**
 * R-637 G5 finding 13 (30 Nov 2026): the line shown after a rest is picked ("Rest 2:00 saved"), for its Undo bar
 * (not persisted). `undo`: what the choice replaced: an exercise's own rest, or a superset's round rest in this
 * workout (absent = not picked). `id` = its own Undo clock.
 * Round 3 (C1): for an own rest, `restSec` is what the card showed (put back on the card) and `savedSec` what the
 * exercise had SAVED (null = none; saved back). The card can show a routine's rest the exercise never saved, so
 * Undo never saves the card's value. `savedSec` absent = it could not be read: Undo leaves the saved rest alone.
 */
export interface LastRest {
  id: number;
  text: string;
  undo:
    | { kind: 'own'; exKey: string; restSec: number | null; savedSec?: number | null }
    | { kind: 'round'; exKey: string; roundRestSec?: number | null };
}

/** R-1132 (D7b): what the phone knows of an earlier workout that is not on screen (see `savedWorkout`). */
export type SavedWorkout = 'none' | 'unread' | 'kept';
/** R-1132 (D7b): how `reopenSaved` ended: opened, another workout is open, it could not be opened, nothing is saved. */
export type ReopenResult = 'open' | 'busy' | 'failed' | 'none';

export interface ActiveWorkoutState {
  hydrated: boolean;
  /**
   * R-1287: the saved workout that is being opened: known as soon as its text is read, null again when it is open or
   * not to be opened. No set count: sets ticked while the app was closed are not in it yet.
   */
  openingDraft: { name: string | null; startedAt: number } | null;
  /** R-1287: the start time of the workout that is open while its numbers are still read (`waitsForNumbers`). Not saved. */
  numbersFor: number | null;
  /** R-1287: a tap on Resume or Discard while the workout opens: it opens after RESUME_TAP_WAIT_MS with what is there. */
  hurryRestore: () => void;
  /**
   * R-1132 (D7b), for the "Your earlier workout is saved" card (not persisted): 'unread' = all 3 reads of the saved
   * workout failed; 'kept' = a workout lies set aside in KEPT_DRAFT_KEY; 'none' = nothing waits.
   */
  savedWorkout: SavedWorkout;
  active: boolean;
  /** True while finish() is committing to SQLite — blocks double-submit. */
  committing: boolean;
  startedAt: number | null;
  dayType: DayType;
  planDayId: string | null;
  /**
   * The routine this workout counts as when it was NOT started from one (`planDayId` null),
   * saved as its `routine_id` (tracker schema v11): a Repeat copies its source's, a past log the
   * routine picked. `''` = known to have none (an empty workout — never moves "Today"); null =
   * not known (a past log with nothing picked — "Today" places it by its name and exercises).
   * Editing a saved workout: its saved routine, read only for "Previous values" (Save leaves the
   * saved `routine_id` alone).
   */
  routineId: string | null;
  /** The name this workout starts with (a Repeat: its source's; a past log: the routine picked). */
  workoutName: string | null;
  /**
   * 13 Oct 2026 review fix: the "Previous values" choice frozen when this workout started, so
   * PREVIOUS, warm-ups, carried notes and the Target all read ONE scope for the whole workout; a
   * change in Settings applies from the next workout. null = not frozen (no workout, or a draft
   * saved before): the setting as it is now.
   */
  previousFrom: PreviousFrom | null;
  /**
   * Phase 4: this workout is an easy week of the followed plan — half the sets, the same
   * weights; saved marked, so records and the Target leave it out.
   */
  easyWeek: boolean;
  exercises: DraftExercise[];
  /** Most recently swipe-deleted set, for the undo snackbar (not persisted). */
  lastDeleted: { exKey: string; index: number; set: DraftSet } | null;
  /**
   * The last "Copy to sets below", for its Undo bar (not persisted): the card, what each row
   * held before, and what was written. `id` gives every copy a fresh Undo clock.
   */
  lastCopy: { id: number; exKey: string; count: number; before: CopyBefore[]; values: EntryValues } | null;
  /** R-637 G5 finding 13: the last rest picked, for its "... from now on" line and Undo (not persisted). */
  lastRest: LastRest | null;
  /** Phase W4: id of the session being CORRECTED, or null for a new workout. */
  editingSessionId: string | null;
  /** Edit mode only — the day the corrected session will claim. */
  editDateISO: string | null;
  /** Edit mode only — the session's notes. */
  editNotes: string | null;
  /** Edit mode only — the original end time, shifted with the date. */
  editEndedAt: number | null;
  /**
   * Edit mode only — the `date_iso` the session was STORED under. A date move is
   * measured from this, never from the local day of `started_at`: the two disagree
   * for every Hevy-imported workout (imported timestamps are UTC-based), so
   * measuring from the timestamp would shift a no-op save by a whole day.
   */
  editOriginalDateISO: string | null;
  /**
   * Phase 3 packet C ("Log a past workout"): a NEW workout for a day gone by, typed in the
   * editor (date, start, length, then the exercises) and saved as a manual workout. Like an
   * edit, it is never "a workout in progress": it is not kept across an app restart.
   */
  pastLog: boolean;
  /**
   * 15 Oct 2026 — the workout timer is paused (Hevy's "Pause Workout Timer"): when the running
   * pause began, or null. Live workouts only; kept in the draft, so a restart stays paused.
   */
  pausedAt: number | null;
  /** The finished pauses, added up (ms) — never counted in the workout's duration. */
  pausedTotalMs: number;
  /** The finished pauses themselves (for an "Ended at" earlier than now; workoutPause.ts). */
  pauses: PauseSpan[];
  /** The running pause was started by the app after an hour with no sets (forgotten Finish). */
  pausedAuto: boolean;
  /** The last auto-pause once the member was back: shown with "Count it" until Finish. */
  autoSpan: PauseSpan | null;
  /**
   * 16 Oct 2026 audit (C1-2): the end of the last auto-pause the member counted ("Count it").
   * Counting removes the pause, so the idle check measures from here — else it paused again a
   * minute later from the same old tick and took the counted hour back.
   */
  countedUntil: number | null;
  /**
   * R-436: this workout was started empty ("Start empty workout", or Start with no routine). Its
   * Finish remembers its exercises for the next empty workout (emptyWorkoutMemory.ts).
   */
  startedEmpty: boolean;
  /** R-436: the keys of the cards pre-added from the last empty workout, until "Start blank". */
  emptyPrefill: string[] | null;

  /** Load a persisted draft (call once on launch / when entering the Workout tab). */
  hydrate: () => Promise<void>;
  /** R-1132 (D7b): open the earlier workout now (the card's button): the same restore as at the start of the app. */
  reopenSaved: () => Promise<ReopenResult>;
  /** A blank workout (no exercises). Its Finish is remembered as the last empty workout (R-436). */
  startEmpty: () => void;
  /**
   * R-436: an empty workout pre-filled with the exercises of the last finished empty workout, in
   * their order (each with its number of sets, filled from last time like an added exercise). With
   * nothing remembered (or a failed read) it stays blank. The blank workout starts at once; the
   * cards follow when read.
   * R-444: the workout is open when this RETURNS (synchronously; a failed start throws here). The
   * promise is only the fill: callers open the screen without awaiting it. It never rejects.
   */
  startEmptyRemembered: () => Promise<void>;
  /** R-436 "Start blank": the pre-added cards without a ticked set go; the line goes. */
  clearEmptyPrefill: () => void;
  /** Seed from the coach's rotated plan day (full-body fallback when no plan / rest). */
  startFromPlan: () => Promise<void>;
  /** Start a workout from a SPECIFIC routine (plan day) chosen by the user. */
  /**
   * R-1133: `wanted` is asked once more when the routine is read, just before the workout is made. When it says no (the
   * member went on to another page), no workout is made and this gives false.
   */
  startFromPlanDay: (dayId: string, wanted?: () => boolean) => Promise<boolean>;
  /** Start a fresh workout pre-filled from a past session (repeat-this-workout). */
  startFromSession: (session: SessionDetail) => Promise<void>;
  /**
   * F60 quick workout: a fresh workout of these exercises, each with its sets, filled from last
   * time the way an added exercise is ("Previous values" as set).
   */
  startQuick: (name: string, items: readonly { exercise: Exercise; sets: number }[]) => Promise<void>;
  /**
   * F438: a workout of the exercises picked on "Pick exercises", in pick order, 3 sets each (filled from
   * last time like an added exercise). Every card is built FIRST; the workout opens in one step after, so a
   * failure opens nothing and rejects to the caller. Remembered at Finish like an empty workout (R-436).
   */
  startPicked: (list: Exercise[]) => Promise<void>;
  addExercise: (ex: Exercise) => Promise<void>;
  /** LW-15: add several at once, in the order picked. All or none: a failed read adds nothing. */
  addExercises: (list: Exercise[]) => Promise<void>;
  removeExercise: (exKey: string) => void;
  /** LW-12: Move up (-1) / Move down (1). A superset moves as one block (see workoutOrder). */
  moveExercise: (exKey: string, dir: -1 | 1) => void;
  /** 15 Oct 2026: press, hold and drag — the cards in the dropped order (superset rules: workoutOrder.dropCard). */
  reorderExercises: (keys: string[], dragged: string) => void;
  /** LW-26: start a new superset of exactly these two cards. */
  pairSuperset: (exKey: string, otherKey: string) => void;
  addSet: (exKey: string) => void;
  removeSet: (exKey: string, setKey: string) => void;
  updateSet: (
    exKey: string,
    setKey: string,
    patch: Partial<Pick<DraftSet, 'weightKg' | 'reps' | 'durationSec' | 'distanceM' | 'machine'>>,
    /** R-731: the moment the numbers were really entered (a watch set saved later); else now. */
    at?: number,
  ) => void;
  /**
   * Entry bar: one step of a box (weight ± the exercise's step, reps ± 1, time ± 15 s), from the
   * typed number or — in an empty box — the row's hint `fill`. Returns false when nothing changed.
   */
  stepSetValue: (exKey: string, setKey: string, field: EntryField, dir: 1 | -1, fill: SetFill | null) => boolean;
  /**
   * Entry bar: copy what this row shows (typed, else its hint) into every row below of the same
   * kind that is not ticked. Returns how many rows it filled (0 = none; nothing changes).
   */
  copySetDown: (exKey: string, setKey: string, fill: SetFill | null) => number;
  /** Put the rows of the last copy back as they were (numbers typed since are kept). */
  undoCopy: () => void;
  /**
   * Audit Phase 9 review: "Start records fresh" / "Count all records again" changed what this
   * exercise's records count from — the open workout's record pop-ups read its bests again.
   * A correction or past log has none (it never pops up) and is left alone.
   */
  refreshBests: (exerciseId: string) => Promise<void>;
  /** R-362: this exercise's one record pop-up of the workout has been shown (every card of it). */
  markRecordToasted: (exerciseId: string) => void;
  /** The copy's Undo bar ran out (only that copy's: `id`). */
  dismissCopy: (id: number) => void;
  toggleWarmup: (exKey: string, setKey: string) => void;
  /**
   * `fill` = what the row is hinting (its Target-aware fill); omitted → computed without a
   * Target. Packet B (LW-13): returns what is missing when a tick had nothing to save (the row
   * stays unticked and says so), else null.
   */
  /** `at` (v0.37.1 review): when the set was really ticked — a tap the phone kept with the app closed. */
  toggleDone: (exKey: string, setKey: string, fill?: SetFill | null, at?: number) => TickMissing | null;
  /** Phase 2 (hold timer): write a measured time into a set and tick it. */
  /** R-775: `endedAt` = when a countdown really ended (the phone may have been locked); else now. */
  completeTimedSet: (exKey: string, setKey: string, durationSec: number, endedAt?: number) => void;
  /** Phase 2: how this exercise's weight counts (dumbbells). Remembered for the exercise. */
  setLoadMode: (exKey: string, mode: LoadMode) => void;
  /**
   * Phase 2 ("try a harder / easier version", Swap): put another exercise in this card's place.
   * LW-31: also after a tick — the ticked sets stay with the exercise they were done on (its
   * card keeps them) and the new exercise gets the open rows on a card right below.
   */
  /**
   * R-750: `startFrom: true` (the swap sheet's switch, on by default there) carries the old card's numbers to a new
   * card that has none of its own (`startFromSourceOf`). Every other caller leaves it out: no carry.
   */
  swapExercise: (exKey: string, ex: Exercise, opts?: { startFrom?: boolean }) => Promise<boolean>;
  /** Advanced set logging (opt-in). Set the set's type; 'warmup' toggles isWarmup. */
  setSetType: (exKey: string, setKey: string, type: 'normal' | 'warmup' | 'drop' | 'failure') => void;
  /** Advanced set logging (opt-in). Record/clear a set's RPE. */
  setRpe: (exKey: string, setKey: string, rpe: number | null) => void;
  /** Superset grouping (Phase 5c). Assign/join a group, or null to ungroup. */
  setSupersetGroup: (exKey: string, group: number | null) => void;
  /** Per-exercise note (Phase 5c). */
  setExerciseNote: (exKey: string, note: string) => void;
  /** Phase 1: this exercise's rest length (null = default, 0 = off). Remembered per exercise. */
  setRestSec: (exKey: string, restSec: number | null) => Promise<boolean>;
  /**
   * R-637 review items 1-2: the rest after each round of `exKey`'s superset, for THIS workout only (null = the
   * default, 0 = off): set on its exercises' `roundRestSec`, never saved, no exercise's own rest changes. A rest
   * running after this superset's round moves with it. No superset: nothing happens.
   */
  setRoundRest: (exKey: string, restSec: number | null) => void;
  /**
   * R-637 round 3 (C1, C2): the rest picker's choice for `exKey`'s own rest: `setRestSec`, then the `line` ("Rest
   * 2:00 saved") with an Undo that puts back the card's rest and the exercise's own SAVED rest (or none). In a past
   * workout nothing is saved, so no line. Nothing changed: no line. Returns whether it was kept for next time.
   */
  pickRestSec: (exKey: string, restSec: number | null, line: string) => Promise<boolean>;
  /** R-637 G5 finding 13: show the "Rest 2:00 saved" line for a rest just picked, with what Undo puts back. */
  noteRest: (text: string, undo: LastRest['undo']) => void;
  /** Put the rest the last line names back as it was. */
  undoRest: () => void;
  /** That line's Undo bar ran out (only that line's: `id`). */
  dismissRest: (id: number) => void;
  /** Prepend computed warm-up rows (isWarmup) to an exercise. */
  insertWarmupSets: (exKey: string, rows: { weightKg: number; reps: number }[]) => void;
  /** R-638: the menu's "Add drop set": one empty drop row after the last set (`withDropSet`), when `canAddDropSet`. */
  addDropSet: (exKey: string) => void;
  /** Remove a set but stash it for undo (drives the snackbar). */
  deleteSetWithUndo: (exKey: string, setKey: string) => void;
  undoDelete: () => void;
  dismissUndo: () => void;
  /**
   * Commit to SQLite; returns the new session id, or null if nothing loggable. Phase 2 (the
   * calm Finish): rows never ticked are left out unless `keepUnticked`; `endedAt` is the end
   * the member picked for a workout left open; `name` is the workout's own name.
   */
  finish: (note?: string | null, opts?: FinishOptions) => Promise<string | null>;
  /** Phase W4: load a logged session into the draft to correct it. */
  startEditingSession: (session: SessionDetail) => Promise<void>;
  /** Edit mode: move the workout to another day (clamped to today). */
  setEditDate: (dateISO: string) => void;
  /** Edit mode: change the session's day type. */
  setEditDayType: (dayType: DayType) => void;
  /** Edit mode: change the session's notes. */
  setEditNotes: (notes: string) => void;
  /** Edit mode (Phase 1): set the workout's length in whole minutes (1–600; else ignored). */
  setEditDuration: (minutes: number) => void;
  /**
   * Edit mode / past log (HI-18): set the start time on the workout's day, keeping its length.
   * Returns why it was refused (a time still to come today), or null when set.
   */
  setEditStartTime: (hour: number, minute: number) => string | null;
  /**
   * "Log a past workout": open the editor for a NEW workout on `dateISO` at hour:minute lasting
   * `minutes`. Returns why it was refused (a time still to come), or null when opened.
   */
  startPastWorkout: (o: { dateISO: string; hour: number; minute: number; minutes: number; routine?: PastRoutine | 'none' | null }) => string | null;
  /** Edit mode: write the corrections back. Returns the session id, or null. */
  saveEdits: () => Promise<string | null>;
  /**
   * False when the last save committed but its personal-record reconciliation
   * failed — the workout IS saved, the PR list may lag. Reset on each save.
   */
  lastSaveReconciled: boolean;
  discard: () => Promise<void>;
  /** Number of sets that would actually be logged (positive reps + a weight). */
  committableSetCount: () => number;
  /** Pause the workout timer now (a live workout only; already paused: nothing changes). */
  pauseWorkout: () => void;
  /** Resume the workout timer — now, or at `at` (a tick's own moment). Not paused: nothing. */
  resumeWorkout: (at?: number) => void;
  /** The app pauses the timer itself at `at` (an hour with no sets; finishCheck.idlePauseAt). */
  autoPause: (at: number) => void;
  /** "Count it": the last auto-pause counts as workout time after all. */
  countAutoPause: () => void;
}

/**
 * HI-07: correcting the past (an edit, a past log) is never "a workout in progress". Its draft
 * is not written to disk, so an abandoned edit can't come back after a restart as "Resume
 * workout" on Home or hijack Start. PURE.
 */
export function isCorrecting(s: Pick<ActiveWorkoutState, 'editingSessionId' | 'pastLog'>): boolean {
  return s.editingSessionId != null || s.pastLog === true;
}

/**
 * HI-02 / HI-16: for a past workout being edited or logged, the history its new cards may
 * quote — only workouts BEFORE it (its day as it now stands, its start moved with that day).
 * null for a live workout. PURE.
 */
export function correctingBefore(
  s: Pick<ActiveWorkoutState, 'editingSessionId' | 'pastLog' | 'startedAt' | 'editDateISO' | 'editOriginalDateISO'>,
): HistoryBefore | null {
  if (!isCorrecting(s) || s.startedAt == null) return null;
  const original = s.editOriginalDateISO ?? s.editDateISO ?? toISO(new Date(s.startedAt));
  const day = s.editDateISO ?? original;
  return { dateISO: day, startedAt: s.startedAt + dayDeltaMs(original, day), excludeSessionId: s.editingSessionId };
}

/**
 * "Previous values": the routine whose scope this workout's past numbers come from — the one it
 * was started from, else the one it counts as (a Repeat's, a past log's pick, an edited workout's).
 * null = none (an empty workout reads every workout). PURE.
 */
export function historyRoutineOf(s: Pick<ActiveWorkoutState, 'planDayId' | 'routineId'>): string | null {
  return s.planDayId || s.routineId || null;
}

/** The live workout's "Previous values" scope (null = every workout). Never throws. */
function scopeOfWorkout(s: Pick<ActiveWorkoutState, 'planDayId' | 'routineId'> & { previousFrom?: PreviousFrom | null }): Promise<HistoryScope | null> {
  return historyScopeOrAll(historyRoutineOf(s), s.previousFrom ?? undefined);
}

/** R-436: every start, finish and discard resets the empty-workout marks (startEmpty sets its own). */
const NOT_EMPTY: Pick<ActiveWorkoutState, 'startedEmpty' | 'emptyPrefill'> = { startedEmpty: false, emptyPrefill: null };

/** The "Previous values" choice a workout starting now freezes (the setting as it is). */
function previousFromNow(): PreviousFrom {
  return useTrackerPrefs.getState().previousFrom;
}

/**
 * R-1132 (D7): true from the moment `hydrate` begins to read the saved workout until that workout is open or known not
 * to be there (it stays true when every read failed). While it is true, DRAFT_KEY may hold a workout that is not on
 * screen, so nothing is written over it before `keepUnreadDraft` has looked: a workout begun at any moment of the
 * restore (the first read, the waits, the Targets) never takes its place.
 */
let draftUnread = false;
/**
 * R-1132 (D7b): the restore that runs now. Two places ask for it at each start; each gets this one promise, so one
 * never answers "no saved workout" while the other still opens it.
 */
let restoring: Promise<ReopenResult> | null = null;

interface SavedDraft {
  raw: string | null;
  /** The older workout set aside; undefined = `raw` is there and this one could not be read. */
  kept: string | null | undefined;
}

/** The kept workout's place. `undefined` means "could not be read", never "none"; the log then says why. */
async function readKeptDraft(): Promise<string | null | undefined> {
  try {
    return await getMeta(KEPT_DRAFT_KEY);
  } catch (e) {
    console.warn('[ForgeErr] the kept workout could not be read; it stays where it is', e);
    return undefined;
  }
}

/** QA builds only (services/qaDraft.ts): set by the root layout, because this file stays free of expo-constants. */
let readStandIn: (() => Promise<void>) | null = null;
export function setDraftReadStandIn(standIn: (() => Promise<void>) | null): void {
  readStandIn = standIn;
}

/**
 * Read the saved workout: at once, after 300 ms, after 1,000 ms. 'failed' = it could not be read (never "there is
 * none"); 'busy' = a workout was begun during a wait.
 */
async function readSavedDraft(busy: () => boolean): Promise<SavedDraft | 'failed' | 'busy'> {
  for (let i = 0; ; i += 1) {
    try {
      await readStandIn?.();
      const raw = await getMeta(DRAFT_KEY);
      if (!raw) return { raw, kept: await getMeta(KEPT_DRAFT_KEY) };
      // Not read: the workout in `raw` still opens.
      return { raw, kept: await readKeptDraft() };
    } catch (e) {
      if (i >= DRAFT_READ_WAITS_MS.length) {
        console.warn('[ForgeErr] the running workout could not be read', e);
        return 'failed';
      }
      await new Promise<void>((resolve) => setTimeout(resolve, DRAFT_READ_WAITS_MS[i]));
      if (busy()) return 'busy';
    }
  }
}

/**
 * R-1132 (D7): the first line of each queued job that writes or clears DRAFT_KEY. An unread workout is moved aside
 * before anything is written over it. A read that fails again fails the job: nothing is written, and it is tried again
 * as any failed draft save. Runs inside the job (no enqueueWrite here) and before the job's own transaction, whose
 * rollback must not undo it. One transaction, so the workout is never in both places (it would open twice).
 */
async function keepUnreadDraft(): Promise<void> {
  if (!draftUnread) return;
  await readStandIn?.();
  const raw = await getMeta(DRAFT_KEY);
  if (raw) {
    await getDb().withTransactionAsync(async () => {
      await setMeta(KEPT_DRAFT_KEY, raw);
      await setMeta(DRAFT_KEY, '');
    });
  }
  draftUnread = false;
  if (raw) {
    useActiveWorkout.setState({ savedWorkout: 'kept' });
  } else if (useActiveWorkout.getState().savedWorkout === 'unread') {
    // D7b: the read works now and there was no workout in progress: the card says only what is true.
    // Not read: the card stays as it is.
    const kept = await readKeptDraft();
    if (kept !== undefined) useActiveWorkout.setState({ savedWorkout: kept ? 'kept' : 'none' });
  }
}

async function persistDraft(s: ActiveWorkoutState): Promise<void> {
  if (!s.active || s.startedAt == null || isCorrecting(s)) {
    await setMeta(DRAFT_KEY, '');
    return;
  }
  const snap: DraftSnapshot = {
    startedAt: s.startedAt,
    dayType: s.dayType,
    planDayId: s.planDayId,
    routineId: s.routineId,
    workoutName: s.workoutName,
    previousFrom: s.previousFrom,
    easyWeek: s.easyWeek,
    exercises: s.exercises,
    editingSessionId: s.editingSessionId,
    dateISO: s.editDateISO,
    notes: s.editNotes,
    endedAt: s.editEndedAt,
    originalDateISO: s.editOriginalDateISO,
    pausedAt: s.pausedAt,
    pausedTotalMs: s.pausedTotalMs,
    pauses: s.pauses,
    pausedAuto: s.pausedAt != null && s.pausedAuto,
    autoSpan: s.autoSpan,
    countedUntil: s.countedUntil,
    startedEmpty: s.startedEmpty,
    emptyPrefill: s.emptyPrefill,
  };
  await setMeta(DRAFT_KEY, JSON.stringify(snap));
}

// ---------------------------------------------------------------- draft autosave (DS-09, LW-01, LW-08)
//
// Typing saves the draft 300 ms after the LAST keystroke (one write, not one per key); a tick,
// a start, Finish and the app going to the background save at once. Every draft write runs in
// the ONE app-wide write queue, so it can never land inside another transaction (DS-04).
//
// LW-08: Finish clears the draft inside its own queued job and bumps `draftGen`. A draft write
// that was asked for while Finish was running reaches the queue AFTER it, sees the generation
// changed and does nothing, so a tick during the save can't resurrect a ghost workout.
//
// A failed write raises the app-wide SaveProblemBanner and retries by itself (2 s, 4 s ... 30 s);
// the next successful write clears the banner.

export const DRAFT_SAVE_DEBOUNCE_MS = 300;
let draftGen = 0;
/** Each "Copy to sets below" gets its own number (its Undo bar's clock follows it). */
let copySeq = 0;
/** R-637: each rest line gets its own number (its Undo bar's clock follows it). */
let restSeq = 0;
/**
 * R-731 (C-64): the one door every member action passes (a tick, a typed number, copy-down, a
 * timed set): the forgotten-workout check at that action's own moment, BEFORE it changes anything,
 * so an idle hour before it is paused (back-dated, "Count it") instead of counted. Set by
 * idlePause.ts (the store never imports it: no cycle).
 */
let beforeActivity: ((at: number) => void) | null = null;
export function setBeforeActivity(fn: ((at: number) => void) | null): void {
  beforeActivity = fn;
}
let draftDirty = false;
let draftTimer: ReturnType<typeof setTimeout> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let readState: (() => ActiveWorkoutState) | null = null;

function cancelDraftTimers(): void {
  if (draftTimer) clearTimeout(draftTimer);
  if (retryTimer) clearTimeout(retryTimer);
  draftTimer = null;
  retryTimer = null;
}

/** Save the draft ~300 ms after the last change (typing). */
function scheduleDraftSave(): void {
  draftDirty = true;
  if (draftTimer) clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    draftTimer = null;
    void flushDraft();
  }, DRAFT_SAVE_DEBOUNCE_MS);
}

/**
 * Write any pending draft change NOW (a tick, a start, the app going to the background).
 * Never rejects: a failure shows the banner and retries by itself.
 */
export function flushDraft(): Promise<void> {
  if (draftTimer) clearTimeout(draftTimer);
  draftTimer = null;
  if (!draftDirty || !readState) return Promise.resolve();
  draftDirty = false;
  const gen = draftGen;
  const read = readState;
  return enqueueWrite(async () => {
    // The workout ended (Finish / Save / Discard) after this write was asked for: that job
    // already cleared the draft. Writing now would bring back a ghost (LW-08).
    if (gen !== draftGen) return;
    await keepUnreadDraft();
    await persistDraft(read());
  }).then(
    () => clearSaveProblem(),
    (e: unknown) => {
      // Still unsaved: keep it dirty and try again shortly (newer changes ride along).
      if (gen === draftGen) draftDirty = true;
      const failures = reportSaveProblem(e);
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = setTimeout(() => {
        retryTimer = null;
        void flushDraft();
      }, retryDelayMs(failures));
    },
  );
}

/** Inside a queued job that ends the workout: later draft writes must not bring it back. */
function endDraftInJob(): void {
  draftGen += 1;
  draftDirty = false;
  cancelDraftTimers();
}

// The app going to the background must not lose the last 300 ms of typing.
try {
  AppState.addEventListener('change', (next) => {
    if (next !== 'active') void flushDraft();
  });
} catch {
  // No AppState (unit tests): nothing to listen to.
}

/** A stored history set in the form the set row shows and types (help positive). PURE. */
export function toPrevSet(
  s: Pick<TrackedSetEntry, 'weightKg' | 'reps' | 'durationSec' | 'distanceM' | 'loadMode'> & {
    rpe?: number | null;
    isWarmup?: boolean;
    setType?: 'drop' | 'failure' | 'normal' | null;
  },
  logType: LogType,
  /** TG-03: the card's counting — a set logged "as typed" reads as each dumbbell, and back. */
  mode?: LoadMode,
): PrevSet {
  const kg = mode ? convertCounting(s.weightKg, s.loadMode, mode) : s.weightKg;
  const p: PrevSet = { weightKg: typedWeight(logType, kg), reps: s.reps };
  if (s.durationSec != null) p.durationSec = s.durationSec;
  if (s.distanceM != null) p.distanceM = s.distanceM;
  // 13 Oct 2026: last time's RPE rides along for PREVIOUS (working sets only).
  if (s.rpe != null && Number.isFinite(s.rpe) && !s.isWarmup) p.rpe = s.rpe;
  // C1-3: a drop set stays a drop set, so PREVIOUS matches drops to drops.
  if (s.setType === 'drop' && !s.isWarmup) p.setType = 'drop';
  // T76: logged in another Counting than the card's (kept so "on last time" stays quiet).
  if (mode && s.loadMode && s.loadMode !== mode) p.counting = s.loadMode;
  return p;
}

/** T76: a PREVIOUS set (its weight in the card's counting `from`) re-read in `to`; the Counting it was logged in kept only when it differs from `to`. PURE. */
export function recount(p: PrevSet, from: LoadMode, to: LoadMode): PrevSet {
  const was = p.counting ?? from;
  const rest: PrevSet = { ...p };
  delete rest.counting;
  return { ...rest, weightKg: convertCounting(p.weightKg, from, to), ...(was !== to ? { counting: was } : {}) };
}

/**
 * LW-05 / LW-28: the sets of the `card`-th card of one exercise in a saved workout (sets keep
 * their card since tracker schema v10; older sets read as the first card). PURE.
 */
export function setsOfCard<S extends { cardIndex?: number | null }>(sets: readonly S[], card: number): S[] {
  return sets.filter((s) => (s.cardIndex ?? 0) === card);
}

/** Each card's place among the cards of the same exercise, in order (0, 0, 1 for A, B, A). PURE. */
export function cardOccurrences(exerciseIds: readonly string[]): number[] {
  const seen = new Map<string, number>();
  return exerciseIds.map((id) => {
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    return n;
  });
}

/**
 * PREVIOUS for the `card`-th card of a lift: its own sets from the newest workout that had that
 * card. Review fix (#11): a later card (1, 2…) that never had sets of its own — every set saved
 * before cards were numbered reads as card 0 — falls back to the first card of the newest
 * workout, instead of an empty "first time". `hist` is newest first. PURE.
 */
export function lastSetsOfCard<S extends { cardIndex?: number | null }>(
  hist: readonly { sets: readonly S[] }[],
  card: number,
): S[] {
  if (card <= 0) return setsOfCard(hist[0]?.sets ?? [], 0);
  for (const h of hist) {
    const own = setsOfCard(h.sets, card);
    if (own.length > 0) return own;
  }
  return setsOfCard(hist[0]?.sets ?? [], 0);
}

/**
 * Where `lastSetsOfCard(hist, card)` takes its sets from: that workout and card (null = no
 * history). The warm-ups' PREVIOUS reads this same workout and card. PURE.
 */
export function lastCardSource<S extends { cardIndex?: number | null }>(
  hist: readonly { sessionId: string; sets: readonly S[] }[],
  card: number,
): { sessionId: string; card: number } | null {
  if (card > 0) {
    for (const h of hist) {
      if (setsOfCard(h.sets, card).length > 0) return { sessionId: h.sessionId, card };
    }
  }
  return hist[0] ? { sessionId: hist[0].sessionId, card: 0 } : null;
}

/**
 * Last time's warm-ups for a card: the warm-ups of `source`'s card, from `getWarmupSets`
 * (`[]`: no history; undefined: that workout was not read). PURE.
 */
export function warmupsOfSource<S extends { cardIndex?: number | null }>(
  warm: ReadonlyMap<string, ReadonlyMap<string, readonly S[]>>,
  exerciseId: string,
  source: { sessionId: string; card: number } | null,
): S[] | undefined {
  if (!source) return [];
  const all = warm.get(source.sessionId)?.get(exerciseId);
  return all ? setsOfCard(all, source.card) : undefined;
}

/** `getWarmupSets` that never throws: a failed read is none (warm-up rows then show no PREVIOUS). */
async function readWarmups(pairs: readonly { sessionId: string; exerciseId: string }[]): Promise<WarmupsBySession> {
  if (pairs.length === 0) return new Map();
  try {
    return await getWarmupSets(pairs);
  } catch {
    return new Map();
  }
}

/**
 * #10: the number a NEW card of `exerciseId` gets: the lowest one no other card of that exercise
 * holds (0 when it is the only one, 1 for a second Bench…). Cards without a number (an older
 * draft) hold their place-on-screen number. PURE.
 */
export function nextCardNumber(list: readonly Pick<DraftExercise, 'exerciseId' | 'card'>[], exerciseId: string): number {
  const used = new Set<number>();
  let place = 0;
  for (const e of list) {
    if (e.exerciseId !== exerciseId) continue;
    used.add(e.card ?? place);
    place += 1;
  }
  let n = 0;
  while (used.has(n)) n += 1;
  return n;
}

/**
 * Audit Phase 8: what every card of a new workout reads, fetched for ALL cards at once — one
 * statement per kind (last time, rest, carried note, record bests, how it is logged) instead
 * of five or more per card (a 7-card routine made ~35 reads and checked the records' version
 * seven times). Same values as the per-card reads.
 */
interface CardFacts {
  hist: Map<string, ExerciseHistoryEntry[]>;
  rest: Map<string, number | null>;
  notes: Map<string, string | null>;
  bests: Map<string, PriorBests | null>;
  infos: Map<string, TrackerExercise>;
  /** Last time's warm-ups (`getWarmupSets`) of each card's workout; empty when they could not be read. */
  warm: WarmupsBySession;
  /** The name of each card's PREVIOUS workout, and of each `elsewhere` workout (R-637) (`getWorkoutSourceNames`); empty when it could not be read. */
  names: Map<string, string | null>;
  /**
   * R-727 (F285, 30 Nov 2026): the exercises whose `hist` is the last time ANYWHERE because the "Previous values"
   * scope had nothing for them yet (no scope, easy weeks passed over, the same `before`). Their warm-up rows are
   * never added from that other workout (`sameRoutineAsLastTime`).
   */
  fellBack: Set<string>;
  /**
   * F350: the note of the workout PREVIOUS names (`getNotesFrom`'s key), read only for a card whose PREVIOUS left this
   * routine's own workout because that one is over 8 weeks old (`ownIsOld`). Every other card's note is in `notes`.
   */
  ownIsOld: Set<string>;
  newerNotes: Map<string, string>;
}

/** F350: `getNotesFrom` that never throws: a failed read is no note. */
async function readNotes(sources: readonly { sessionId: string; exerciseId: string }[]): Promise<Map<string, string>> {
  if (sources.length === 0) return new Map();
  try {
    return await getNotesFrom(sources);
  } catch {
    return new Map();
  }
}

/** `getWorkoutSourceNames` that never throws: a failed read is no names (the line shows the day alone). */
async function readSourceNames(ids: readonly string[]): Promise<Map<string, string | null>> {
  if (ids.length === 0) return new Map();
  try {
    return await getWorkoutSourceNames(ids);
  } catch {
    return new Map();
  }
}

/**
 * R-727 (F285, 30 Nov 2026): last time ANYWHERE for exercises the "Previous values" scope found nothing for yet
 * ("Same routine" and a saved "Same folder" only). From the second time in this routine its own numbers take over,
 * because the scoped read then finds them first. Same `before` (a past workout reads only workouts before it) and
 * easy weeks passed over, as every PREVIOUS read. Never throws (a failed read is none: the card stays blank).
 */
async function readFallback(
  exerciseIds: readonly string[],
  limit: number,
  before: HistoryBefore | null,
): Promise<Map<string, ExerciseHistoryEntry[]>> {
  if (exerciseIds.length === 0) return new Map();
  try {
    return await getBoundedExerciseHistories(exerciseIds, limit, { skipEasy: true, before: before ?? undefined });
  } catch {
    return new Map();
  }
}

/**
 * Idea 2 (kept for drafts saved before R-727, whose cards still carry `elsewhere`): the card's facts when nothing in this routine / folder, from the last workout anywhere
 * (`elsewhere`, newest first): its day, its best working set (typed and in the card's counting)
 * and (R-637) its name from `names` (`readSourceNames`; none read = null). undefined when there
 * is nothing to say (no scope kind, no workout). PURE.
 */
export function elsewhereOf(
  scope: HistoryScope | null,
  elsewhere: readonly ExerciseHistoryEntry[] | undefined,
  logType: LogType,
  mode: LoadMode,
  names: ReadonlyMap<string, string | null> = new Map(),
): DraftExercise['elsewhere'] {
  const last = elsewhere?.[0];
  if (!scope?.kind || !last) return undefined;
  const best = bestSetOf(
    last.sets.map((s) => toPrevSet(s, logType, mode)),
    logType,
  );
  return best ? { scope: scope.kind, dateISO: last.dateISO, set: best, name: names.get(last.sessionId) ?? null } : undefined;
}

/** What `readLastTimes` finds for the cards of a workout. */
type LastTimes = Pick<CardFacts, 'hist' | 'fellBack' | 'ownIsOld'>;

/**
 * Last time for these cards, and only that (THE rule of PREVIOUS): each exercise's newest workout in the scope, else, when
 * it has none there or it is over 8 weeks old, the newest one anywhere. A later card (back-off) may need to look past last
 * time for its own sets (#11).
 */
async function readLastTimes(
  cards: readonly { exerciseId: string; card: number }[],
  before: HistoryBefore | null,
  scopeOf: (id: string) => HistoryScope | null,
): Promise<LastTimes> {
  const ids = [...new Set(cards.map((c) => c.exerciseId))];
  const deep = new Set(cards.filter((c) => c.card > 0).map((c) => c.exerciseId));
  const shallow = ids.filter((id) => !deep.has(id));
  const none = new Map<string, ExerciseHistoryEntry[]>();
  const histories = (list: string[], limit: number): Promise<Map<string, ExerciseHistoryEntry[]>> =>
    readByScope(list, scopeOf, (g, s) => getBoundedExerciseHistories(g, limit, { skipEasy: true, before: before ?? undefined, scope: s }));
  const [h1, h12] = await Promise.all([
    shallow.length > 0 ? histories(shallow, 1) : Promise.resolve(none),
    deep.size > 0 ? histories([...deep], CARD_LOOKBACK) : Promise.resolve(none),
  ]);
  const hist = new Map([...h1, ...h12]);
  // R-727 (F285): nothing in this routine yet = last time anywhere (a back-off card looks as far back as its own
  // read). R-136: a body-weight move already read every workout (no scope), so it is never in this list.
  // R-951 (F350, owner 8 Dec 2026): ... or when this routine's last time is over 8 weeks old and a newer one exists
  // anywhere (`preferAnywhere`; his 26 Dec 2024 routine record beat his 1 Dec 2026 workout). Only stale cards read again.
  const refISO = before?.dateISO ?? todayISO();
  const empty = ids.filter((id) => scopeOf(id)?.kind != null && scopeIsStale(hist.get(id)?.[0]?.dateISO, refISO));
  const fellBack = new Set<string>();
  const ownIsOld = new Set<string>();
  if (empty.length > 0) {
    const [f1, f12] = await Promise.all([
      readFallback(empty.filter((id) => !deep.has(id)), 1, before),
      readFallback(empty.filter((id) => deep.has(id)), CARD_LOOKBACK, before),
    ]);
    for (const [id, h] of [...f1, ...f12]) {
      if (!preferAnywhere(hist.get(id)?.[0]?.dateISO, h[0]?.dateISO, refISO)) continue;
      if (hist.get(id)?.[0]) ownIsOld.add(id); // this routine has its own, over 8 weeks old
      hist.set(id, h);
      fellBack.add(id);
    }
  }
  return { hist, fellBack, ownIsOld };
}

/**
 * The facts for these cards; null when last time cannot be read in one go (each card then
 * reads its own, as before). The extras never block a start: a failed read is "none".
 * `scope` ("Previous values"): last time and the carried note come from those workouts only.
 */
async function prefetchCardFacts(
  cards: readonly { exerciseId: string; card: number }[],
  before: HistoryBefore | null = null,
  scope: HistoryScope | null = null,
): Promise<CardFacts | null> {
  if (cards.length === 0) return null;
  const ids = [...new Set(cards.map((c) => c.exerciseId))];
  const none = <V,>(): Map<string, V> => new Map<string, V>();
  try {
    // R-136: under "Same routine" a body-weight move reads every workout (`scopeFor`), so how each
    // exercise is logged is read first; with no scope nothing waits for it.
    const infosRead = getTrackerExercisesByIds(ids).catch(() => none<TrackerExercise>());
    const known = scope ? await infosRead : null;
    const scopeOf = (id: string): HistoryScope | null => (known ? scopeFor(scope, known.get(id)) : null);
    const [{ hist, fellBack, ownIsOld }, rest, notes, bests, infos] = await Promise.all([
      readLastTimes(cards, before, scopeOf),
      getExerciseRestSecs(ids).catch(() => none<number | null>()),
      before
        ? Promise.resolve(none<string | null>())
        : readByScope(ids, scopeOf, (g, s) => getCarriedNotes(g, { scope: s })).catch(() => none<string | null>()),
      before ? Promise.resolve(none<PriorBests | null>()) : getPriorBestsMany(ids).catch(() => none<PriorBests | null>()),
      infosRead,
    ]);
    // Warm-ups on PREVIOUS: one more read for every card, from the workout each card's PREVIOUS
    // comes from. A failed read never blocks a start (the warm-up rows then show no PREVIOUS).
    const sources = cards.flatMap((c) => {
      const src = lastCardSource(hist.get(c.exerciseId) ?? [], c.card);
      return src ? [{ sessionId: src.sessionId, exerciseId: c.exerciseId }] : [];
    });
    // The "Previous: 3 Oct · Push 1A" line names each card's PREVIOUS workout (R-727: the other routine's too).
    const [warm, names, newerNotes] = await Promise.all([
      readWarmups(sources),
      readSourceNames(sources.map((x) => x.sessionId)),
      readNotes(before ? [] : sources.filter((x) => ownIsOld.has(x.exerciseId))),
    ]);
    return { hist, rest, notes, bests, infos, warm, names, fellBack, ownIsOld, newerNotes };
  } catch {
    return null;
  }
}

async function buildDraftExercise(
  ex: Pick<Exercise, 'id' | 'name' | 'muscleGroup' | 'equipment' | 'incrementKg'>,
  targetSets: number,
  /**
   * `card`: this card's place among the workout's cards of the SAME exercise (0 = first).
   * `routine`: the card comes from a routine — its sets as saved (RP-19), its rest and note.
   * `facts`: every card's reads made at once (`prefetchCardFacts`); absent = this card reads its own.
   * `scope`: the workout's "Previous values" scope (absent / null = every workout).
   */
  opts: {
    exactSets?: boolean;
    /** C4-4: a Repeat's rows exactly as the source workout had them. */
    types?: readonly PlanSetType[];
    card?: number;
    before?: HistoryBefore | null;
    routine?: RoutineExerciseExtras | null;
    facts?: CardFacts | null;
    scope?: HistoryScope | null;
  } = {},
): Promise<DraftExercise> {
  // Bounded in SQL: start-from-plan builds one draft per plan exercise, and the frozen
  // read would materialise each lift's ENTIRE working-set history just to keep its last
  // session. Parity-identical (newest-first, working sets only). Phase 4: PREVIOUS is the
  // last NORMAL workout — an easy week's lighter, shorter sets are not what to beat.
  const card = opts.card ?? 0;
  // HI-02: a card added to a PAST workout (edit or past log) reads only workouts before it —
  // never a later one's numbers, which a tick would write into the past — and carries no
  // note or live-record bests from today.
  const before = opts.before ?? undefined;
  const facts = opts.facts;
  const workoutScope = opts.scope ?? null;
  // R-136: this exercise's own scope — a body-weight move reads every workout (`scopeFor`). Under a
  // scope, how it is logged is read first (with `facts` it is already there).
  const known: Pick<Exercise, 'equipment'> & { logType?: LogType | null } | null =
    !workoutScope ? null : facts ? facts.infos.get(ex.id) ?? ex : (await getTrackerExercise(ex.id).catch(() => null)) ?? ex;
  const scope = known ? scopeFor(workoutScope, known) : null;
  const [scopedHist, restSec, carriedNote, bests, info] = facts
    ? [
        facts.hist.get(ex.id) ?? [],
        facts.rest.get(ex.id) ?? null,
        before ? null : facts.notes.get(ex.id) ?? null,
        before ? null : facts.bests.get(ex.id) ?? null,
        facts.infos.get(ex.id) ?? null,
      ]
    : await Promise.all([
    // A later card (back-off) may need to look past last time for its own sets (#11).
    getBoundedExerciseHistory(ex.id, card > 0 ? CARD_LOOKBACK : 1, { skipEasy: true, before, scope }),
    // Phase 1 extras never block starting a workout: a failed read just means
    // default rest, no carried note, no live record alert.
    getExerciseRestSec(ex.id).catch(() => null),
    before ? Promise.resolve(null) : getCarriedNote(ex.id, { scope }).catch(() => null),
    before ? Promise.resolve(null) : getPriorBests(ex.id).catch(() => null),
    // Phase 2: how it is logged. A failed read logs it as weight × reps, as before.
    getTrackerExercise(ex.id).catch(() => null),
  ]);
  // R-727 (F285): nothing in this routine yet = last time anywhere (`readFallback`; `facts` already did it).
  let hist = scopedHist;
  let fellBack = facts ? facts.fellBack.has(ex.id) : false;
  let ownIsOld = facts ? facts.ownIsOld.has(ex.id) : false;
  // R-951 (F350): or this routine's last time is over 8 weeks old and a newer one exists anywhere (`preferAnywhere`).
  const refISO = opts.before?.dateISO ?? todayISO();
  if (!facts && scope?.kind && scopeIsStale(hist[0]?.dateISO, refISO)) {
    const any = (await readFallback([ex.id], card > 0 ? CARD_LOOKBACK : 1, opts.before ?? null)).get(ex.id) ?? [];
    if (preferAnywhere(hist[0]?.dateISO, any[0]?.dateISO, refISO)) {
      ownIsOld = hist.length > 0;
      hist = any;
      fellBack = true;
    }
  }
  const logType: LogType = info?.logType ?? 'weight_reps';
  // TG-03: last time read in today's counting (a set with no counting of its own was logged
  // under the exercise's saved one, which is today's).
  const mode: LoadMode = info?.loadMode ?? 'one';
  // LW-05: heavy + back-off cards of one lift each read their OWN card of last time.
  const lastSets = lastSetsOfCard(hist, card);
  const previousSets = lastSets.map((s) => toPrevSet(s, logType, mode));
  // Warm-ups on PREVIOUS (13 Oct 2026): last time's warm-ups of the same workout and card, in
  // the same counting. Read with every card's (facts), else on their own; a failed read is none.
  const source = lastCardSource(hist, card);
  let lastWarm = facts ? warmupsOfSource(facts.warm, ex.id, source) : undefined;
  if (lastWarm === undefined) {
    const warm = source ? await readWarmups([{ sessionId: source.sessionId, exerciseId: ex.id }]) : new Map();
    lastWarm = warmupsOfSource(warm, ex.id, source) ?? [];
  }
  const previousWarmups = lastWarm.map((s) => toPrevSet(s, logType, mode));
  // 13 Oct 2026 (idea 1): where PREVIOUS comes from — that workout's day and name.
  let lastFrom: DraftExercise['lastFrom'];
  if (source && previousSets.length > 0) {
    const dateISO = hist.find((h) => h.sessionId === source.sessionId)?.dateISO;
    const names = facts ? facts.names : await readSourceNames([source.sessionId]);
    if (dateISO) lastFrom = { dateISO, name: names.get(source.sessionId) ?? null };
  }
  // F350: PREVIOUS left this routine's workout of over 8 weeks ago, so its note goes too: the note is the one of the
  // workout PREVIOUS names (none there = no note). In every other case the note is found as before. A past workout
  // carries none (HI-02).
  let note = carriedNote;
  if (ownIsOld && !before) {
    const from = source ? [{ sessionId: source.sessionId, exerciseId: ex.id }] : [];
    const newer = facts ? facts.newerNotes : await readNotes(from);
    note = source ? newer.get(`${source.sessionId}|${ex.id}`) ?? null : null;
  }
  // An easy week asks for exactly half the sets, even when last time had more rows.
  // TG-08: last time's drop sets come back AS drop sets, in their place (their PREVIOUS is the
  // drop), and only normal sets count toward the routine's set count.
  const lastTypes: ('normal' | 'drop')[] = opts.exactSets ? [] : lastSets.map((s) => (s.setType === 'drop' ? 'drop' : 'normal'));
  const routine = opts.routine ?? null;
  const planned = routine?.sets && routine.sets.length > 0 ? routine.sets : null;
  let rowTypes: PlanSetType[];
  let addedWarmups = 0;
  if (opts.types && opts.types.length > 0) {
    // 16 Oct 2026 audit (C4-4): a Repeat — the source workout's own rows, warm-ups, drops and
    // failure sets included, in its order.
    rowTypes = [...opts.types];
  } else if (opts.exactSets) {
    // An easy week: exactly half the working sets (plain), after the routine's warm-ups.
    const warm = (planned ?? []).filter((x) => x.type === 'warmup').map(() => 'warmup' as const);
    rowTypes = [...warm, ...Array.from({ length: Math.max(1, targetSets) }, () => 'normal' as const)];
  } else if (planned) {
    // RP-19: the routine's sets exactly as saved — warm-ups as warm-ups, drops as drops.
    // R-660 (1.9): plus the warm-ups typed last time, when last time was this routine as it is now.
    // R-727: never when last time was another routine's workout (`fellBack`).
    rowTypes = withLastWarmups(typesOf(planned), previousWarmups.length, sameRoutineAsLastTime(fellBack ? null : workoutScope, planned, lastSets));
    addedWarmups = rowTypes.length - planned.length;
  } else if (routine) {
    // RP-21: from a routine the ROUTINE decides how many sets (lowering it is respected even
    // when last time had more); last time's drop sets still come back after their set (TG-08).
    // R-727 review fix: another routine's drop rows are never copied into this routine (`fellBack`).
    rowTypes = [];
    let normals = 0;
    for (const t of fellBack ? [] : lastTypes) {
      if (t === 'drop') {
        if (normals > 0 && normals <= targetSets) rowTypes.push('drop');
      } else if (++normals <= targetSets) rowTypes.push('normal');
    }
    for (let i = Math.min(normals, targetSets); i < targetSets; i++) rowTypes.push('normal');
  } else {
    // Added mid-workout or repeating a workout: as many rows as last time, at least the target.
    const normalLast = lastTypes.filter((t) => t !== 'drop').length;
    const extra = Math.max(0, targetSets - normalLast);
    rowTypes = [...lastTypes, ...Array.from({ length: extra }, () => 'normal' as const)];
  }
  if (!rowTypes.some((t) => t !== 'warmup')) rowTypes.push('normal');
  // C3-20: each row keeps its routine set's own numbers (the rows ARE the routine's sets here).
  const own = planned && !opts.exactSets && !(opts.types && opts.types.length > 0) ? planned.map(planOfSet) : [];
  // R-660 (1.9): an added warm-up row carries no routine set's numbers; the routine's rows keep theirs.
  const lead = own.length > 0 ? leadingWarmups(typesOf(planned ?? [])) : 0;
  const plans = addedWarmups > 0 ? [...own.slice(0, lead), ...Array.from({ length: addedWarmups }, () => undefined), ...own.slice(lead)] : own;
  const sets: DraftSet[] = rowTypes.map((t, i) => ({
    key: uuid(),
    weightKg: null,
    reps: null,
    isWarmup: t === 'warmup',
    done: false,
    ...(t === 'drop' ? { setType: 'drop' as const } : t === 'failure' ? { setType: 'failure' as const } : {}),
    ...(plans[i] ? { plan: plans[i] } : {}),
  }));
  // The routine's own rest and note win over the exercise's (RP-19).
  const cardRest = routine?.restSec != null ? routine.restSec : restSec;
  const cardNote = routine?.note?.trim() ? routine.note.trim() : note;
  return {
    key: uuid(),
    exerciseId: ex.id,
    name: ex.name,
    muscleGroup: ex.muscleGroup,
    equipment: ex.equipment,
    incrementKg: ex.incrementKg,
    previousSets,
    previousWarmups,
    prevTyped: true,
    ...(lastFrom ? { lastFrom } : {}),
    ...(fellBack ? { prevElsewhere: true as const } : {}),
    ...(fellBack && ownIsOld ? { ownIsOld: true as const } : {}),
    sets,
    restSec: cardRest,
    bests,
    // #3: drop rows are not routine sets ("Update routine?" never counts them); nor warm-ups.
    startRows: rowTypes.filter((t) => t === 'normal' || t === 'failure').length,
    ...(routine
      ? {
          startTypes: rowTypes,
          startRestSec: cardRest ?? null,
          startNote: cardNote ?? null,
          ...(routine.supersetGroup != null ? { supersetGroup: routine.supersetGroup } : {}),
        }
      : {}),
    card,
    logType,
    loadMode: info?.loadMode ?? 'one',
    distUnit: info?.distUnit ?? 'km',
    catalogKey: info?.catalogKey ?? null,
    mediaUri: info?.mediaUri ?? null,
    mediaType: info?.mediaType ?? null,
    ...(info?.muscles.primary[0] ? { muscleLabel: MUSCLE_LABEL[info.muscles.primary[0]] } : {}),
    // Notes carry forward from the last workout with this exercise (Hevy-style); a routine's
    // own note comes first.
    ...(cardNote ? { note: cardNote } : {}),
  };
}

/**
 * TG-11: a routine's cards and their Targets, built TOGETHER (the Target reads run beside the
 * draft build) and stored before the workout opens, so the first frame shows each card's
 * Target and its hints. A failed Target read never blocks the start (the screen retries).
 */
async function cardsWithTargets(
  planDayId: string,
  rows: readonly ({ exerciseId: string; targetSets: number; exercise: Exercise } & RoutineExerciseExtras)[],
  easy: boolean,
): Promise<DraftExercise[]> {
  const effort = useTrackerPrefs.getState().advancedSets;
  // "Previous values": PREVIOUS, notes and Targets all read this routine's scope.
  const previousFrom = useTrackerPrefs.getState().previousFrom;
  const scope = await historyScopeOrAll(planDayId, previousFrom);
  // LW-05: the same lift twice (heavy, then back-off) — each card reads its own card of last time.
  const cards = cardOccurrences(rows.map((pe) => pe.exerciseId));
  const [exercises, early] = await Promise.all([
    prefetchCardFacts(rows.map((pe, i) => ({ exerciseId: pe.exerciseId, card: cards[i] })), null, scope).then((facts) =>
      Promise.all(
        rows.map((pe, i) =>
          buildDraftExercise(pe.exercise, easy ? easySets(pe.targetSets) : pe.targetSets, {
            exactSets: easy,
            card: cards[i],
            routine: { sets: pe.sets ?? null, restSec: pe.restSec ?? null, note: pe.note ?? null, supersetGroup: pe.supersetGroup ?? null },
            facts,
            scope,
          }),
        ),
      ),
    ),
    preloadTargets(
      planDayId,
      rows.map((pe) => pe.exerciseId),
      { easy, effort, previousFrom },
    ),
  ]);
  try {
    // R-698 (H2): the same query the workout screen builds (a routine start is never a correction), so the
    // seeded Targets already answer it.
    seedTargets(targetQuery(planDayId, exercises, { easy, effort, previousFrom, historyRoutineId: planDayId, loose: true }), early);
  } catch {
    // The screen loads them itself.
  }
  // RP-19: the routine's supersets, numbered 1, 2… (a lone member is not a superset).
  return tidySupersets(exercises);
}

/** How long a restore waits, for PREVIOUS and the Targets together, before showing the workout anyway. */
export const RESTORE_TARGETS_WAIT_MS = 3000;
/** R-1287: the same after a tap on Resume or Discard (`hurryRestore`). */
export const RESUME_TAP_WAIT_MS = 300;
/** R-1287: from the moment the saved text is read: numbers that have not answered count as failed. */
export const NUMBERS_FAIL_MS = 10_000;

/** R-1287: this restore opens now with what is there; null = none runs, or it was asked already. */
let hurryNow: (() => void) | null = null;

/**
 * R-1287: the workout is open and its numbers (PREVIOUS and the Targets) are still read. Until then no suggested number
 * shows and a set with an empty box cannot be ticked, on the phone, its card and the watch: a quick tick never saves
 * the numbers of the previous workout.
 */
export const waitsForNumbers = (s: Pick<ActiveWorkoutState, 'active' | 'numbersFor' | 'startedAt'>): boolean =>
  s.active && s.numbersFor != null && s.numbersFor === s.startedAt;

/**
 * R-1287: when the numbers are in (at once, or after NUMBERS_FAIL_MS at the latest), and with them the sets that were
 * ticked while the app was closed (restDoneRun follows the same change). Finish waits for it, so none of them is lost.
 */
export function numbersIn(): Promise<void> {
  if (!waitsForNumbers(useActiveWorkout.getState())) return Promise.resolve();
  return new Promise((done) => {
    const off = useActiveWorkout.subscribe((s) => {
      if (waitsForNumbers(s)) return;
      off();
      done();
    });
  });
}

/**
 * R-1287. PURE. The cards of now, with what `read` says about last time on each card that `read` changed and that has no
 * ticked set now. Matched by key; a card that shows another exercise or another PREVIOUS by now keeps its own.
 */
export function withReadPrevious(live: DraftExercise[], saved: DraftExercise[], read: DraftExercise[]): DraftExercise[] {
  if (read === saved) return live;
  const was = new Map(saved.map((e) => [e.key, e]));
  const now = new Map(read.map((e) => [e.key, e]));
  return live.map((e) => {
    const from = was.get(e.key);
    const to = now.get(e.key);
    if (!from || !to || from === to || e.sets.some((s) => s.done)) return e;
    if (e.exerciseId !== from.exerciseId || e.loadMode !== from.loadMode || e.previousSets !== from.previousSets) return e;
    return { ...e, ...lastTimeOnCard(to) };
  });
}

/**
 * TG-11, the reopen path: a draft restored after the app was closed computes its cards'
 * Targets BEFORE it opens, so the first hints are the Target's, never last time's. A slow or
 * failed read never keeps the workout shut (the screen loads them itself after the wait).
 */
async function targetsBeforeHints(
  planDayId: string | null,
  exercises: DraftExercise[],
  easy: boolean,
  previousFrom: PreviousFrom | null | undefined,
  /** R-698 (H2): the routine PREVIOUS reads (routine day, else the one it counts as); null = every workout. */
  historyRoutineId: string | null,
  /** The one limit of the whole restore (`RESTORE_TARGETS_WAIT_MS`). */
  limit: Promise<void>,
): Promise<void> {
  try {
    const effort = useTrackerPrefs.getState().advancedSets;
    await Promise.race([
      loadTargets(targetQuery(planDayId, exercises, { easy, effort, previousFrom: previousFrom ?? undefined, historyRoutineId, loose: true })),
      limit,
    ]);
  } catch {
    // No Targets yet: the screen loads them.
  }
}

/** R-1287: the Targets the live workout asks for now; the same question as the workout's screen, so it reads them once. */
function queryOfNow(s: ActiveWorkoutState): TargetQuery {
  const effort = useTrackerPrefs.getState().advancedSets;
  return targetQuery(s.planDayId, s.exercises, { easy: s.easyWeek, effort, previousFrom: s.previousFrom ?? undefined, historyRoutineId: historyRoutineOf(s), loose: true });
}

/** F350: what a card says about last time: the part `previousAgain` reads again. */
type LastTimeOnCard = Pick<DraftExercise, 'previousSets' | 'previousWarmups' | 'prevTyped' | 'lastFrom' | 'prevElsewhere' | 'ownIsOld'>;

const lastTimeOnCard = ({ previousSets, previousWarmups, prevTyped, lastFrom, prevElsewhere, ownIsOld }: DraftExercise): LastTimeOnCard => ({
  previousSets,
  previousWarmups,
  prevTyped,
  lastFrom,
  prevElsewhere,
  ownIsOld,
});

/**
 * F350 (C2): the numbers that `previousAgain` replaced, by card, and when. A "Done" pressed while the app was closed waits
 * with the phone until the workout is open: it is a tick from before, so its card gets these numbers back (`toggleDone`).
 */
let replacedLastTimes: { at: number; cards: Map<string, LastTimeOnCard> } = { at: 0, cards: new Map() };

/** The card with the numbers it was saved with, when a tick made at `tickedAt` is from before the workout was opened. */
function withSavedLastTime(e: DraftExercise, tickedAt: number | undefined): DraftExercise {
  const was = tickedAt != null && tickedAt > 0 && tickedAt <= replacedLastTimes.at ? replacedLastTimes.cards.get(e.key) : undefined;
  if (!was) return e;
  replacedLastTimes.cards.delete(e.key);
  return { ...e, ...was };
}

/**
 * F350: a saved workout that is opened again. A card with NO ticked set reads PREVIOUS again: a workout that was saved
 * by the app without the 8-week rule then shows the workout its Target comes from. A card with a ticked set keeps its
 * numbers (`targetQuery` tells the Target so). Only the rule's own case changes a card (`ownIsOld`, `fellBack`); its rows,
 * what was typed and its note stay. The history is read first, and nothing else when nothing is old. A slow (`limit`) or
 * failed read keeps the cards as they were saved, and never keeps the workout shut.
 */
async function previousAgain(exercises: DraftExercise[], scopeRead: Promise<HistoryScope | null>, limit: Promise<void>): Promise<DraftExercise[]> {
  replacedLastTimes = { at: 0, cards: new Map() };
  const read = async (): Promise<DraftExercise[]> => {
    const scope = await scopeRead;
    const open = exercises.filter((e) => !e.prevElsewhere && !e.sets.some((s) => s.done));
    if (!scope?.kind || open.length === 0) return exercises;
    const known = await getTrackerExercisesByIds([...new Set(open.map((e) => e.exerciseId))]).catch(() => new Map<string, TrackerExercise>());
    const cards = open.map((e) => ({ exerciseId: e.exerciseId, card: e.card ?? 0 }));
    const { hist, fellBack, ownIsOld } = await readLastTimes(cards, null, (id) => scopeFor(scope, known.get(id)));
    const old = open.filter((e) => fellBack.has(e.exerciseId));
    if (old.length === 0) return exercises;
    const sourceOf = (e: DraftExercise) => lastCardSource(hist.get(e.exerciseId) ?? [], e.card ?? 0);
    const sources = old.flatMap((e) => {
      const src = sourceOf(e);
      return src ? [{ sessionId: src.sessionId, exerciseId: e.exerciseId }] : [];
    });
    const [warm, names] = await Promise.all([readWarmups(sources), readSourceNames(sources.map((x) => x.sessionId))]);
    return exercises.map((e) => {
      if (!old.includes(e)) return e;
      const h = hist.get(e.exerciseId) ?? [];
      const source = sourceOf(e);
      const dateISO = h.find((x) => x.sessionId === source?.sessionId)?.dateISO;
      const logType = e.logType ?? 'weight_reps';
      const mode = e.loadMode ?? 'one';
      const previousSets = lastSetsOfCard(h, e.card ?? 0).map((s) => toPrevSet(s, logType, mode));
      if (!source || !dateISO || previousSets.length === 0) return e;
      return {
        ...e,
        previousSets,
        previousWarmups: (warmupsOfSource(warm, e.exerciseId, source) ?? []).map((s) => toPrevSet(s, logType, mode)),
        prevTyped: true as const,
        lastFrom: { dateISO, name: names.get(source.sessionId) ?? null },
        prevElsewhere: true as const,
        ...(ownIsOld.has(e.exerciseId) ? { ownIsOld: true as const } : {}),
      };
    });
  };
  try {
    const next = await Promise.race([read(), limit.then(() => exercises)]);
    exercises.forEach((e, i) => {
      if (next[i] === e) return;
      replacedLastTimes.cards.set(e.key, lastTimeOnCard(e));
    });
    replacedLastTimes.at = Date.now();
    return next;
  } catch {
    return exercises;
  }
}

/** R-750: the numbers a swap can carry from a card, with the move they belong to. */
export type StartSource = StartSide & { name: string; dateISO: string; sets: PrevSet[] };

/**
 * R-750: what a swap away from `ex` would carry, or null when it has nothing (the sheet then shows no switch). In
 * order: the working sets ticked on it today (`todayISO` = the workout's day), else its PREVIOUS with that workout's
 * day, else the numbers it was itself swapped in with (a chain keeps the first move's numbers). PURE.
 */
export function startFromSourceOf(ex: DraftExercise, todayISO: string): StartSource | null {
  const side: StartSide = {
    group: closeGroupOf(ex.catalogKey),
    equipment: ex.equipment ?? null,
    logType: ex.logType ?? 'weight_reps',
    loadMode: ex.loadMode ?? 'one',
  };
  const ticked: PrevSet[] = ex.sets
    .filter((s) => s.done && !s.isWarmup && (s.reps ?? 0) > 0)
    .map((s) => ({ weightKg: s.weightKg ?? 0, reps: s.reps ?? 0, ...(s.setType === 'drop' ? { setType: 'drop' as const } : {}) }));
  if (ticked.length > 0) return { ...side, name: ex.name, dateISO: todayISO, sets: ticked };
  const prev = ex.previousSets.filter((p) => p.reps > 0);
  if (prev.length > 0 && ex.lastFrom?.dateISO) return { ...side, name: ex.name, dateISO: ex.lastFrom.dateISO, sets: prev };
  const sf = ex.startFrom;
  if (sf && sf.raw.length > 0) {
    return { group: sf.group, equipment: sf.equipment, logType: sf.logType, loadMode: sf.loadMode, name: sf.name, dateISO: sf.dateISO, sets: sf.raw };
  }
  return null;
}

/**
 * R-750: a row's carried hint on a card swapped in with "Use my <old move> numbers", paired as PREVIOUS pairs rows
 * (drops to drops). Only while the card has no PREVIOUS of its own and is still logged and counted as the hints were
 * made for; a warm-up row never gets one. It feeds the fill (and so the watch), never PREVIOUS. PURE.
 */
export function carriedForSet(ex: DraftExercise, setKey: string): PrevSet | null {
  const sf = ex.startFrom;
  if (!sf || sf.hints.length === 0 || ex.previousSets.length > 0) return null;
  if ((ex.logType ?? 'weight_reps') !== sf.logType || (ex.loadMode ?? 'one') !== sf.loadMode) return null;
  const row = ex.sets.find((s) => s.key === setKey);
  if (!row || row.isWarmup) return null;
  return prevForSet({ ...ex, previousSets: sf.hints, previousWarmups: [], prevTyped: true }, setKey);
}

/**
 * PREVIOUS entry for a set, matched by WORKING-set ordinal. `previousSets` holds
 * last session's working sets only (the history read excludes warm-ups), so
 * warm-up rows never shift the mapping of the working rows. 13 Oct 2026: a warm-up row
 * reads last time's warm-ups instead (`previousWarmups`, same workout and card), matched by
 * warm-up order: the 1st W row ↔ last time's 1st warm-up.
 */
export function prevForSet(ex: DraftExercise, setKey: string): PrevSet | null {
  const row = ex.sets.find((s) => s.key === setKey);
  if (!row) return null;
  if (row.isWarmup) {
    const warmLast = ex.previousWarmups ?? [];
    let warm = 0;
    /** C4-1: W rows after a working row that had no warm-up of their number last time. */
    let trailing = 0;
    let afterWorking = false;
    for (const s of ex.sets) {
      if (s.key === setKey) break;
      if (!s.isWarmup) afterWorking = true;
      else {
        if (afterWorking && warm >= warmLast.length) trailing += 1;
        warm += 1;
      }
    }
    const mine = warmLast[warm];
    if (mine) return mine;
    // 16 Oct 2026 audit (C4-1): a W row AFTER the working sets with no warm-up of its number last
    // time is Hevy's one-off typing of the member's usual drop ("wnnnw"): it reads last time's
    // drop that no drop row of today claims. (A leading W row with none stays empty.)
    if (!afterWorking) return null;
    const drops = ex.previousSets.filter((p) => p.setType === 'drop');
    const claimed = ex.sets.filter((s) => !s.isWarmup && s.setType === 'drop').length;
    return drops[claimed + trailing] ?? null;
  }
  // Review item 5: a draft saved before the drop marker existed pairs working rows by place,
  // drops included (the rule before C1-3), so its drop rows keep their PREVIOUS.
  if (!ex.prevTyped && !ex.previousSets.some((p) => p.setType === 'drop')) {
    let n = 0;
    for (const s of ex.sets) {
      if (s.key === setKey) break;
      if (!s.isWarmup) n += 1;
    }
    return ex.previousSets[n] ?? null;
  }
  // 16 Oct 2026 audit (C1-3, C4-2): a drop row reads last time's drops in order, every other
  // working row last time's other sets in order — "set 2" is last time's set 2 even when last
  // time had a drop set after set 1 that today's routine does not.
  const drop = row.setType === 'drop';
  let n = 0;
  for (const s of ex.sets) {
    if (s.key === setKey) break;
    if (!s.isWarmup && (s.setType === 'drop') === drop) n += 1;
  }
  let seen = 0;
  for (const p of ex.previousSets) {
    if ((p.setType === 'drop') !== drop) continue;
    if (seen === n) return p;
    seen += 1;
  }
  return null;
}

/** C3-20: a routine set's own weight and reps, for its row's hint (warm-ups keep their own rule). PURE. */
export function planOfSet(p: PlanSet): { weightKg?: number; reps?: number; durationSec?: number } | undefined {
  if (p.type === 'warmup') return undefined;
  const out: { weightKg?: number; reps?: number; durationSec?: number } = {};
  if (p.weightKg != null && Number.isFinite(p.weightKg) && p.weightKg > 0) out.weightKg = p.weightKg;
  if (p.reps != null && Number.isFinite(p.reps) && p.reps > 0) out.reps = p.reps;
  // OWNER-INBOX #19: a trainer's (or Hevy routine's) hold time for a timed exercise.
  if (p.durationSec != null && Number.isFinite(p.durationSec) && p.durationSec > 0) out.durationSec = Math.round(p.durationSec);
  return out.weightKg != null || out.reps != null || out.durationSec != null ? out : undefined;
}

/** Wave-2 review: the routine's main planned weight for a card — its most planned weight (ties: heavier). PURE. */
function plannedMainKg(ex: DraftExercise): number | null {
  const n = new Map<number, number>();
  for (const s of ex.sets) if (!s.isWarmup && s.setType !== 'drop' && s.plan?.weightKg != null) n.set(s.plan.weightKg, (n.get(s.plan.weightKg) ?? 0) + 1);
  let best: number | null = null;
  for (const [w, c] of n) if (best == null || c > (n.get(best) ?? 0) || (c === n.get(best) && w > best)) best = w;
  return best;
}

/** A number worth hinting: a weight of any size (0 = bodyweight), reps / time / distance above 0. */
const positive = (v: number | null | undefined): number | null => (v != null && v > 0 ? v : null);
const present = (v: number | null | undefined): number | null => (v != null && Number.isFinite(v) ? v : null);

/**
 * Phase 2 (LW-04, LW-19, LW-22, TG-09) — ONE rule for the grey hint of a set row, and so for
 * what a tick on an empty box saves (the row passes this exact fill to the tick):
 *   1. the number typed or ticked in a working set ABOVE in this card (this workout);
 *   2. else the card's Target (its weight and rep goal; a hold on a timed move);
 *   3. else last time's same set (PREVIOUS);
 *   4. else, for an extra set beyond last time's count, last time's numbers of the nearest
 *      set above (an extra set is one tap, as in Hevy).
 * Each number follows the rule on its own: a weight typed above with no reps takes the
 * Target's rep goal. A warm-up row follows rule 3 only, with last time's same warm-up
 * (`prevForSet`): no warm-up last time, no hint (C4-1: a W row after the working sets reads last
 * time's unclaimed drop). A drop row hints its own last-time drop first, never the Target. A reps-only move never hints a weight (LW-19). A weight × reps row
 * with no weight to hint gets no hint at all — a tick then asks for the weight (TG-07).
 * Only hints: nothing is written into the row until it is ticked.
 *
 * Oct 2026 (owner, per-set goals): with a Target, a working row's REPS are its own goal — the
 * Target's goal for its working-set number (`setReps`: 11, 9, 8) — but never more than the reps
 * done in the nearest working row above at the same weight, so a hint never asks for more than
 * was just done at that weight. The weight still follows rule 1 (a weight typed above carries
 * down). R-454 (owner, 12 Nov 2026): and never less than the row's own set did last time at that
 * same weight (capped at the row's goal).
 *
 * R-61 (owner, 22 Oct 2026): a warm-up row is last time's warm-up as it was, weight and reps, even
 * when the Target moves the working weight (it used to scale with it: 10 kg for 20 became 7.5 for 15).
 *
 * R-439 (owner, 10 Nov 2026): with no Target goal for the row (a bodyweight move past its rep cap,
 * a pyramid, a timed hold), rule 1 no longer copies the row above once a set is ticked: a row with
 * a same set last time hints that set, scaled by today's ticked sets against last time (at most one
 * step more; never above the set just done; R-512: a hard set no longer holds it at last time). See
 * `lib/sameSetHint`.
 *
 * R-512 (owner, 14 Nov 2026: "remove this functionality completely"): how hard a set felt (its RPE) no
 * longer moves the rows after it. The F74 suggestion ("Set 2 was very hard, so do not try for more reps",
 * "Set 1 felt easy, so try 1 more rep") and its reason line are gone; the hint follows the rules above.
 *
 * R-1154 (S3, owner D4): with "Suggest my next weight and reps" off, a working row with a previous set of its own shows
 * that set: no Target, no scaling by today's form, no top-up. Only another weight on a set above moves its weight
 * (`weightFromAbove`), never its reps.
 */
export function fillForSet(
  ex: DraftExercise,
  setKey: string,
  target?: TargetFillLike | null,
): SetFill | null {
  // R-1287: the numbers of a reopened workout are still read: no hint, so nothing wrong is shown or saved.
  if (waitsForNumbers(useActiveWorkout.getState())) return null;
  const previousOnly = useTrackerPrefs.getState().suggestNext === false;
  const base = baseFillForSet(ex, setKey, target, previousOnly);
  if (previousOnly) return base;
  // R-576 (owner, 15 Nov 2026): an open row topped up to still reach today's target shows those reps too.
  const add = base && base.reps > 0 ? (beatRows(ex, target)?.extra.get(setKey) ?? 0) : 0;
  return add > 0 && base ? { ...base, reps: base.reps + add } : base;
}

/** What `fillForSet` takes as the card's Target fill. */
type TargetFillLike = SetFill & {
  setReps?: readonly number[];
  pickWeight?: true;
  fromKg?: number;
  liftUp?: LiftUp;
  nudge?: TargetFill['nudge'];
  beat?: TargetFill['beat'];
  comeback?: true;
  setSecs?: readonly number[];
  topSet?: true;
};

/** R-576: the card's working rows against today's target (`beatRows`). */
export interface BeatRows {
  /** Counted in reps (a move with no kilos), else kilos. */
  reps: boolean;
  /** Today's target (rule 2): every working row's own hint added up, as the rows read before anything was typed or ticked. */
  target: number;
  /** The ticked working rows added up (drop sets too: they help, never block). */
  done: number;
  /** Reps added to an open working row's hint (set key -> 1 or 2) so the open rows still reach the target. */
  extra: ReadonlyMap<string, number>;
  /** Even with 2 extra reps a row, the open rows cannot reach the target. */
  short: boolean;
  /**
   * R-660 (2.1): the planned set numbers (1 = the first working row) turned into drop sets, so the target
   * counts fewer sets (R-673 item 6: no sentence says so). Absent when none.
   */
  dropped?: number[];
  /** R-660 (2.1): the planned sets the target still counts (with `dropped`). */
  counted?: number;
  /**
   * R-673 (7f): a step-up day whose first ticked working set stayed at the old weight. The target is then the
   * previous workout's sets at that weight (the weight really used), and the box drops its heavier-weight line.
   */
  notStepped?: true;
}

const beatMemo = new WeakMap<DraftExercise, { target: TargetFillLike; out: BeatRows | null }>();

/**
 * R-576 rules 2 and 3 on the live card (PURE). Today's target is the rows' own hints before anything was
 * typed or ticked, added up: the one number the box shows, so the box and the rows never disagree (the Target's
 * set goals already beat the previous workout, engine `beatGoals`). After a tick, the open rows (as they hint
 * from the ticked rows alone, so typing never moves them) add 1 rep at a time, first rows first, at most 2 a
 * row, until they reach what is left (R-304: the next set first, the last is the most tired). Ahead of the
 * target, nothing is added (a good day stays a good day). null: this move has no box (`TargetFill.beat`).
 */
export function beatRows(ex: DraftExercise, target?: TargetFillLike | null): BeatRows | null {
  if (!target?.beat) return null;
  const hit = beatMemo.get(ex);
  if (hit && hit.target === target) return hit.out;
  const reps = target.beat === 'reps';
  const working = (s: DraftSet): boolean => !s.isWarmup && s.setType !== 'drop';
  const blank = (s: DraftSet): DraftSet => ({ ...s, done: false, weightKg: null, reps: null, rpe: null, durationSec: null, distanceM: null, autoFilled: undefined });
  const value = (w: number | null | undefined, r: number | null | undefined): number | null => {
    if (r == null || !(r > 0)) return null;
    if (reps) return r;
    return w != null && w > 0 ? w * r : null;
  };
  const fresh: DraftExercise = { ...ex, sets: ex.sets.map(blank) };
  const ticked: DraftExercise = { ...ex, sets: ex.sets.map((s) => (s.done ? s : blank(s))) };
  let total = 0;
  let done = 0;
  const open: { key: string; weightKg: number; reps: number; cap: number }[] = [];
  // R-660: the live top-up never passes the range top, and on a step up (a heavier weight than last time)
  // never that set's own reps last time (the heavier weight aims fewer on purpose).
  const top = target.nudge?.repMax != null && target.nudge.repMax > 0 ? target.nudge.repMax : Infinity;
  const plannedUp = !reps && target.fromKg != null && target.fromKg > 0 && target.weightKg > target.fromKg * 1.02 + 1e-9;
  // R-673 (7f): the member ticked the first working set at the old weight (or lighter), not the heavier one:
  // the target follows the weight really used, so it is the previous workout's sets (match them, then move up).
  const firstTicked = ex.sets.find((s) => s.done && working(s) && s.weightKg != null && s.weightKg > 0);
  // A weight between the old and the planned one is still a step up (R-454: the aims move by the kilos).
  const notStepped = plannedUp && firstTicked != null && (firstTicked.weightKg ?? 0) <= (target.fromKg ?? 0) * 1.02 + 1e-9;
  const stepUp = plannedUp && !notStepped;
  // R-660 (2.1): planned working rows now drop rows (1, D, 2 of 3 planned: set 2 left the target).
  const planned = target.setReps?.length ?? ex.previousSets.filter((p) => p.setType !== 'drop').length;
  const dropped: number[] = [];
  let place = 0;
  let workingRows = 0;
  for (const s of ex.sets) {
    if (s.isWarmup) continue;
    place += 1;
    if (s.setType === 'drop' && place <= planned) dropped.push(place);
    if (working(s)) {
      workingRows += 1;
      const was = notStepped ? prevForSet(ex, s.key) : null;
      const f = was && value(was.weightKg, was.reps) != null ? was : baseFillForSet(fresh, s.key, target);
      total += value(f?.weightKg, f?.reps) ?? 0;
    }
    if (s.done) done += value(s.weightKg, s.reps) ?? 0;
    else if (working(s)) {
      const f = baseFillForSet(ticked, s.key, target);
      if (f && value(f.weightKg, f.reps) != null) {
        const last = stepUp ? prevForSet(ex, s.key)?.reps : undefined;
        const cap = Math.min(top, last != null && last > 0 ? last : Infinity);
        open.push({ key: s.key, weightKg: reps ? 1 : f.weightKg, reps: f.reps, cap });
      }
    }
  }
  // T76: weights typed in the other unit can sit a hair off the hints; never a rep for that.
  const room = reps ? 1e-9 : Math.max(1e-9, shownTotalNoise(ex.sets.flatMap((s) => (s.done && !s.isWarmup && s.weightKg != null && s.reps != null ? [{ weightKg: s.weightKg, reps: s.reps }] : []))));
  const need = total - done - room;
  let sum = open.reduce((a, o) => a + o.weightKg * o.reps, 0);
  const extra = new Map<string, number>();
  for (let e = 1; e <= MAX_EXTRA_REPS && sum < need; e++) {
    for (const o of open) {
      if (sum >= need) break;
      if (o.reps + e > o.cap) continue;
      extra.set(o.key, e);
      sum += o.weightKg;
    }
  }
  // Review fix: only when today has MORE drop rows than last time. The routine's own drop set, moved
  // into the planned places by a deleted working row, is not "Set N is now a drop set".
  const dropsNow = ex.sets.filter((s) => !s.isWarmup && s.setType === 'drop').length;
  const dropsBefore = ex.previousSets.filter((p) => p.setType === 'drop').length;
  const lost = dropped.length > 0 && workingRows < planned && dropsNow > dropsBefore;
  const out: BeatRows = {
    reps,
    target: total,
    done,
    extra,
    short: open.length > 0 && sum < need,
    ...(lost ? { dropped, counted: workingRows } : {}),
    ...(notStepped ? { notStepped: true as const } : {}),
  };
  beatMemo.set(ex, { target, out });
  return out;
}

/**
 * R-439: the same-set hint for the working row at `idx` (`sameSetHint`), or null = keep the old rule.
 * Compares the plain working sets ticked above today with their own last-time sets (at `kg` when
 * given: a set at another weight says nothing about this one). PURE.
 */
function sameSetOf(
  ex: DraftExercise,
  idx: number,
  kg: number | null,
  todayOf: (s: DraftSet) => number | null,
  lastOf: (p: PrevSet | null | undefined) => number | null,
  own: number | null,
  step: number,
): number | null {
  if (own == null) return null;
  const at = (w: number | null | undefined): boolean => kg == null || (w != null && Math.abs(w - kg) < 1e-6);
  const pairs: { today: number; last: number }[] = [];
  let justDone: { value: number; rpe: number | null | undefined } | null = null;
  for (let i = idx - 1; i >= 0; i--) {
    const s = ex.sets[i];
    if (s.isWarmup || s.setType === 'drop' || !s.done || !at(s.weightKg)) continue;
    const today = todayOf(s);
    if (today == null) continue;
    if (!justDone) justDone = { value: today, rpe: s.rpe };
    const p = prevForSet(ex, s.key);
    const last = lastOf(p);
    if (last != null && p && at(p.weightKg)) pairs.push({ today, last });
  }
  return sameSetHint({ own, pairs, justDone, step });
}

function leadingWarmups(types: readonly PlanSetType[]): number {
  let n = 0;
  while (n < types.length && types[n] === 'warmup') n += 1;
  return n;
}

/**
 * R-660 (1.9, C12): a routine card's rows with as many warm-up rows as last time had typed (3 when the routine plans 2),
 * the extra rows right after the routine's own warm-ups. Never fewer than the routine plans (a skipped warm-up last
 * time deletes nothing), and only when last time was this routine as it is now (`sameRoutineUnedited`); otherwise the
 * routine's rows unchanged. Drop and failure rows keep their place. PURE.
 */
export function withLastWarmups(rowTypes: readonly PlanSetType[], lastWarmups: number, sameRoutineUnedited: boolean): PlanSetType[] {
  const have = rowTypes.filter((t) => t === 'warmup').length;
  const add = sameRoutineUnedited ? Math.max(0, Math.floor(lastWarmups) - have) : 0;
  if (add === 0) return [...rowTypes];
  const lead = leadingWarmups(rowTypes);
  return [...rowTypes.slice(0, lead), ...Array.from({ length: add }, () => 'warmup' as const), ...rowTypes.slice(lead)];
}

/**
 * R-660 (1.9): last time was this routine as it is now. The app keeps no routine edit time, so: history read under
 * "Same routine" (every workout read is this routine's) and last time's working sets match the routine's working
 * rows. Under any other setting, or after a change of set count, the routine's own rows (the safe side).
 */
function sameRoutineAsLastTime(scope: HistoryScope | null, planned: readonly PlanSet[], lastSets: readonly { setType?: string | null }[]): boolean {
  if (scope?.kind !== 'routine' || lastSets.length === 0) return false;
  const working = (t: string | null | undefined): boolean => t !== 'warmup' && t !== 'drop';
  return planned.filter((x) => working(x.type)).length === lastSets.filter((x) => working(x.setType)).length;
}

/**
 * R-660 (F, 1.6): in lb, a weight hinted from PREVIOUS, a drop or a warm-up (logged in kg: 100 kg = 220.46 lb)
 * sits on the rack AT OR BELOW it (220 lb; 60 kg -> 130 lb; an 8 kg dumbbell -> 15 lb), on the ladder of this
 * card's own weights and equipment, as the Target's ladder does. A weight on that rack already (logged in lb),
 * the Target's weight and a weight typed in this card are kept. kg members: never touched. PURE but for the units.
 */
function onLbRack(ex: DraftExercise, f: SetFill | null, target?: TargetFillLike | null): SetFill | null {
  if (!f || displayUnits() !== 'imperial' || !(f.weightKg > 0) || (ex.logType ?? 'weight_reps') !== 'weight_reps') return f;
  const same = (w: number | null | undefined): boolean => w != null && Math.abs(w - f.weightKg) < 1e-6;
  if (same(target?.weightKg) || ex.sets.some((s) => same(s.weightKg))) return f;
  const ladder = buildLadder(
    ex.previousSets.map((p) => p.weightKg),
    ladderKind(ex.equipment as Parameters<typeof ladderKind>[0], 'weight_reps'),
    { units: 'imperial' },
  );
  const kg = floorRungKg(f.weightKg, ladder);
  return kg > 0 && Math.abs(kg - f.weightKg) > 1e-9 ? { ...f, weightKg: kg } : f;
}

/**
 * R-698 (H3 = a, owner 5 Dec 2026): a working row of a pyramid card (`TargetFill.topSet`). The row of last time's
 * heaviest set (`fromKg`) hints the Target; a lighter row hints its own set from last time. A weight above that is
 * that row's own plan (ticked as shown) never carries down: after ticking 75 x 7 the 80 row still hints 80 x 7. A
 * weight typed above that differs from its row's plan (the member changed plan) carries down: at the Target weight
 * with the Target's reps (type 80 in row 1: the rows below hint 80 x 7). A row past last time's sets copies the row
 * above. null = nothing to go on (the rules with no Target decide). PURE.
 */
function pyramidFill(ex: DraftExercise, idx: number, t: TargetFillLike): SetFill | null {
  const fromKg = t.fromKg ?? null;
  const near = (a: number | null | undefined, b: number | null | undefined): boolean => a != null && b != null && Math.abs(a - b) < 1e-6;
  const working = (s: DraftSet): boolean => !s.isWarmup && s.setType !== 'drop';
  const planOf = (k: number): SetFill | null => {
    const p = prevForSet(ex, ex.sets[k].key);
    if (!p || !(p.weightKg > 0) || !(p.reps > 0)) return null;
    return near(p.weightKg, fromKg) ? { weightKg: t.weightKg, reps: t.reps } : { weightKg: p.weightKg, reps: p.reps };
  };
  for (let k = idx - 1; k >= 0; k--) {
    const s = ex.sets[k];
    if (!working(s) || s.weightKg == null || !(s.weightKg > 0)) continue;
    const own = planOf(k);
    if (own && near(own.weightKg, s.weightKg)) continue;
    const mine = planOf(idx);
    const reps = near(s.weightKg, t.weightKg) ? t.reps : mine && near(mine.weightKg, s.weightKg) ? mine.reps : (positive(s.reps) ?? t.reps);
    return { weightKg: s.weightKg, reps };
  }
  const mine = planOf(idx);
  if (mine) return mine;
  for (let k = idx - 1; k >= 0; k--) {
    const s = ex.sets[k];
    if (!working(s)) continue;
    if (s.weightKg != null && s.weightKg > 0 && s.reps != null && s.reps > 0) return { weightKg: s.weightKg, reps: s.reps };
    return pyramidFill(ex, k, t);
  }
  return null;
}

/**
 * R-1154 (S3): suggestions are off, and the member put another weight on a set above. When the previous sets had one
 * weight, from that set down to this row, the row takes the new weight (60 kg x 10, 9, 8, set 1 done at 65 kg: 65 x 9
 * and 65 x 8). Sets of different weights (a pyramid) keep their own. Warm-ups, drop sets and a row that only shows its
 * hint give nothing. null = the row keeps its own previous weight. PURE.
 */
function weightFromAbove(ex: DraftExercise, idx: number, own: PrevSet): number | null {
  for (let k = idx - 1; k >= 0; k--) {
    const s = ex.sets[k];
    if (s.isWarmup || s.setType === 'drop') continue;
    const was = prevForSet(ex, s.key) ?? carriedForSet(ex, s.key);
    if (!was || Math.abs(was.weightKg - own.weightKg) > 1e-6) return null;
    const now = present(s.weightKg);
    if (now != null) return now;
  }
  return null;
}

function baseFillForSet(
  ex: DraftExercise,
  setKey: string,
  /** The card's Target fill (`targetFill` / `rowTargetFill`), or null off-plan / before it is known. */
  target?: TargetFillLike | null,
  previousOnly = false,
): SetFill | null {
  return onLbRack(ex, rawFillForSet(ex, setKey, target, previousOnly), target);
}

function rawFillForSet(
  ex: DraftExercise,
  setKey: string,
  target?: TargetFillLike | null,
  /** R-1154 (S3): suggestions are off: a working row shows its own previous set, at the weight of `weightFromAbove`. */
  previousOnly = false,
): SetFill | null {
  const lt: LogType = ex.logType ?? 'weight_reps';
  const idx = ex.sets.findIndex((s) => s.key === setKey);
  if (idx < 0) return null;
  const row = ex.sets[idx];
  // 16 Oct 2026 audit (C3-4 / C3-5): a working row whose last-time set was 10% or more away from
  // last time's main weight (a heavy top set, a lighter back-off) is not one of the Target's main
  // sets: it hints that set as it was, and the Target's per-set goals go to the main rows only.
  const fromKg = lt === 'weight_reps' && !target?.topSet && target?.fromKg != null && target.fromKg > 0 ? target.fromKg : null;
  const offMain = (s: DraftSet): PrevSet | null => {
    if (fromKg == null || s.isWarmup || s.setType === 'drop') return null;
    const p = prevForSet(ex, s.key);
    if (!p || !(p.weightKg > 0) || !(p.reps > 0) || Math.abs(p.weightKg - fromKg) < fromKg * OFF_MAIN_SHARE - 1e-9) return null;
    // R-673 (7a): after a long break the easier start covers a heavier last set too (Hip Thrust 15 kg x 10
    // kept its full reps): that row is a main row today, at the comeback weight and goal.
    if (target?.comeback && p.weightKg > fromKg) return null;
    return p;
  };
  // C3-20 (+ wave-2 review): the routine's own numbers win on a row OFF the main weight (a planned
  // 80 kg back-off, a heavy top set) — never hinted the Target's 100 kg nor a weight typed above.
  // On a main working row (a Hevy-link routine's 100 x 5, never updated after a workout) the
  // Target and the row above lead; the plan only fills what they leave empty.
  // OWNER-INBOX #19: a weighted move's plan weight (the added kg) is hinted the same way.
  const plan = !row.isWarmup && (lt === 'weight_reps' || lt === 'reps' || lt === 'weighted') ? row.plan : undefined;
  // OWNER-INBOX #19 review fix: a plan row is "off" against the PLAN's own main weight, never last
  // time's. Measured against last time, a trainer's flat 20 kg x 8 counted as a back-off once the
  // member moved 10% past it, and its stale 20 kg came back over their own progress for good.
  const mainRef = plannedMainKg(ex);
  const planOff =
    plan?.weightKg != null && lt === 'weight_reps' && mainRef != null && mainRef > 0 && Math.abs(plan.weightKg - mainRef) >= mainRef * OFF_MAIN_SHARE - 1e-9;
  if (plan && planOff && plan.reps != null) return { weightKg: plan.weightKg as number, reps: plan.reps };
  // R-1154 (S3): a machine of another routine still asks for its weight (below), and a row with no previous set copies
  // the row above, as with suggestions on.
  const otherMachine = ex.prevElsewhere === true && (ex.equipment === 'machine' || ex.equipment === 'cable');
  const before = previousOnly && !row.isWarmup && row.setType !== 'drop' && !otherMachine ? prevForSet(ex, setKey) ?? carriedForSet(ex, setKey) : null;
  if (before) {
    if (lt === 'time' || lt === 'distance' || lt === 'time_distance') {
      const durationSec = lt === 'distance' ? null : positive(before.durationSec);
      const distanceM = lt === 'time' ? null : positive(before.distanceM);
      if (durationSec != null || distanceM != null) {
        return { weightKg: 0, reps: 0, ...(durationSec != null ? { durationSec } : {}), ...(distanceM != null ? { distanceM } : {}) };
      }
    } else if (before.reps > 0) {
      const moved = lt === 'weight_reps' || lt === 'weighted' ? weightFromAbove(ex, idx, before) : null;
      return { weightKg: lt === 'reps' ? 0 : moved ?? before.weightKg, reps: before.reps };
    }
  }
  // R-698 (H3 = a): a pyramid card. Before the 10 % off-main rule, so a close step (75 under 80) is still a lighter row.
  if (target?.topSet && lt === 'weight_reps' && !row.isWarmup && row.setType !== 'drop') {
    const top = pyramidFill(ex, idx, target);
    if (top) return top;
  }
  const mineOff = offMain(row);
  if (mineOff) {
    // R-143 (owner, 28 Oct 2026): a lighter set that reached the top of the range moves up to the
    // main weight (reps back to the bottom of the range); a true back-off stays as last time.
    const up = target?.liftUp ?? null;
    if (fromKg != null && liftsUp(mineOff, fromKg, up)) return { weightKg: up.weightKg, reps: up.reps };
    return { weightKg: mineOff.weightKg, reps: mineOff.reps };
  }
  // 13 Oct 2026: a warm-up row hints last time's same warm-up (its PREVIOUS) and nothing else —
  // never a working set's numbers, a row above, or the Target.
  const warmup = row.isWarmup;
  const drop = !warmup && row.setType === 'drop';
  // R-750: a card swapped in with the old move's numbers hints them where PREVIOUS would (PREVIOUS stays empty).
  const prevOrCarried = (key: string): PrevSet | null => prevForSet(ex, key) ?? carriedForSet(ex, key);
  const own = prevOrCarried(setKey);
  // Working rows above, nearest first. A normal row never copies a drop row's lighter numbers.
  const above = warmup
    ? []
    : ex.sets
        .slice(0, idx)
        .reverse()
        .filter((s) => !s.isWarmup && (drop || s.setType !== 'drop'));
  // R-698: a pyramid's Target speaks only through `pyramidFill` above.
  const tgt = drop || warmup || target?.topSet ? null : target ?? null;
  const pick = (
    typedOf: (s: DraftSet) => number | null,
    prevOf: (p: PrevSet | null | undefined) => number | null,
    /**
     * C1-7: a drop row's WEIGHT comes from its own last-time drop, else (review item 4) the
     * weight typed in a DROP row above (a second drop) — never a normal row's.
     */
    dropOwnOnly = false,
  ): number | null => {
    if (drop && dropOwnOnly) {
      const mine = prevOf(own);
      if (mine != null) return mine;
      for (const s of above) {
        if (s.setType !== 'drop') continue;
        const t = typedOf(s);
        if (t != null) return t;
      }
      return null;
    }
    let typed: number | null = null;
    for (const s of above) {
      typed = typedOf(s);
      if (typed != null) break;
    }
    let abovePrev: number | null = null;
    for (const s of above) {
      abovePrev = prevOf(prevOrCarried(s.key));
      if (abovePrev != null) break;
    }
    return drop ? prevOf(own) ?? typed ?? abovePrev : typed ?? prevOf(tgt) ?? prevOf(own) ?? abovePrev;
  };

  if (lt === 'time' || lt === 'distance' || lt === 'time_distance') {
    // OWNER-INBOX #19: the routine's hold time only fills what the rows above, Target and PREVIOUS leave empty.
    const planSec = !warmup && !drop ? positive(row.plan?.durationSec) : null;
    // R-439: a timed hold after a tick follows last time's same hold too (scaled, +5 s at most).
    const sameSec =
      lt === 'time' && !warmup && !drop
        ? sameSetOf(ex, idx, null, (s) => positive(s.durationSec), (p) => positive(p?.durationSec), positive(own?.durationSec), HOLD_STEP_SEC)
        : null;
    // R-698 (S2): a hold at its top has a goal per set (its own last hold + 5 s). After a tick the row follows the
    // reps rule (R-454): capped by what the row above just held, never under its own last hold (above ticked at 65:
    // 65; typed 60: 60; typed 45: still its own 60).
    const perSetSec = (): number | null => {
      const secs = lt === 'time' && !warmup && !drop ? tgt?.setSecs : undefined;
      if (!secs || secs.length === 0) return null;
      const n = ex.sets.slice(0, idx).filter((s) => !s.isWarmup && s.setType !== 'drop').length;
      const goal = secs[Math.min(n, secs.length - 1)];
      const ownSec = positive(own?.durationSec);
      const held = above.find((s) => s.done && s.setType !== 'drop' && positive(s.durationSec) != null);
      const heldSec = held ? positive(held.durationSec) : null;
      if (heldSec == null) return goal;
      return Math.max(ownSec ?? 0, Math.min(goal, heldSec));
    };
    const durationSec =
      lt === 'distance' ? null : perSetSec() ?? sameSec ?? pick((s) => positive(s.durationSec), (p) => positive(p?.durationSec)) ?? planSec;
    const distanceM = lt === 'time' ? null : pick((s) => positive(s.distanceM), (p) => positive(p?.distanceM));
    if (durationSec == null && distanceM == null) return null;
    const out: SetFill = { weightKg: 0, reps: 0 };
    if (durationSec != null) out.durationSec = durationSec;
    if (distanceM != null) out.distanceM = distanceM;
    return out;
  }
  // 16 Oct 2026 audit (C1-7): a drop set is lighter by definition, so a drop row never hints the
  // weight of a NORMAL set above (or of last time's normal set): its own last-time drop, else the
  // weight typed in a drop row above (review item 4: a second drop). With neither, a tick asks
  // for the weight. Its reps may still follow the row above.
  // R-61 (owner, 22 Oct 2026): a warm-up keeps last time's weight and reps when the working weight
  // moves ("we're not changing the weight for the warm-up sets"); it used to scale with it (10 kg
  // for 20 kg became 7.5 kg for 15 kg).
  // R-660 review fix: a machine from another routine (`pickWeight`) has no Target weight — its 0
  // must never become the hint, or a tick with the weight left blank would save 0 kg. R-727 (F285): nor
  // PREVIOUS's weight, which is now that other routine's machine; only a weight typed above carries down.
  // Review fix: read from the card too, so a row before the Target has loaded and an edited workout (no Target)
  // never hint that machine's weight either.
  // F350: a machine done here long ago has a Target planned from the newest workout: its weight fills the box. Only
  // a card with no Target at all still asks for the weight.
  const machineElsewhere = ex.prevElsewhere === true && (ex.equipment === 'machine' || ex.equipment === 'cable');
  const noTgtKg = target?.pickWeight === true || (machineElsewhere && target == null);
  let weightKg =
    lt === 'reps' ? 0 : pick((s) => present(s.weightKg), (p) => (noTgtKg ? null : present(p?.weightKg)), true);
  // The row's own goal: the Target's goal for its working-set number (warm-ups and drops not counted).
  let goal: number | null = null;
  if (tgt) {
    const n = ex.sets.slice(0, idx).filter((s) => !s.isWarmup && s.setType !== 'drop' && offMain(s) == null).length;
    const list = tgt.setReps;
    goal = positive(list && list.length > 0 ? list[Math.min(n, list.length - 1)] : tgt.reps);
  }
  let reps: number | null;
  if (goal != null) {
    // R-454 (owner, 12 Nov 2026, his Lateral Raise: planned 25 kg x 15, 13, 12, 15 after 20 kg x 20, 17,
    // 15, 19; he did set 1 at 20 kg, and sets 2-4 followed 20 kg but kept the 25 kg aims 13, 12, 15):
    // a row at another weight than the Target's aims for THAT weight.
    const tKg = tgt?.weightKg ?? null;
    if (lt === 'weight_reps' && tKg != null && tKg > 0 && weightKg != null && weightKg > 0 && Math.abs(weightKg - tKg) > 1e-6) {
      goal = goalAtWeight(goal, tKg, weightKg, own, tgt?.liftUp?.topReps ?? tgt?.nudge?.repMax ?? null);
    }
    // Never more than the nearest working row above at the same weight just did.
    const done = above.find(
      (s) => positive(s.reps) != null && (lt === 'reps' || (weightKg != null && s.weightKg != null && Math.abs(s.weightKg - weightKg) < 1e-6)),
    );
    reps = done?.reps != null ? Math.min(goal, done.reps) : goal;
    // R-454 (owner, 12 Nov 2026: "Never suggesting less than before"): that cap never takes a row
    // under what its own set did last time at this same weight (set 1 done 11 of 13 leaves set 2 at
    // last time's 12, never 11). Never past the row's goal.
    const lastReps = positive(own?.reps);
    const sameKg = lt === 'reps' || (weightKg != null && own?.weightKg != null && Math.abs(own.weightKg - weightKg) < 1e-6);
    if (!warmup && !drop && lastReps != null && sameKg && reps < Math.min(goal, lastReps)) reps = Math.min(goal, lastReps);
  } else {
    // R-439: after a tick, a set with a same set last time follows that set (scaled by today's
    // form), never a copy of the row above (66 after 65, 40 last time -> 41, not 66).
    const same =
      !warmup && !drop && own != null && (lt === 'reps' || (weightKg != null && Math.abs(own.weightKg - weightKg) < 1e-6))
        ? sameSetOf(ex, idx, lt === 'reps' ? null : weightKg, (s) => positive(s.reps), (p) => positive(p?.reps), positive(own.reps), 1)
        : null;
    reps = same ?? pick((s) => positive(s.reps), (p) => positive(p?.reps));
  }
  // C3-20: off the main weight a plan's single number sets that one; on it, the plan only fills
  // what the row above, the Target and PREVIOUS left empty.
  if (planOff) {
    if (plan?.reps != null) reps = plan.reps;
    if (plan?.weightKg != null) weightKg = plan.weightKg;
  } else if (plan) {
    if (reps == null && plan.reps != null) reps = plan.reps;
    if (weightKg == null && plan.weightKg != null && (lt === 'weight_reps' || lt === 'weighted')) weightKg = plan.weightKg;
  }
  if (reps == null) return null;
  if (lt === 'reps') return { weightKg: 0, reps };
  // F350 (C4): an assisted machine done here long ago, with no Target: 0 kg of help is no hint, and "Done" would save it.
  if (weightKg == null && lt === 'assisted' && ex.ownIsOld === true && machineElsewhere && target == null) return null;
  if (weightKg == null) return lt === 'weight_reps' ? null : { weightKg: 0, reps };
  return { weightKg, reps };
}

/**
 * R-454 (owner, 12 Nov 2026): a working row's rep goal when the row sits at `kg`, not the Target's `targetKg`
 * (a weight typed above carried down). Last time's same set at that weight: its reps, +1 up to the top of
 * the range where it was under the top, never fewer (20 kg x 17 in 10-15 -> 17). No history at that weight:
 * the Target's goal moved by the kilos (25 kg x 13 -> about 14 at 22.5 kg), never fewer than planned. PURE.
 */
export function goalAtWeight(goal: number, targetKg: number, kg: number, last: PrevSet | null | undefined, top: number | null): number {
  if (last && last.reps > 0 && Math.abs(last.weightKg - kg) < 1e-6) {
    return top != null && top > 0 ? Math.max(last.reps, Math.min(top, last.reps + 1)) : last.reps;
  }
  return Math.max(goal, Math.floor((goal * targetKg) / kg + 1e-9));
}

/**
 * LW-25: a new warm-up ramp REPLACES the warm-up rows not yet ticked (asking twice never gives
 * two ramps). Ticked warm-ups stay — they happened — and the new ramp goes after them, before
 * the first working set. PURE.
 */
export function withWarmups(
  sets: readonly DraftSet[],
  rows: readonly { weightKg: number; reps: number }[],
  makeKey: () => string,
): DraftSet[] {
  const warm: DraftSet[] = rows.map((r) => ({ key: makeKey(), weightKg: r.weightKg, reps: r.reps, isWarmup: true, done: false }));
  const kept = sets.filter((s) => !s.isWarmup || s.done);
  const firstWorking = kept.findIndex((s) => !s.isWarmup);
  const at = firstWorking < 0 ? kept.length : firstWorking;
  return [...kept.slice(0, at), ...warm, ...kept.slice(at)];
}

/**
 * R-638 (owner, 28 Nov 2026; approval item 4b, 29 Nov 2026): "Add drop set" adds ONE empty drop row after the
 * last set: after the last working row and any drops after it, so it never lands between a set and its own drops.
 * A trailing warm-up row (a Hevy import can end with one) stays after it. PURE.
 */
export function withDropSet(sets: readonly DraftSet[], makeKey: () => string): DraftSet[] {
  let last = -1;
  sets.forEach((s, i) => {
    if (!s.isWarmup) last = i;
  });
  const row: DraftSet = { key: makeKey(), weightKg: null, reps: null, isWarmup: false, done: false, setType: 'drop' };
  return [...sets.slice(0, last + 1), row, ...sets.slice(last + 1)];
}

/**
 * R-638: the menu shows "Add drop set" only on a weight × reps exercise that has a set to drop from (a normal or
 * failure set; warm-ups alone are not one), and never on the compact card. PURE.
 */
export function canAddDropSet(ex: Pick<DraftExercise, 'sets' | 'logType'>, compact = false): boolean {
  if (compact || (ex.logType ?? 'weight_reps') !== 'weight_reps') return false;
  return ex.sets.some((s) => !s.isWarmup && s.setType !== 'drop');
}

/** The saved "Count it" span, only when it is still one of the workout's pauses. PURE. */
function autoSpanFromDraft(raw: unknown, pauses: readonly PauseSpan[] | undefined): PauseSpan | null {
  const s = raw as { from?: unknown; to?: unknown } | null | undefined;
  if (!s || typeof s.from !== 'number' || typeof s.to !== 'number') return null;
  return (pauses ?? []).some((p) => p.from === s.from && p.to === s.to) ? { from: s.from, to: s.to } : null;
}

/** A pause as the store keeps it (the finished pauses always an array). PURE. */
function withSpans(p: { pausedAt: number | null; pausedTotalMs: number; pauses?: readonly PauseSpan[] }): {
  pausedAt: number | null;
  pausedTotalMs: number;
  pauses: PauseSpan[];
} {
  return { pausedAt: p.pausedAt, pausedTotalMs: p.pausedTotalMs, pauses: [...(p.pauses ?? [])] };
}

/**
 * v0.28.1 — a live workout's start never falls on a whole second. Imported workouts do (their
 * clock time is kept as UTC), and Health Connect tells the two apart that way (`realStart`): a
 * live start at exactly .000 was sent hours off, about 1 time in 1,000.
 */
export function liveStart(now: number = Date.now()): number {
  return now % 1000 === 0 ? now + 1 : now;
}

/**
 * R-919 (B4): [at] is before the running pause began, so it says nothing about that pause: the app's own (an idle
 * hour), or the member's. A watch set done at 10:05 and received at 10:20 does not end the pause that she made at 10:10.
 */
function beforePause(s: { pausedAt: number | null }, at: number): boolean {
  return s.pausedAt != null && at < s.pausedAt;
}

export const useActiveWorkout = create<ActiveWorkoutState>()((set, get) => {
  readState = get;
  /** Persist the draft soon (typing), or now (a tick, a start). */
  const persistSoon = (): void => scheduleDraftSave();
  const persistNow = (): void => {
    draftDirty = true;
    void flushDraft();
  };
  /** Apply an exercise-list transform, then persist (after the typing pause, or `now`). */
  const mutate = (fn: (exercises: DraftExercise[]) => DraftExercise[], now = false): void => {
    set((s) => ({ exercises: fn(s.exercises) }));
    if (now) persistNow();
    else persistSoon();
  };
  /**
   * R-637 review items 1-2: set (undefined: clear) the round rest of `exKey`'s superset, in this workout only. A
   * rest running after a round of it (not a warm-up's own rest) moves with the new length, as `setRestSec` does.
   */
  const applyRoundRest = (exKey: string, value: number | null | undefined): void => {
    const list = get().exercises;
    const round = supersetRestOf(list, exKey);
    if (!round) return;
    const keys = new Set(round.keys.split('\n'));
    const timer = useRestTimer.getState();
    const src = timer.endsAt != null ? timer.source : null;
    const srcSet = src && keys.has(src.exKey) ? list.find((e) => e.key === src.exKey)?.sets.find((x) => x.key === src.setKey) : undefined;
    if (srcSet && !srcSet.isWarmup) {
      const next = roundRestOwn(withRoundRest(list, exKey, value).filter((e) => keys.has(e.key)));
      const shift = runningRestShift(effectiveRestSec({ restSec: round.restSec }, timer.defaultSec), effectiveRestSec({ restSec: next }, timer.defaultSec));
      if (shift != null) timer.addSec(shift);
    }
    mutate((l) => withRoundRest(l, exKey, value));
  };
  /**
   * `setRestSec`'s change to this workout (no saving): every card of the same lift gets `restSec`, and a rest running
   * for that lift moves with the new length. Returns the card's exercise, or null when there is no such card.
   */
  const applyDraftRest = (exKey: string, restSec: number | null): DraftExercise | null => {
    const ex = get().exercises.find((e) => e.key === exKey);
    if (!ex) return null;
    // Owner backlog (21 Oct): a rest running for this lift moves with the new length (2:30 -> 3:00
    // adds 30 s). Only the rest this lift's own tick started (RT-03 source).
    const timer = useRestTimer.getState();
    const runningFor = timer.endsAt != null && timer.source ? get().exercises.find((e) => e.key === timer.source?.exKey) : undefined;
    if (runningFor && runningFor.exerciseId === ex.exerciseId) {
      // The old length is the running card's own (the same lift twice can carry two routine rests).
      const shift = runningRestShift(effectiveRestSec(runningFor, timer.defaultSec), effectiveRestSec({ restSec }, timer.defaultSec));
      if (shift != null) timer.addSec(shift);
    }
    // Same lift twice in one workout shares the setting, as it will next time.
    mutate((list) => list.map((e) => (e.exerciseId === ex.exerciseId ? { ...e, restSec } : e)));
    return ex;
  };
  /** Round 3 (C4): a round-rest Undo names a superset; once a card's superset changes it would undo the wrong one. */
  const dropRoundUndo = (): void => {
    if (get().lastRest?.undo.kind === 'round') set({ lastRest: null });
  };

  /**
   * "Log a past workout" Save: a NEW manual workout on the day and time picked, its length
   * kept (computeEditedTiming, as an edit), every row with numbers saved (nothing was trained
   * live, so nothing waits for a tick). Records for later workouts are worked out again: a
   * workout slotted into the past can change which later lifts were records.
   */
  const savePastWorkout = async (s: ActiveWorkoutState, flat: ReturnType<typeof draftToRichSets>): Promise<string | null> => {
    const startedAt = s.startedAt as number;
    const day = s.editDateISO ?? toISO(new Date(startedAt));
    const timing = computeEditedTiming({
      originalDateISO: s.editOriginalDateISO ?? day,
      dateISO: day,
      startedAt,
      endedAt: s.editEndedAt,
      now: Date.now(),
    });
    set({ committing: true });
    if (draftTimer) clearTimeout(draftTimer);
    draftTimer = null;
    try {
      const { id, recordsDone } = await enqueueWrite(async () => {
        await keepUnreadDraft();
        let made = '';
        const done = await withRecordsNote(() => getDb().withTransactionAsync(async () => {
          const session = await createSession({
            dateISO: timing.dateISO,
            dayType: s.dayType,
            notes: s.editNotes?.trim() ? s.editNotes.trim() : null,
            source: 'manual',
            startedAt: timing.startedAt,
            endedAt: timing.endedAt,
          });
          made = session.id;
          // The routine picked (tracker schema v11) — it moves "Today" like any workout of that
          // routine; "None" = '' (never moves it); nothing picked = NULL (placed by its exercises).
          await getDb().runAsync('UPDATE workout_sessions SET routine_id = ?, title = ? WHERE id = ?', [
            s.routineId,
            s.workoutName?.trim() ? s.workoutName.trim().slice(0, 60) : null,
            session.id,
          ]);
          await addSetsWithMeta(session.id, flat);
          await setMeta(DRAFT_KEY, '');
        }));
        endDraftInJob();
        return { id: made, recordsDone: done };
      });
      // Never throws: what fails, or is stopped by a close of the app, is worked out later (the outbox).
      const reconciled = await rebuildRecordsSoon(flat.filter((f) => !f.isWarmup).map((f) => f.exerciseId));
      await recordsDone();
      set({
        active: false,
        committing: false,
        hydrated: true,
        startedAt: null,
        dayType: 'full',
        planDayId: null,
        routineId: '',
        workoutName: null,
        previousFrom: null,
        easyWeek: false,
        exercises: [],
        lastDeleted: null,
        lastCopy: null,
        lastRest: null,
        editingSessionId: null,
        editDateISO: null,
        editNotes: null,
        editEndedAt: null,
        editOriginalDateISO: null,
        pastLog: false,
        ...NO_PAUSE,
        ...NOT_EMPTY,
        lastSaveReconciled: reconciled,
      });
      clearAllSaveProblems();
      void phoneAfterWorkout(id);
      return id;
    } catch (e) {
      set({ committing: false });
      reportActionProblem('save', e);
      throw e;
    }
  };

  /**
   * R-1287: the workout is open before its numbers are there: read them to their end beside it. A card added, swapped or
   * ticked meanwhile is asked again, so the wait ends with the numbers of the cards of now. `fail` ends it without them.
   * Never throws.
   */
  async function finishNumbers(startedAt: number, saved: DraftExercise[], previous: Promise<DraftExercise[]>, fail: Promise<void>): Promise<void> {
    const mine = (): boolean => waitsForNumbers(get()) && get().startedAt === startedAt;
    try {
      const read = await previous; // ends at `fail`, and never rejects
      if (mine()) set({ exercises: withReadPrevious(get().exercises, saved, read) });
      let failed = false;
      const gaveUp = fail.then(() => {
        failed = true;
      });
      while (mine()) {
        const q = queryOfNow(get());
        if (failed) giveUpTargets(q);
        else await Promise.race([loadTargets(q), gaveUp]);
        if (mine() && targetsReady(queryOfNow(get()))) break;
      }
    } catch (e) {
      console.warn('[ForgeErr] the numbers of the reopened workout could not be read; the previous ones show', e);
    }
    if (!mine()) {
      if (get().numbersFor === startedAt) set({ numbersFor: null });
      return;
    }
    // A "Done" on the card or the watch until now was pressed beside the numbers it was saved with (`withSavedLastTime`).
    replacedLastTimes.at = Date.now();
    set({ numbersFor: null, hydrated: true });
    persistNow();
  }

  /**
   * Open the saved workout (`hydrate` at the start, `reopenSaved` from the card). `busy` = a workout is open (or, at the
   * start, the restore has ended another way): the saved one is then left where it is.
   */
  async function restoreSaved(busy: () => boolean): Promise<ReopenResult> {
    // v0.26.1 review: a failed read still ends the restore, or the start-up clean-up (and the
    // watch card's catch-up) would wait for it for ever. R-1132 (D7): a broken read is tried 3 times and is never
    // "no saved workout": what could not be read is kept (`keepUnreadDraft`) and opens at a later start.
    // Before the first read, never after a failed one: by then a workout begun meanwhile may be in DRAFT_KEY.
    draftUnread = true;
    const saved = await readSavedDraft(busy);
    // A first save of a new workout may have set it aside during the last read: then it is 'kept', not 'unread'.
    if (saved === 'failed' && draftUnread) set({ savedWorkout: 'unread' });
    // A workout may have been started (start-tap) during the await — don't clobber it.
    if (busy()) {
      set({ hydrated: true });
      return 'busy';
    }
    if (typeof saved === 'string') {
      set({ hydrated: true });
      return saved;
    }
    let raw = saved.raw;
    /** What still lies in the kept key (undefined = not known). */
    let kept = saved.kept;
    if (!raw && kept) {
      // R-1132 (D7): no workout in progress, but an older one was set aside: it is the workout in progress now.
      try {
        raw = await enqueueWrite(async () => {
          if (busy()) return null;
          const now = await getMeta(DRAFT_KEY);
          if (now) return now;
          const text = await getMeta(KEPT_DRAFT_KEY);
          if (text) {
            await getDb().withTransactionAsync(async () => {
              await setMeta(DRAFT_KEY, text);
              await setMeta(KEPT_DRAFT_KEY, '');
            });
          }
          // It lies in DRAFT_KEY and is not open yet. A workout begun and ended during the reads has cleared the mark;
          // without it the next workout would be saved over this one. One begun from here on sets it aside again.
          draftUnread = true;
          kept = null;
          return text;
        });
      } catch (e) {
        console.warn('[ForgeErr] the older workout could not be opened; it is tried again at the next start', e);
      }
      if (busy()) {
        set({ hydrated: true });
        return 'busy';
      }
    }
    // A read of the kept key that failed leaves the card as it is; the workout that opens takes "could not open" away.
    const left = (): SavedWorkout => (kept || (kept === undefined && get().savedWorkout === 'kept') ? 'kept' : 'none');
    let opened = false;
    let numbersLater: (() => void) | null = null;
    if (raw) {
      try {
        const snap = JSON.parse(raw) as DraftSnapshot;
        // HI-07: an edit left open by an older version is not a workout in progress — drop it.
        if (snap && snap.editingSessionId) {
          void enqueueWrite(async () => {
            await keepUnreadDraft();
            await setMeta(DRAFT_KEY, '');
          }).catch(() => undefined);
        } else if (snap && typeof snap.startedAt === 'number' && Array.isArray(snap.exercises)) {
          set({ openingDraft: { name: snap.workoutName ?? null, startedAt: snap.startedAt } });
          // TG-11 (reopening mid-workout): the Targets are ready before the rows show hints.
          // R-698 (H2): a workout with no routine day (an empty workout, "start again") waits for its cards'
          // Targets too (an edit left open is dropped above and never gets here).
          if ((snap.planDayId || snap.exercises.length > 0) && !snap.editingSessionId) {
            // F350: PREVIOUS before the Targets, which follow what each card shows; one limit for both.
            // R-1287: at the limit, or soon after a tap on Resume, the workout opens and `finishNumbers` waits on.
            const saved = snap.exercises;
            const timers: ReturnType<typeof setTimeout>[] = [];
            const after = (ms: number): Promise<void> => new Promise((resolve) => void timers.push(setTimeout(resolve, ms)));
            const limit = after(RESTORE_TARGETS_WAIT_MS);
            const fail = after(NUMBERS_FAIL_MS);
            const hurry = new Promise<void>((resolve) => {
              hurryNow = () => void timers.push(setTimeout(resolve, RESUME_TAP_WAIT_MS));
            });
            const previous = previousAgain(
              saved,
              scopeOfWorkout({ planDayId: snap.planDayId ?? null, routineId: snap.routineId ?? null, previousFrom: snap.previousFrom ?? null }),
              fail,
            );
            let early = false;
            const numbers = previous.then(async (cards) => {
              if (early) return;
              await targetsBeforeHints(
                snap.planDayId ?? null,
                cards,
                snap.easyWeek === true,
                snap.previousFrom ?? null,
                historyRoutineOf({ planDayId: snap.planDayId ?? null, routineId: snap.routineId ?? null }),
                fail,
              );
              if (!early) snap.exercises = cards;
            });
            const ended = await Promise.race([numbers.then(() => true), limit.then(() => false), hurry.then(() => false)]);
            early = !ended;
            hurryNow = null;
            const clearTimers = (): void => timers.forEach((t) => clearTimeout(t));
            // A workout may have been started while they loaded — don't clobber it. One that was begun and ended
            // meanwhile has set this one aside already (`draftUnread` is false): opening it too would double it.
            if (busy() || !draftUnread) {
              clearTimers();
              set({ hydrated: true });
              return 'busy';
            }
            if (ended) clearTimers();
            else numbersLater = () => void finishNumbers(snap.startedAt, saved, previous, fail).finally(clearTimers);
          }
          // R-1132 (D7): this workout IS the saved one: its own saves must never set it aside (it would open twice).
          draftUnread = false;
          opened = true;
          set({
            active: true,
            savedWorkout: left(),
            startedAt: snap.startedAt,
            dayType: snap.dayType,
            planDayId: snap.planDayId ?? null,
            routineId: snap.routineId === undefined ? '' : snap.routineId,
            workoutName: snap.workoutName ?? null,
            previousFrom: snap.previousFrom ?? null,
            easyWeek: snap.easyWeek === true,
            // LW-26: a draft saved by an older version may hold a superset of one.
            // R-1152: an own exercise photo is looked for in the app's present folder.
            exercises: tidySupersets(withPresentMedia(snap.exercises)),
            // Pre-W4 drafts have none of these — they restore as a new workout.
            editingSessionId: snap.editingSessionId ?? null,
            editDateISO: snap.dateISO ?? null,
            editNotes: snap.notes ?? null,
            editEndedAt: snap.endedAt ?? null,
            editOriginalDateISO: snap.originalDateISO ?? null,
            pastLog: false,
            // A workout paused when the app was closed is still paused (its clock stood still).
            ...withSpans(pauseFromDraft(snap, snap.startedAt)),
            pausedAuto: snap.pausedAuto === true && pauseFromDraft(snap, snap.startedAt).pausedAt != null,
            autoSpan: autoSpanFromDraft(snap.autoSpan, pauseFromDraft(snap, snap.startedAt).pauses),
            countedUntil:
              typeof snap.countedUntil === 'number' && Number.isFinite(snap.countedUntil) && snap.countedUntil >= snap.startedAt
                ? snap.countedUntil
                : null,
            startedEmpty: snap.startedEmpty === true,
            emptyPrefill: Array.isArray(snap.emptyPrefill) ? snap.emptyPrefill.filter((k): k is string => typeof k === 'string') : null,
            // R-1287: open, its numbers are still read: not "read back" yet, so the ticks of the closed app wait for them too.
            numbersFor: numbersLater ? snap.startedAt : null,
            ...(numbersLater ? { hydrated: false } : {}),
          });
        }
      } catch (e) {
        // corrupt draft — ignore, start clean
        console.warn('[ForgeErr] The saved workout could not be read back, so it was not reopened.', e);
      }
    }
    if (opened) {
      if (numbersLater) numbersLater();
      else set({ hydrated: true });
      return 'open';
    }
    draftUnread = false;
    set({ hydrated: true, savedWorkout: left() });
    return kept ? 'failed' : 'none';
  }

  /** R-1132 (D7b): one restore at a time; `restoring` is the promise every caller waits for. */
  function restoreOnce(busy: () => boolean): Promise<ReopenResult> {
    const run = restoreSaved(busy).finally(() => {
      restoring = null;
      hurryNow = null;
      if (get().openingDraft) set({ openingDraft: null });
    });
    restoring = run;
    return run;
  }

  return {
    hydrated: false,
    openingDraft: null,
    numbersFor: null,
    savedWorkout: 'none',
    active: false,
    committing: false,
    startedAt: null,
    dayType: 'full',
    planDayId: null,
    routineId: '',
    workoutName: null,
    previousFrom: null,
    easyWeek: false,
    exercises: [],
    lastDeleted: null,
    lastCopy: null,
    lastRest: null,
    editingSessionId: null,
    editDateISO: null,
    editNotes: null,
    editEndedAt: null,
    editOriginalDateISO: null,
    pastLog: false,
    pausedAt: null,
    pausedTotalMs: 0,
    pauses: [],
    pausedAuto: false,
    autoSpan: null,
    countedUntil: null,
    startedEmpty: false,
    emptyPrefill: null,
    lastSaveReconciled: true,

    hydrate: async () => {
      // A workout already begun in-memory: nothing to restore.
      if (get().active) {
        // R-1287: its numbers are still read: `finishNumbers` says when it is read back.
        if (!waitsForNumbers(get())) set({ hydrated: true });
        return;
      }
      // R-1132 (D7b): a restore runs: wait for that one. Before the `hydrated` check: `reopenSaved` runs after it is set.
      if (restoring) {
        await restoring;
        return;
      }
      if (get().hydrated) return;
      await restoreOnce(() => get().active || get().hydrated);
    },

    hurryRestore: () => {
      const go = hurryNow;
      hurryNow = null;
      go?.();
    },

    reopenSaved: async () => {
      if (get().active) return 'busy';
      return restoring ?? restoreOnce(() => get().active);
    },

    startEmpty: () => {
      set({
        active: true,
        hydrated: true,
        committing: false,
        startedAt: liveStart(),
        dayType: 'full',
        planDayId: null,
        routineId: '',
        workoutName: null,
        previousFrom: previousFromNow(),
        easyWeek: false,
        exercises: [],
        lastDeleted: null,
        lastCopy: null,
        lastRest: null,
        editingSessionId: null,
        editDateISO: null,
        editNotes: null,
        editEndedAt: null,
        editOriginalDateISO: null,
        pastLog: false,
        ...NO_PAUSE,
        ...NOT_EMPTY,
        startedEmpty: true,
      });
      persistNow();
    },

    startEmptyRemembered: () => {
      // R-444 (fresh-eyes review): NOT async. The blank workout starts here, synchronously, so the caller
      // opens the workout screen at once; the cards are filled after (the returned promise). Before, Start
      // waited for every card's last-time facts, which on a long history held the screen back.
      get().startEmpty();
      const started = get().startedAt;
      // Still the blank workout just started (nothing added, not replaced, not finished)?
      const untouched = (): boolean => {
        const s = get();
        return s.active && s.startedEmpty && s.startedAt === started && s.exercises.length === 0 && !isCorrecting(s) && !s.committing;
      };
      // The cards, after: every read checks first that the member has not acted (added, left, finished).
      const fill = async (): Promise<void> => {
        const saved = await readRemembered();
        if (!saved || !untouched()) return;
        const have = await getTrackerExercisesByIds(saved.items.map((i) => i.id));
        // An exercise deleted since is left out (cardsToRestore).
        const items = cardsToRestore(saved, have);
        if (items.length === 0 || !untouched()) return;
        const scope = await scopeOfWorkout(get());
        const numbered: Pick<DraftExercise, 'exerciseId' | 'card'>[] = [];
        const cards = items.map(({ exercise }) => {
          const card = nextCardNumber(numbered, exercise.id);
          numbered.push({ exerciseId: exercise.id, card });
          return card;
        });
        const facts = await prefetchCardFacts(items.map(({ exercise }, i) => ({ exerciseId: exercise.id, card: cards[i] })), null, scope);
        const built = await Promise.all(items.map(({ exercise, sets }, i) => buildDraftExercise(exercise, sets, { card: cards[i], facts, scope })));
        // The member added an exercise (or left) while these were read: theirs wins, nothing is added.
        if (!untouched()) return;
        set({ exercises: built, emptyPrefill: built.map((e) => e.key) });
        persistNow();
      };
      return fill().catch((e: unknown) => {
        // The workout stays blank; the member adds exercises as before.
        console.warn('[ForgeErr] The last empty workout could not be read, so this one starts blank.', e);
      });
    },

    clearEmptyPrefill: () => {
      const s = get();
      if (!s.emptyPrefill) return;
      const kept = withoutPrefill(s.exercises, s.emptyPrefill);
      const keptKeys = new Set(kept.map((e) => e.key));
      const gone = s.exercises.filter((e) => !keptKeys.has(e.key));
      // As removeExercise does for each card: its rest and its Undo bars go with it.
      for (const ex of gone) for (const st of ex.sets) useRestTimer.getState().cancelIfStartedBy(ex.key, st.key);
      const goneKeys = new Set(gone.map((e) => e.key));
      if (s.lastDeleted && goneKeys.has(s.lastDeleted.exKey)) set({ lastDeleted: null });
      if (s.lastCopy && goneKeys.has(s.lastCopy.exKey)) set({ lastCopy: null });
      if (s.lastRest && goneKeys.has(s.lastRest.undo.exKey)) set({ lastRest: null });
      set({ emptyPrefill: null });
      mutate(() => tidySupersets(kept), true);
    },

    startFromPlan: async () => {
      // Audit Phase 3: the one "Today" answer (its `planDayId` is the routine Start starts —
      // the next one once today's is done). Screens that SHOW a routine start that routine by
      // id instead (`startFromPlanDay`, RP-03); this is for a Start with no routine on screen.
      const [tw, plan] = await Promise.all([getTodaysWorkout(undefined, { targets: false }), getPlanNow().catch(() => null)]);
      let dayType: DayType = 'full';
      let planDayId: string | null = null;
      let exercises: DraftExercise[] = [];
      // Phase 4: today's routine always comes from the followed plan — in its easy week,
      // half the sets.
      const easy = plan?.easy === true;
      if (tw.planDayId) {
        // RP-19: read with everything the routine keeps (set types, rest, supersets, notes).
        const day = await getRoutine(tw.planDayId);
        if (day) {
          dayType = day.dayType;
          planDayId = day.id;
          exercises = await cardsWithTargets(day.id, day.exercises, easy);
        }
      }
      set({
        active: true,
        hydrated: true,
        committing: false,
        startedAt: liveStart(),
        dayType,
        planDayId,
        routineId: '',
        workoutName: null,
        previousFrom: previousFromNow(),
        easyWeek: easy && planDayId != null,
        exercises,
        lastDeleted: null,
        lastCopy: null,
        lastRest: null,
        editingSessionId: null,
        editDateISO: null,
        editNotes: null,
        editEndedAt: null,
        editOriginalDateISO: null,
        pastLog: false,
        ...NO_PAUSE,
        ...NOT_EMPTY,
      });
      persistNow();
    },

    startFromPlanDay: async (dayId, wanted) => {
      const [day, easy] = await Promise.all([getRoutine(dayId), isEasyForRoutine(dayId).catch(() => false)]);
      let dayType: DayType = 'full';
      let planDayId: string | null = null;
      let exercises: DraftExercise[] = [];
      if (day) {
        dayType = day.dayType;
        planDayId = day.id;
        exercises = await cardsWithTargets(day.id, day.exercises, easy);
      }
      if (wanted && !wanted()) return false;
      set({
        active: true,
        hydrated: true,
        committing: false,
        startedAt: liveStart(),
        dayType,
        planDayId,
        routineId: '',
        workoutName: null,
        previousFrom: previousFromNow(),
        easyWeek: easy && planDayId != null,
        exercises,
        lastDeleted: null,
        lastCopy: null,
        lastRest: null,
        editingSessionId: null,
        editDateISO: null,
        editNotes: null,
        editEndedAt: null,
        editOriginalDateISO: null,
        pastLog: false,
        ...NO_PAUSE,
        ...NOT_EMPTY,
      });
      persistNow();
      return true;
    },

    startFromSession: async (session) => {
      const cards = cardOccurrences(session.exercises.map((g) => g.exercise.id));
      // "Previous values": a Repeat counts as its source's routine, so it reads that scope. An
      // imported source (no routine id) counts as the routine of its name (13 Oct 2026 audit, A2).
      const ownRoutine = session.routineId ?? (await routineIdByName(session.title, session.notes).catch(() => null));
      const scope = await scopeOfWorkout({ planDayId: null, routineId: ownRoutine });
      const facts = await prefetchCardFacts(session.exercises.map((g, i) => ({ exerciseId: g.exercise.id, card: cards[i] })), null, scope);
      // 16 Oct 2026 audit (C4-4): each card repeats the source's rows exactly (W W n n n,
      // W n n n n D F). Counting drops as working sets and leaving warm-ups out lost every warm-up,
      // turned a failure set into a normal one and added a phantom set after the drop. A failed
      // read of the set types: warm-ups and plain sets, as the saved rows say.
      const meta = await getSessionSetMeta(session.id).catch((e: unknown) => {
        console.warn('[ForgeErr] repeat: the source workout\'s set types could not be read', e);
        return {} as Record<string, { setType?: string | null }>;
      });
      const exercises = await Promise.all(
        session.exercises.map((g, i) => {
          const types: PlanSetType[] = g.sets.map((x) => {
            if (x.isWarmup) return 'warmup';
            const t = meta[x.id]?.setType;
            return t === 'drop' || t === 'failure' ? t : 'normal';
          });
          const working = types.filter((t) => t === 'normal' || t === 'failure').length;
          return buildDraftExercise(g.exercise, working > 0 ? working : 1, { card: cards[i], facts, scope, types });
        }),
      );
      set({
        active: true,
        hydrated: true,
        committing: false,
        startedAt: liveStart(),
        dayType: session.dayType,
        planDayId: null,
        routineId: ownRoutine,
        workoutName: session.title?.trim() ? session.title.trim() : null,
        previousFrom: previousFromNow(),
        easyWeek: false,
        exercises,
        lastDeleted: null,
        lastCopy: null,
        lastRest: null,
        editingSessionId: null,
        editDateISO: null,
        editNotes: null,
        editEndedAt: null,
        editOriginalDateISO: null,
        pastLog: false,
        ...NO_PAUSE,
        ...NOT_EMPTY,
      });
      persistNow();
    },

    startQuick: async (name, items) => {
      const previousFrom = previousFromNow();
      const scope = await scopeOfWorkout({ planDayId: null, routineId: '', previousFrom });
      const numbered: Pick<DraftExercise, 'exerciseId' | 'card'>[] = [];
      const cards = items.map(({ exercise }) => {
        const card = nextCardNumber(numbered, exercise.id);
        numbered.push({ exerciseId: exercise.id, card });
        return card;
      });
      const facts = await prefetchCardFacts(items.map(({ exercise }, i) => ({ exerciseId: exercise.id, card: cards[i] })), null, scope);
      const exercises = await Promise.all(
        items.map(({ exercise, sets }, i) => buildDraftExercise(exercise, Math.max(1, sets), { card: cards[i], facts, scope })),
      );
      set({
        active: true,
        hydrated: true,
        committing: false,
        startedAt: liveStart(),
        dayType: 'full',
        planDayId: null,
        routineId: '',
        workoutName: name,
        previousFrom,
        easyWeek: false,
        exercises,
        lastDeleted: null,
        lastCopy: null,
        lastRest: null,
        editingSessionId: null,
        editDateISO: null,
        editNotes: null,
        editEndedAt: null,
        editOriginalDateISO: null,
        pastLog: false,
        ...NO_PAUSE,
        ...NOT_EMPTY,
      });
      persistNow();
    },

    startPicked: async (list) => {
      // F438 (D7): build every card first (as startQuick), then open the workout in ONE set(): nothing
      // opens if a read throws, and the screen never shows a half-filled workout.
      const previousFrom = previousFromNow();
      const scope = await scopeOfWorkout({ planDayId: null, routineId: '', previousFrom });
      const numbered: Pick<DraftExercise, 'exerciseId' | 'card'>[] = [];
      const cards = list.map((ex) => {
        const card = nextCardNumber(numbered, ex.id);
        numbered.push({ exerciseId: ex.id, card });
        return card;
      });
      const facts = await prefetchCardFacts(list.map((ex, i) => ({ exerciseId: ex.id, card: cards[i] })), null, scope);
      const built = await Promise.all(list.map((ex, i) => buildDraftExercise(ex, 3, { card: cards[i], facts, scope })));
      // The same fields startEmpty sets, with the built cards; startedEmpty so R-436 remembers it at Finish.
      set({
        active: true,
        hydrated: true,
        committing: false,
        startedAt: liveStart(),
        dayType: 'full',
        planDayId: null,
        routineId: '',
        workoutName: null,
        previousFrom,
        easyWeek: false,
        exercises: built,
        lastDeleted: null,
        lastCopy: null,
        lastRest: null,
        editingSessionId: null,
        editDateISO: null,
        editNotes: null,
        editEndedAt: null,
        editOriginalDateISO: null,
        pastLog: false,
        ...NO_PAUSE,
        ...NOT_EMPTY,
        startedEmpty: true,
      });
      persistNow();
    },

    addExercise: async (ex) => {
      // #10: a second Bench added mid-workout is card 1, given now (not from screen order).
      const draftEx = await buildDraftExercise(ex, 1, {
        card: nextCardNumber(get().exercises, ex.id),
        before: correctingBefore(get()),
        scope: await scopeOfWorkout(get()),
      });
      // Correcting a past workout: a note carried from a LATER session would be wrong.
      if (isCorrecting(get())) delete draftEx.note;
      mutate((list) => [...list, draftEx]);
    },

    addExercises: async (picked) => {
      if (picked.length === 0) return;
      // #10: each new card's number among the cards of its exercise, the picked ones included.
      const numbered: Pick<DraftExercise, 'exerciseId' | 'card'>[] = [...get().exercises];
      const cards = picked.map((ex) => {
        const card = nextCardNumber(numbered, ex.id);
        numbered.push({ exerciseId: ex.id, card });
        return card;
      });
      const before = correctingBefore(get());
      const scope = await scopeOfWorkout(get());
      const facts = picked.length > 1 ? await prefetchCardFacts(picked.map((ex, i) => ({ exerciseId: ex.id, card: cards[i] })), before, scope) : null;
      const built = await Promise.all(picked.map((ex, i) => buildDraftExercise(ex, 1, { card: cards[i], before, facts, scope })));
      if (isCorrecting(get())) for (const d of built) delete d.note;
      mutate((list) => [...list, ...built], true);
    },

    removeExercise: (exKey) => {
      // C1-13 (16 Oct 2026 audit): a rest started by a set of this exercise ends with it.
      const gone = get().exercises.find((e) => e.key === exKey);
      for (const st of gone?.sets ?? []) useRestTimer.getState().cancelIfStartedBy(exKey, st.key);
      // Kill a pending undo for this exercise (its set list is going away).
      if (get().lastDeleted?.exKey === exKey) set({ lastDeleted: null });
      if (get().lastCopy?.exKey === exKey) set({ lastCopy: null });
      if (get().lastRest?.undo.exKey === exKey) set({ lastRest: null });
      // Round 3 (C4): a removed superset card changes (or ends) that superset.
      if (gone?.supersetGroup != null) dropRoundUndo();
      // LW-26: a partner left alone is no longer a superset.
      mutate((list) => tidySupersets(list.filter((e) => e.key !== exKey)));
    },

    moveExercise: (exKey, dir) => {
      mutate((list) => tidySupersets(moveCard(list, exKey, dir)), true);
    },

    reorderExercises: (keys, dragged) => {
      mutate((list) => dropCard(list, keys, dragged), true);
    },

    pairSuperset: (exKey, otherKey) => {
      if (exKey === otherKey) return;
      // Round 3 (C4): a card already in a superset leaves it.
      if (get().exercises.some((e) => (e.key === exKey || e.key === otherKey) && e.supersetGroup != null)) dropRoundUndo();
      mutate((list) => {
        const g = nextSupersetGroup(list);
        // R-637 review 2: a new superset starts with no round rest picked.
        return tidySupersets(list.map((e) => (e.key === exKey || e.key === otherKey ? { ...e, supersetGroup: g, roundRestSec: undefined } : e)));
      });
    },

    addSet: (exKey) => {
      mutate((list) =>
        list.map((e) =>
          e.key === exKey
            ? { ...e, sets: [...e.sets, { key: uuid(), weightKg: null, reps: null, isWarmup: false, done: false }] }
            : e,
        ),
      );
    },

    removeSet: (exKey, setKey) => {
      useRestTimer.getState().cancelIfStartedBy(exKey, setKey); // C1-13: its rest ends with it
      mutate((list) =>
        list.map((e) => (e.key === exKey ? { ...e, sets: e.sets.filter((s) => s.key !== setKey) } : e)),
      );
    },

    insertWarmupSets: (exKey, rows) => {
      if (rows.length === 0) return;
      // Prepending shifts array indices — invalidate any pending undo for this exercise.
      if (get().lastDeleted?.exKey === exKey) set({ lastDeleted: null });
      mutate((list) => list.map((e) => (e.key === exKey ? { ...e, sets: withWarmups(e.sets, rows, uuid) } : e)));
    },

    addDropSet: (exKey) => {
      const ex = get().exercises.find((e) => e.key === exKey);
      if (!ex || !canAddDropSet(ex)) return;
      // A new row shifts the positions an undo would restore to (as with warm-ups): drop that undo.
      if (get().lastDeleted?.exKey === exKey) set({ lastDeleted: null });
      mutate((list) => list.map((e) => (e.key === exKey ? { ...e, sets: withDropSet(e.sets, uuid) } : e)));
    },

    deleteSetWithUndo: (exKey, setKey) => {
      const ex = get().exercises.find((e) => e.key === exKey);
      if (!ex) return;
      const index = ex.sets.findIndex((s) => s.key === setKey);
      if (index < 0) return;
      // C1-13 (16 Oct 2026 audit): the rest this set's tick started ends with it, as on untick
      // (Undo brings the set back, not the rest).
      useRestTimer.getState().cancelIfStartedBy(exKey, setKey);
      set({ lastDeleted: { exKey, index, set: ex.sets[index] } });
      mutate((list) =>
        list.map((e) => (e.key === exKey ? { ...e, sets: e.sets.filter((s) => s.key !== setKey) } : e)),
      );
    },

    undoDelete: () => {
      const ld = get().lastDeleted;
      if (!ld) return;
      mutate((list) =>
        list.map((e) => {
          if (e.key !== ld.exKey) return e;
          const sets = [...e.sets];
          sets.splice(Math.min(ld.index, sets.length), 0, ld.set);
          return { ...e, sets };
        }),
      );
      set({ lastDeleted: null });
    },

    dismissUndo: () => set({ lastDeleted: null }),

    updateSet: (exKey, setKey, patch, at) => {
      // R-731: a watch set saved later keeps its own moment (check, resume and editedAt), never "now".
      const when = at != null && Number.isFinite(at) && at > 0 && at <= Date.now() ? at : Date.now();
      beforeActivity?.(when);
      // Review: typing a number is training again, like a tick (only the member's typing calls this).
      // R-919 (B4): a number kept for a moment BEFORE the app's pause began (a watch set saved later)
      // leaves that pause alone: the idle hour stays out, with "Count it".
      if (get().pausedAuto && !beforePause(get(), when)) get().resumeWorkout(when);
      mutate((list) =>
        list.map((e) =>
          e.key === exKey
            ? {
                ...e,
                sets: e.sets.map((s) =>
                  s.key === setKey
                    ? {
                        ...s,
                        ...patch,
                        editedAt: when,
                        autoFilled: s.autoFilled
                          ? {
                              weight: 'weightKg' in patch ? false : s.autoFilled.weight,
                              reps: 'reps' in patch ? false : s.autoFilled.reps,
                              duration: 'durationSec' in patch ? false : s.autoFilled.duration,
                              distance: 'distanceM' in patch ? false : s.autoFilled.distance,
                            }
                          : undefined,
                      }
                    : s,
                ),
              }
            : e,
        ),
      );
    },

    stepSetValue: (exKey, setKey, field, dir, fill) => {
      const ex = get().exercises.find((e) => e.key === exKey);
      const row = ex?.sets.find((s) => s.key === setKey);
      if (!ex || !row) return false;
      const patch = stepPatch(row, fill, field, dir, {
        logType: ex.logType ?? 'weight_reps',
        incrementKg: memberStepKg(ex, useTrackerPrefs.getState().machineStep),
        units: displayUnits(),
      });
      if (!patch) return false;
      // The same path as typing: the draft saves after the short typing pause.
      get().updateSet(exKey, setKey, patch);
      return true;
    },

    copySetDown: (exKey, setKey, fill) => {
      const ex = get().exercises.find((e) => e.key === exKey);
      const row = ex?.sets.find((s) => s.key === setKey);
      if (!ex || !row) return 0;
      const targets = copyTargets(ex.sets, setKey);
      const values = copyValues(row, fill, ex.logType ?? 'weight_reps');
      if (targets.length === 0 || !values) return 0;
      // R-731: a copy is the member typing those rows: the same door and resume as updateSet.
      const now = Date.now();
      beforeActivity?.(now);
      if (get().pausedAuto) get().resumeWorkout(now);
      const done = applyCopy(ex.sets, targets, values, now);
      if (done.before.length === 0) return 0;
      copySeq += 1;
      set({ lastCopy: { id: copySeq, exKey, count: done.before.length, before: done.before, values } });
      mutate((list) => list.map((e) => (e.key === exKey ? { ...e, sets: done.sets } : e)), true);
      return done.before.length;
    },

    refreshBests: async (exerciseId) => {
      const s = get();
      if (!s.active || isCorrecting(s) || !s.exercises.some((e) => e.exerciseId === exerciseId)) return;
      const bests = await getPriorBests(exerciseId).catch(() => undefined);
      if (bests === undefined) return;
      const now = get();
      if (!now.active || isCorrecting(now)) return;
      set({ exercises: now.exercises.map((e) => (e.exerciseId === exerciseId ? { ...e, bests } : e)) });
      persistSoon();
    },

    markRecordToasted: (exerciseId) => {
      if (!get().exercises.some((e) => e.exerciseId === exerciseId && !e.recordToasted)) return;
      mutate((list) => list.map((e) => (e.exerciseId === exerciseId ? { ...e, recordToasted: true } : e)), true);
    },

    undoCopy: () => {
      const lc = get().lastCopy;
      if (!lc) return;
      set({ lastCopy: null });
      mutate(
        (list) => list.map((e) => (e.key === lc.exKey ? { ...e, sets: undoCopyRows(e.sets, lc.before, lc.values) } : e)),
        true,
      );
    },

    dismissCopy: (id) => {
      if (get().lastCopy?.id === id) set({ lastCopy: null });
    },

    pickRestSec: async (exKey, restSec, line) => {
      const ex = get().exercises.find((e) => e.key === exKey);
      if (!ex) return false;
      // C2: a past workout saves nothing, so there is nothing to say "saved" about.
      if (isCorrecting(get())) return get().setRestSec(exKey, restSec);
      const shown = ex.restSec ?? null;
      // C1: what the exercise had SAVED (the card may show a routine's rest instead). Unreadable: undefined.
      let savedSec: number | null | undefined;
      try {
        savedSec = await getExerciseRestSec(ex.exerciseId);
      } catch {
        savedSec = undefined;
      }
      const kept = await get().setRestSec(exKey, restSec);
      if (kept && (shown !== restSec || (savedSec !== undefined && savedSec !== restSec))) {
        get().noteRest(line, { kind: 'own', exKey, restSec: shown, savedSec });
      }
      return kept;
    },

    noteRest: (text, undo) => {
      restSeq += 1;
      set({ lastRest: { id: restSeq, text, undo } });
    },

    undoRest: () => {
      const lr = get().lastRest;
      if (!lr) return;
      set({ lastRest: null });
      if (lr.undo.kind === 'round') {
        applyRoundRest(lr.undo.exKey, lr.undo.roundRestSec);
        return;
      }
      // C1: the card gets back what it showed; the exercise gets back its own saved rest (or none), never the
      // routine's rest the card was showing.
      const ex = applyDraftRest(lr.undo.exKey, lr.undo.restSec);
      if (!ex || lr.undo.savedSec === undefined || isCorrecting(get())) return;
      void setExerciseRestSec(ex.exerciseId, lr.undo.savedSec).catch(() => undefined);
    },

    dismissRest: (id) => {
      if (get().lastRest?.id === id) set({ lastRest: null });
    },

    toggleWarmup: (exKey, setKey) => {
      mutate((list) =>
        list.map((e) =>
          e.key === exKey
            ? { ...e, sets: e.sets.map((s) => (s.key === setKey ? { ...s, isWarmup: !s.isWarmup } : s)) }
            : e,
        ),
      );
    },

    setSetType: (exKey, setKey, t) => {
      mutate((list) =>
        list.map((e) =>
          e.key === exKey
            ? {
                ...e,
                sets: e.sets.map((s) =>
                  s.key === setKey
                    ? { ...s, isWarmup: t === 'warmup', setType: t === 'warmup' ? undefined : t }
                    : s,
                ),
              }
            : e,
        ),
      );
    },

    setRpe: (exKey, setKey, rpe) => {
      mutate((list) =>
        list.map((e) =>
          e.key === exKey
            ? { ...e, sets: e.sets.map((s) => (s.key === setKey ? { ...s, rpe } : s)) }
            : e,
        ),
      );
    },

    setSupersetGroup: (exKey, group) => {
      // LW-26: leaving a pair dissolves it; letters follow the screen. #13: joining a superset
      // moves the card next to its group.
      // Round 3 (C4): the card's superset changes, so a round-rest Undo would undo the wrong superset.
      if ((get().exercises.find((e) => e.key === exKey)?.supersetGroup ?? null) !== group) dropRoundUndo();
      mutate((list) => tidySupersets(joinSuperset(list, exKey, group)));
    },

    setExerciseNote: (exKey, note) => {
      mutate((list) => list.map((e) => (e.key === exKey ? { ...e, note } : e)));
    },

    setRoundRest: (exKey, restSec) => applyRoundRest(exKey, restSec),

    setRestSec: async (exKey, restSec) => {
      const ex = applyDraftRest(exKey, restSec);
      if (!ex) return false;
      // HI-08: while correcting a past workout, nothing is "remembered for next time" - the
      // change lives in this draft only and goes with Discard.
      if (isCorrecting(get())) return true;
      // Phase 2 (RT-11): report whether it was kept for next time (it applies to this workout
      // either way), so the picker never claims "Remembered" for a write that failed.
      try {
        await setExerciseRestSec(ex.exerciseId, restSec);
        return true;
      } catch {
        return false;
      }
    },

    toggleDone: (exKey, setKey, fill, at) => {
      // Phase 2 (RT-03 / LW-29): the STORED state, as the toggle itself reads it — so the second
      // tap of a quick double tap (an untick) cancels the rest the first tap started.
      const doneNow = (): boolean =>
        get().exercises.find((e) => e.key === exKey)?.sets.find((s) => s.key === setKey)?.done === true;
      const wasDone = doneNow();
      // R-731 (C-64): a new tick first runs the forgotten-workout check at its own moment (a tap kept
      // by the phone with the app closed keeps its time), so an idle hour before it is left out.
      if (!wasDone) beforeActivity?.(at != null && Number.isFinite(at) && at > 0 && at <= Date.now() ? at : Date.now());
      // Packet B: a row with nothing to save stays unticked and says what is missing (LW-13).
      let missing: TickMissing | null = null;
      // A tick saves at once (not after the typing pause).
      mutate((list) =>
        list.map((e) => {
          if (e.key !== exKey) return e;
          // The row passes the exact fill it is hinting, so the hint and the tick never disagree.
          const hint = fill !== undefined ? fill : fillForSet(e, setKey);
          const lt: LogType = e.logType ?? 'weight_reps';
          const next: DraftExercise = {
            ...e,
            sets: e.sets.map((s) => {
              if (s.key !== setKey) return s;
              if (s.done) {
                const af = s.autoFilled;
                return {
                  ...s,
                  done: false,
                  doneAt: undefined,
                  weightKg: af?.weight ? null : s.weightKg,
                  reps: af?.reps ? null : s.reps,
                  durationSec: af?.duration ? null : s.durationSec,
                  distanceM: af?.distance ? null : s.distanceM,
                  autoFilled: undefined,
                };
              }
              // R-1287: its numbers are still read: only what she typed can be saved.
              const box = waitsForNumbers(get()) ? untypedBox(lt, s) : null;
              if (box) {
                missing = box;
                return s;
              }
              // Exactly what the row shows: typed boxes, else the grey hint (setTick).
              const out = tickValues(lt, s, hint);
              if (!out.ok) {
                missing = out.missing;
                return s;
              }
              const next: DraftSet = {
                ...s,
                done: true,
                // A tick the phone kept with the app closed keeps its own moment (review fix): a
                // workout logged from the shade or a watch keeps its real length and end time.
                doneAt: at != null && Number.isFinite(at) && at > 0 && at <= Date.now() ? at : Date.now(),
                weightKg: out.weightKg,
                reps: out.reps,
                autoFilled: out.autoFilled,
              };
              if (out.durationSec != null || s.durationSec !== undefined) next.durationSec = out.durationSec;
              if (out.distanceM != null || s.distanceM !== undefined) next.distanceM = out.distanceM;
              return next;
            }),
          };
          // F350 (C2): a "Done" from before the workout was opened again: the card keeps the numbers it was saved with.
          return wasDone || missing ? next : withSavedLastTime(next, at);
        }),
        true,
      );
      // The rest belongs to the set whose tick started it; unticking that set cancels it.
      const isDone = doneNow();
      // No rest timer while correcting the past (nothing is being trained).
      if (isCorrecting(get())) return missing;
      if (wasDone && !isDone) useRestTimer.getState().cancelIfStartedBy(exKey, setKey);
      else if (!wasDone && isDone) {
        useRestTimer.getState().noteTick(exKey, setKey);
        // 15 Oct 2026: a tick while paused means training again — the workout resumes at the
        // tick's own moment (a tap kept by the phone with the app closed keeps its time).
        if (get().pausedAt != null) {
          const doneAt = get().exercises.find((e) => e.key === exKey)?.sets.find((x) => x.key === setKey)?.doneAt;
          // R-919 (B4): a set done before the pause began (received later) leaves it alone.
          if (!beforePause(get(), doneAt ?? Date.now())) get().resumeWorkout(doneAt ?? Date.now());
        }
      }
      return missing;
    },

    completeTimedSet: (exKey, setKey, durationSec, endedAt) => {
      const sec = Math.round(durationSec);
      if (!Number.isFinite(sec) || sec <= 0) return;
      // R-775: a countdown that ended while the phone was locked is dated from its real end. A time
      // in the future (a wrong clock) or none at all means now, as before.
      const now = Date.now();
      const end = endedAt != null && Number.isFinite(endedAt) && endedAt > 0 && endedAt <= now ? endedAt : now;
      // R-731: the timed set began `sec` before its end: the check runs at its start, and a pause it
      // finds ends there, so the set's own seconds are counted.
      const began = end - sec * 1000;
      beforeActivity?.(began);
      mutate((list) =>
        list.map((e) =>
          e.key === exKey
            ? {
                ...e,
                sets: e.sets.map((s) =>
                  s.key === setKey ? { ...s, durationSec: sec, done: true, doneAt: end, autoFilled: undefined } : s,
                ),
              }
            : e,
        ),
        true,
      );
      if (!isCorrecting(get())) {
        useRestTimer.getState().noteTick(exKey, setKey); // RT-03: a rest started now belongs to this set
        // A timed set done while paused: training again (from its start after an idle-hour pause).
        if (get().pausedAt != null) get().resumeWorkout(get().pausedAuto ? began : undefined);
      }
    },

    setLoadMode: (exKey, mode) => {
      const ex = get().exercises.find((e) => e.key === exKey);
      if (!ex) return;
      // Same lift twice in one workout shares the setting, as it will next time. TG-03: PREVIOUS
      // is re-read in the new counting (50 as typed → 25 each), the same physical load; the
      // Target follows through the card's counting (targetStore).
      // HI-08: correcting a past workout, the counting is THIS workout's - each of its sets is
      // saved with it, and the exercise's own counting (every future workout) stays. Discard
      // throws it away with the rest of the edit.
      const correcting = isCorrecting(get());
      mutate((list) =>
        list.map((e) =>
          e.exerciseId === ex.exerciseId
            ? {
                ...e,
                loadMode: mode,
                previousSets: e.previousSets.map((p) => recount(p, e.loadMode ?? 'one', mode)),
                ...(e.previousWarmups
                  ? { previousWarmups: e.previousWarmups.map((p) => recount(p, e.loadMode ?? 'one', mode)) }
                  : {}),
                // Idea 2's set reads in the card's counting too.
                ...(e.elsewhere
                  ? {
                      elsewhere: {
                        ...e.elsewhere,
                        set: { ...e.elsewhere.set, weightKg: convertCounting(e.elsewhere.set.weightKg, e.loadMode ?? 'one', mode) },
                      },
                    }
                  : {}),
                ...(correcting ? { sets: e.sets.map((st) => ({ ...st, loadMode: mode })) } : {}),
              }
            : e,
        ),
      );
      // R-358: records compare only sets of one counting, so the card's bests are re-read in the
      // new counting once it is saved (none yet = nothing announced; the old bests' `mode` keeps
      // them from judging the new sets meanwhile).
      if (!correcting) {
        void setExerciseLoadMode(ex.exerciseId, mode)
          .then(() => get().refreshBests(ex.exerciseId))
          .catch(() => undefined);
      }
    },

    swapExercise: async (exKey, next, opts = {}) => {
      const cur = get().exercises.find((e) => e.key === exKey);
      if (!cur) return false;
      // LW-31: after a tick, the new exercise gets exactly the open rows (the ticked ones stay).
      const openRows = (e: DraftExercise): number => e.sets.filter((s) => !s.done && !s.isWarmup).length || 1;
      const split = cur.sets.some((s) => s.done);
      // #10: the new exercise's card number — beside the old card after a split, in its place
      // otherwise (the old card is gone then, so its number is free).
      const others = split ? get().exercises : get().exercises.filter((e) => e.key !== exKey);
      // Phase 4: in an easy week the halved set count stays (not last time's full count).
      const draftEx = await buildDraftExercise(
        next,
        split ? openRows(cur) : cur.sets.filter((s) => !s.isWarmup).length || 1,
        {
          exactSets: split || get().easyWeek,
          card: nextCardNumber(others, next.id),
          before: correctingBefore(get()),
          scope: await scopeOfWorkout(get()),
        },
      );
      if (isCorrecting(get())) delete draftEx.note;
      // Re-check after the await: the card may be gone, or a tick may have landed meanwhile.
      const still = get().exercises.find((e) => e.key === exKey);
      if (!still) return false;
      if (still.sets.some((s) => s.done) && draftEx.sets.length > openRows(still)) {
        draftEx.sets = draftEx.sets.slice(0, openRows(still));
      }
      // R-750 (F249): "Use my <old move> numbers" — only for a move with no numbers of its own, never while
      // correcting a past workout. Read from the card as it is now (a tick may have landed during the await).
      const now = get();
      if (opts.startFrom === true && !isCorrecting(now) && draftEx.previousSets.length === 0 && !draftEx.elsewhere) {
        const day = now.startedAt != null ? toISO(new Date(now.startedAt)) : todayISO();
        const src = startFromSourceOf(still, day);
        const carried = src
          ? buildStartFrom(
              src,
              { group: closeGroupOf(draftEx.catalogKey), equipment: draftEx.equipment, logType: draftEx.logType, loadMode: draftEx.loadMode },
              { units: displayUnits(), todayISO: day, easyWeek: now.easyWeek },
            )
          : null;
        if (carried) draftEx.startFrom = carried;
      }
      if (get().lastDeleted?.exKey === exKey) set({ lastDeleted: null });
      // LW-09: the new card remembers the routine's own exercise (the first one, across repeat
      // swaps); swapping back to it is no swap at all. LW-31: ticked sets keep their card.
      mutate((list) => list.flatMap((e) => (e.key === exKey ? swapSplit(e, draftEx) : [e])), true);
      return true;
    },

    finish: async (note, opts = {}) => {
      if (waitsForNumbers(get())) await numbersIn(); // R-1287: the sets of the closed app first
      const s = get();
      // Guard re-entry (double-tap): committing is set synchronously below, before
      // the first await, so a second concurrent call bails here.
      if (!s.active || s.startedAt == null || s.committing) return null;
      // An edit must go through saveEdits — finishing would create a SECOND session
      // and leave the original untouched.
      if (s.editingSessionId || s.pastLog) return null;
      // LW-03: a row that was never ticked is saved only when the member chose "Save them".
      // F73: the rest before each set is measured from the ticks against each card's rest.
      const flat = draftToRichSets(s.exercises, { tickedOnly: opts.keepUnticked !== true, restDefaultSec: useRestTimer.getState().defaultSec });
      // Need at least one working set — a warm-up-only session would be invisible
      // to history/PREVIOUS (the history read excludes warm-ups).
      if (!hasWorkingSet(flat)) return null;
      // A Repeat keeps its source's name when the sheet gives none.
      const title = (opts.name ?? s.workoutName)?.replace(/\s+/g, ' ').trim().slice(0, 60) || null;
      set({ committing: true });
      // Finish writes the whole workout itself; a pending typing-pause save is not needed.
      if (draftTimer) clearTimeout(draftTimer);
      draftTimer = null;
      try {
        // The session belongs to the day it STARTED, not the commit instant — a
        // workout crossing midnight must not split from its own started_at.
        const startedAt = s.startedAt; // narrowed to number by the guard above
        const dateISO = toISO(new Date(startedAt));
        // LW-07: the end the member picked for a workout left open (never before the start).
        const now = Date.now();
        const endedAt = opts.endedAt != null ? Math.min(now, Math.max(startedAt, opts.endedAt)) : now;
        // 15 Oct 2026: paused time never counts. The start stays the real moment; the end saved is
        // start + the time trained, so every reader's `ended_at − started_at` is the real
        // duration (history, summary, stats, share picture, Health Connect). workoutPause.ts.
        const savedEndedAt = savedEnd(startedAt, s, endedAt);
        // Commit the whole workout atomically: createSession + addSetsWithMeta +
        // the draft-clear all run inside ONE transaction on the shared getDb()
        // connection (non-exclusive, like hevyImport — the frozen repos join it).
        // A kill/error mid-commit now rolls back cleanly instead of leaving an
        // orphan session + a surviving draft that would duplicate it on retry.
        //
        // DS-04 / LW-08: the transaction AND the store reset run as ONE job in the app-wide
        // write queue. No other transaction can interleave, and a draft write asked for
        // during the save (a tick while it spins) runs after it and finds the workout ended.
        const { sessionId, recordsDone } = await enqueueWrite(async () => {
        await keepUnreadDraft();
        let id = '';
        // R-1132: with an exercise whose records count from a day, a note to work its records out stands before the save.
        const done = await withRecordsNote(() => getDb().withTransactionAsync(async () => {
          const session = await createSession({
            dateISO,
            dayType: s.dayType,
            notes: note ?? null,
            source: 'manual',
            startedAt,
            endedAt: savedEndedAt,
          });
          id = session.id;
          // LW-10: the workout's own name (additive column, tracker schema v9).
          if (title) await getDb().runAsync('UPDATE workout_sessions SET title = ? WHERE id = ?', [title, session.id]);
          // Audit Phase 3 (RP-01 / RP-02, tracker schema v11): the routine it was started from,
          // so "Today" tells Push 1 from Push 2; '' = none (an empty workout never moves Today).
          // A Repeat counts as its source's routine (null = not known: placed by name).
          await getDb().runAsync('UPDATE workout_sessions SET routine_id = ? WHERE id = ?', [s.planDayId ?? s.routineId, session.id]);
          await addSetsWithMeta(session.id, flat); // auto set_number + PR detection + rpe/type
          // Phase 4: an easy-week workout is marked, so records and the Target leave it out —
          // also the frozen PR log that Home's PR count, the strength score and the coach read.
          if (s.easyWeek) {
            await getDb().runAsync('UPDATE workout_sessions SET easy_week = 1 WHERE id = ?', [session.id]);
            await getDb().runAsync('DELETE FROM personal_records WHERE session_id = ?', [session.id]);
          }
          await setMeta(DRAFT_KEY, '');
        }), flat.filter((f) => !f.isWarmup).map((f) => f.exerciseId));
        endDraftInJob();
        // R-436: a finished empty workout is remembered for the next one (never a discarded one,
        // never a routine's). A failed write never fails the saved workout.
        if (s.startedEmpty) {
          try {
            await writeRemembered(rememberFromCards(s.exercises, opts.keepUnticked !== true), Date.now());
          } catch (e) {
            console.warn('[ForgeErr] The empty workout was saved, but its exercises were not remembered for next time.', e);
          }
        }
        set({
          active: false,
          committing: false,
          hydrated: true,
          startedAt: null,
          dayType: 'full',
          planDayId: null,
          routineId: '',
          workoutName: null,
          previousFrom: null,
          easyWeek: false,
          exercises: [],
          lastDeleted: null,
          lastCopy: null,
          lastRest: null,
          ...NO_PAUSE,
          ...NOT_EMPTY,
        });
        return { sessionId: id, recordsDone: done };
        });
        clearAllSaveProblems();
        // v0.27.0: Health Connect, widgets and reminders follow (quiet, never in the way). It ends the records note too.
        void phoneAfterWorkout(sessionId, recordsDone);
        return sessionId;
      } catch (e) {
        set({ committing: false }); // let the user retry; the workout stays open
        // LW-01: say why on the app-wide banner. Finish is NOT retried by itself, so the line asks
        // for another tap (not "we'll keep trying"); it stays up until Finish works or the workout
        // is discarded — an autosave that works meanwhile neither clears it nor adds to the
        // autosave's back-off.
        reportActionProblem('finish', e);
        // Make sure the draft (with anything typed during the attempt) is on disk; the autosave
        // retries by itself until it is.
        draftDirty = true;
        void flushDraft();
        throw e;
      }
    },

    startEditingSession: async (session) => {
      // PREVIOUS must show the session BEFORE this one, not the workout its own
      // numbers — nor a NEWER one, which ticking a blank set would then auto-fill
      // into the past. Pull a few and take the newest that predates this session.
      // HI-16: read straight "the newest workout with this exercise BEFORE this one" (one per
      // exercise) - not the 4 newest, which a workout from 6 weeks ago never reaches.
      const before: HistoryBefore = { dateISO: session.dateISO, startedAt: session.startedAt, excludeSessionId: session.id };
      // "Previous values": the edited workout's own routine decides the scope (an import: the
      // routine of its name, A2).
      const scope = await scopeOfWorkout({
        planDayId: null,
        routineId: session.routineId ?? (await routineIdByName(session.title, session.notes).catch(() => null)),
      });
      // No fallback: without each exercise's type, Save would drop timed and assisted sets.
      // A failed read refuses the edit (the screen says "Could not open the editor").
      // R-136: read first, so a body-weight move's PREVIOUS reads every workout (`scopeFor`).
      const infos = await getTrackerExercisesByIds(session.exercises.map((g) => g.exercise.id));
      const scopeOfEx = (exerciseId: string): HistoryScope | null =>
        scopeFor(scope, infos.get(exerciseId) ?? session.exercises.find((g) => g.exercise.id === exerciseId)?.exercise);
      const [meta, scoped] = await Promise.all([
        getSessionSetMeta(session.id),
        Promise.all(
          session.exercises.map(async (g) => ({
            exerciseId: g.exercise.id,
            history: await getBoundedExerciseHistory(g.exercise.id, 1, { before, scope: scopeOfEx(g.exercise.id) }),
          })),
        ),
      ]);
      // R-727 (F285): nothing in this routine before this workout = last time anywhere, as a live
      // workout does. A failed fallback read keeps the empty one (never refuses the edit).
      const fellBack = new Set<string>();
      const ownIsOld = new Set<string>();
      const histories = await Promise.all(
        scoped.map(async (h) => {
          // R-951 (F350): also when this routine's last time is over 8 weeks before this workout's day and a newer
          // one exists anywhere (`preferAnywhere`, the same rule as a live workout).
          const own = h.history.find((x) => x.sessionId !== session.id && previousExcludingSession([x], session.id).length > 0)?.dateISO;
          if (scopeOfEx(h.exerciseId)?.kind == null || !scopeIsStale(own, session.dateISO)) return h;
          const any = await getBoundedExerciseHistory(h.exerciseId, 1, { before, skipEasy: true }).catch(() => h.history);
          if (!preferAnywhere(own, any.find((x) => x.sessionId !== session.id && x.sets.length > 0)?.dateISO, session.dateISO)) return h;
          fellBack.add(h.exerciseId);
          if (own) ownIsOld.add(h.exerciseId);
          return { ...h, history: any };
        }),
      );
      const kinds: ExerciseKinds = {};
      for (const [id, info] of infos) {
        kinds[id] = { logType: info.logType, loadMode: info.loadMode, distUnit: info.distUnit, catalogKey: info.catalogKey };
      }
      const previous: PreviousByExercise = {};
      // Warm-ups on PREVIOUS: the warm-ups of the workout each exercise's PREVIOUS comes from.
      const sources: { sessionId: string; exerciseId: string }[] = [];
      for (const h of histories) {
        const lt = kinds[h.exerciseId]?.logType ?? 'weight_reps';
        // `before` already keeps only workouts before this one (a same-day earlier one included).
        const prior = previousExcludingSession(h.history, session.id);
        previous[h.exerciseId] = prior.map((s) => toPrevSet(s, lt));
        if (prior[0]) sources.push({ sessionId: prior[0].sessionId, exerciseId: h.exerciseId });
      }
      // A failed read never refuses the edit: the warm-up rows then show no PREVIOUS, and the card's
      // "Previous: ..." line no name (or no line).
      const dayOf = new Map(histories.flatMap((h) => h.history.map((x) => [x.sessionId, x.dateISO] as const)));
      // R-637: the other workout's name, for "Previous: 3 Oct · Legs B".
      const [warm, names] = await Promise.all([readWarmups(sources), readSourceNames(sources.map((x) => x.sessionId))]);
      const warmOf = (exerciseId: string): PrevSet[] => {
        const src = sources.find((x) => x.exerciseId === exerciseId);
        const lt = kinds[exerciseId]?.logType ?? 'weight_reps';
        return src ? (warm.get(src.sessionId)?.get(exerciseId) ?? []).map((s) => toPrevSet(s, lt)) : [];
      };
      const fromOf = (exerciseId: string): Pick<DraftExercise, 'lastFrom'> => {
        const src = sources.find((x) => x.exerciseId === exerciseId);
        const dateISO = src ? dayOf.get(src.sessionId) : undefined;
        return src && dateISO ? { lastFrom: { dateISO, name: names.get(src.sessionId) ?? null } } : {};
      };
      const exercises = buildEditDraft(session, meta, previous, { makeKey: uuid }, kinds).map((e) => ({
        ...e,
        previousWarmups: warmOf(e.exerciseId),
        ...fromOf(e.exerciseId),
        ...(fellBack.has(e.exerciseId) ? { prevElsewhere: true as const } : {}),
        ...(ownIsOld.has(e.exerciseId) ? { ownIsOld: true as const } : {}),
      }));
      set({
        active: true,
        hydrated: true,
        committing: false,
        // Keep the ORIGINAL start time: it anchors the session's place in history
        // and is what PR detection compares against.
        startedAt: session.startedAt,
        dayType: session.dayType,
        planDayId: null,
        // Its own routine: exercises added while editing read the same "Previous values" scope.
        routineId: session.routineId ?? '',
        workoutName: null,
        previousFrom: previousFromNow(),
        easyWeek: false,
        exercises,
        lastDeleted: null,
        lastCopy: null,
        lastRest: null,
        editingSessionId: session.id,
        editDateISO: session.dateISO,
        editNotes: session.notes,
        editEndedAt: session.endedAt,
        editOriginalDateISO: session.dateISO,
        ...NO_PAUSE,
        ...NOT_EMPTY,
      });
      persistNow();
    },

    setEditDate: (dateISO) => {
      // A workout can't have happened in the future. Clamped here as well as in the
      // header so a stale draft (device clock moved on) can't carry one through.
      if (!isCorrecting(get()) || dateISO > todayISO()) return;
      set({ editDateISO: dateISO });
      persistSoon();
    },

    setEditDayType: (dayType) => {
      if (!isCorrecting(get())) return;
      set({ dayType });
      persistSoon();
    },

    setEditNotes: (notes) => {
      if (!isCorrecting(get())) return;
      set({ editNotes: notes });
      persistSoon();
    },

    setEditDuration: (minutes) => {
      const s = get();
      if (!isCorrecting(s) || s.startedAt == null) return;
      // HI-18: no silent clamp - the field refuses 0 and > 600 with a message (checkMinutes);
      // anything that still gets here out of range changes nothing.
      const c = checkMinutes(String(Math.round(minutes)));
      if (c.minutes == null) return;
      set({ editEndedAt: s.startedAt + c.minutes * 60_000 });
      persistSoon();
    },

    setEditStartTime: (hour, minute) => {
      const s = get();
      if (!isCorrecting(s) || s.startedAt == null) return null;
      const original = s.editOriginalDateISO ?? s.editDateISO ?? toISO(new Date(s.startedAt));
      const day = s.editDateISO ?? original;
      const length = s.editEndedAt != null ? Math.max(0, s.editEndedAt - s.startedAt) : null;
      // A start that would push the end past now is refused here, with the reason (it used to be
      // slid back quietly at Save).
      const why = checkStartTime(day, hour, minute, Date.now(), length == null ? null : Math.round(length / 60_000));
      if (why) return why;
      // The new start on the stored day (the date move is applied at Save, as before). A start
      // typed here is real clock time, so it never falls on a whole second (see `liveStart`).
      const d = fromISO(original);
      const startedAt = liveStart(new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour, minute).getTime());
      set({ startedAt, editEndedAt: length == null ? null : startedAt + length });
      persistSoon();
      return null;
    },

    startPastWorkout: ({ dateISO, hour, minute, minutes, routine }) => {
      const mins = checkMinutes(String(minutes)).minutes ?? 60;
      const why = checkStartTime(dateISO, hour, minute, Date.now(), mins);
      if (why) return why;
      const d = fromISO(dateISO);
      const startedAt = liveStart(new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour, minute).getTime());
      set({
        active: true,
        hydrated: true,
        committing: false,
        startedAt,
        dayType: routine && routine !== 'none' ? routine.dayType : 'full',
        planDayId: null,
        routineId: routine === 'none' ? '' : routine ? routine.id : null,
        workoutName: routine && routine !== 'none' ? routine.name : null,
        previousFrom: previousFromNow(),
        easyWeek: false,
        exercises: [],
        lastDeleted: null,
        lastCopy: null,
        lastRest: null,
        editingSessionId: null,
        editDateISO: dateISO,
        editNotes: null,
        editEndedAt: startedAt + mins * 60_000,
        editOriginalDateISO: dateISO,
        pastLog: true,
        ...NO_PAUSE,
        ...NOT_EMPTY,
      });
      return null;
    },

    saveEdits: async () => {
      const s = get();
      // Same re-entry guard as finish(): `committing` is set synchronously below.
      if (!s.active || !isCorrecting(s) || s.startedAt == null || s.committing) return null;
      // Review fix: the card's counting goes on every row (rows added after a Counting change too).
      // 16 Oct 2026 audit (C1-4): an edit opens with every saved set ticked, so a saved set the
      // member UNticks is left out of the save (the screen says how many). Rows typed while
      // correcting are saved, ticked or not, as before ("Type a set to save"). R-688: the workout
      // screen's running total counts these same rows (one rule, correctionRows).
      const flat = correctionRows(s.exercises);
      // Emptying a workout is a DELETE, not a save — the screen offers that instead.
      if (!hasWorkingSet(flat)) return null;
      if (s.pastLog) return savePastWorkout(s, flat);

      const sessionId = s.editingSessionId as string;
      const fallbackDate = toISO(new Date(s.startedAt));
      const timing = computeEditedTiming({
        originalDateISO: s.editOriginalDateISO ?? s.editDateISO ?? fallbackDate,
        dateISO: s.editDateISO ?? fallbackDate,
        startedAt: s.startedAt,
        endedAt: s.editEndedAt,
        now: Date.now(),
      });

      set({ committing: true });
      if (draftTimer) clearTimeout(draftTimer);
      draftTimer = null;
      try {
        // One queued job: the edit, the draft-clear (inside the edit's transaction) and the
        // store reset; the same guarantees as finish() (DS-04 / LW-08).
        await enqueueWrite(async () => {
        await keepUnreadDraft();
        const { reconciled } = await saveSessionEditsUnqueued(
          sessionId,
          {
            dateISO: timing.dateISO,
            dayType: s.dayType,
            notes: s.editNotes?.trim() ? s.editNotes.trim() : null,
            startedAt: timing.startedAt,
            endedAt: timing.endedAt,
            sets: flat,
          },
          { inTransaction: () => setMeta(DRAFT_KEY, '') },
        );
        endDraftInJob();
        set({ lastSaveReconciled: reconciled });
        set({
          active: false,
          committing: false,
          hydrated: true,
          startedAt: null,
          dayType: 'full',
          planDayId: null,
          routineId: '',
          workoutName: null,
          previousFrom: null,
          easyWeek: false,
          exercises: [],
          lastDeleted: null,
          lastCopy: null,
          lastRest: null,
          editingSessionId: null,
          editDateISO: null,
          editNotes: null,
          editEndedAt: null,
          editOriginalDateISO: null,
          pastLog: false,
          ...NO_PAUSE,
          ...NOT_EMPTY,
        });
        });
        clearAllSaveProblems();
        // v0.27.0: Health Connect, widgets and reminders follow (quiet, never in the way).
        void phoneAfterWorkout(sessionId);
        return sessionId;
      } catch (e) {
        set({ committing: false }); // let the user retry; nothing was committed
        // A deleted workout is not a storage problem; the screen explains that one itself.
        // Otherwise, like Finish: nothing retries the save, so the line asks for another tap.
        const gone = e instanceof Error && e.name === 'SessionGoneError';
        if (!gone) reportActionProblem('save', e);
        draftDirty = true;
        void flushDraft();
        throw e;
      }
    },

    discard: async () => {
      await enqueueWrite(async () => {
        await keepUnreadDraft();
        await setMeta(DRAFT_KEY, '');
        endDraftInJob();
      });
      clearAllSaveProblems(); // the workout is gone: nothing is waiting to be saved
      set({
        active: false,
        committing: false,
        hydrated: true,
        startedAt: null,
        dayType: 'full',
        planDayId: null,
        routineId: '',
        workoutName: null,
        previousFrom: null,
        easyWeek: false,
        exercises: [],
        lastDeleted: null,
        lastCopy: null,
        lastRest: null,
        editingSessionId: null,
        editDateISO: null,
        editNotes: null,
        editEndedAt: null,
        editOriginalDateISO: null,
        pastLog: false,
        ...NO_PAUSE,
        ...NOT_EMPTY,
      });
    },

    pauseWorkout: () => {
      const s = get();
      // Only a live workout has a running clock (an edit or a past log shows none).
      if (!s.active || s.startedAt == null || isCorrecting(s) || s.committing || s.pausedAt != null) return;
      set({ ...withSpans(pauseAt(s, Date.now())), pausedAuto: false });
      persistNow();
    },

    resumeWorkout: (at) => {
      const s = get();
      if (s.pausedAt == null) return;
      const now = Date.now();
      // Never before the pause began, never in the future.
      const when = at != null && Number.isFinite(at) ? Math.min(now, Math.max(s.pausedAt, at)) : now;
      const next = withSpans(resumeAt(s, when));
      // An auto-pause that ends becomes the span the member may still "Count it".
      const autoSpan = s.pausedAuto ? (next.pauses[next.pauses.length - 1] ?? null) : s.autoSpan;
      set({ ...next, pausedAuto: false, autoSpan });
      persistNow();
    },

    countAutoPause: () => {
      const s = get();
      const span = s.autoSpan;
      if (!span) return;
      const i = s.pauses.findIndex((p) => p.from === span.from && p.to === span.to);
      if (i < 0) {
        set({ autoSpan: null });
        return;
      }
      set({
        pauses: s.pauses.filter((_, j) => j !== i),
        pausedTotalMs: Math.max(0, s.pausedTotalMs - (span.to - span.from)),
        autoSpan: null,
        // C1-2: a counted span stays counted — the next idle hour is measured from its end.
        countedUntil: Math.max(s.countedUntil ?? 0, span.to),
      });
      persistNow();
    },

    autoPause: (at) => {
      const s = get();
      if (!s.active || s.startedAt == null || isCorrecting(s) || s.committing || s.pausedAt != null || !Number.isFinite(at)) return;
      set({ ...withSpans(pauseAt(s, Math.min(Date.now(), Math.max(s.startedAt, at)))), pausedAuto: true });
      persistNow();
    },

    committableSetCount: () => {
      let n = 0;
      for (const ex of get().exercises) for (const s of ex.sets) if (isCommittable(s, ex.logType ?? 'weight_reps')) n += 1;
      return n;
    },
  };
});
