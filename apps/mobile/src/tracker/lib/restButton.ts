/**
 * R-637 G5 feel review (30 Nov 2026): what the exercise card's rest button and the rest picker offer.
 * PURE (no store, no React), so tests run without the app.
 *
 * (c) In a superset no rest runs after the first exercise: the round goes on to the partner, and the rest
 *     runs once the round is done (restRules.afterSetCompleted). The card said "Rest 0:30" on the first
 *     exercise anyway. Now every card of a superset shows the rest after the round ("Round rest 0:30"):
 *     the last exercise's own rest, since its tick ends the round. Review items 1-2 (30 Nov 2026): one rule
 *     (`roundRestOwn`) gives both the time shown and the time that runs, and a round rest picked on any card is
 *     kept for THIS workout and superset only (`withRoundRest`); each exercise keeps its own saved rest.
 * (d) The picker offered "Default · 1:30" and "1:30" side by side: one choice per time now. Review item 4: the
 *     "Default" choice is ticked only when there is no saved rest; a saved 1:30 shows as its own ticked 1:30.
 * Round 2 (findings 12-13): the times sit in an even grid (`restGridColumns`, `restGridRows`), and a picked rest
 * says what was kept, with Undo (`restSavedLine`).
 */
import type { DraftExercise } from '@/tracker/store/activeWorkoutStore';

import { REST_CHOICES, fmtRest, roundRestOwn } from '../services/restRules';

/** A superset's rest after each round: its exercises' keys (screen order, joined by "\n") and the last one's own rest. */
export interface SupersetRest {
  /** Every exercise of the superset, screen order, joined by "\n" (a string, so a shallow compare holds). */
  keys: string;
  /** The rest after each round (`roundRestOwn`): seconds, or null for the default. */
  restSec: number | null;
}

/** The round rest for `exKey`'s superset, or null when the card is not in a superset of two or more. */
export function supersetRestOf(
  list: readonly Pick<DraftExercise, 'key' | 'supersetGroup' | 'restSec' | 'roundRestSec'>[],
  exKey: string,
): SupersetRest | null {
  const members = supersetMembers(list, exKey);
  if (!members) return null;
  return { keys: members.map((m) => m.key).join('\n'), restSec: roundRestOwn(members) };
}

/** `exKey`'s superset, screen order, or null when it is not in a superset of two or more. */
function supersetMembers<T extends Pick<DraftExercise, 'key' | 'supersetGroup'>>(list: readonly T[], exKey: string): T[] | null {
  const group = list.find((e) => e.key === exKey)?.supersetGroup ?? null;
  if (group == null) return null;
  const members = list.filter((e) => (e.supersetGroup ?? null) === group);
  return members.length < 2 ? null : members;
}

/**
 * Review item 2: the round rest of `exKey`'s superset, for this workout only (`undefined` clears it, back to the
 * last exercise's own rest). No exercise's own rest changes, so each keeps its saved rest for next time.
 */
export function withRoundRest<T extends Pick<DraftExercise, 'key' | 'supersetGroup' | 'roundRestSec'>>(
  list: readonly T[],
  exKey: string,
  value: number | null | undefined,
): T[] {
  const members = supersetMembers(list, exKey);
  if (!members) return [...list];
  const keys = new Set(members.map((m) => m.key));
  return list.map((e) => (keys.has(e.key) ? { ...e, roundRestSec: value } : e));
}

/**
 * The plain time choices the picker shows: the default's own time is left out when a "Default" choice stands for
 * it, unless that time is the saved rest (review item 4: then it shows, ticked, as its own choice).
 */
export function restTimeChoices(defaultSec?: number, value?: number | null): number[] {
  return defaultSec == null ? [...REST_CHOICES] : REST_CHOICES.filter((s) => s !== defaultSec || s === value);
}

/** The "Default" choice is the selected one: there is no saved rest (review item 4: a saved 1:30 is not "Default"). */
export function defaultIsChosen(value: number | null, defaultSec?: number): boolean {
  return defaultSec != null && value === null;
}

/** Largest text scale a chip's words grow to (the body cap, a11y TEXT_SCALE_CAP). */
const CHIP_SCALE_CAP = 1.6;

/**
 * Finding 12: how many equal columns the picker's times use. A cell must hold "10:00" (5 glyphs of 13 sp text, about
 * 0.62 em each, scaled by the text size up to the cap) plus the chip's 12 dp padding each side; cells sit 8 dp apart.
 * 4 at normal text on a phone, fewer at the largest text, never under 2.
 */
export function restGridColumns(contentWidth: number, fontScale: number): number {
  const scale = Math.min(Math.max(fontScale || 1, 1), CHIP_SCALE_CAP);
  const cell = Math.ceil(5 * 0.62 * 13 * scale) + 24;
  const fit = Math.floor((contentWidth + 8) / (cell + 8));
  return Math.max(2, Math.min(4, fit));
}

/** Finding 12: `items` in rows of exactly `cols`, the last row padded with null (a blank cell), order kept. */
export function restGridRows<T>(items: readonly T[], cols: number): (T | null)[][] {
  const n = Math.max(1, Math.floor(cols));
  const rows: (T | null)[][] = [];
  for (let i = 0; i < items.length; i += n) {
    const row: (T | null)[] = items.slice(i, i + n);
    while (row.length < n) row.push(null);
    rows.push(row);
  }
  return rows;
}

/**
 * Finding 13: the line shown (with Undo) once a picked rest is kept. An exercise's rest holds from now on; a round
 * rest holds in this workout. `sec` null = the default, 0 = off.
 */
export function restSavedLine(p: { name: string; sec: number | null; defaultSec: number; round?: boolean }): string {
  if (p.round) {
    if (p.sec === 0) return `${p.name}: no rest after each round in this workout`;
    if (p.sec == null) return `${p.name}: round rest ${fmtRest(p.defaultSec)} (default) in this workout`;
    return `${p.name}: round rest ${fmtRest(p.sec)} in this workout`;
  }
  if (p.sec === 0) return `${p.name}: rest timer off from now on`;
  if (p.sec == null) return `${p.name}: default rest ${fmtRest(p.defaultSec)} from now on`;
  return `${p.name}: rest ${fmtRest(p.sec)} from now on`;
}
