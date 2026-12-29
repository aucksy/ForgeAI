/**
 * Create a custom exercise — or edit one (`?id=`) — Phase 2.
 *
 * The form asks only what changes how the exercise is logged and counted: its name, how
 * it is logged (weight and reps, reps only, time…), the muscles it works (finer: front /
 * side / rear shoulders…), equipment, and the member's own photo or video. Body weight in
 * volume is offered only for bodyweight types. Library exercises opened here can only get
 * the member's own photo or video; their name, muscles and type stay the library's.
 * Once an exercise has logged sets its log type is fixed (the history was logged that way).
 * v0.28.0: opened from "Add exercise" inside a workout (`?for=workout&name=…`), the typed name
 * is filled in and Save adds the new exercise to the workout; a distance exercise is kept in
 * km (miles under "lb, miles") or metres.
 * 13 Oct 2026: opened from a routine's "Add exercise" (`?for=routine&dayId=…&name=…`), Save adds
 * the new exercise to that routine and goes back to it, as 'workout' does for a workout.
 * Audit Phase 4: the form guesses the main muscle, gear and type from the typed name (EX-08)
 * and Save says what is still missing; Edit opens with the exercise filled in, and if it
 * cannot be read says so — it never saves a copy as a new exercise (EX-19); a photo brought
 * back after Android closed the app returns to the exercise it was taken for (EX-13); every
 * save refreshes the exercise lists (EX-03).
 * R-572 (owner, 15 Nov 2026, "Yes go with A"): the long wall of chips became the name on top, one
 * "Details" card of rows (label left, value right; a tap opens a sheet that changes that one thing:
 * tracker/components/exerciseForm), one "Add photo or video" card whose + opens a sheet (gallery, photo,
 * video, Cancel), and Save pinned to the bottom of the screen, always in view. Every rule above stays.
 */
import { reachedLimit } from '@/cloud/limitsFlag';
import { explainLimit } from '@/cloud/limitsPrompt';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useDeferredValue, useEffect, useRef, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { IconButton, LoadError, PrimaryButton, Screen, Skeleton, askConfirm } from '@/components/ui';
import { useTypingRoom } from '@/components/ui/useTypingRoom';
import { SHEET_CLOSE_MS } from '@/components/ui/sheetClock';
import { getAllExercises } from '@/db/repos/exerciseRepo';
import { liftedWords, stepFor } from '@/lib/units';
import { useUnits } from '@/lib/useUnits';
import { color, radius, space, type } from '@/theme/tokens';
import type { Exercise } from '@/types/models';

import { MUSCLE_LABEL, type Muscle } from '@/tracker/catalog/muscles';
import { ChoiceSheet, DetailRows, MuscleSheet, type DetailRowSpec } from '@/tracker/components/exerciseForm/DetailRows';
import {
  alsoWorksText,
  groupsWithout,
  JOINT_WORDS,
  mediaWords,
  MUSCLE_GROUPS,
  NOT_PICKED,
  SHEET_WORDS,
} from '@/tracker/components/exerciseForm/formChoices';
import { MediaCard, MediaSheet, type MediaFrom } from '@/tracker/components/exerciseForm/MediaPicker';
import { incrementChoices, pickedIncrement, showWU } from '@/tracker/components/unitText';
import { createCustomExercise, setExerciseMedia, updateCustomExercise } from '@/tracker/db/customExercise';
import { exerciseHasSets, getTrackerExercise, type TrackerExercise } from '@/tracker/db/exerciseInfo';
import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';
import { exercisesChanged } from '@/tracker/store/exerciseListStore';
import { dropPickedOnClose, saveEnd } from '@/tracker/exerciseSaveEnd';
import { useMemberAccess } from '@/plan/memberPlanStore';
import { ownExercisesNow, ownLimitNoteNow } from '@/tracker/ownLimitNote';
import { guessFromName, missingForSave } from '@/tracker/services/exerciseGuess';
import { LOG_TYPE_LABEL, LOG_TYPES, type LogType } from '@/tracker/engine/logTypes';
import { CAMERA_MISSING_TEXT, GALLERY_FAILED_TEXT, cameraMissingFor } from '@/lib/cameraCheck';
import { tell } from '@/lib/tell';
import { addExerciseToRoutine } from '@/tracker/db/routineRepo';
import {
  deleteKeptMedia,
  keepPendingMedia,
  MAX_VIDEO_SEC,
  pickFromGallery,
  takeWithCamera,
  type PickedMedia,
} from '@/tracker/services/exerciseMedia';
import { BubbleRoom } from '@/components/BubbleRoom';
import { ScreenBottomHeld, usePinnedBarEnd } from '@/components/ui/Screen';

