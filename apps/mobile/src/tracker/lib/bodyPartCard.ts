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
