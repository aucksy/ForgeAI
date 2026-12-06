/**
 * Mid-workout exercise picker (full-screen over the active workout).
 *
 * LW-15: tick SEVERAL exercises, then one "Add 3" — with the last few workouts' exercises
 * first under "Recent". A failed add says so and the list keeps working (EX-10).
 * LW-31: with `?swap=<card key>` it is the "Swap exercise" picker for any exercise (custom
 * ones too): one tap swaps it for this workout only.
 * 13 Oct 2026: "Create" in the top bar, always (Hevy's), with the search text as the new
 * exercise's name; Save adds it to this workout. Not in the swap picker.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { IconButton, PrimaryButton, Screen } from '@/components/ui';
import { ADD_EXERCISE_FAILED, navigateOnce, runGuarded } from '@/lib/guardedAction';
import { space } from '@/theme/tokens';

import { ExercisePickerList } from '@/tracker/components/ExercisePickerList';
import { HeaderCreateButton } from '@/tracker/components/HeaderCreateButton';
import type { TrackerExercise } from '@/tracker/db/exerciseInfo';
import { getRecentExerciseIds } from '@/tracker/db/recentExercises';
import { buttonLabel, pickerTitleHidden } from '@/tracker/lib/narrowWindow';
import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';
import { ScreenBottomHeld, usePinnedBarEnd } from '@/components/ui/Screen';

const SWAP_FAILED = "Couldn't swap it. Try again.";

export default function AddExerciseScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ swap?: string }>();
  const swapKey = typeof params.swap === 'string' && params.swap ? params.swap : null;
  const swapName = useActiveWorkout((s) => (swapKey ? s.exercises.find((e) => e.key === swapKey)?.name ?? null : null));
  const addExercises = useActiveWorkout((s) => s.addExercises);
  const swapExercise = useActiveWorkout((s) => s.swapExercise);
  // Guard against a rapid double-tap adding twice + popping past the active screen.
  const busy = useRef(false);
  // EX-18: a double tap on "Create …" opens one form, not two.
  const nav = useRef(false);
  // EX-10: a failed add says so and the picker keeps working (the guard is always released).
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<TrackerExercise[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [typed, setTyped] = useState('');
  // 13 Oct 2026 audit (A4): the exercises already ticked go along ("with"), so the form adds them
  // with the new one on Save — Create used to drop them silently. Backing out of the form keeps
  // them ticked here.
  const create = (name: string): void => {
    const withIds = picked.map((p) => p.id).join(',');
    navigateOnce(nav, () =>
      router.push({ pathname: '/library/new', params: { for: 'workout', name: name.trim(), ...(withIds ? { with: withIds } : {}) } }),
    );
  };

  useEffect(() => {
    let alive = true;
    // A failed read just means no Recent band.
    getRecentExerciseIds()
      .then((ids) => {
        if (alive) setRecent(ids);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const isMarked = useCallback((ex: TrackerExercise) => picked.some((p) => p.id === ex.id), [picked]);

  const onSelect = (ex: TrackerExercise): void => {
    if (swapKey) {
      void runGuarded(
        busy,
        async () => {
          setError(null);
          if (!(await swapExercise(swapKey, ex))) throw new Error('card gone');
          router.back();
          return 'left' as const;
        },
        () => setError(SWAP_FAILED),
      );
      return;
    }
    setError(null);
    setPicked((cur) => (cur.some((p) => p.id === ex.id) ? cur.filter((p) => p.id !== ex.id) : [...cur, ex]));
  };

  const onAdd = (): void => {
    if (picked.length === 0) return;
    void runGuarded(
      busy,
      async () => {
        setError(null);
        await addExercises(picked);
        router.back();
        return 'left' as const;
      },
      () => setError(ADD_EXERCISE_FAILED),
    );
  };

  const n = picked.length;
  // R-705 (19g): forced sideways at large text the page title broke one piece per line and left the list no
  // room; there the list (its rows read "Select" or "Swap to") says enough. Create and Close stay.
  const { height: winH, fontScale } = useWindowDimensions();
  // TF-030: the title goes in any short window (split screen at text 1.0 too), not only at large text.
  const tight = pickerTitleHidden(winH);
  // R-705 (19g): the screen does not pad for the system bar when it does not scroll, so the button sat under it (as plan/avoid).
  // R-934: the phone's bottom bar room this page keeps itself (0 where the round button's strip holds it).
  // TF-030: the pinned bar ends flush on R-872's strip (it keeps its own gap); else above the bar.
  const barEnd = usePinnedBarEnd();
  const outerHeld = useContext(ScreenBottomHeld);
  // R-705 (19g): the same one-line rule as Finish. At large text sideways "Pick exercises to add" took three lines
  // and left the list 35 dp (run 46373203902); there it reads "+ Add" (still off until one is picked), the long words spoken.
  const [barW, setBarW] = useState(0);
  const addLong = n === 0 ? 'Pick exercises to add' : `Add ${n}`;
  return (
    <Screen
      scroll={false}
      title={tight ? undefined : swapKey ? 'Swap exercise' : 'Add exercise'}
      subtitle={tight ? undefined : swapKey ? (swapName ? `Instead of ${swapName}, for this workout only` : 'For this workout only') : undefined}
      right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
          {swapKey ? null : <HeaderCreateButton onPress={() => create(typed)} />}
          <IconButton icon="close" onPress={() => router.back()} accessibilityLabel="Close" testID="add-exercise-close" />
        </View>
      }
    >
      {/* R-934: this list ends above the pinned bar, which keeps the phone's bottom bar clear itself. */}
      <ScreenBottomHeld.Provider value={swapKey ? outerHeld : true}>
        <ExercisePickerList
          error={error}
          recentIds={recent}
          actionLabel={swapKey ? 'Swap to' : 'Select'}
          markedLabel="Unselect"
          isMarked={swapKey ? undefined : isMarked}
          onSelect={onSelect}
          // v0.28.0: not in the list? Make it here (the form adds it to this workout on Save).
          onCreate={swapKey ? undefined : create}
          onQueryChange={setTyped}
        />
      </ScreenBottomHeld.Provider>
      {swapKey ? null : (
        <View
          style={{ paddingTop: space.sm, paddingBottom: barEnd }}
          onLayout={(e) => setBarW(Math.round(e.nativeEvent.layout.width))}
        >
          <PrimaryButton
            label={buttonLabel(addLong, barW, fontScale)}
            accessibilityLabel={addLong}
            icon="plus"
            disabled={n === 0}
            onPress={onAdd}
            testID="add-exercise-add"
          />
        </View>
      )}
    </Screen>
  );
}
