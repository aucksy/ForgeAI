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
 * (d) The picker offered "Default · 1:30" and "1:30" side by side: one choice per time now.
 * Round 2 (findings 12-13): the times sit in an even grid (`restGridColumns`, `restGridRows`), and a picked rest
 * says what was kept, with Undo (`restSavedLine`).
 * Round 3 (F1, F5-F8, C7): the default's own time is back in the grid, marked "Default" (`restGridTimes`: no hole
 * between 1:00 and 2:00); "Off" has its own row; every cell is the same width (`restCellWidth`); exactly one choice
 * looks chosen (`restChoiceSelected`), and a line names it (`restNowLine`); the grid waits for its own measure
 * (`measuredWidth`).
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
 * Round 3 (F5, F7): the times in the picker's grid. Every listed time, the default's own included (one cell, marked
 * "Default": round 2 left a hole where 1:30 was); a default that is not a listed time (an old 1:15) takes its place
 * in order. Never "Off": it has its own row, away from 0:30.
 */
export function restGridTimes(defaultSec?: number): number[] {
  const times = REST_CHOICES.filter((s) => s > 0);
  if (defaultSec == null || defaultSec <= 0 || times.includes(defaultSec)) return times;
  return [...times, defaultSec].sort((a, b) => a - b);
}

/** Round 3 (F6): one cell's width: `cols` equal cells, `gap` apart, in the grid's measured width. 0 = not measured. */
export function restCellWidth(gridW: number, cols: number, gap = 8): number {
  const n = Math.max(1, Math.floor(cols));
  if (!(gridW > 0)) return 0;
  return Math.max(0, Math.floor((gridW - gap * (n - 1)) / n));
}

/**
 * Round 3 (F1): whether a cell of the picker looks chosen: "Off", a time of the grid, or "Custom" (a rest not in the
 * grid). Exactly one is, for any rest: the rest in use is the saved one, else the default (`value` null), so the
 * default's cell is chosen for no saved rest, and opening the custom boxes never makes "Custom" look chosen too.
 */
export function restChoiceSelected(cell: number | 'off' | 'custom', value: number | null, defaultSec?: number): boolean {
  const inUse = value ?? defaultSec;
  if (inUse == null) return false;
  if (cell === 'off') return inUse === 0;
  if (cell === 'custom') return inUse > 0 && !restGridTimes(defaultSec).includes(inUse);
  return cell === inUse;
}

/** Round 3 (F8): the line above the choices that names the rest in use ("Now: 2:00", "Now: 1:30, the default"). */
export function restNowLine(value: number | null, defaultSec?: number): string {
  const inUse = value ?? defaultSec;
  if (inUse == null) return '';
  const what = inUse === 0 ? 'rest timer off' : fmtRest(inUse);
  return value == null ? `Now: ${what}, the default` : `Now: ${what}`;
}

/**
 * R-700 (C-83): what a routine exercise with no rest of its own in the routine really rests. The workout takes the
 * routine's rest, else the exercise's own saved rest, else the member's default (activeWorkoutStore), so the routine
 * editor's picker marks that rest: the exercise's own ("Usual", the routine row's word) or the default ("Default").
 * A saved rest that could not be read counts as none.
 */
export function routineUsualRest(savedSec: number | null | undefined, defaultSec: number): { sec: number; word: 'Usual' | 'Default' } {
  return savedSec != null ? { sec: savedSec, word: 'Usual' } : { sec: defaultSec, word: 'Default' };
}

/** R-700: the routine picker's line when its marked cell is the exercise's own rest ("Now: 3:00, this exercise's usual"). */
export function restUsualNowLine(value: number | null, usualSec: number): string {
  if (value != null) return restNowLine(value, usualSec);
  const what = usualSec === 0 ? 'rest timer off' : fmtRest(usualSec);
  return `Now: ${what}, this exercise's usual`;
}

/**
 * Round 3 (C7): the grid's measured width, only while it was measured for this window size. Before the measure, or
 * after the phone turns (the window changed, the old width is stale), it is 0: the picker draws no chip yet.
 */
export function measuredWidth(m: { w: number; win: number } | null, win: number): number {
  return m != null && m.win === win && m.w > 0 ? m.w : 0;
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
 * Finding 13: the line shown (with Undo) once a picked rest is kept. `sec` null = the default, 0 = off.
 * Round 3 (F3, F4, C6, 30 Nov 2026): one short line that fits beside "Undo" at the largest text (16 letters at
 * most, so the frozen Undo bar never wraps over a button): "Rest 2:00 saved" (the picker says "Saved for next
 * time.", one phrase for one act), "Rest timer off"; a round rest (this workout only) "Round rest 0:30" or "No round
 * rest". A default of off reads as off, never "default rest Off". The sheet already named the exercise.
 */
export function restSavedLine(p: { sec: number | null; defaultSec: number; round?: boolean }): string {
  const sec = p.sec ?? p.defaultSec;
  if (p.round) return sec === 0 ? 'No round rest' : `Round rest ${fmtRest(sec)}`;
  return sec === 0 ? 'Rest timer off' : `Rest ${fmtRest(sec)} saved`;
}

/**
 * R-637 round 3 (H, Device QA 46324459560): what a custom rest box keeps for the first key after a tap. The box
 * opens focused, so a later tap only moves the cursor; without this, typing 2 in front of the old 2 gave "22 min".
 * The first key replaces the number, wherever the cursor was. A number typed over (same length) or a deletion is
 * kept as it is. At most two digits.
 */
export function freshDigits(prev: string, next: string): string {
  const digits = next.replace(/[^0-9]/g, '');
  if (digits.length <= prev.length) return digits.slice(0, 2);
  let p = 0;
  while (p < prev.length && digits[p] === prev[p]) p++;
  return digits.slice(p, p + (digits.length - prev.length)).slice(0, 2);
}

/**
 * R-637 round 4 (Device QA 46350642717, 46354041076): the selection a custom rest box sets. Right after a tap the
 * whole number is selected, so the first key replaces it. After a key the app sets none: the phone keeps its cursor
 * after that key, so the next key adds to it, a member can still move it, and a fast delete never gets a place past
 * the end. Android's select-on-focus, used before, selected the first key again once the app wrote it back, so
 * seconds typed 4, then 5 a moment later, came out as 5.
 */
export function boxSelection(whole: boolean, len: number): { start: number; end: number } | undefined {
  return whole ? { start: 0, end: len } : undefined;
}

/**
 * R-707 (F223, owner 18 Nov 2026: the rest button did not look tappable): the card's rest button is filled like
 * the card's round More button, with a firm edge and dark words; the accent colour still marks a rest chosen
 * for this exercise. Colour token names (theme `color`). PURE.
 */
export function restButtonLook(custom: boolean): { fill: 'surfaceRaised'; border: 'borderStrong' | 'accent'; ink: 'ink' | 'accent' } {
  return custom ? { fill: 'surfaceRaised', border: 'accent', ink: 'accent' } : { fill: 'surfaceRaised', border: 'borderStrong', ink: 'ink' };
}
