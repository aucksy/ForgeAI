/**
 * R-1188 (supabase 0193): known devices. A new PIN asked with "Forgot your PIN?" works at once on a phone or computer
 * where this person signed in before; anywhere else it waits, and the person or an owner answers on the panel.
 *  - this browser keeps one mark (localStorage); the gym server keeps only its hash and decides what is known;
 *  - the page that waits asks staff_new_pin_state; the panel asks staff_new_pin_asks and answers with
 *    staff_answer_new_pin. The gym server decides everything, also the time (never this device's clock).
 * The readers are PURE; the calls are at the end.
 */

import { browserPollHost, type PollHost } from '../logic/visiblePoll';
import { call } from '../shop/api';
import type { Role } from './signin';

import { NEW_PIN_WORDS } from './newPinWords';

export { NEW_PIN_WORDS, waitSteps, waitWhen } from './newPinWords';

type Row = Record<string, unknown>;
const isObj = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);

function epoch(v: unknown): number | null {
  if (typeof v !== 'string' || !v) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
}

// ---------------------------------------------------------------- the server's answers

/** The key of a waiting PIN, and the mark of a browser: 64 hex characters. PURE. */
export function isMark(v: unknown): v is string {
  return typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
}

export interface WaitingPin {
  now: false;
  /** Asks for the state of this one request; kept in memory only. */
  waitKey: string;
  /** Epoch ms. */
  startsAt: number;
  endsAt: number;
  hasOldPin: boolean;
  role: Role;
}
export type NewPinAsked = { now: true } | WaitingPin;

/** staff_ask_new_pin's good answer; null when it is not one. PURE. */
export function askFrom(raw: unknown): NewPinAsked | null {
  if (!isObj(raw) || raw.ok !== true) return null;
  if (raw.now === true) return { now: true };
  const startsAt = epoch(raw.startsAt);
  const endsAt = epoch(raw.endsAt);
  if (raw.now !== false || !isMark(raw.waitKey) || startsAt === null || endsAt === null) return null;
  return { now: false, waitKey: raw.waitKey, startsAt, endsAt, hasOldPin: raw.hasOldPin === true, role: raw.role === 'owner' ? 'owner' : 'staff' };
}

export type NewPinState = 'waiting' | 'ready' | 'started' | 'stopped' | 'over';
const STATES: readonly NewPinState[] = ['waiting', 'ready', 'started', 'stopped', 'over'];

export interface NewPinStatus {
  state: NewPinState;
  startsAt: number | null;
  endsAt: number | null;
  /** null: the answer did not say (an ended request that the server no longer keeps). */
  hasOldPin: boolean | null;
  role: Role | null;
}

/** staff_new_pin_state's answer; null when it is not one. PURE. */
export function stateFrom(raw: unknown): NewPinStatus | null {
  if (!isObj(raw) || !(STATES as readonly unknown[]).includes(raw.state)) return null;
  return {
    state: raw.state as NewPinState,
    startsAt: epoch(raw.startsAt),
    endsAt: epoch(raw.endsAt),
    hasOldPin: typeof raw.hasOldPin === 'boolean' ? raw.hasOldPin : null,
    role: raw.role === 'owner' || raw.role === 'staff' ? raw.role : null,
  };
}

/** One open question on the panel. */
export interface NewPinAsk {
  waitId: string;
  name: string;
  /** It is about the login of the person who reads it. */
  me: boolean;
  device: string;
  askedAt: number;
  startsAt: number;
  endsAt: number;
  /** The start time has come (the gym server says so) and nobody signed in with the new PIN yet. */
  ready: boolean;
  /** The last 2 digits, when the login also moves to a new mobile number. */
  newNumberEnds: string | null;
  role: Role;
}

const DEVICES: readonly string[] = ['Android phone', 'iPhone', 'iPad', 'Windows computer', 'Mac', 'Linux computer', 'Browser'];

/** staff_new_pin_asks' rows: every one that is whole. PURE. */
export function asksFrom(raw: unknown): NewPinAsk[] {
  const out: NewPinAsk[] = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    if (!isObj(r) || typeof r.waitId !== 'string' || !r.waitId || typeof r.name !== 'string' || !r.name.trim()) continue;
    const askedAt = epoch(r.askedAt);
    const startsAt = epoch(r.startsAt);
    const endsAt = epoch(r.endsAt);
    if (askedAt === null || startsAt === null || endsAt === null) continue;
    out.push({
      waitId: r.waitId,
      name: r.name.trim(),
      me: r.me === true,
      device: typeof r.device === 'string' && DEVICES.includes(r.device) ? r.device : 'Browser',
      askedAt,
      startsAt,
      endsAt,
      ready: r.ready === true,
      newNumberEnds: typeof r.newNumberEnds === 'string' && /^\d{2}$/.test(r.newNumberEnds) ? r.newNumberEnds : null,
      role: r.role === 'owner' ? 'owner' : 'staff',
    });
  }
  return out;
}

