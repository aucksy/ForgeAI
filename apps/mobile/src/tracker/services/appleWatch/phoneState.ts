/**
 * R-1166: the one message from the iPhone to the Apple Watch (design.md 2.1), built from the workout, the rest timer, the
 * settings and the lock. PURE. The native engine adds the sender, the counter, the time and the answers.
 */
import { weightUnitOf, type UnitSystem } from '@/lib/units';

import type { DraftExercise } from '../../store/activeWorkoutStore';
import { liveCardContent } from '../liveCard';
import type { CarryRule, PlanCarry, PlanFrom } from '../livePlan';
import type { RowFill } from '../restDone';
import { LINK_VERSION, type LinkCarry, type LinkEnded, type LinkFrom, type LinkLock, type LinkRow, type LinkSettings, type PhoneState } from './linkTypes';
import { rowsAhead, type AheadRow } from './rowsAhead';

export interface PhoneStateInput {
  settings: Omit<LinkSettings, 'unit'>;
  units: UnitSystem;
  /** The member needs MettleUp Plus: these words, no rows and no rest. */
  lock: LinkLock | null;
  /** The live workout; null = none open (also while an old workout is corrected). */
  workout: { startedAt: number; exercises: readonly DraftExercise[]; workoutName?: string | null; pausedAt?: number | null } | null;
  /** "2 of 6 sets done" (`ongoingText`). */
  text: string;
  /** The workout that closed last; sent only while none is open. */
  ended: LinkEnded | null;
  /** `startedAt` stays after the end of a rest. */
  rest: { endsAt: number | null; startedAt: number | null; durationSec: number; nextLabel: string | null };
  /** The id of the newest rest button of the watch that has counted. */
  restHeard?: string | null;
  defaultRestSec: number;
  fillFor: RowFill;
  /** The app's rule for a next set after other numbers than planned; null = each row keeps its planned numbers. */
  carry: CarryRule | null;
}

function linkRow(row: AheadRow): LinkRow | null {
  const entry = row.watch?.entry;
  if (!row.watch || !entry) return null;
  return {
    exKey: row.exKey,
    setKey: row.setKey,
    label: row.label ?? '',
    title: row.title,
    set: row.watch.set,
    last: row.watch.last,
    goal: row.watch.goal,
    ...(row.values != null ? { values: row.values } : {}),
    open: row.open,
    wOn: entry.wOn,
    rOn: entry.rOn,
    ...(entry.w != null ? { w: entry.w } : {}),
    ...(entry.r != null ? { r: entry.r } : {}),
    step: entry.step,
    warm: entry.warm,
    wNeed: entry.wNeed,
    // False for a warm-up: no effort question after it, as on Wear OS.
    askEffort: entry.rpe,
    rest: Math.round(row.rest),
    ...(row.from ? { from: linkFrom(row.from) } : {}),
    ...(row.typed ? { typed: row.typed } : {}),
  };
}

function linkFrom(from: PlanFrom): LinkFrom {
  return {
    setKey: from.setKey,
    ...(from.w != null ? { w: from.w } : {}),
    ...(from.bare != null ? { bare: from.bare } : {}),
    ...(from.carry ? { carry: linkCarry(from.carry) } : {}),
  };
}

function linkCarry(c: PlanCarry): LinkCarry {
  return {
    ...(c.w != null ? { w: c.w } : {}),
    ...(c.r != null ? { r: c.r } : {}),
    ...(c.goal != null ? { goal: c.goal } : {}),
    ...(c.target != null ? { target: c.target } : {}),
    ...(c.own ? { own: { ...(c.own.w != null ? { w: c.own.w } : {}), goal: c.own.goal, least: c.own.least } } : {}),
    extra: c.extra,
  };
}

export function phoneState(p: PhoneStateInput): PhoneState {
  const state: PhoneState = {
    v: LINK_VERSION,
    link: '',
    seq: 0,
    at: 0,
    settings: { ...p.settings, unit: weightUnitOf(p.units) },
    answers: [],
  };
  if (p.lock) state.lock = { title: p.lock.title, text: p.lock.text };
  const w = p.workout;
  if (!w) {
    if (p.ended) state.ended = p.ended;
    return state;
  }
  const rows = p.lock ? [] : rowsAhead(w, p.fillFor, p.units, p.defaultRestSec, { rpe: p.settings.askEffort }, p.carry);
  state.workout = {
    id: w.startedAt,
    // The workout's own name, else the card's words for a workout with none.
    title: liveCardContent({ startedAt: w.startedAt, exercises: [], workoutName: w.workoutName }, p.fillFor, p.units).title,
    text: p.text,
    paused: w.pausedAt != null,
    rows: rows.map(linkRow).filter((r): r is LinkRow => r != null),
    ...(w.exercises.length === 0 ? { empty: true as const } : {}),
  };
  if (p.lock) return state;
  if (p.restHeard) state.restHeard = p.restHeard;
  if (p.rest.endsAt != null) {
    state.rest = {
      startedAt: Math.round(p.rest.startedAt ?? p.rest.endsAt - p.rest.durationSec * 1000),
      endsAt: Math.round(p.rest.endsAt),
      next: p.rest.nextLabel ?? '',
    };
  } else if (p.rest.startedAt != null) {
    // "No rest" alone is no proof for the watch: after a new start of the app the phone knows of none.
    state.restOver = Math.round(p.rest.startedAt);
  }
  return state;
}
