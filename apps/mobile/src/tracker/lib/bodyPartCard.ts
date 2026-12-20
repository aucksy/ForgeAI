/**
 * F438 (part A, design D2, D3, D12): which size the body-part card has, and what the Up next card shows above
 * it. PURE.
 *  - A member "starts from routines" when they follow a plan, have a gym trainer's plan (routines in a gym-plan
 *    folder), or started at least 2 of their previous 3 finished workouts from a routine.
 *  - Then Up next stays on top as today and the card is slim; otherwise the card is full size and Up next does
 *    not suggest a routine ("next", "doneToday", "emptyPlan" hide; "continue" and "editing" stay).
 */
import type { UpNextCard } from './upNext';

export function startsFromRoutines(i: { following: boolean; recentRoutineIds: readonly (string | null)[]; gymPlan?: boolean }): boolean {
  if (i.following || i.gymPlan === true) return true;
  return i.recentRoutineIds.filter((id) => typeof id === 'string' && id.trim() !== '').length >= 2;
}

/** The Up next card as the tab shows it: no routine suggestion above a full body-part card. */
export function topCard(card: UpNextCard, fullCard: boolean): UpNextCard {
  if (fullCard && (card.kind === 'next' || card.kind === 'doneToday' || card.kind === 'emptyPlan')) {
    return { ...card, kind: 'none', primary: null, secondary: null };
  }
  return card;
}

/**
 * F438 (owner yes 19 Dec 2026, R-1103 #13: "yes to the short card"): a member with 1 saved routine or more who
 * still gets the full card sees the SHORT card instead, so "My routines" and its first routine show without
 * scrolling. While the routines are still loading nothing is drawn (no flash of the tall card); if they could not
 * be read, the full card shows. Slim and nothing-yet pass through. PURE.
 */
export function withRoutines(size: 'full' | 'slim' | null, routines: number | null, readFailed = false): 'full' | 'short' | 'slim' | null {
  if (size !== 'full') return size;
  if (routines == null) return readFailed ? 'full' : null;
  return routines > 0 ? 'short' : 'full';
}
/**
 * F438 lab (owner direction 19 Dec 2026, R-1103 #13, waits for his yes on real pictures): with 2 saved routines or
 * more, a member who gets the short card sees the routines FIRST as short rows (at most `ROUTINES_FIRST_CAP` until
 * "See all"), then "Train by body part" as one closed row. 0 or 1 routine, the slim row and an open workout keep
 * today's order. PURE.
 */
export const ROUTINES_FIRST_CAP = 3;
export function routinesFirst(size: 'full' | 'short' | 'slim' | null, routines: number, active: boolean): boolean {
  return !active && size === 'short' && routines >= 2;
}

/**
 * F438 plan B (owner, 19 Dec 2026 21:03 IST: "of course B - not sure why there was a need to ask.. its the plan we
 * finalized"; 20:45 IST: "we are mixing two different journeys here"). A member who gets the short card and has 1
 * saved routine or more sees ONE whole Routines section: the heading, the routines as short rows with Start (at most
 * `ROUTINES_FIRST_CAP` until "See all"), then New routine and Find a plan; the folders only after the heading's link.
 * "Train by body part" is one closed row: ABOVE the section with 1 routine ('bodyFirst': his order), BELOW the whole
 * section with 2 or more ('routinesFirst'). 'none': the tab as before (new member, routine starter, open workout,
 * still loading). PURE.
 */
export type RoutinesLayout = 'none' | 'bodyFirst' | 'routinesFirst';
export function routinesLayout(size: 'full' | 'short' | 'slim' | null, routines: number, active: boolean): RoutinesLayout {
  if (active || size !== 'short' || routines < 1) return 'none';
  return routinesFirst(size, routines, active) ? 'routinesFirst' : 'bodyFirst';
}

/**
 * F438 (owner, 19 Dec 2026: "why its not symmetrical to Train by body part"): the card ends in 2 equal buttons side
 * by side. Left, "Empty workout" (spoken "Start empty workout"): a workout with no exercises, at once, ticks or not.
 * Right, "Next": greyed out until a tile is ticked, then it counts the ticked body parts. Member-words 19 Dec 2026
 * ("Start empty" was refused: it cuts the word workout). PURE.
 */
export const EMPTY_WORKOUT_WORD = 'Empty workout';
export const EMPTY_WORKOUT_SPOKEN = 'Start empty workout';

export function nextLabel(ticked: number): string {
  return ticked > 0 ? `Next (${ticked})` : 'Next';
}

export function nextSpoken(ticked: number): string {
  if (!(ticked > 0)) return 'Next. Tick a body part first';
  return ticked === 1 ? 'Next, 1 body part' : `Next, ${ticked} body parts`;
}

/**
 * F438, 1b proof find (20 Dec 2026): at his text size (1.3) "Shoulders" shrank alone to fit its small tile and looked
 * smaller than the other 5 words. One shared word size for all 6 small tiles: the base size, or smaller just enough
 * that the longest word fits. `gridW` is the tiles' row width, `wordW` the longest word's width at the base size
 * (0 while not yet measured: the base size). The small tile: 3 per row with `gap` between, 2 dp padding and a 1 dp
 * border each side, a 20 dp picture and 2 dp beside it.
 */
export const SMALL_TILE_USED = 2 * 2 + 2 * 1 + 20 + 2;
/**
 * F438, proof find 1221 (21 Dec 2026): on the new member's FULL card "Shoulders" still shrank alone. The big tile
 * puts the word under the picture: 4 dp padding and a 1 dp border each side, plus 2 dp kept free so the word never
 * touches the edge and shrinks on its own.
 */
export const BIG_TILE_USED = 2 * 4 + 2 * 1 + 2;
export function sharedTileWordSize(p: { gridW: number; wordW: number; base: number; gap: number; used?: number }): number {
  if (p.gridW <= 0 || p.wordW <= 0) return p.base;
  const room = (p.gridW - 2 * p.gap) / 3 - (p.used ?? SMALL_TILE_USED);
  if (p.wordW <= room) return p.base;
  return Math.max(Math.floor(((p.base * room) / p.wordW) * 10) / 10, p.base * 0.7);
}
