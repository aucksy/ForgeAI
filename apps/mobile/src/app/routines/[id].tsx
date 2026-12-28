/**
 * Routine editor — rename, retype, add/reorder/tune/remove exercises, start or delete.
 * Phase 4: swap an exercise for good (one that fits the plan's equipment and sore areas),
 * and from the menu share the routine, move it to another folder, duplicate or delete it.
 *
 * Audit Phase 4: every save is awaited and a failed one says so, keeping the change on screen
 * with "Try again" (RP-15); a rename is saved when leaving the editor any way (RP-24); no 12-set
 * or 50-rep caps — an unusual number is asked about once (RP-23); each exercise keeps its
 * warm-up sets, its rest in this routine, a superset with the next one and a note (RP-19); a
 * duplicate asks where it goes (RP-08).
 */
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import {
  Chip,
  EmptyState,
  GhostButton,
  Icon,
  IconButton,
  LoadError,
  PrimaryButton,
  Screen,
  Skeleton,
  askConfirm,
} from '@/components/ui';
import { useTypingRoom } from '@/components/ui/useTypingRoom';
import { Badge } from '@/components/LookBadge';
import { InlineError } from '@/components/ui/InlineError';
import { START_FAILED, holdAtLeast, runGuarded } from '@/lib/guardedAction';
import { goBack } from '@/lib/goBack';
import { tap } from '@/lib/haptics';
import { showIfRoutineLimit } from '@/plan/routineLimitPrompt';
import { countWord } from '@/lib/words';
import { color, radius, space, type } from '@/theme/tokens';
import type { DayType } from '@/types/models';

import { FolderPickerSheet } from '@/tracker/components/FolderPickerSheet';
import { RestPickerSheet } from '@/tracker/components/RestPickerSheet';
import { ShareRoutineSheet } from '@/tracker/components/ShareRoutineSheet';
import { SwapSheet } from '@/tracker/components/SwapSheet';
import { Glyph } from '@/tracker/components/TrackerGlyph';
import { SheetRow, TrackerSheet } from '@/tracker/components/TrackerSheet';
import { exerciseIdsForKeys, folderOfRoutine, listFolders, moveRoutine, type Folder, type RoutineFull } from '@/tracker/db/folderRepo';
import {
  ROUTINE_DAY_TYPES,
  deleteRoutine,
  duplicateRoutineTo,
  getRoutine,
  removeRoutineExercise,
  reorderRoutineExercises,
  replaceRoutineExercise,
  updateRoutine,
  updateRoutineExercise,
  type RoutineExercisePatch,
} from '@/tracker/db/routineRepo';
import { getTrackerExercisesByIds } from '@/tracker/db/exerciseInfo';
import { getExerciseRestSecs } from '@/tracker/db/exercisePrefs';
import { bodyPartLabel } from '@/tracker/lib/bodyPartLabel';
import { hasReps, type LogType } from '@/tracker/engine/logTypes';
import { routineUsualRest } from '@/tracker/lib/restButton';
import {
  forgetNewRoutine,
  forgetRow,
  inOrderOf,
  isNewRoutine,
  keepFailed,
  looksNew,
  markNewRoutine,
  openNote,
  retryWrites,
  rowKeys,
  saveNewRoutine,
  startRoutine,
  trackSave,
  unsavedKeys,
} from '@/tracker/lib/routineNew';
import { RoutineGoneError, goneWords } from '@/tracker/lib/routineGone';
import { alternativesFor, type Alternative } from '@/tracker/plans/builder';
import { ROUTINE_NAME_MAX } from '@/tracker/plans/routineFile';
import {
  MAX_ROUTINE_REPS,
  MAX_ROUTINE_SETS,
  USUAL_MAX_REPS,
  USUAL_MAX_SETS,
  setsOf,
  setsPatchFor,
  warmupsPatchFor,
} from '@/tracker/plans/routineSets';
import { fmtRest } from '@/tracker/services/restRules';
import { dayTypeLabel } from '@/tracker/services/finishSummary';
import { swapContextFor } from '@/tracker/services/plansService';
import { askAboutOpenWorkout, showActiveWorkout } from '@/tracker/services/workoutStart';
import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';
import { useFolderOpen } from '@/tracker/store/folderOpenStore';
import { useRestTimer } from '@/tracker/store/restTimerStore';
import { useTrackerPrefs } from '@/tracker/store/trackerPrefsStore';
import { isRepRangeChoice, rangeForRow, type RepRangeChoice } from '@/tracker/engine/repRanges';
import { REP_RANGE_CHOICES } from '@/tracker/services/targetChoices';
import { tell } from '@/lib/tell';
import { BubbleRoom } from '@/components/BubbleRoom';

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));

/** "Try again" is grey for at least this long: a retry that fails at once would look like a dead button. */
const RETRY_SHOWN_MS = 400;

