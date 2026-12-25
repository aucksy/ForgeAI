/**
 * F438 part B (task 4.2, design D6): "Monday’s workout" on the Workout tab, right under "New routine" and "Find a
 * plan". A member with no routines of their own who finished a workout without saving it sees that workout here:
 * its exercises' pictures (up to 6, then "+n"), "Do it again" (the remembered empty workout, R-436) and "Save as
 * routine" (makes the routine in "My routines" and remembers the workout's day for "You did these exercises on ...").
 * Hidden while a workout is open and during the demo.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { Card, GhostButton, PrimaryButton } from '@/components/ui';
import { toISO } from '@/lib/date';
import { tap } from '@/lib/haptics';
import { tell } from '@/lib/tell';
import { useHeldValue } from '@/lib/useHeldValue';
import { useOnboarding } from '@/onboarding/store/onboardingStore';
import { countOwnRoutines } from '@/plan/routineLimit';
import { showIfRoutineLimit } from '@/plan/routineLimitPrompt';
import { color, space, type } from '@/theme/tokens';

import { getTrackerExercisesByIds } from '../db/exerciseInfo';
import { createRoutineFromWorkout } from '../db/routineRepo';
import { readRemembered, type RememberedWorkout } from '../services/emptyWorkoutMemory';
import { timeOfDayName } from '../services/finishCheck';
import { routineNameForDone } from '../services/finishSaveChoice';
import { markSavedFrom, notSavedTitle } from '../services/routineFromWorkout';
import { ExerciseThumb } from './ExerciseThumb';

/** Pictures shown in the row before "+n". */
export const NOT_SAVED_PICTURES = 6;

type Pic = { id: string; name: string; catalogKey: string | null; mediaUri: string | null; mediaType: 'image' | 'video' | null };

export function NotSavedCard({
  active,
  wait = false,
  open,
  refreshKey,
  onStartEmpty,
  onSaved,
  onOpenPlus,
  onShows,
  onRead,
}: {
  /** A workout (or an edit) is open: the card hides. */
  active: boolean;
  /** R-1287: the routines are not on the page yet: this card comes with them, not before them. */
  wait?: boolean;
  /** R-1287: this visit's first picture is drawn: a late answer waits for the next visit. */
  open: boolean;
  /** Read again when this changes (the tab's own refresh). */
  refreshKey: number;
  /** "Do it again": the tab's "Start empty workout" (it fills in the remembered exercises). */
  onStartEmpty: () => void;
  /** A routine was saved: the tab reads its routines again. */
  onSaved: () => void;
  /** The Basic limit pop-up's "MettleUp Plus" button. */
  onOpenPlus: () => void;
  /** Tells the tab whether the card is up (it takes the place of the empty line). */
  onShows?: (shows: boolean) => void;
  /** R-1287: false when its reads begin, true when they ended (the first picture gives them a moment). */
  onRead?: (done: boolean) => void;
}) {
  const demo = useOnboarding((s) => s.demo);
  /** `asked`: the answer to a change made on this page, which shows at once. */
  const [answer, setAnswer] = useState<{ found: { w: RememberedWorkout; pics: Pic[] } | null; asked: boolean }>({ found: null, asked: false });
  // An offer that is not true any more (the workout is a routine now) goes at once.
  const remembered = useHeldValue(answer.found, { open, now: answer.asked || answer.found == null });
  const saving = useRef(false);
  const readFor = useRef(refreshKey);
  const tellRead = useRef(onRead);
  tellRead.current = onRead;

  const read = useCallback(() => {
    let alive = true;
    const asked = readFor.current !== refreshKey;
    readFor.current = refreshKey;
    const done = (found: { w: RememberedWorkout; pics: Pic[] } | null): void => {
      if (!alive) return;
      setAnswer({ found, asked });
      tellRead.current?.(true);
    };
    tellRead.current?.(false);
    void (async () => {
      const [own, w] = await Promise.all([countOwnRoutines(), readRemembered()]);
      if (own > 0 || !w || w.items.length === 0) {
        done(null);
        return;
      }
      const byId = await getTrackerExercisesByIds(w.items.map((it) => it.id));
      const pics = w.items.flatMap((it) => {
        const e = byId.get(it.id);
        return e ? [{ id: it.id, name: e.name, catalogKey: e.catalogKey, mediaUri: e.mediaUri, mediaType: e.mediaType }] : [];
      });
      done(pics.length > 0 ? { w, pics } : null);
    })().catch((e: unknown) => {
      console.warn('[routines] could not read the previous workout', e);
      done(null);
    });
    return () => {
      alive = false;
    };
    // refreshKey: the tab asks for a fresh read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);
  useFocusEffect(read);

  const shows = remembered != null && !active && !demo;
  useEffect(() => {
    onShows?.(shows);
  }, [shows, onShows]);
  if (!shows || wait || !remembered) return null;

  const { w, pics } = remembered;
  const more = pics.length - NOT_SAVED_PICTURES;

  const save = async (): Promise<void> => {
    if (saving.current) return;
    saving.current = true;
    tap();
    try {
      const ids = w.items.map((it) => it.id);
      const name = await routineNameForDone(ids, null, w.at).catch(() => timeOfDayName(w.at));
      const items = w.items.map((it) => ({ exerciseId: it.id, workingSets: it.sets }));
      const id = await createRoutineFromWorkout({ name, dayType: 'full', items, folderId: null });
      await markSavedFrom(id, toISO(new Date(w.at))).catch((e: unknown) => console.warn('[routines] could not remember the routine day', e));
      setAnswer({ found: null, asked: true });
      onSaved();
    } catch (e) {
      // R-721: Basic keeps up to 4 routines of the member's own: the pop-up says why.
      if (!showIfRoutineLimit(e, onOpenPlus)) void tell("Couldn't save the routine", 'Please try again.');
    } finally {
      saving.current = false;
    }
  };

  return (
    <Card style={{ gap: space.md }}>
      <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.body, color: color.ink }}>
        {notSavedTitle(w.at, Date.now())}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm }} accessibilityLabel={pics.map((p) => p.name).join(', ')}>
        {pics.slice(0, NOT_SAVED_PICTURES).map((p) => (
          <ExerciseThumb key={p.id} catalogKey={p.catalogKey} name={p.name} size={40} media={{ uri: p.mediaUri, type: p.mediaType }} testID="workout-not-saved-picture" />
        ))}
        {more > 0 ? <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkSecondary }}>{`+${more}`}</Text> : null}
      </View>
      <PrimaryButton label="Do it again" icon="dumbbell" onPress={onStartEmpty} testID="workout-not-saved-again" />
      <GhostButton label="Save as routine" icon="plus" onPress={() => void save()} testID="workout-not-saved-save" />
    </Card>
  );
}
