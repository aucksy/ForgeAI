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

/** How wide a letter of a number is, in parts of its text size, measured in Space Grotesk Bold and rounded up. */
const NUMBER_LETTER: Readonly<Record<string, number>> = { 0: 0.65, 1: 0.46, 2: 0.6, 3: 0.61, 4: 0.64, 5: 0.61, 6: 0.62, 7: 0.56, 8: 0.61, 9: 0.62, ',': 0.3, ' ': 0.26, i: 0.27, h: 0.62, m: 0.86, n: 0.62 };
/** A letter of a word under it (Manrope Medium) is at most this wide. */
const WORD_LETTER = 0.58;

/**
 * How far the letters of a post's row of numbers may grow with the phone's text size. All numbers keep ONE size and stand on
 * one line, no word breaks, and nothing is cut. `room`: the width of the row; the sizes are those at text size 1. Under 1
 * (a very small phone) the letters get that much smaller. PURE.
 */
export function numbersFit(stats: readonly { label: string; value: string }[], room: number, size: { value: number; label: number; gap: number }): number {
  const wide = stats.reduce((sum, s) => {
    const value = [...s.value].reduce((n, c) => n + (NUMBER_LETTER[c] ?? 0.65), 0) * size.value;
    const word = Math.max(...s.label.split(' ').map((w) => w.length)) * WORD_LETTER * size.label;
    return sum + Math.max(value, word);
  }, 0);
  return wide > 0 ? Math.max(0, room - size.gap * (stats.length - 1)) / wide : 1;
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
