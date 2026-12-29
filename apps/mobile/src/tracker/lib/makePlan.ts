/**
 * F649 (R-1406) "Make my plan": the card on top of the Workout tab for a member with nothing to start from, the short
 * questions behind it (app/plan/make.tsx) and the words of both. PURE.
 *  - The card shows only with no routine, no plan, no gym plan, no open workout and fewer than 3 finished workouts.
 *  - Goal and experience are asked only when the app picked both for the member (onboarding/straightInNote.ts).
 *  - The words of the goals are those of the first screens ("General fitness"), so the card repeats what was chosen.
 */
import type { IconName } from '@/components/ui/Icon';
import type { Goal } from '@/types/models';

import type { GlyphName } from '../components/TrackerGlyph';
import type { Level, SplitChoice } from '../plans/builder';
import type { PlanEquipment } from '../plans/fit';

/** The card is gone once this many workouts are finished. */
export const PLAN_CARD_UNTIL = 3;

export interface PlanCardInput {
  /** The body-part card's size (withRoutines): 'full' means no routine, no plan and no gym plan. */
  size: 'full' | 'short' | 'slim' | null;
  /** The routines on the phone; null while they are read, or when the read failed. */
  routines: number | null;
  /** A workout (or an edit) is open. */
  active: boolean;
  /** The finished workouts. */
  finished: number | 'unknown' | 'failed';
  /** The Profile and the mark are read (or their read gave up). */
  startKnown: boolean;
  /** A plan was just saved and the tab has not read it yet. */
  landing: boolean;
}

/**
 * A plan was just saved and the tab has not read it yet. A read that failed AFTER the save ends the wait (never an empty
 * page); a failure from before it says nothing about the new plan. `failedAt`: 0 = the newest read was fine.
 */
export function planLanding(i: { savedId: string | null; savedAt: number; landed: boolean; failedAt: number }): boolean {
  return i.savedId != null && !i.landed && !(i.failedAt > 0 && i.failedAt >= i.savedAt);
}

/** 'show' the plan card, 'wait' (draw neither card yet) or 'no' (the tab as it was before this card). */
export function planCard(i: PlanCardInput): 'wait' | 'show' | 'no' {
  if (i.active) return 'no';
  if (i.landing && !(typeof i.finished === 'number' && i.finished >= PLAN_CARD_UNTIL)) return 'wait';
  if (i.size !== 'full' || i.routines !== 0) return 'no';
  if (i.finished === 'failed') return 'no';
  if (i.finished === 'unknown' || !i.startKnown) return 'wait';
  return i.finished < PLAN_CARD_UNTIL ? 'show' : 'no';
}

/**
 * The app picked "Build muscle" and "New to lifting" for this member and nobody asked: the mark of the straight-in
 * setup is there ('due', or 'done' once its line was closed) and the Profile still holds both picks. 'asked' = asked here.
 */
export function goalWasPickedForMember(i: { mark: string | null; goal: Goal; level: Level }): boolean {
  return (i.mark === 'due' || i.mark === 'done') && i.goal === 'muscle' && i.level === 'beginner';
}

/** A quick second tap on an answer never answers the next question too. */
export const ANSWER_GUARD_MS = 300;
/** The finished plan takes the place of the last question: its buttons do nothing this long, so a double tap saves nothing. */
export const PLAN_GUARD_MS = 500;

export function tooSoon(since: number, now: number, guardMs: number): boolean {
  return now - since >= 0 && now - since < guardMs;
}

export type PlanQuestion = 'goal' | 'level' | 'days' | 'place';

export function planQuestions(askGoal: boolean): PlanQuestion[] {
  return askGoal ? ['goal', 'level', 'days', 'place'] : ['days', 'place'];
}

/** "1 of 2" */
export function questionCount(index: number, askGoal: boolean): string {
  return `${index + 1} of ${planQuestions(askGoal).length}`;
}

export const GOAL_ROWS: readonly { id: Goal; label: string; icon: IconName }[] = [
  { id: 'muscle', label: 'Build muscle', icon: 'dumbbell' },
  { id: 'fat_loss', label: 'Lose fat', icon: 'flame' },
  { id: 'strength', label: 'Get stronger', icon: 'zap' },
  { id: 'general', label: 'General fitness', icon: 'heart' },
];

export const LEVEL_ROWS: readonly { id: Level; label: string }[] = [
  { id: 'beginner', label: 'New to lifting' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
];

export type PlanPlace = Extract<PlanEquipment, 'gym' | 'dumbbells' | 'none'>;

/** `glyph` is a picture of TrackerGlyph (the Gym tab's own building), `icon` one of the app's icons. */
export const PLACE_ROWS: readonly { id: PlanPlace; label: string; icon?: IconName; glyph?: GlyphName }[] = [
  { id: 'gym', label: 'Gym', glyph: 'gym' },
  { id: 'dumbbells', label: 'Home, with dumbbells', icon: 'dumbbell' },
  { id: 'none', label: 'Home, no equipment', icon: 'home' },
];

const DAYS: readonly number[] = [2, 3, 4, 5, 6];

/** The days to pick from: all, or on Basic only the days whose routines fit (`room` places left, never an empty list). */
export function dayRows(room: number | null): number[] {
  return DAYS.filter((d) => room == null || d <= Math.max(2, room));
}

/** With no equipment a pull day has only 2 or 3 exercises, so 5 and 6 days repeat 3 full-body workouts. */
export function splitForPlace(place: PlanEquipment, days: number): SplitChoice {
  return place === 'none' && days >= 5 ? 'full' : 'auto';
}

const goalLabel = (goal: Goal): string => GOAL_ROWS.find((r) => r.id === goal)?.label ?? '';

/** The card's line: "Goal: Build muscle. 2 quick questions.", or "4 quick questions." when the goal is asked. */
export function planCardLine(goal: Goal | null, askGoal: boolean): string {
  if (askGoal || goal == null) return '4 quick questions.';
  return `Goal: ${goalLabel(goal)}. 2 quick questions.`;
}

/** The line under "Your plan is ready": "Build muscle · 3 days a week · Gym". */
export function planLineOf(goal: Goal, days: number, place: PlanEquipment): string {
  return [goalLabel(goal), `${days} days a week`, PLACE_ROWS.find((r) => r.id === place)?.label ?? ''].filter(Boolean).join(' · ');
}
