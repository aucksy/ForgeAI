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
