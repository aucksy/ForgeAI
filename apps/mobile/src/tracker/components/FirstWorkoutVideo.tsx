/**
 * R-1334 (design D4): the Hindi video "how to start a workout" on the Workout tab, until the first finished workout.
 * The count starts as unknown and unknown draws nothing, so the row never flashes: not after the first Finish, and not
 * on a new phone while the account's old workouts still come.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { MERGE_PENDING_KEY } from '@/cloud/accountMeta';
import { HelpVideoButton, HelpVideoRow } from '@/components/HelpVideoRow';
import { getMeta } from '@/db';
import { todayISO } from '@/lib/date';
import { firstWorkoutStep } from '@/lib/helpVideos';

import { getWorkoutCounts } from '../services/upNextService';

/** Old workouts are still coming: read again after this, at most this many times, only while the tab is in view. */
const AGAIN_MS = 3000;
const AGAIN_MOST = 20;

export function FirstWorkoutVideo({ active, refreshKey, bar = false }: { active: boolean; refreshKey: number; /** Lab only: the bar, for the "before" pictures. */ bar?: boolean }) {
  const [isNew, setIsNew] = useState<boolean | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (active) {
        setIsNew(null);
        return undefined;
      }
      let live = true;
      let left = AGAIN_MOST;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const look = async (): Promise<void> => {
        try {
          // The mark first: workouts that land between the two reads are then in the count.
          const pending = (await getMeta(MERGE_PENDING_KEY)) === '1';
          const { total } = await getWorkoutCounts(todayISO());
          if (!live) return;
          const step = firstWorkoutStep({ active, total, pending });
          if (step !== 'wait') return setIsNew(step === 'show');
          setIsNew(null);
          if (left <= 0) return;
          left -= 1;
          timer = setTimeout(() => void look(), AGAIN_MS);
        } catch (e) {
          console.warn('[ForgeErr] help videos: the workout count could not be read', e);
          if (live) setIsNew(false);
        }
      };
      void look();
      return () => {
        live = false;
        if (timer) clearTimeout(timer);
      };
      // refreshKey: the tab asks for a fresh read.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshKey, active]),
  );
  if (isNew !== true || active) return null;
  return bar ? <HelpVideoRow kind="workout" spot="tab" /> : <HelpVideoButton kind="workout" spot="tab" />;
}