type Equipment = Exercise['equipment'];

const EQUIPMENTS: Equipment[] = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'other'];

const cap = (s: string): string => (s.length === 0 ? s : s.charAt(0).toUpperCase() + s.slice(1));
const norm = (s: string): string => s.toLowerCase().trim().replace(/\s+/g, ' ');

function defaultIncrement(eq: Equipment): number {
  switch (eq) {
    case 'machine':
      return 5;
    case 'bodyweight':
      return 1;
    default:
      return 2.5;
  }
}

const isBodyweightType = (t: LogType): boolean => t === 'reps' || t === 'weighted' || t === 'assisted';
const usesWeight = (t: LogType): boolean => t === 'weight_reps' || t === 'weighted' || t === 'assisted';

/** Which Details sheet is open (one at a time). */
type OpenSheet = 'type' | 'dist' | 'muscle' | 'equipment' | 'also' | 'bodyweight' | 'joints' | 'step' | 'media' | null;

function FieldLabel({ children }: { children: string }) {
  return <Text style={{ fontFamily: type.heading, fontSize: type.size.sub, color: color.inkSecondary }}>{children}</Text>;
}

export default function NewExerciseScreen() {
  const scrollRef = useRef<ScrollView>(null);
  const typing = useTypingRoom(scrollRef);
  const router = useRouter();
  // R-934: the phone's bottom bar room this page keeps itself (0 where the round button's strip holds it).
  // TF-030: the pinned bar ends flush on R-872's strip (it keeps its own gap); else above the bar.
  const barEnd = usePinnedBarEnd();
  const [open, setOpen] = useState<OpenSheet>(null);
  const params = useLocalSearchParams<{ id?: string | string[]; name?: string; for?: string; dayId?: string; with?: string }>();
  // A4 (13 Oct 2026 audit): exercises ticked in the workout's picker before Create, added with the new one.
  const withIds = typeof params.with === 'string' ? params.with.split(',').filter((s) => s !== '') : [];
  const editId = typeof params.id === 'string' ? params.id : params.id?.[0];
  const forWorkout = params.for === 'workout';
  // 13 Oct 2026: made from a routine's picker — Save puts it in that routine.
  const forRoutine = params.for === 'routine' && typeof params.dayId === 'string' && params.dayId !== '' ? params.dayId : null;
  // v0.27.0: the increment chips read kg or lb; the step is stored in kg.
  const units = useUnits();

  const [existing, setExisting] = useState<TrackerExercise | null>(null);
  // EX-19: in edit mode nothing shows (and nothing saves) until the exercise is read.
  const [editLoad, setEditLoad] = useState<'loading' | 'ready' | 'failed'>(editId ? 'loading' : 'ready');
  const [editAttempt, setEditAttempt] = useState(0);
  // EX-08: a guess fills a field only until the member picks it themselves.
  const touched = useRef({ muscle: false, equipment: false, type: false });
  const [guessedFrom, setGuessedFrom] = useState<string | null>(null);
  const [typeLocked, setTypeLocked] = useState(false);
  const [name, setName] = useState(() => (typeof params.name === 'string' ? params.name.trim().slice(0, 80) : ''));
  const [logType, setLogType] = useState<LogType>('weight_reps');
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [secondary, setSecondary] = useState<Muscle[]>([]);
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const [isCompound, setIsCompound] = useState(false);
  const [increment, setIncrement] = useState<number>(() => stepFor(2.5, units));
  const [countsBodyweight, setCountsBodyweight] = useState(false);
  const [distUnit, setDistUnit] = useState<'km' | 'm'>('km');
  const [media, setMedia] = useState<PickedMedia | null>(null);
  const [saving, setSaving] = useState(false);
  // A picked file is being copied in: buttons and Save wait for it.
  const [mediaBusy, setMediaBusy] = useState(false);
  const savingRef = useRef(false);
  /** R-702: the exercise was created or updated in this visit (the clean-up keeps its files; busy never clears). */
  const savedRef = useRef(false);
  // R-702 G5 review: the saved exercise's id (to open it when there is no screen to go back to), and whether the
  // screen has closed while a save was still running.
  const savedIdRef = useRef<string | null>(null);
  const goneRef = useRef(false);
  /** Files picked during this visit — deleted again if the member leaves without saving. */
  const pickedHere = useRef<string[]>([]);
  /** A photo or video brought back after Android closed the app wins over the saved one. */
  const recovered = useRef(false);

  const isLibrary = existing?.catalogKey != null;

  useEffect(() => {
    if (!editId) return;
    let alive = true;
    setEditLoad('loading');
    void Promise.all([getTrackerExercise(editId), exerciseHasSets(editId).catch(() => true)]).then(([ex, used]) => {
      if (!alive) return;
      if (!ex) {
        setEditLoad('failed');
        return;
      }
      setEditLoad('ready');
      setExisting(ex);
      setTypeLocked(used);
      setName(ex.name);
      setLogType(ex.logType);
      setMuscle(ex.muscles.primary[0] ?? null);
      setSecondary(ex.muscles.secondary);
      setEquipment(ex.equipment);
      setIsCompound(ex.isCompound);
      setIncrement(ex.incrementKg);
      setCountsBodyweight(ex.bwShare > 0);
      setDistUnit(ex.distUnit === 'm' ? 'm' : 'km');
      if (!recovered.current) setMedia(ex.mediaUri && ex.mediaType ? { uri: ex.mediaUri, type: ex.mediaType } : null);
    }, () => {
      if (alive) setEditLoad('failed');
    });
    return () => {
      alive = false;
    };
  }, [editId, editAttempt]);

  // EX-08: guess the muscle, gear and type from the name while the member types (a new
  // exercise only; what they pick themselves is never overwritten).
  const guessName = useDeferredValue(name);
  // Review fix (search speed): the guess searches the whole library, so it follows the typing a
  // beat behind (useDeferredValue) instead of holding up each letter.
  useEffect(() => {
    if (editId) return;
    const g = guessFromName(guessName);
    if (!touched.current.muscle) setMuscle(g.muscle);
    if (!touched.current.equipment && g.equipment !== equipment) {
      setEquipment(g.equipment);
      if (g.equipment) setIncrement(stepFor(defaultIncrement(g.equipment), units));
    }
    if (!touched.current.type && !typeLocked) setLogType(g.logType ?? 'weight_reps');
    setGuessedFrom(g.from);
    // Only the name drives the guess.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guessName, editId]);

  // Leaving without saving: drop files copied in during this visit (kept while a save still runs; that save's own
  // end deletes them if it saves nothing, R-702 G5 review).
  useEffect(
    () => () => {
      goneRef.current = true;
      if (dropPickedOnClose(savedRef.current, savingRef.current)) for (const uri of pickedHere.current) void deleteKeptMedia(uri);
    },
    [],
  );

  // R-702 H1 (18a): a new exercise at the free limit says so at the top, before the member types (Save still asks).
  // R-702 G5 review: read again when the plan changes (bought on /plus and back, or the kept plan loading late), so the
  // line never says "On Basic you can have 7" while Save would save the 8th.
  const [limitNote, setLimitNote] = useState<string | null>(null);
  const access = useMemberAccess();
  useEffect(() => {
    if (editId || access.all) {
      setLimitNote(null);
      return;
    }
    let alive = true;
    void ownLimitNoteNow().then((t) => {
      if (alive) setLimitNote(t);
    });
    return () => {
      alive = false;
    };
  }, [editId, access.all, access.why]);

  // Phase 3 review: a photo or video taken while Android closed the app behind the camera
  // comes back into the form (before, it was lost; the rest of the form starts over).
  useEffect(() => {
    let alive = true;
    keepPendingMedia(editId ?? 'new')
      .then((m) => {
        if (!m) return;
        if (!alive) return void deleteKeptMedia(m.uri);
        pickedHere.current.push(m.uri);
        recovered.current = true;
        setMedia(m);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const pickEquipment = (eq: Equipment): void => {
    touched.current.equipment = true;
    setEquipment(eq);
    setIncrement(stepFor(defaultIncrement(eq), units));
  };

  const pickType = (t: LogType): void => {
    if (typeLocked) return;
    touched.current.type = true;
    setLogType(t);
    if (isBodyweightType(t) && !isBodyweightType(logType)) {
      setEquipment((cur) => cur ?? 'bodyweight');
      setCountsBodyweight(/pull|chin|dip|muscle/i.test(name));
    }
  };

  const toggleSecondary = (m: Muscle): void => {
    setSecondary((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]));
  };

  const addMedia = async (from: 'gallery' | 'photo' | 'video'): Promise<void> => {
    if (mediaBusy) return;
    setMediaBusy(true);
    // R-878 G5: "No camera" says choose from the gallery, so its button opens the gallery.
    let thenGallery = false;
    try {
      // EX-13: the pick is noted for THIS exercise ("new" for a new one).
      const target = editId ?? 'new';
      const picked = from === 'gallery' ? await pickFromGallery(target) : await takeWithCamera(from === 'video' ? 'video' : 'image', target);
      if (!picked) return;
      pickedHere.current.push(picked.uri);
      setMedia(picked);
    } catch (e) {
      const why = e instanceof Error ? e.message : '';
      // R-878: no camera on this phone is a phone fact: an info line and the gallery way.
      // R-878 G5: only a camera pick can be "no camera"; a failed gallery pick has its own line.
      const missing = why !== 'camera-denied' && cameraMissingFor(from, e);
      if (missing) {
        console.log('[ForgeInfo] exercise media: no camera on this phone', e);
        // Nothing is being added while the sheet is up (rel-r878-c2's profile twin).
        setMediaBusy(false);
        thenGallery = await askConfirm({ title: 'No camera', body: CAMERA_MISSING_TEXT, confirmLabel: 'Choose from gallery', cancelLabel: 'Close' });
      } else {
        void tell(
          'Could not add it',
          why === 'camera-denied'
            ? 'MettleUp needs the camera for this. You can allow it in your phone settings, or choose from your gallery.'
            : why === 'video-too-long'
              ? `Pick a video of ${MAX_VIDEO_SEC} seconds or less — one or two reps is plenty.`
              : why === 'video-too-big'
                ? 'That video is too large. Pick a shorter one.'
                : from === 'gallery'
                  ? GALLERY_FAILED_TEXT
                  : 'Something went wrong. Please try again.',
        );
      }
    } finally {
      setMediaBusy(false);
    }
    if (thenGallery) void addMedia('gallery');
  };

  // R-572: the photo sheet slides away first; then the gallery or the camera opens (as Edit profile).
  const pickMediaFrom = (from: MediaFrom): void => {
    setOpen(null);
    setTimeout(() => void addMedia(from), SHEET_CLOSE_MS);
  };

  // Never while a picked file is still being copied in (the save would miss it).
  // EX-08: what still stops Save, said on the button ("Pick a main muscle").
  const missing = isLibrary ? null : missingForSave({ name, muscle, equipment });
  const canSave = editLoad === 'ready' && missing == null && !saving && !mediaBusy;

  const onSave = async (): Promise<void> => {
    if (savingRef.current) return;
    const trimmed = name.trim();
    savingRef.current = true;
    setSaving(true);
    const before = existing?.mediaUri ?? null;
    // Picked-then-replaced files from this visit are not kept.
    const dropUnused = async (): Promise<void> => {
      for (const uri of pickedHere.current) if (uri !== media?.uri) await deleteKeptMedia(uri);
    };
    try {
      // EX-19: an edit whose exercise could not be read never saves as a new exercise.
      if (editId && !existing) throw new Error('not-loaded');
      if (existing && isLibrary) {
        await setExerciseMedia(existing.id, { uri: media?.uri ?? null, type: media?.type ?? null });
        savedRef.current = true;
        savedIdRef.current = existing.id;
      } else {
        if (!trimmed || muscle === null || equipment === null) throw new Error('incomplete');
        // Exact (case/space-insensitive) name-collision guard only — NOT the fuzzy
        // findExerciseByName matcher, which would block valid distinct names
        // (e.g. "Bulgarian Split Squat" when "Squat" exists).
        const all = await getAllExercises();
        const clash = all.find((e) => norm(e.name) === norm(trimmed) && e.id !== existing?.id) ?? null;
        if (clash) {
          savingRef.current = false;
          setSaving(false);
          // v0.28.1: made for a workout, the one already there goes into that workout instead.
          const addClash = async (): Promise<void> => {
            const ex = await getTrackerExercise(clash.id).catch(() => null);
            if (ex && useActiveWorkout.getState().active) {
              await useActiveWorkout.getState().addExercise(ex);
              router.dismissTo('/session/active');
            } else router.replace({ pathname: '/exercise/[id]', params: { id: clash.id } });
          };
          const addClashToRoutine = async (dayId: string): Promise<void> => {
            try {
              await addExerciseToRoutine(dayId, clash.id);
              router.dismissTo({ pathname: '/routines/[id]', params: { id: dayId } });
            } catch {
              void tell('Could not add exercise', 'Please try again.');
            }
          };
          void askConfirm({
            title: 'Already in your library',
            body: `"${clash.name}" already exists.`,
            confirmLabel: forWorkout ? 'Add it to the workout' : forRoutine ? 'Add it to the routine' : 'Open it',
          }).then((ok) => {
            if (!ok) return;
            if (forWorkout) void addClash();
            else if (forRoutine) void addClashToRoutine(forRoutine);
            else router.replace({ pathname: '/exercise/[id]', params: { id: clash.id } });
          });
          return;
        }
        const input = {
          name: trimmed,
          logType,
          muscles: { primary: [muscle], secondary: secondary.filter((m) => m !== muscle) },
          equipment,
          isCompound,
          incrementKg: increment,
          countsBodyweight,
          distUnit,
        };
        const m = { uri: media?.uri ?? null, type: media?.type ?? null };
        if (existing) {
          await updateCustomExercise(existing.id, input, m, typeLocked);
          savedRef.current = true;
          savedIdRef.current = existing.id;
        } else {
          // #43: the free plan's limit (switched off at launch; gym members never meet it).
          if (await reachedLimit('customExercises')) {
            // R-702: Save stays busy while the pop-up is open, then works again (router.push keeps this form open).
            // R-708: the pop-up heading names the member's real count, as the line above Name does.
            await explainLimit('customExercises', () => router.push('/plus'), await ownExercisesNow());
            savingRef.current = false;
            setSaving(false);
            return;
          }
          const id = await createCustomExercise(input, m);
          savedRef.current = true;
          savedIdRef.current = id;
          exercisesChanged();
          await dropUnused();
          if (forWorkout) {
            // Straight into the workout it was made for (the picker under this screen goes too).
            const made = await getTrackerExercise(id);
            if (made && useActiveWorkout.getState().active) {
              const ticked = (await Promise.all(withIds.map((x) => getTrackerExercise(x).catch(() => null)))).filter(
                (e): e is NonNullable<typeof e> => e != null,
              );
              if (ticked.length > 0) await useActiveWorkout.getState().addExercises([...ticked, made]);
              else await useActiveWorkout.getState().addExercise(made);
              router.dismissTo('/session/active');
              return;
            }
            // The workout was closed meanwhile: show the new exercise instead of an empty workout.
          }
          if (forRoutine) {
            // Straight into the routine it was made for, back on the routine (the picker goes too).
            const added = await addExerciseToRoutine(forRoutine, id).then(
              () => true,
              () => false,
            );
            router.dismissTo({ pathname: '/routines/[id]', params: { id: forRoutine } });
            // Saved either way; a failed add says so (the routine's own "Add exercise" finds it).
            if (!added) void tell('Saved, but not added', `${trimmed} is in your library. Add it to the routine from "Add exercise".`);
            return;
          }
          router.replace({ pathname: '/exercise/[id]', params: { id } });
          return;
        }
      }
      exercisesChanged();
      // The old file is no longer used by anything.
      if (before && before !== media?.uri) await deleteKeptMedia(before);
      await dropUnused();
      router.back();
    } catch (err) {
      // R-702: once the exercise exists, a later step that fails (fetching it back, adding it to the workout) logs
      // and leaves like a normal save; "Could not save" only for a save that created nothing.
      const end = saveEnd({ saved: savedRef.current, error: true, limit: false, forWorkout });
      if (end.log) console.warn('[exercise] save failed', savedRef.current ? 'after the exercise was created' : '', err);
      if (end.leaveBack) {
        // R-702 G5 review: with no screen to go back to (opened from a link), open the saved exercise instead.
        try {
          if (router.canGoBack()) router.back();
          else if (savedIdRef.current) router.replace({ pathname: '/exercise/[id]', params: { id: savedIdRef.current } });
        } catch (navErr) {
          console.warn('[exercise] could not leave after saving', navErr);
        }
      }
      if (end.tellSavedNotAdded) void tell('Saved, but not added', `${trimmed} is in your library, but it is not in your workout yet. Tap "Add exercise" to add it.`);
      if (end.clearBusy) {
        savingRef.current = false;
        setSaving(false);
        // The screen closed while this save ran and nothing was saved: its picked files go now.
        if (goneRef.current) for (const uri of pickedHere.current) void deleteKeptMedia(uri);
      }
      if (end.tellCouldNotSave) void tell('Could not save', 'Something went wrong saving the exercise. Please try again.');
    }
  };

  const title = existing ? (isLibrary ? 'Your photo or video' : 'Edit exercise') : editId ? 'Edit exercise' : 'New exercise';

  if (editId && editLoad !== 'ready') {
    return (
      <Screen title={title} right={<IconButton icon="close" onPress={() => router.back()} accessibilityLabel="Close" testID="new-close" />}>
        {editLoad === 'failed' ? (
          <LoadError what="this exercise" onRetry={() => setEditAttempt((n) => n + 1)} />
        ) : (
          <View style={{ gap: space.lg }}>
            <Skeleton width="100%" height={46} />
            <Skeleton width="100%" height={96} />
            <Skeleton width="100%" height={140} />
          </View>
        )}
        <BubbleRoom />
      </Screen>
    );
  }

  // R-572: the Details rows. Rows that do not apply keep today's rules: the distance unit only for
  // distance types, body weight only for body-weight types, joints and the weight step only with weight.
  const steps = incrementChoices(units);
  const stepAt = pickedIncrement(increment, units);
  const distLabel = units === 'imperial' ? 'Miles' : 'Kilometres';
  const bwLabel = `Body weight in ${liftedWords(units)}`;
  const words = mediaWords(MAX_VIDEO_SEC, isLibrary);
  const close = (): void => setOpen(null);

  const rows: DetailRowSpec[] = [
    { kind: 'type', label: 'How you log it', value: LOG_TYPE_LABEL[logType], locked: typeLocked, onPress: () => setOpen('type') },
    ...(logType === 'distance' || logType === 'time_distance'
      ? [{ kind: 'dist', label: 'Distance in', value: distUnit === 'm' ? 'Metres' : distLabel, onPress: () => setOpen('dist') }]
      : []),
    {
      kind: 'muscle',
      label: 'Main muscle',
      value: muscle ? MUSCLE_LABEL[muscle] : NOT_PICKED,
      missing: muscle == null,
      onPress: () => setOpen('muscle'),
    },
    {
      kind: 'equipment',
      label: 'Equipment',
      value: equipment ? cap(equipment) : NOT_PICKED,
      missing: equipment == null,
      onPress: () => setOpen('equipment'),
    },
    { kind: 'also', label: 'Also works', value: alsoWorksText(secondary, muscle), onPress: () => setOpen('also') },
    ...(isBodyweightType(logType)
      ? [{ kind: 'bodyweight', label: bwLabel, value: countsBodyweight ? 'Counts' : "Doesn't count", onPress: () => setOpen('bodyweight') }]
      : []),
    ...(usesWeight(logType)
      ? [
          {
            kind: 'joints',
            label: 'Joints it moves',
            value: isCompound ? JOINT_WORDS.several.row : JOINT_WORDS.one.row,
            onPress: () => setOpen('joints'),
          },
          {
            kind: 'step',
            label: 'Weight goes up by',
            value: stepAt >= 0 ? steps[stepAt].label : showWU(increment, units, 2),
            onPress: () => setOpen('step'),
          },
        ]
      : []),
  ];

  return (
    <Screen scroll={false} title={title} right={<IconButton icon="close" onPress={() => router.back()} accessibilityLabel="Close" testID="new-close-2" />}>
      {/* R-934: this list ends above the pinned bar, which keeps the phone's bottom bar clear itself. */}
      <ScreenBottomHeld.Provider value>
      <ScrollView
        ref={scrollRef}
        // R-1156: iPhone: room for the keyboard, and the box with the cursor stays above it (ui/useTypingRoom.ts).
        {...typing}
        style={{ flex: 1, marginHorizontal: -space.screenX }}
        contentContainerStyle={{ paddingHorizontal: space.screenX, paddingBottom: space.xl, gap: space.xl }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {isLibrary ? (
          <Text style={{ fontFamily: type.body, fontSize: type.size.body, lineHeight: 21, color: color.inkSecondary }}>
            {existing?.name} comes from the exercise library. You can add your own photo or video of it here.
          </Text>
        ) : (
          <>
            {limitNote && !editId ? (
              <Text testID="own-limit-note" style={{ fontFamily: type.body, fontSize: type.size.body, lineHeight: 21, color: color.inkSecondary }}>
                {limitNote}
              </Text>
            ) : null}
            {/* name */}
            <View style={{ gap: space.sm }}>
              <FieldLabel>Name</FieldLabel>
              <View
                style={{
                  minHeight: 52,
                  paddingHorizontal: space.lg,
                  justifyContent: 'center',
                  borderRadius: radius.md,
                  backgroundColor: color.surfaceSunken,
                  borderWidth: 1,
                  borderColor: color.border,
                }}
              >
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="e.g. Incline Bench Press"
                  placeholderTextColor={color.inkMuted}
                  autoCorrect={false}
                  accessibilityLabel="Exercise name"
                  style={{ fontFamily: type.bodySemi, fontSize: type.size.body + 1, color: color.ink, paddingVertical: space.sm }}
                />
              </View>
              {guessedFrom && !existing ? (
                <Text style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted }}>
                  Muscle, gear and type filled in like {guessedFrom}. Change anything that is different.
                </Text>
              ) : null}
            </View>

            {/* the details: one row each, a tap opens its sheet */}
            <View style={{ gap: space.sm }}>
              <FieldLabel>Details</FieldLabel>
              <DetailRows rows={rows} />
              {typeLocked ? (
                <Text style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted }}>
                  This exercise already has logged sets, so how it is logged stays the same.
                </Text>
              ) : null}
            </View>
          </>
        )}

        {/* the member's own photo or video */}
        <View style={{ gap: space.sm }}>
          {isLibrary ? null : <FieldLabel>Your photo or video</FieldLabel>}
          <MediaCard media={media} busy={mediaBusy} words={words} onOpen={() => setOpen('media')} onRemove={() => setMedia(null)} />
        </View>
        <BubbleRoom />
      </ScrollView>
      </ScreenBottomHeld.Provider>

      {/* R-572: Save stays pinned to the bottom, always in view. */}
      <View
        style={{
          marginHorizontal: -space.screenX,
          paddingHorizontal: space.screenX,
          paddingTop: space.md,
          paddingBottom: barEnd,
          borderTopWidth: 1,
          borderTopColor: color.border,
          backgroundColor: color.bg,
        }}
      >
        <PrimaryButton
          label={missing ?? (existing ? 'Save changes' : forWorkout ? 'Save and add to workout' : 'Save exercise')}
          icon="check"
          loading={saving}
          disabled={!canSave}
          onPress={() => void onSave()}
          testID="new-save"
        />
      </View>

      {isLibrary ? null : (
        <>
          <ChoiceSheet
            kind="type"
            visible={open === 'type'}
            title="How you log it"
            line={SHEET_WORDS.type}
            choices={LOG_TYPES.map((t) => ({ key: t, label: LOG_TYPE_LABEL[t] }))}
            value={logType}
            onPick={(t) => {
              pickType(t);
              close();
            }}
            onClose={close}
          />
          <ChoiceSheet
            kind="dist"
            visible={open === 'dist'}
            title="Distance in"
            line={SHEET_WORDS.dist}
            choices={[
              { key: 'km', label: distLabel },
              { key: 'm', label: 'Metres' },
            ]}
            value={distUnit}
            onPick={(u) => {
              setDistUnit(u);
              close();
            }}
            onClose={close}
          />
          <MuscleSheet
            kind="muscle"
            visible={open === 'muscle'}
            title="Main muscle"
            line={SHEET_WORDS.muscle}
            groups={MUSCLE_GROUPS}
            picked={muscle ? [muscle] : []}
            onPick={(m) => {
              touched.current.muscle = true;
              setMuscle(m);
              close();
            }}
            onClose={close}
          />
          <ChoiceSheet
            kind="equipment"
            visible={open === 'equipment'}
            title="Equipment"
            line={SHEET_WORDS.equipment}
            choices={EQUIPMENTS.map((eq) => ({ key: eq, label: cap(eq) }))}
            value={equipment}
            onPick={(eq) => {
              pickEquipment(eq);
              close();
            }}
            onClose={close}
          />
          <MuscleSheet
            kind="also"
            multi
            visible={open === 'also'}
            title="Also works"
            line={SHEET_WORDS.also}
            groups={groupsWithout(muscle)}
            picked={secondary}
            onPick={toggleSecondary}
            onClose={close}
          />
          <ChoiceSheet
            kind="bodyweight"
            visible={open === 'bodyweight'}
            title={bwLabel}
            line={SHEET_WORDS.bodyweight}
            choices={[
              { key: 'yes', label: 'Counts (pull-up, dip)' },
              { key: 'no', label: "Doesn't count" },
            ]}
            value={countsBodyweight ? 'yes' : 'no'}
            onPick={(k) => {
              setCountsBodyweight(k === 'yes');
              close();
            }}
            onClose={close}
          />
          <ChoiceSheet
            kind="joints"
            visible={open === 'joints'}
            title="Joints it moves"
            line={SHEET_WORDS.joints}
            choices={[
              { key: 'one', label: JOINT_WORDS.one.choice, detail: JOINT_WORDS.one.detail },
              { key: 'several', label: JOINT_WORDS.several.choice, detail: JOINT_WORDS.several.detail },
            ]}
            value={isCompound ? 'several' : 'one'}
            onPick={(k) => {
              setIsCompound(k === 'several');
              close();
            }}
            onClose={close}
          />
          <ChoiceSheet
            kind="step"
            visible={open === 'step'}
            title="Weight goes up by"
            line={SHEET_WORDS.step}
            choices={steps.map((c, i) => ({ key: String(i), label: c.label }))}
            value={stepAt >= 0 ? String(stepAt) : null}
            onPick={(k) => {
              const c = steps[Number(k)];
              if (c) setIncrement(c.kg);
              close();
            }}
            onClose={close}
          />
        </>
      )}
      <MediaSheet visible={open === 'media'} hasMedia={media != null} words={words} onPick={pickMediaFrom} onClose={close} />
    </Screen>
  );
}
