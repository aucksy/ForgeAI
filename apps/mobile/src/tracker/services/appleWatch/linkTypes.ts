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
}

export interface LinkWorkout {
  /** The start time of the workout, ms. */
  id: number;
  title: string;
  text: string;
  paused: boolean;
  rows: LinkRow[];
}

export interface LinkEnded {
  id: number;
  how: 'saved' | 'discarded';
}

export interface RestState {
  startedAt: number;
  endsAt: number;
  next: string;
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
