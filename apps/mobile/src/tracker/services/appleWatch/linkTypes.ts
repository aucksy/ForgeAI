/**
 * R-1166: the messages between the iPhone app and the Apple Watch app, version 1. The twin of
 * modules/forge-rest/ios/Link/Sources/WatchLink/LinkTypes.swift, field by field; both are tested against the same file,
 * contract-v1.json. A field with no value is left out, never sent as null. PURE.
 */

export const LINK_VERSION = 1;

export interface LinkSettings {
  ringThroughDnd: boolean;
  openOnWatch: boolean;
  /** "#RRGGBB", or "" for the app's own colour. */
  accent: string;
  unit: 'kg' | 'lb';
  askEffort: boolean;
}

export interface LinkLock {
  title: string;
  text: string;
}

/** One set still to do. */
export interface LinkRow {
  exKey: string;
  setKey: string;
  label: string;
  title: string;
  /** "Set 3 of 5". */
  set: string;
  last: string;
  goal: string;
  /** What a plain tick on the phone would save, typed numbers included ("62.5|8||"); absent when the row is empty. */
  values?: string;
  open: boolean;
  wOn: boolean;
  rOn: boolean;
  /** Weight in the member's unit and reps; absent = the box is empty. */
  w?: number;
  r?: number;
  step: number;
  warm: boolean;
  wNeed: boolean;
  askEffort: boolean;
  /** Seconds of rest after this set; 0 = none. */
  rest: number;
  /** R-1273: the boxes whose number was typed on the phone for this set; absent = only grey hints. */
  typed?: 'w' | 'r' | 'wr';
  /**
   * R-1167: the set above that gives this row its numbers (an empty row) or changes them (`carry`) once it was logged on
   * the watch. An older watch app uses it only for an empty row.
   */
  from?: LinkFrom;
}

/** `PlanFrom` of livePlan.ts. `w` and `bare` are the words of `setWordsForm`, with and without a weight. */
export interface LinkFrom {
  setKey: string;
  w?: string;
  bare?: string;
  /** Rows with numbers only. */
  carry?: LinkCarry;
}

/** `PlanCarry` of livePlan.ts, field by field; a number that is null there is left out. */
export interface LinkCarry {
  w?: number;
  r?: number;
  goal?: number;
  target?: number;
  own?: { w?: number; goal: number; least: number };
  extra: number;
}

export interface LinkWorkout {
  /** The start time of the workout, ms. */
  id: number;
  title: string;
  text: string;
  paused: boolean;
  rows: LinkRow[];
  /** R-1167: there is no exercise in it yet; else absent. No rows alone may also mean that all sets are done. */
  empty?: true;
}

export interface LinkEnded {
  id: number;
  how: 'saved' | 'discarded';
}

/** R-1168: how a workout ended, as the database says it. Apple Health gets a workout only after "saved". */
export interface LinkFate {
  id: number;
  how: 'saved' | 'discarded';
  /** Only with "saved": the start and the time trained, together, ms. */
  endedAt?: number;
}

export interface RestState {
  startedAt: number;
  endsAt: number;
  next: string;
  /** R-1168: when the iPhone's alert "Rest is over" will show, ms; absent = it will not. */
  alertAt?: number;
}

/** The answers the phone's rules give. A set of a newer version gets `update` from the native engine, never from here. */
export type FinalAnswer = 'saved' | 'already' | 'differs' | 'kept' | 'noWorkout' | 'unreadable';

export interface SetAnswer {
  id: string;
  a: FinalAnswer;
  label: string;
  /** The phone's numbers, when they differ from the watch's. */
  w?: number;
  r?: number;
  unit?: 'kg' | 'lb';
}

/** `link`, `seq`, `at` and `answers` are filled in by the native engine at each send. */
export interface PhoneState {
  v: number;
  link: string;
  seq: number;
  at: number;
  settings: LinkSettings;
  lock?: LinkLock;
  /** Absent = no workout is open. */
  workout?: LinkWorkout;
  ended?: LinkEnded;
  rest?: RestState;
  /** R-1167: the id of the newest rest button of the watch that the phone has settled. Only with an open workout. */
  restHeard?: string;
  /** R-1167: no rest runs, and this is the start (ms) of the newest rest that the phone knows is over. */
  restOver?: number;
  /** R-1168: the workout that closed newest and the ones the watch asks for, at most 5; absent = nothing to say. */
  fates?: LinkFate[];
  answers: SetAnswer[];
}

/** One set, frozen at Done on the watch. */
export interface WatchSet {
  id: string;
  /** The order in which the sets were logged. */
  n: number;
  /** The start time of its workout, ms. */
  workout: number;
  exKey: string;
  setKey: string;
  label: string;
  values: string | null;
  w: number | null;
  r: number | null;
  rpe: number | null;
  unit: 'kg' | 'lb';
  /** The Done time, ms. */
  at: number;
}

/**
 * R-1167: the newest rest button of the watch: which rest (its first start), its wanted end and the tap, all in ms of
 * the watch's clock. An end that is not after the tap = he wants no rest any more.
 */
export interface RestAsk {
  id: string;
  startedAt: number;
  endsAt: number;
  at: number;
}

/** The rest button from its JSON; null = none, or one that cannot be read. */
export function parseRestAsk(raw: unknown): RestAsk | null {
  if (!raw || typeof raw !== 'object') return null;
  const { id, startedAt, endsAt, at } = raw as Record<string, unknown>;
  if (typeof id !== 'string' || !id) return null;
  if (typeof startedAt !== 'number' || typeof endsAt !== 'number' || typeof at !== 'number') return null;
  return { id, startedAt, endsAt, at };
}

/**
 * The sets the native inbox holds, from its JSON text. As forgiving as the Swift side: an odd field gets its empty value,
 * and the rules then answer "unreadable" or "kept". Only an item with no id is left out: nothing could answer it.
 */
export function parseWaitingSets(raw: unknown): WatchSet[] {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch (e) {
      console.warn('[ForgeErr] the waiting Apple Watch sets could not be read; they stay in the inbox', e);
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  const text = (v: unknown): string => (typeof v === 'string' ? v : '');
  const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const out: WatchSet[] = [];
  for (const item of list as unknown[]) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    if (!text(o.id)) continue;
    out.push({
      id: text(o.id),
      n: num(o.n) ?? 0,
      workout: num(o.workout) ?? 0,
      exKey: text(o.exKey),
      setKey: text(o.setKey),
      label: text(o.label),
      values: typeof o.values === 'string' ? o.values : null,
      w: num(o.w),
      r: num(o.r),
      rpe: num(o.rpe),
      unit: o.unit === 'lb' ? 'lb' : 'kg',
      at: num(o.at) ?? 0,
    });
  }
  return out;
}
