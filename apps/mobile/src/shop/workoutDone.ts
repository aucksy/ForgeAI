/**
 * onboarding-signup-fixes D7 (F423): what the gym logo offer (GymIconOffer.tsx) needs to know about finished workouts.
 * - `useWorkoutDone`: `count` rises (`bump()`) when the member leaves the summary of a saved workout
 *   (src/app/session/finish.tsx), so the offer looks again at once.
 * - `lastFinishedAt()`: when the newest finished workout ended (ms; null when none), from the phone or the watch.
 * - `linkSeenAt(code)`: when this phone first saw that gym's link; saved the first time, never overwritten.
 */
import { create } from 'zustand';

import { getMeta, initDb, setMeta } from '@/db';

import { linkSeenKey, parseLinkSeen } from './gymIconOfferRule';

interface WorkoutDoneState {
  count: number;
  bump: () => void;
}

export const useWorkoutDone = create<WorkoutDoneState>((set) => ({
  count: 0,
  bump: () => set((s) => ({ count: s.count + 1 })),
}));

/** When the newest finished workout ended (ms, workout_sessions.ended_at is INTEGER ms), or null when none. */
export async function lastFinishedAt(): Promise<number | null> {
  const db = await initDb();
  const row = await db.getFirstAsync<{ t: number | null }>(
    'SELECT MAX(ended_at) AS t FROM workout_sessions WHERE ended_at IS NOT NULL',
  );
  const t = row?.t;
  return typeof t === 'number' && Number.isFinite(t) ? t : null;
}

/** When this phone first saw the gym link with this code (ms). The first call saves now; later calls read it back. */
export async function linkSeenAt(joinCode: string, now: number = Date.now()): Promise<number> {
  await initDb();
  const key = linkSeenKey(joinCode);
  const saved = parseLinkSeen(await getMeta(key));
  if (saved != null) return saved;
  await setMeta(key, String(now));
  return now;
}
