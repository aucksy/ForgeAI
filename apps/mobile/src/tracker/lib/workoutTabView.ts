/**
 * R-1287: what the Workout tab draws, as ONE decision. PURE: `app/(tabs)/workout.tsx` only draws what this says, so a
 * test without a screen can prove it.
 *  - A workout that is open, or is being opened, shows its card at once, in every phase. Nothing else waits for it.
 *  - While nobody knows whether a workout is open, the place of Up next is grey: never "Start", and never the words
 *    "Your earlier workout is saved" (only the store says that one).
 *  - A part that does not answer keeps a grey place, and counts as failed after PLACE_FAIL_MS. A way to train is then
 *    on the page: the card "Train by body part" with "Empty workout".
 */
import { PLACE_FAIL_MS, type Answer, type Phase } from '@/lib/firstView';
import type { NoticeKind } from '@/lib/workoutNotices';

import type { SavedWorkout } from '../store/activeWorkoutStore';

export interface TabFacts {
  phase: Phase;
  msSinceOpen: number;
  answers: Record<'up' | 'kinds' | 'folders', Answer>;
  /** 'reading': the phone has not read yet whether a workout is open. */
  draft: 'reading' | 'opening' | 'active' | 'editing' | 'none';
  saved: SavedWorkout;
  /** The one notice that wants to show. */
  notice: NoticeKind | null;
  /** The gym's workout of the day may show. */
  wod: boolean;
}

export interface TabView {
  /** 'grey': the one grey card in the place of Up next. */
  upNext: 'nothing' | 'grey' | 'card';
  card: 'open' | 'editing' | 'plan' | null;
  /** 'grey': its size needs the routines, which have not answered. */
  bodyPart: 'nothing' | 'grey' | 'drawn';
  routines: 'nothing' | 'bars' | 'list' | 'failed';
  savedCard: boolean;
  notice: NoticeKind | null;
  wod: boolean;
  /**
   * The notice and the update line may be drawn: with the page, or with the card of an open workout, which comes
   * before it. They hold still from then on (`useVisitOpen`), so nothing moves "Resume workout".
   */
  above: boolean;
}

export function workoutTabView(f: TabFacts): TabView {
  const shown = f.phase === 'shown';
  const answer = (key: 'up' | 'kinds' | 'folders'): Answer =>
    f.answers[key] === 'wait' && f.msSinceOpen >= PLACE_FAIL_MS ? 'failed' : f.answers[key];
  const inHand = f.draft === 'active' || f.draft === 'opening' || f.draft === 'editing';
  const starts = answer('up') !== 'wait' && answer('kinds') !== 'wait';

  let upNext: TabView['upNext'] = 'nothing';
  let card: TabView['card'] = null;
  if (inHand) {
    upNext = 'card';
    card = f.draft === 'editing' ? 'editing' : 'open';
  } else if (f.phase === 'grey' || (shown && (f.draft === 'reading' || !starts))) {
    upNext = 'grey';
  } else if (shown && answer('up') === 'ok') {
    upNext = 'card';
    card = 'plan';
  }

  let bodyPart: TabView['bodyPart'] = 'nothing';
  if (shown && !inHand && starts) bodyPart = answer('folders') === 'wait' ? 'grey' : 'drawn';

  let routines: TabView['routines'] = 'nothing';
  if (f.phase === 'grey') routines = 'bars';
  else if (shown) routines = answer('folders') === 'wait' ? 'bars' : answer('folders') === 'failed' ? 'failed' : 'list';

  return {
    upNext,
    card,
    bodyPart,
    routines,
    savedCard: f.saved === 'unread' || f.saved === 'kept',
    notice: shown || inHand ? f.notice : null,
    above: shown || inHand,
    wod: shown && !inHand && f.wod,
  };
}
