/**
 * R-1334 (design D4): the Hindi video "how to start a workout" on the Workout tab, until the first finished workout.
 * R-1287: its count comes with the tab's one round of reads, so the row is part of the first picture and never moves
 * "Routines" down later. No count, or old workouts of the account still on their way: nothing (the next visit asks
 * again). So the row never flashes: not after the first Finish, and not on a new phone.
 */
import { HelpVideoRow } from '@/components/HelpVideoRow';
import { firstWorkoutStep } from '@/lib/helpVideos';

export function FirstWorkoutVideo({ active, counts }: { active: boolean; counts: { total: number; pending: boolean } | null }) {
  if (!counts || firstWorkoutStep({ active, total: counts.total, pending: counts.pending }) !== 'show') return null;
  return <HelpVideoRow kind="workout" spot="tab" />;
}