export interface NewPinAnswer {
  /** False: it was answered before, it ended, or its login changed meanwhile; `state` says what happened. */
  done: boolean;
  state: 'started' | 'stopped' | 'over' | 'changed';
}

/** staff_answer_new_pin's answer; null when it is not one. PURE. */
export function answerFrom(raw: unknown): NewPinAnswer | null {
  if (!isObj(raw)) return null;
  if (raw.error === 'GONE') return { done: false, state: 'over' };
  if (raw.error === 'NO_PERSON') return { done: false, state: 'changed' };
  if (raw.ok === true) return raw.state === 'started' || raw.state === 'stopped' ? { done: true, state: raw.state } : null;
  if (raw.ok !== false) return null;
  return { done: false, state: raw.state === 'started' || raw.state === 'stopped' ? raw.state : 'over' };
}

/** What the card says after an answer, in English (the card translates each line). `newNumber`: the login was to move too. PURE. */
export function answerLines(a: NewPinAnswer, newNumber: boolean, me: boolean): string[] {
  const W = NEW_PIN_WORDS;
  if (a.state === 'changed') return [W.changed];
  const what = a.state === 'started' ? [me ? W.saidYesMe : W.saidYes] : a.state === 'stopped' ? [newNumber ? W.saidNoNumber : W.saidNo] : [];
  if (!a.done) return [W.already, ...what];
  return a.state === 'stopped' ? [...what, W.saidNoNext] : what;
}

// ---------------------------------------------------------------- the mark of this browser

export const MARK_KEY = 'mettleup.browserMark.v1';

interface MarkStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

function browserStore(): MarkStore | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** This browser's mark, or null (never signed in here, or the browser blocks storage). */
export function readMark(store: MarkStore | null = browserStore()): string | null {
  try {
    const v = store?.getItem(MARK_KEY) ?? null;
    return isMark(v) ? v : null;
  } catch (e) {
    console.warn('[known device] the mark could not be read', e);
    return null;
  }
}

/** Kept through a sign-out, on purpose: it opens nothing by itself. */
export function keepMark(mark: string, store: MarkStore | null = browserStore()): void {
  try {
    store?.setItem(MARK_KEY, mark);
  } catch (e) {
    console.warn('[known device] the mark could not be kept', e);
  }
}

/** staff_remember_browser's mark; null for an old owner key (no person). PURE. */
export function markFrom(raw: unknown): string | null {
  return isObj(raw) && isMark(raw.mark) ? raw.mark : null;
}

const TRY_AGAIN_MS = 60_000;
const DAY_MS = 86_400_000;

/** Call now? At first yes; after a failed call once a minute; after a good one when 24 hours are over. PURE. */
export function rememberDue(at: { lastTry: number | null; lastGood: number | null }, now: number): boolean {
  if (at.lastTry !== null && now - at.lastTry < TRY_AGAIN_MS) return false;
  return at.lastGood === null || now - at.lastGood > DAY_MS;
}

/**
 * Tell the gym server that this browser is this person's: now, and again when the page comes to the front and it is due
 * (rememberDue). Never throws and shows nothing; a failure is logged. Returns the stop.
 */
export function keepBrowserKnown(key: string, remember: (key: string) => Promise<void> = rememberBrowser, host: PollHost = browserPollHost()): () => void {
  const at: { lastTry: number | null; lastGood: number | null } = { lastTry: null, lastGood: null };
  let stopped = false;
  let busy = false;
  const go = async () => {
    if (stopped || busy || !rememberDue(at, host.now())) return;
    busy = true;
    at.lastTry = host.now();
    try {
      await remember(key);
      at.lastGood = host.now();
    } catch (e) {
      console.warn('[known device] not saved this time; asked again when the page comes to the front', e);
    } finally {
      busy = false;
    }
  };
  const front = () => {
    if (host.visible()) void go();
  };
  const offVisibility = host.onVisibility(front);
  const offFocus = host.onFocus(front);
  void go();
  return () => {
    stopped = true;
    offVisibility();
    offFocus();
  };
}

// ---------------------------------------------------------------- the calls

export async function rememberBrowser(key: string): Promise<void> {
  const mark = markFrom(await call<unknown>('staff_remember_browser', { p_key: key, p_mark: readMark() }));
  if (mark) keepMark(mark);
}

/** Throws when there is no answer (the page then says so and asks again). */
export async function newPinState(waitKey: string): Promise<NewPinStatus> {
  const s = stateFrom(await call<unknown>('staff_new_pin_state', { p_wait_key: waitKey }));
  if (!s) throw new Error('UNKNOWN');
  return s;
}

export async function newPinAsks(key: string): Promise<NewPinAsk[]> {
  return asksFrom(await call<unknown>('staff_new_pin_asks', { p_key: key }));
}

export async function answerNewPin(key: string, waitId: string, yes: boolean): Promise<NewPinAnswer> {
  const a = answerFrom(await call<unknown>('staff_answer_new_pin', { p_key: key, p_wait: waitId, p_yes: yes }));
  if (!a) throw new Error('UNKNOWN');
  return a;
}
