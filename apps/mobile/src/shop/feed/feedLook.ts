/**
 * F153 Gym feed: a gym mate's workout in the shapes that the app's own parts draw (owner, 28 Dec 2026: "exactly the way it
 * looks to you"): the facts of `FeedCardView`, the numbers of `WorkoutStats`, the rows of `ExerciseSetsCard`. The rules and
 * the words are those of the own workout (services/feedCard, services/workoutDetail). PURE.
 */
import type { UnitSystem } from '@/lib/units';
import { fmtInt } from '@/lib/format';
import { recordsLabel } from '@/lib/words';
import { catalogEntry } from '@/tracker/catalog/exerciseCatalog';
import type { LoadMode, LogType } from '@/tracker/engine/logTypes';
import { feedCardFacts, type FeedCardFacts } from '@/tracker/services/feedCard';
import type { FeedThumb } from '@/tracker/services/profileService';
import { summarySetText, type DetailSetRow, type DetailStat } from '@/tracker/services/workoutDetail';

import type { FeedExercise, FeedPostText, FeedSet } from './feedTypes';

/** The card of a workout, as `feedCardFacts` says it for an own one. An exercise's id is its place in the workout. */
export function postFacts(post: Pick<FeedPostText, 'name' | 'day' | 'minutes' | 'kg' | 'records'>, exercises: readonly FeedExercise[], units: UnitSystem): FeedCardFacts {
  return feedCardFacts(
    {
      title: post.name,
      dayType: 'full',
      dateISO: post.day,
      // Only the length is known, never the hour.
      startedAt: 0,
      endedAt: post.minutes * 60_000,
      totalVolumeKg: post.kg,
      distanceM: exercises.reduce((n, e) => n + e.sets.reduce((m, s) => m + (s.mark === 'warmup' ? 0 : s.metres), 0), 0),
      exercises: exercises.map((e, i) => ({ exercise: { id: String(i), name: e.name }, sets: e.sets.map((s) => ({ reps: s.reps, isWarmup: s.mark === 'warmup' })) })),
    },
    post.records,
    units,
  );
}

/** The round pictures of that card, by the ids of `postFacts`. */
export function postThumbs(exercises: readonly FeedExercise[]): Map<string, FeedThumb> {
  return new Map(exercises.map((e, i): [string, FeedThumb] => [String(i), { catalogKey: e.key, mediaUri: null, mediaType: null }]));
}

/** Time, Total kg lifted (or Reps, or Distance), Sets, Records: the order of `detailStats`. */
export function workoutStats(facts: Pick<FeedCardFacts, 'stats'>, exercises: readonly FeedExercise[]): DetailStat[] {
  const sets: DetailStat = { label: 'Sets', value: fmtInt(exercises.reduce((n, e) => n + e.sets.filter((s) => s.mark !== 'warmup').length, 0)) };
  const isRecords = (s: DetailStat): boolean => s.label === recordsLabel(1) || s.label === recordsLabel(2);
  return [...facts.stats.filter((s) => !isRecords(s)), sets, ...facts.stats.filter(isRecords)];
}

/** How the sets of an exercise are written, from what they hold; the library knows a pull-up that is counted in reps. */
export function postLogType(e: FeedExercise): LogType {
  if (e.kind === 't') return 'time';
  if (e.kind === 'd') return 'distance';
  const has = (load: FeedSet['load']): boolean => e.sets.some((s) => s.load === load);
  if (has('bar')) return 'weight_reps';
  const added = has('added');
  const help = has('help');
  if (added === help || catalogEntry(e.key)?.type === 'reps') return 'reps';
  return added ? 'weighted' : 'assisted';
}

export function postLoadMode(e: FeedExercise): LoadMode {
  return catalogEntry(e.key)?.loadMode ?? 'one';
}

/** The rows of an exercise for `SetTable`: W, 1, 2, D. */
export function postRows(e: FeedExercise, units: UnitSystem): DetailSetRow[] {
  const kind = { logType: postLogType(e), loadMode: postLoadMode(e), distUnit: catalogEntry(e.key)?.distUnit ?? ('km' as const) };
  let n = 0;
  return e.sets.map((s, i) => ({
    id: String(i),
    mark: s.mark === 'warmup' ? 'W' : s.mark === 'drop' ? 'D' : String(++n),
    text: summarySetText({ weightKg: s.load === 'help' ? -s.kg : s.kg, reps: s.reps }, { durationSec: s.sec || null, distanceM: s.metres || null }, kind, units),
    rpe: null,
    warmup: s.mark === 'warmup',
    records: [],
  }));
}
