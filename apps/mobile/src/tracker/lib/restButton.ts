/**
 * R-637 G5 feel review (30 Nov 2026): what the exercise card's rest button and the rest picker offer.
 * PURE (no store, no React), so tests run without the app.
 *
 * (c) In a superset no rest runs after the first exercise: the round goes on to the partner, and the rest
 *     runs once the round is done (restRules.afterSetCompleted). The card said "Rest 0:30" on the first
 *     exercise anyway. Now every card of a superset shows the rest after the round ("Round rest 0:30"):
 *     the last exercise's own rest, since its tick ends the round. Changing it from any card of the
 *     superset sets it for every exercise in it, so warm-ups and uneven rounds rest the same.
 * (d) The picker offered "Default · 1:30" and "1:30" side by side: one choice per time now.
 */
import type { DraftExercise } from '@/tracker/store/activeWorkoutStore';

import { REST_CHOICES } from '../services/restRules';

/** A superset's rest after each round: its exercises' keys (screen order, joined by "\n") and the last one's own rest. */
export interface SupersetRest {
  /** Every exercise of the superset, screen order, joined by "\n" (a string, so a shallow compare holds). */
  keys: string;
  /** The last exercise's own rest: seconds, or null for the default. */
  restSec: number | null;
}

/** The round rest for `exKey`'s superset, or null when the card is not in a superset of two or more. */
export function supersetRestOf(
  list: readonly Pick<DraftExercise, 'key' | 'supersetGroup' | 'restSec'>[],
  exKey: string,
): SupersetRest | null {
  const ex = list.find((e) => e.key === exKey);
  const group = ex?.supersetGroup ?? null;
  if (group == null) return null;
  const members = list.filter((e) => (e.supersetGroup ?? null) === group);
  if (members.length < 2) return null;
  const last = members[members.length - 1];
  return { keys: members.map((m) => m.key).join('\n'), restSec: last.restSec ?? null };
}

/** The plain time choices the picker shows: the default's own time is left out when a "Default" choice stands for it. */
export function restTimeChoices(defaultSec?: number): number[] {
  return defaultSec == null ? [...REST_CHOICES] : REST_CHOICES.filter((s) => s !== defaultSec);
}

/** The "Default" choice is the selected one: no own rest, or an own rest equal to the default's time. */
export function defaultIsChosen(value: number | null, defaultSec?: number): boolean {
  if (defaultSec == null) return false;
  return value === null || value === defaultSec;
}