export default function RoutineEditorScreen() {
  const scrollRef = useRef<ScrollView>(null);
  const typing = useTypingRoom(scrollRef);
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = typeof params.id === 'string' ? params.id : params.id?.[0];

  const hydrate = useActiveWorkout((s) => s.hydrate);
  // Settings -> Workouts -> Rep range: any choice but "Match my goal" sets every row's range, so the
  // editor shows that range instead of steppers that would change nothing (16 Oct 2026).
  const repChoice = useTrackerPrefs((s) => s.repRange);
  const choice: RepRangeChoice = isRepRangeChoice(repChoice) ? repChoice : 'goal';
  const choiceName = REP_RANGE_CHOICES.find((c) => c.value === choice)?.label ?? '';
  const startFromPlanDay = useActiveWorkout((s) => s.startFromPlanDay);
  const starting = useRef(false);

  const [routine, setRoutine] = useState<RoutineFull | null>(null);
  const [loading, setLoading] = useState(true);
  // RP-13: a failed read says "Couldn't load this routine", not "Routine not found".
  const [loadFailed, setLoadFailed] = useState(false);
  // A failed Start says so under the button, which works again (no pop-up).
  const [startError, setStartError] = useState<string | null>(null);
  const [name, setName] = useState('');
  /** Phase 2: how each exercise is logged — timed and distance rows have no rep range. */
  const [logTypes, setLogTypes] = useState<Map<string, LogType>>(new Map());
  /** Phase 4: each exercise's library key (null for the member's own) — only library ones swap. */
  const [catalogKeys, setCatalogKeys] = useState<Map<string, string | null>>(new Map());
  // The same body-part name as in the workout (a treadmill is "Cardio", not "Quads"). Null = not read yet: the tag
  // keeps its place and stays empty, so its word never changes under the eye.
  const [bodyParts, setBodyParts] = useState<Map<string, string> | null>(null);
  const [folderName, setFolderName] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [moveTo, setMoveTo] = useState<Folder[] | null>(null);
  const [sharing, setSharing] = useState(false);
  const [swapping, setSwapping] = useState<{ peId: string; name: string; options: Alternative[] } | null>(null);
  /** RP-15: a change could not be saved (it is still on screen, with Try again). */
  const [saveError, setSaveError] = useState(false);
  /** RP-08: Duplicate asks where the copy goes. */
  const [dupTo, setDupTo] = useState<Folder[] | null>(null);
  /** RP-19: the exercise whose rest in this routine is being picked. */
  const [restFor, setRestFor] = useState<string | null>(null);
  // R-700 (C-83): each exercise's own saved rest (exercise id -> seconds; null or missing = none). A routine row on
  // "Usual" rests that first, so the rest picker marks it, not the member's default.
  // G5 review: `read` holds the exercise ids whose saved rest was read; until then (or when the read fails) the
  // picker marks no cell, so a tap never saves "Usual" for a rest the screen named wrongly.
  const [savedRests, setSavedRests] = useState<{ read: ReadonlySet<string>; rests: Map<string, number | null> }>({
    read: new Set(),
    rests: new Map(),
  });
  /** Notes being typed, by routine row (saved when the field is left). */
  const [notes, setNotes] = useState<Record<string, string>>({});
  /** F420: a routine just made by "New routine" shows "Save routine" first (routineNew.ts). */
  const [isNew, setIsNew] = useState(false);
  const [savingNew, setSavingNew] = useState(false);
  const savingRoutine = useRef(false);
  /** R-1133: "Try again" is running. */
  const [retryBusy, setRetryBusy] = useState(false);
  const retrying = useRef(false);
  /** F420: the saves still running, each with its keys ("Save routine" and "Start routine" wait for them). */
  const pendingSaves = useRef(new Map<Promise<void>, readonly string[]>());
  /** R-1133: every change that is not saved, by its key (routineNew.ts). Empty = all saved. */
  const failedKeys = useRef(new Set<string>());
  /** R-1133: the routine as the page shows it now; "Try again" saves these values. */
  const routineRef = useRef<RoutineFull | null>(null);
  routineRef.current = routine;
  // Seed the name field once per routine id — refocus (e.g. returning from
  // Add-exercise) must NOT clobber an in-progress, not-yet-committed rename.
  // Keyed by id so a duplicate (router.replace to a new id) reseeds correctly.
  const seededId = useRef<string | null>(null);

  // R-1133: false once another page is in front or this one is closed. A slow "Save routine" then never goes back:
  // that would close the page the member is on now, such as the workout just started.
  const onPage = useRef(true);
  const navigation = useNavigation();
  useEffect(
    () =>
      navigation.addListener('beforeRemove', () => {
        onPage.current = false;
      }),
    [navigation],
  );
  useFocusEffect(
    useCallback(() => {
      onPage.current = true;
      return () => {
        onPage.current = false;
      };
    }, []),
  );

  const reload = useCallback(() => {
    let alive = true;
    if (id) {
      // R-1133: a save that ends while the routine is read may be missing from that read, so it counts as unsaved too.
      const unsavedBefore = unsavedKeys(failedKeys.current, pendingSaves.current);
      getRoutine(id)
        .then((r) => {
          if (!alive) return;
          const unsaved = new Set([...unsavedBefore, ...unsavedKeys(failedKeys.current, pendingSaves.current)]);
          const shown = r && keepFailed(r, routineRef.current, unsaved);
          routineRef.current = shown;
          setRoutine(shown);
          if (r && seededId.current !== r.id) {
            setName(r.name);
            seededId.current = r.id;
          }
          // F420: the mark survives going to "Add exercise" and back (same app run).
          if (r && looksNew(r)) markNewRoutine(r.id);
          setIsNew(r ? isNewRoutine(r.id) : false);
          setLoading(false);
          setLoadFailed(false);
          if (r) {
            void getTrackerExercisesByIds(r.exercises.map((pe) => pe.exerciseId))
              .then((infos) => {
                if (!alive) return;
                setLogTypes(new Map([...infos].map(([k, v]) => [k, v.logType])));
                setCatalogKeys(new Map([...infos].map(([k, v]) => [k, v.catalogKey])));
                setBodyParts(new Map([...infos].map(([k, v]) => [k, bodyPartLabel(v.muscles.primary[0], v.muscleGroup)])));
              })
              // quiet: the page works without these; the tag then shows the plain body part of the routine.
              .catch(() => {
                if (alive) setBodyParts((had) => had ?? new Map());
              });
            const restIds = r.exercises.map((pe) => pe.exerciseId);
            void getExerciseRestSecs(restIds)
              .then((rests) => {
                if (alive) setSavedRests({ read: new Set(restIds), rests });
              })
              .catch(() => undefined);
            void folderOfRoutine(r.id)
              .then((f) => {
                if (alive) setFolderName(f?.name ?? null);
              })
              .catch(() => undefined);
          }
        })
        .catch(() => {
          if (!alive) return;
          setLoading(false);
          setLoadFailed(true);
        });
    } else {
      setLoading(false);
    }
    return () => {
      alive = false;
    };
  }, [id]);

  useFocusEffect(reload);

  // R-637 review item 5 (30 Nov 2026): the rest picker offers the member's own default ("Default · 2:00"), not a
  // fixed 1:30, so a real 1:30 choice is there when the default is another time.
  // R-700 (C-83): and when the exercise has its own saved rest, that is what "Usual" rests, so the picker marks
  // that time "Usual" instead ("Now: 2:30, this exercise's usual").
  const memberDefault = useRestTimer((s) => s.defaultSec);
  /** G5 review: what "Usual" rests for one routine row, or null while that exercise's saved rest is not read. */
  const usualOf = (exerciseId: string) =>
    savedRests.read.has(exerciseId) ? routineUsualRest(savedRests.rests.get(exerciseId), memberDefault) : null;
  // G5 review: the sheet keeps its exercise while it slides away, so its marked cell does not jump to the default.
  const restShownRef = useRef<string | null>(null);
  if (restFor != null) restShownRef.current = restFor;
  const restShown = restFor ?? restShownRef.current;
  const restExercise = routine?.exercises.find((x) => x.id === restShown);
  const restUsual = restExercise ? usualOf(restExercise.exerciseId) : null;
  const restDefault = restUsual?.sec;
  /** G5 review: a row with no routine rest names it as its picker does ("Usual" or "Default"); "Usual" until read. */
  const rowRestWord = (exerciseId: string) => usualOf(exerciseId)?.word ?? 'Usual';
  /** Spoken with its time, so a screen-reader user hears the rest itself: "usual, 2:30". */
  const rowRestSpoken = (exerciseId: string) => {
    const u = usualOf(exerciseId);
    return u ? `${u.word.toLowerCase()}, ${u.sec > 0 ? fmtRest(u.sec) : 'timer off'}` : 'usual';
  };
  useEffect(() => {
    void useRestTimer.getState().loadDefault().catch(() => undefined);
  }, []);

  /** Changes the routine on the page, always from its latest state (C3-23), so two quick changes never undo each other. */
  const changeRoutine = (next: (cur: RoutineFull) => RoutineFull): void => {
    setRoutine((cur) => {
      const now = cur && next(cur);
      routineRef.current = now;
      return now;
    });
  };

  /** R-1136: the "was not saved" sheet is on screen: a second lost change opens no second one. */
  const goneTold = useRef(false);
  /** R-1136: the member deleted this routine here, so a change that finds it gone is no news. */
  const deletedHere = useRef(false);
  /** R-1136: a new version took this exercise (or the routine) away while the page was open: say so, show it as it is. */
  const onGone = (e: RoutineGoneError): void => {
    if (deletedHere.current) return;
    const lost = e.what === 'exercise' ? routineRef.current?.exercises.find((x) => x.id === e.id) : undefined;
    // Behind another page it is read again when the member comes back.
    if (onPage.current) reload();
    if (goneTold.current) return;
    goneTold.current = true;
    const words = goneWords(e.what, lost?.exercise.name ?? null, onPage.current);
    void tell(words.title, words.body).finally(() => {
      goneTold.current = false;
    });
  };
  const onGoneRef = useRef(onGone);
  onGoneRef.current = onGone;

  /** The "Couldn't save" line shows while any change is not saved. */
  const showUnsaved = (): void => setSaveError(failedKeys.current.size > 0);

  /**
   * RP-15: run a save; a failure says so and keeps the change on screen, with Try again. R-1133: the line stays until
   * every failed change is saved, so a later save that works never hides an earlier one that did not.
   */
  const save = (keys: string[], job: () => Promise<void>): void => {
    const run = trackSave(failedKeys.current, keys, job, onGone).then(showUnsaved);
    pendingSaves.current.set(run, keys);
    void run.finally(() => pendingSaves.current.delete(run));
  };

  /** R-1133: Try again saves every failed change with the value on the page now, never the older one that failed. */
  const retrySaves = async (): Promise<void> => {
    const shown = routineRef.current;
    if (!shown || retrying.current) return;
    retrying.current = true;
    setRetryBusy(true);
    try {
      for (const w of retryWrites(failedKeys.current, shown)) {
        save(w.keys, () => {
          if ('order' in w) return reorderRoutineExercises(shown.id, w.order);
          return w.rowId === null ? updateRoutine(shown.id, w.patch) : updateRoutineExercise(w.rowId, w.patch);
        });
      }
      showUnsaved();
      await Promise.all([...pendingSaves.current.keys(), new Promise<void>((done) => setTimeout(done, RETRY_SHOWN_MS))]);
    } finally {
      retrying.current = false;
      setRetryBusy(false);
    }
  };

  // RP-24: a rename (R-1133: or a note) still in the field is saved however the editor is left (back gesture,
  // Android back, a tab switch) — not only through Close.
  const pendingName = useRef<{ typed: string; saved: string | null }>({ typed: '', saved: null });
  pendingName.current = { typed: name, saved: routine?.name ?? null };
  const pendingNotes = useRef(notes);
  pendingNotes.current = notes;
  useEffect(
    () => () => {
      const { typed, saved } = pendingName.current;
      const tellGone = (e: unknown): boolean => {
        if (!(e instanceof RoutineGoneError)) return false;
        onGoneRef.current(e);
        return true;
      };
      const trimmed = typed.trim();
      if (id && saved != null && trimmed && trimmed !== saved) void updateRoutine(id, { name: trimmed }).catch(tellGone);
      for (const rowId of Object.keys(pendingNotes.current)) {
        const patch = openNote(pendingNotes.current, routineRef.current, rowId);
        if (patch)
          void updateRoutineExercise(rowId, patch).catch((e: unknown) => {
            if (!tellGone(e)) console.warn('[ForgeErr] routine: an open note could not be saved', e);
          });
      }
      // F420: every way out (Back, swipe-back, Android Back, Start) forgets the "new" mark; each change is saved.
      if (id) forgetNewRoutine(id);
    },
    [id],
  );

  const retryLoad = (): void => {
    setLoadFailed(false);
    setLoading(true);
    reload();
  };

  if (!id) {
    return (
      <Screen title="Routine">
        <EmptyState icon="dumbbell" title="Routine not found" body="This routine may have been deleted." />
        <BubbleRoom />
      </Screen>
    );
  }

  const commitName = (): void => {
    const trimmed = name.trim() || 'Routine';
    if (routine && trimmed !== routine.name) {
      changeRoutine((cur) => ({ ...cur, name: trimmed }));
      save(['name'], () => updateRoutine(id, { name: trimmed }));
    }
    if (trimmed !== name) setName(trimmed);
  };

  /** A typed note is saved when its field is left, and by every button that leaves the page (F420, R-1133). */
  const commitNote = (peId: string): void => {
    const patch = openNote(notes, routine, peId);
    if (patch) patchExercise(peId, patch);
  };
  const commitNotes = (): void => Object.keys(notes).forEach(commitNote);

  /** F420: "Save routine" finishes the open edits, waits for the saves, and goes back to the Workout tab. */
  const onSaveNew = async (): Promise<void> => {
    await runGuarded(
      savingRoutine,
      async () => {
        setSavingNew(true);
        const outcome = await saveNewRoutine({
          commitNotes,
          commitName,
          pending: () => [...pendingSaves.current.keys()],
          failed: () => failedKeys.current.size > 0,
          folder: async () => (await folderOfRoutine(id))?.id ?? null,
          // A Start tapped while the saves ran is about to open the workout from this page.
          inFront: () => onPage.current && !starting.current,
          openFolder: (folderId) => useFolderOpen.getState().setOpen(folderId, true),
          leave: () => {
            onPage.current = false;
            forgetNewRoutine(id);
            goBack(router, '/workout');
          },
        });
        if (outcome === 'left') return 'left' as const;
        setSavingNew(false);
        return undefined;
      },
      () => setSavingNew(false),
    );
  };

  const onDayType = (dayType: DayType): void => {
    if (!routine || dayType === routine.dayType) return;
    changeRoutine((cur) => ({ ...cur, dayType }));
    save(['dayType'], () => updateRoutine(id, { dayType }));
  };

  const patchExercise = (peId: string, patch: RoutineExercisePatch): void => {
    if (!routine) return;
    changeRoutine((cur) => ({
      ...cur,
      exercises: cur.exercises.map((pe) => {
        if (pe.id !== peId) return pe;
        const next = { ...pe };
        if (patch.sets !== undefined) {
          next.sets = patch.sets;
          next.targetSets = patch.sets ? Math.max(1, setsOf({ targetSets: 1, sets: patch.sets }).filter((x) => x.type === 'normal' || x.type === 'failure').length) : pe.targetSets;
        }
        if (patch.targetSets != null) next.targetSets = patch.targetSets;
        if (patch.repRangeMin != null) next.repRangeMin = patch.repRangeMin;
        if (patch.repRangeMax != null) next.repRangeMax = patch.repRangeMax;
        if (patch.restSec !== undefined) next.restSec = patch.restSec;
        if (patch.supersetGroup !== undefined) next.supersetGroup = patch.supersetGroup;
        if (patch.note !== undefined) next.note = patch.note;
        return next;
      }),
    }));
    save(rowKeys(peId, patch), () => updateRoutineExercise(peId, patch));
  };

  /** RP-23: no caps, but an unusual number is asked about once. */
  const patchCounted = async (peId: string, kind: 'sets' | 'reps', from: number, to: number, patch: RoutineExercisePatch): Promise<void> => {
    const usual = kind === 'sets' ? USUAL_MAX_SETS : USUAL_MAX_REPS;
    if (to > usual && from <= usual) {
      const ok = await askConfirm({
        title: kind === 'sets' ? `${to} sets?` : `${to} reps?`,
        body: kind === 'sets' ? 'That is more sets than most routines use.' : 'That is more reps than most sets use.',
        confirmLabel: kind === 'sets' ? `Keep ${to} sets` : `Keep ${to} reps`,
      });
      if (!ok) return;
    }
    patchExercise(peId, patch);
  };

  /** RP-19: superset with the next exercise (or out of it). */
  const toggleSuperset = (index: number): void => {
    if (!routine) return;
    const pe = routine.exercises[index];
    const next = routine.exercises[index + 1];
    if (!pe || !next) return;
    if (pe.supersetGroup != null && pe.supersetGroup === next.supersetGroup) {
      // Out: this one leaves the group (the rest stay together when two or more remain).
      patchExercise(pe.id, { supersetGroup: null });
      return;
    }
    const used = routine.exercises.map((x) => x.supersetGroup ?? 0);
    const group = pe.supersetGroup ?? next.supersetGroup ?? Math.max(0, ...used) + 1;
    changeRoutine((cur) => ({
      ...cur,
      exercises: cur.exercises.map((x) => (x.id === pe.id || x.id === next.id ? { ...x, supersetGroup: group } : x)),
    }));
    // Both writes join the queue at once, so no later change to one of the two rows can come in between them.
    save([...rowKeys(pe.id, { supersetGroup: group }), ...rowKeys(next.id, { supersetGroup: group })], async () => {
      await Promise.all([updateRoutineExercise(pe.id, { supersetGroup: group }), updateRoutineExercise(next.id, { supersetGroup: group })]);
    });
  };

  const onRemove = (peId: string, exName: string): void => {
    void askConfirm({ title: 'Remove exercise?', body: `Remove ${exName} from this routine.`, confirmLabel: 'Remove', destructive: true }).then((ok) => {
      if (!ok || !routine) return;
      // RP-15: removed from the screen only once it is removed for real.
      removeRoutineExercise(peId)
        .then(() => {
          changeRoutine((r) => ({ ...r, exercises: r.exercises.filter((pe) => pe.id !== peId) }));
          // R-1133: its failed change went with it, so "It is still shown here" would be false.
          forgetRow(failedKeys.current, peId);
          showUnsaved();
        })
        .catch(() => void tell('Could not remove', `${exName} is still in the routine. Please try again.`));
    });
  };

  const onMove = (index: number, dir: -1 | 1): void => {
    if (!routine) return;
    const next = index + dir;
    if (next < 0 || next >= routine.exercises.length) return;
    const ids = routine.exercises.map((pe) => pe.id);
    [ids[index], ids[next]] = [ids[next], ids[index]];
    tap();
    // R-1133: a move is saved like every other change: "Save routine" waits for it, and a failed one has "Try again".
    changeRoutine((cur) => ({ ...cur, exercises: inOrderOf(cur.exercises, ids) }));
    save(['order'], () => reorderRoutineExercises(id, ids));
  };

  const onDelete = (): void => {
    void askConfirm({
      title: 'Delete routine?',
      body: 'This removes the routine and its exercise list. History is unaffected.',
      confirmLabel: 'Delete',
      destructive: true,
    }).then((ok) => {
      if (!ok) return;
      deletedHere.current = true;
      void deleteRoutine(id)
        .then(() => router.back())
        .catch(() => {
          deletedHere.current = false;
          void tell('Delete failed', 'Could not delete this routine. Please try again.');
        });
    });
  };

  /** RP-08: the copy goes where the member picks ("My routines" first, the plan last). */
  const onDuplicate = (): void => {
    void listFolders()
      .then(setDupTo)
      .catch(() => void tell('Could not load folders', 'Please try again.'));
  };

  const copying = useRef(false);
  const onDuplicateTo = (folderId: string | null): void => {
    // R-1141: held from the tap, so two quick taps on a folder make one copy.
    void runGuarded(
      copying,
      () =>
        holdAtLeast(
          700,
          (async () => {
            setDupTo(null);
            commitNotes(); // R-1133: a typed note too. The copy is made after these saves (one write queue).
            commitName();
            await new Promise<void>((done) => setTimeout(done, 260)); // the folder list slides away first
            try {
              // C3-24: "My routines" (null when he has none yet) is that folder, made now — never the
              // routine's own folder.
              const newId = await duplicateRoutineTo(id, folderId);
              router.replace(`/routines/${newId}`);
            } catch (e) {
              // R-721: Basic keeps up to 4 routines of the member's own (a copy into a gym folder never counts).
              if (showIfRoutineLimit(e, () => router.push('/plus'))) return;
              void tell('Duplicate failed', 'Could not duplicate this routine. Please try again.');
            }
          })(),
        ),
      () => undefined,
    );
  };

  // Two RN Modals swapping in the same frame can drop the second on Android.
  const after = (fn: () => void): void => {
    setMenu(false);
    setTimeout(fn, 260);
  };

  /** Swap for good: the choices fit this routine's plan (equipment, sore areas, "never" list). */
  const onSwap = async (peId: string): Promise<void> => {
    const pe = routine?.exercises.find((x) => x.id === peId);
    const key = pe ? catalogKeys.get(pe.exerciseId) : null;
    if (!routine || !pe || !key) return;
    const ctx = await swapContextFor(id).catch(() => null);
    const exclude = routine.exercises.flatMap((x) => {
      const k = catalogKeys.get(x.exerciseId);
      return k ? [k] : [];
    });
    setSwapping({
      peId,
      name: pe.exercise.name,
      options: alternativesFor(key, {
        level: ctx?.level ?? 'intermediate',
        exclude,
        equipment: ctx?.equipment ?? 'gym',
        sore: ctx?.sore ?? [],
        avoid: ctx?.avoid ?? [],
      }),
    });
  };

  const onPickSwap = async (a: Alternative): Promise<void> => {
    const w = swapping;
    setSwapping(null);
    if (!w) return;
    try {
      const exerciseId = (await exerciseIdsForKeys([a.key])).get(a.key);
      if (!exerciseId) throw new Error('not in library');
      await replaceRoutineExercise(w.peId, exerciseId);
      reload();
    } catch (e) {
      if (e instanceof RoutineGoneError) return onGone(e);
      void tell('Could not swap', 'Please try again.');
    }
  };

  const onMoveMenu = (): void => {
    after(() => {
      void listFolders()
        .then((all) => {
          const others = all.filter((f) => !f.routines.some((r) => r.id === id));
          if (others.length === 0) void tell('No other folder', 'Make a folder on the Workout tab first.');
          else setMoveTo(others);
        })
        .catch(() => void tell('Could not load folders', 'Please try again.'));
    });
  };

  const onMoveTo = (f: Folder): void => {
    setMoveTo(null);
    void moveRoutine(id, f.id)
      .then(() => setFolderName(f.name))
      .catch((e: unknown) => {
        // R-721: moving a gym routine into the member's own folders counts as one of their own.
        if (showIfRoutineLimit(e, () => router.push('/plus'))) return;
        void tell('Could not move', 'Please try again.');
      });
  };

  const onStart = async (): Promise<void> => {
    commitNotes(); // R-1133: a typed note too
    commitName(); // RP-24: a pending rename is saved before the workout opens
    await runGuarded(
      starting,
      async () => {
        setStartError(null);
        const outcome = await startRoutine({
          // The workout is made from the saved routine, so the open edits are saved first (these never reject).
          pending: () => [...pendingSaves.current.keys()],
          hydrate,
          // LW-24: a workout already open is never a dead end: Resume it, or discard it and start this.
          ask: () => askAboutOpenWorkout(),
          start: (wanted) => startFromPlanDay(id, wanted),
          inFront: () => onPage.current,
          show: () => {
            onPage.current = false;
            showActiveWorkout(router);
          },
        });
        if (outcome === 'left') return 'left' as const;
        return undefined;
      },
      () => setStartError(START_FAILED),
    );
  };

  const saveErrorLine = saveError ? (
    <View style={{ gap: space.sm }}>
      <InlineError message="Couldn't save your last change. It is still shown here." />
      <GhostButton label="Try again" disabled={retryBusy} onPress={() => void retrySaves()} testID="routines-save-try-again" />
    </View>
  ) : null;

  return (
    <Screen
      scroll={false}
      title="Edit routine"
      subtitle={routine ? (folderName ? `${dayTypeLabel(routine.dayType)} · ${folderName}` : dayTypeLabel(routine.dayType)) : undefined}
      right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          {routine ? (
            <Pressable
              onPress={() => setMenu(true)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="More for this routine"
              style={{
                width: 42,
                height: 42,
                borderRadius: radius.pill,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: color.surfaceRaised,
                borderWidth: 1,
                borderColor: color.border,
              }}
              testID="routines-more-for-this-routine"
            >
              <Glyph name="more" size={20} color={color.inkSecondary} />
            </Pressable>
          ) : null}
        </View>
      }
      onBack={() => {
        commitNotes();
        commitName(); // RP-24
        onPage.current = false;
        goBack(router, '/workout');
      }}
    >
      {loading ? (
        <View style={{ gap: space.lg }}>
          <Skeleton width="100%" height={64} radius={radius.lg} />
          <Skeleton width="100%" height={120} radius={radius.lg} />
        </View>
      ) : !routine && loadFailed ? (
        <LoadError what="this routine" onRetry={retryLoad} />
      ) : !routine ? (
        <EmptyState icon="dumbbell" title="Routine not found" body="This routine may have been deleted." />
      ) : (
        <ScrollView
          ref={scrollRef}
          // R-1156: iPhone: room for the keyboard, and the box with the cursor stays above it (ui/useTypingRoom.ts).
          {...typing}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }}
        >
          {/* RP-15: a change that could not be saved stays on screen with Try again */}
          {saveErrorLine}

          {/* name */}
          <TextInput
            value={name}
            onChangeText={setName}
            maxLength={ROUTINE_NAME_MAX}
            onEndEditing={commitName}
            onBlur={commitName}
            placeholder="Routine name"
            placeholderTextColor={color.inkMuted}
            returnKeyType="done"
            style={{
              height: 52,
              paddingHorizontal: space.md,
              borderRadius: radius.md,
              backgroundColor: color.surfaceSunken,
              borderWidth: 1,
              borderColor: color.border,
              fontFamily: type.heading,
              fontSize: type.size.h3,
              color: color.ink,
            }}
          />

          {/* day type */}
          <View style={{ gap: space.sm }}>
            <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: color.inkMuted, letterSpacing: 0.4 }}>
              DAY TYPE
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {ROUTINE_DAY_TYPES.map((dt) => (
                <Chip
                  key={dt}
                  label={dayTypeLabel(dt)}
                  selected={routine.dayType === dt}
                  onPress={() => onDayType(dt)}
                />
              ))}
            </View>
          </View>

          {/* exercises */}
          {routine.exercises.length === 0 ? (
            <EmptyState
              icon="dumbbell"
              title="No exercises yet"
              body="Add exercises to build this routine."
            />
          ) : (
            <View style={{ gap: space.md }}>
              {routine.exercises.map((pe, index) => (
                <View
                  key={pe.id}
                  style={{
                    backgroundColor: color.surface,
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: color.border,
                    padding: space.lg,
                    gap: space.md,
                  }}
                >
                  <View style={{ gap: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                      {/* C3-28: two lines, so two similar presses are told apart at 360 dp / large text.
                          R-1352: the bin is the only button beside the name, so a long name stays whole. */}
                      <Text
                        numberOfLines={2}
                        style={{ flex: 1, fontFamily: type.heading, fontSize: type.size.sub, color: color.ink }}
                      >
                        {pe.exercise.name}
                      </Text>
                      <IconButton
                        icon="trash"
                        size={30}
                        tint={color.inkMuted}
                        onPress={() => onRemove(pe.id, pe.exercise.name)}
                        accessibilityLabel={`Remove ${pe.exercise.name}`}
                        testID="routines-remove"
                      />
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                      <View style={{ flex: 1, flexDirection: 'row', opacity: bodyParts ? 1 : 0 }}>
                        <Badge
                          label={bodyParts?.get(pe.exerciseId) ?? bodyPartLabel(null, pe.exercise.muscleGroup)}
                          tone="neutral"
                        />
                      </View>
                      <MoveBtn
                        dir="up"
                        disabled={index === 0}
                        onPress={() => onMove(index, -1)}
                        testID="routines-move-up"
                      />
                      <MoveBtn
                        dir="down"
                        disabled={index === routine.exercises.length - 1}
                        onPress={() => onMove(index, 1)}
                        testID="routines-move-down"
                      />
                      {catalogKeys.get(pe.exerciseId) ? (
                        <Pressable
                          onPress={() => void onSwap(pe.id)}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel={`Swap ${pe.exercise.name}`}
                          style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
                          testID="routines-swap"
                        >
                          <Glyph name="swap" size={18} color={color.accent} />
                        </Pressable>
                      ) : null}
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md, gap: space.lg }}>
                    <Stepper
                      label="Sets"
                      value={pe.targetSets}
                      onChange={(v) => void patchCounted(pe.id, 'sets', pe.targetSets, clamp(v, 1, MAX_ROUTINE_SETS), setsPatchFor(pe, clamp(v, 1, MAX_ROUTINE_SETS)))}
                      min={1}
                      max={MAX_ROUTINE_SETS}
                    />
                    {hasReps(logTypes.get(pe.exerciseId) ?? 'weight_reps') && choice !== 'goal' ? (
                      <Text
                        style={{ flex: 1, alignSelf: 'center', fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted }}
                      >
                        {(() => {
                          const r = rangeForRow(pe, pe.exercise, choice);
                          return `${r.repRangeMin}–${r.repRangeMax} reps, from Settings → More workout choices → How the app picks your next weight (${choiceName}).`;
                        })()}
                      </Text>
                    ) : hasReps(logTypes.get(pe.exerciseId) ?? 'weight_reps') ? (
                      <>
                        <Stepper
                          label="Rep min"
                          value={pe.repRangeMin}
                          onChange={(v) =>
                            void patchCounted(pe.id, 'reps', pe.repRangeMax, Math.max(pe.repRangeMax, clamp(v, 1, MAX_ROUTINE_REPS)), {
                              repRangeMin: clamp(v, 1, MAX_ROUTINE_REPS),
                              repRangeMax: Math.max(pe.repRangeMax, clamp(v, 1, MAX_ROUTINE_REPS)),
                            })
                          }
                          min={1}
                          max={MAX_ROUTINE_REPS}
                        />
                        <Stepper
                          label="Rep max"
                          value={pe.repRangeMax}
                          onChange={(v) =>
                            void patchCounted(pe.id, 'reps', pe.repRangeMax, clamp(v, pe.repRangeMin, MAX_ROUTINE_REPS), {
                              repRangeMax: clamp(v, pe.repRangeMin, MAX_ROUTINE_REPS),
                            })
                          }
                          min={pe.repRangeMin}
                          max={MAX_ROUTINE_REPS}
                        />
                      </>
                    ) : (
                      <Text
                        style={{
                          flex: 1,
                          alignSelf: 'center',
                          fontFamily: type.body,
                          fontSize: type.size.caption,
                          color: color.inkMuted,
                        }}
                      >
                        {logTypes.get(pe.exerciseId) === 'time'
                          ? 'Timed: the hold time grows from your previous workouts.'
                          : 'Distance: log how far, and how long.'}
                      </Text>
                    )}
                  </View>

                  {/* RP-19: warm-ups, this routine's rest, a superset with the next, a note */}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md, gap: space.lg, alignItems: 'flex-end' }}>
                    <Stepper
                      label="Warm-up sets"
                      value={setsOf(pe).filter((x) => x.type === 'warmup').length}
                      onChange={(v) => patchExercise(pe.id, warmupsPatchFor(pe, clamp(v, 0, 10)))}
                      min={0}
                      max={10}
                    />
                    <Pressable
                      onPress={() => setRestFor(pe.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Rest for ${pe.exercise.name}: ${pe.restSec != null ? fmtRest(pe.restSec) : rowRestSpoken(pe.exerciseId)}`}
                      style={{ flex: 1, gap: 4 }}
                      testID="routines-rest"
                    >
                      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: color.inkMuted, letterSpacing: 0.4 }}>REST</Text>
                      <View
                        style={{
                          height: 48,
                          borderRadius: radius.sm,
                          backgroundColor: color.surfaceSunken,
                          borderWidth: 1,
                          borderColor: color.border,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text style={{ fontFamily: type.monoBold, fontSize: type.size.body, color: pe.restSec != null ? color.ink : color.inkMuted }}>
                          {pe.restSec != null ? fmtRest(pe.restSec) : rowRestWord(pe.exerciseId)}
                        </Text>
                      </View>
                    </Pressable>
                  </View>
                  {index < routine.exercises.length - 1 ? (
                    <View style={{ flexDirection: 'row' }}>
                      <Chip
                        label={pe.supersetGroup != null && pe.supersetGroup === routine.exercises[index + 1].supersetGroup ? 'Superset with next' : 'Superset with next'}
                        selected={pe.supersetGroup != null && pe.supersetGroup === routine.exercises[index + 1].supersetGroup}
                        onPress={() => toggleSuperset(index)}
                      />
                    </View>
                  ) : null}
                  <TextInput
                    value={notes[pe.id] ?? pe.note ?? ''}
                    onChangeText={(t) => setNotes((n) => ({ ...n, [pe.id]: t }))}
                    onBlur={() => commitNote(pe.id)}
                    placeholder="Note (optional)"
                    placeholderTextColor={color.inkFaint}
                    accessibilityLabel={`Note for ${pe.exercise.name}`}
                    maxLength={500}
                    multiline
                    style={{
                      minHeight: 48,
                      paddingHorizontal: space.md,
                      paddingVertical: space.sm,
                      borderRadius: radius.sm,
                      backgroundColor: color.surfaceSunken,
                      borderWidth: 1,
                      borderColor: color.border,
                      fontFamily: type.body,
                      fontSize: type.size.sub,
                      color: color.ink,
                    }}
                  />
                </View>
              ))}
            </View>
          )}

          <GhostButton
            label="Add exercise"
            icon="plus"
            testID="routines-add-exercise"
            onPress={() => {
              commitNotes();
              commitName(); // persist a pending rename before we leave the field
              onPage.current = false;
              router.push(`/routines/add-exercise?dayId=${id}`);
            }}
          />

          <View style={{ gap: space.md, marginTop: space.sm }}>
            {isNew ? (
              <>
                {/* R-1133: here too, or a member at the end of a long routine sees only that nothing happened. */}
                {saveErrorLine}
                {/* F420: a new routine is saved first; Start is the second choice. */}
                <PrimaryButton
                  label="Save routine"
                  icon="check"
                  loading={savingNew}
                  disabled={routine.exercises.length === 0}
                  onPress={() => void onSaveNew()}
                  testID="routines-save-routine"
                />
                <GhostButton
                  label="Start routine"
                  icon="dumbbell"
                  disabled={routine.exercises.length === 0}
                  onPress={() => void onStart()}
                  testID="routines-start-routine"
                />
              </>
            ) : (
              <PrimaryButton
                label="Start routine"
                icon="dumbbell"
                disabled={routine.exercises.length === 0}
                onPress={() => void onStart()}
                testID="routines-start-routine"
              />
            )}
            <InlineError message={startError} />
          </View>
          <BubbleRoom />
        </ScrollView>
      )}

      {/* the routine's menu */}
      <TrackerSheet visible={menu} title={routine?.name ?? 'Routine'} onClose={() => setMenu(false)}>
        <View style={{ gap: 2 }}>
          {routine && routine.exercises.length > 0 ? (
            <SheetRow label="Share routine" leading={<Icon name="send" size={18} color={color.accent} />} onPress={() => after(() => setSharing(true))} />
          ) : null}
          <SheetRow label="Move to folder" leading={<Glyph name="list" size={18} color={color.accent} />} onPress={onMoveMenu} />
          <SheetRow label="Duplicate routine" leading={<Icon name="plus" size={18} color={color.accent} />} onPress={() => after(onDuplicate)} />
          <SheetRow label="Delete routine" danger leading={<Glyph name="trash" size={18} color={color.criticalText} />} onPress={() => after(onDelete)} />
        </View>
      </TrackerSheet>

      {/* move: every other folder, with its routine count */}
      <TrackerSheet visible={moveTo != null} title="Move to folder" onClose={() => setMoveTo(null)}>
        {/* Many folders on a small phone: the list scrolls inside the sheet. */}
        <ScrollView style={{ maxHeight: 360 }} nestedScrollEnabled contentContainerStyle={{ gap: 2 }}>
          {(moveTo ?? []).map((f) => (
            <SheetRow
              key={f.id}
              label={f.name}
              value={f.following ? `Your plan · ${countWord(f.routines.length, 'routine')}` : countWord(f.routines.length, 'routine')}
              leading={<Glyph name="list" size={18} color={color.accent} />}
              onPress={() => onMoveTo(f)}
            />
          ))}
        </ScrollView>
      </TrackerSheet>

      <SwapSheet
        visible={swapping != null}
        name={swapping?.name ?? ''}
        options={swapping?.options ?? []}
        note="In this routine from now on. Your sets and reps stay."
        onClose={() => setSwapping(null)}
        onPick={(a) => void onPickSwap(a)}
      />

      <FolderPickerSheet
        visible={dupTo != null}
        title="Where should the copy go?"
        folders={dupTo ?? []}
        onClose={() => setDupTo(null)}
        onPick={onDuplicateTo}
      />

      <RestPickerSheet
        visible={restFor != null}
        title="Rest in this routine"
        subtitle={restExercise?.exercise.name}
        value={restExercise?.restSec ?? null}
        defaultSec={restDefault}
        defaultWord={restUsual?.word ?? 'Default'}
        onClose={() => setRestFor(null)}
        onChoose={(sec) => {
          const peId = restFor;
          setRestFor(null);
          if (peId) patchExercise(peId, { restSec: sec });
        }}
      />

      <ShareRoutineSheet visible={sharing} folder={null} routines={routine ? [routine] : []} onClose={() => setSharing(false)} />
    </Screen>
  );
}

/** Up/down reorder button — the Icon set has no vertical chevron, so rotate the horizontal one. */
function MoveBtn({ dir, disabled, onPress, testID }: { dir: 'up' | 'down'; disabled: boolean; onPress: () => void; testID: string }) {
  return (
    <Pressable
      onPress={() => {
        if (!disabled) onPress();
      }}
      // UAT WP13: 48 dp to the finger (44 x 48 drawn + 2 each side); 30 x 30 + 6 was 42, and the
      // up and down arrows sit side by side, so the drawn box grows instead of a wider slop.
      hitSlop={2}
      accessibilityRole="button"
      accessibilityLabel={dir === 'up' ? 'Move up' : 'Move down'}
      style={{ width: 44, height: 48, alignItems: 'center', justifyContent: 'center' }}
      testID={testID}
    >
      <View style={{ transform: [{ rotate: dir === 'up' ? '-90deg' : '90deg' }] }}>
        <Icon name="chevron-right" size={20} color={disabled ? color.inkDisabled : color.inkMuted} />
      </View>
    </Pressable>
  );
}

function Stepper({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
}) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: color.inkMuted, letterSpacing: 0.4 }}>
        {label.toUpperCase()}
      </Text>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: 40,
          borderRadius: radius.sm,
          backgroundColor: color.surfaceSunken,
          borderWidth: 1,
          borderColor: color.border,
          paddingHorizontal: space.xs,
        }}
      >
        <StepBtn glyph="−" disabled={value <= min} onPress={() => onChange(value - 1)} label={`Decrease ${label}`} />
        <Text style={{ fontFamily: type.monoBold, fontSize: type.size.body, color: color.ink }}>{value}</Text>
        <StepBtn glyph="+" disabled={value >= max} onPress={() => onChange(value + 1)} label={`Increase ${label}`} />
      </View>
    </View>
  );
}

function StepBtn({
  glyph,
  onPress,
  disabled,
  label,
}: {
  glyph: string;
  onPress: () => void;
  disabled: boolean;
  label: string;
}) {
  return (
    <Pressable
      // 15 Oct 2026: buzz on a real tap, not on finger-down (a scroll over it buzzed too).
      onPress={() => {
        if (disabled) return;
        tap();
        onPress();
      }}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ width: 30, height: 30, alignItems: 'center', justifyContent: 'center' }}
      testID="routines-button-2"
    >
      <Text
        style={{
          fontFamily: type.monoBold,
          fontSize: type.size.h3,
          color: disabled ? color.inkDisabled : color.accent,
        }}
      >
        {glyph}
      </Text>
    </Pressable>
  );
}
