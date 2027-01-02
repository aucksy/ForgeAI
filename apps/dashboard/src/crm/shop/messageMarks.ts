/**
 * R-1199: who opened WhatsApp for which member, on every device of the gym (words: logic/messageMarks.ts; server: 0196).
 * One state for the whole panel, like shop/birthdayAuto.ts; a late answer for a gym the owner already left is dropped.
 *  - Read when a page or a box with these lines opens, at the top bar's Refresh, and every 5 minutes in view (one timer
 *    for the whole panel). One reading at a time, and none within 10 seconds of the last one. A row never reads by itself.
 *  - A tap shows the line on this device at once and is then sent. No answer: it stays in memory and each reading first
 *    sends what waits, with the same once id. The server's "ok: false", INVALID and BAD_KEY are final: not sent again,
 *    and the line stays on this device until the page is loaded again.
 *  - Not online, the demo gym, or a server without these functions: no lines and no error.
 *  - F687 (0242): who was told in the app stands beside it, in the same reading, with its own answer and its own "not on this
 *    server". One never hides or stops the other. The demo gym has only these: its pretend server makes them up.
 * WhatsApp itself never waits for any of this.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { isDemoLocked } from '../../lib/demoLock';
import { newOnceAction } from '../../lib/onceId';
import { useAuth } from '../auth/AuthProvider';
import { takerOf } from '../auth/permissions';
import type { NoticeMark } from '../logic/appNotice';
import { MARK_KEEP_MS, newestMarks, ORDER_AWAY_MS, ORDER_IDLE_MS, type MarkKind, type MessageMark } from '../logic/messageMarks';
import { startVisiblePoll } from '../logic/visiblePoll';
import { isNoSuchFunction } from '../logic/workoutOffer';
import { HANDS } from '../ui/landOn';
import { usePanelRefresh } from '../ui/usePanelRefresh';
import * as api from './api';
import { listNotices, noNoticesHere } from './appNoticeApi';

const EVERY_MS = 5 * 60_000;
/** No second reading within this long of the last one. */
export const READ_GAP_MS = 10_000;

/** A line written on this device. 'saved' ones go at the next reading: the server's list has them. */
interface OwnMark extends MessageMark {
  key: string;
  once: string;
  state: 'waits' | 'sending' | 'saved' | 'refused';
}

interface State {
  /** The gym the panel is on now. */
  key: string | null;
  /** This gym's server does not know these functions yet. */
  off: boolean;
  server: readonly MessageMark[];
  /** Of every gym opened on this page, so a line that waits is not lost at a change of branch. */
  own: readonly OwnMark[];
  /** The newest line of each member of the gym on screen. */
  newest: ReadonlyMap<string, MessageMark>;
  /** F687: the newest message in the app of each member of the gym on screen; null = not read yet. */
  notices: ReadonlyMap<string, NoticeMark> | null;
  /** F687: this gym's server does not know messages in the app (0242) yet. */
  noticesOff: boolean;
}

let state: State = { key: null, off: false, server: [], own: [], newest: new Map(), notices: null, noticesOff: false };
let flight: { key: string; done: Promise<boolean> } | null = null;
let lastAt = -Infinity;
const listeners = new Set<() => void>();

function set(change: Partial<Omit<State, 'newest'>>): void {
  const next = { ...state, ...change };
  state = { ...next, newest: next.off ? new Map() : newestMarks(next.server, next.own.filter((o) => o.key === next.key)) };
  for (const l of listeners) l();
}

const subscribe = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const read = (): State => state;

/** Start over for a gym the panel just moved to. */
function enterGym(key: string): void {
  if (state.key === key) return;
  lastAt = -Infinity;
  set({ key, off: false, server: [], notices: null, noticesOff: false });
}

/** This server does not know these functions: no lines for this gym. */
function noFunctions(key: string): void {
  set({ own: state.own.filter((o) => o.key !== key), ...(state.key === key ? { off: true, server: [] } : {}) });
}

const setOwn = (once: string, to: OwnMark['state']): void => set({ own: state.own.map((o) => (o.once === once ? { ...o, state: to } : o)) });

const refusedForGood = (e: unknown): boolean => /\b(INVALID|BAD_KEY)\b/.test(String((e as { message?: unknown } | null)?.message ?? e));

/** Send one line that waits. False when there was no answer, so the others wait too. */
async function send(once: string): Promise<boolean> {
  const o = state.own.find((x) => x.once === once);
  if (!o || o.state !== 'waits') return true;
  setOwn(once, 'sending');
  try {
    const agoS = Math.max(0, Math.round((Date.now() - o.at) / 1000));
    const saved = await api.markMessage(o.key, { memberId: o.memberId, kind: o.kind, once, agoS });
    if (!saved) console.warn('[messages] the server does not keep this "opened WhatsApp" line; it stays on this device');
    setOwn(once, saved ? 'saved' : 'refused');
    return true;
  } catch (e) {
    if (isNoSuchFunction(e)) {
      noFunctions(o.key);
      return true;
    }
    const final = refusedForGood(e);
    console.warn(`[messages] an "opened WhatsApp" line was not written down${final ? '' : '; trying again at the next reading'}`, e);
    setOwn(once, final ? 'refused' : 'waits');
    return final;
  }
}

async function readNow(key: string): Promise<boolean> {
  const now = Date.now();
  // A line that waited 3 days shows nowhere any more.
  if (state.own.some((o) => now - o.at >= MARK_KEEP_MS)) set({ own: state.own.filter((o) => now - o.at < MARK_KEEP_MS) });
  const waiting = state.own.filter((o) => o.key === key && o.state === 'waits').sort((a, b) => a.at - b.at);
  for (const o of waiting) if (!(await send(o.once))) break;
  // Written down before this reading: the server's list has it (or a newer one), by the server's own clock.
  const kept = new Set(state.own.filter((o) => o.key === key && o.state === 'saved').map((o) => o.once));
  try {
    const server = await api.listMessageMarks(key);
    if (state.key === key) set({ off: false, server, own: state.own.filter((o) => !kept.has(o.once)) });
    return true;
  } catch (e) {
    if (isNoSuchFunction(e)) {
      noFunctions(key);
      return true;
    }
    console.warn('[messages] who opened WhatsApp was not read; trying again later', e);
    return false;
  }
}

/** F687: who was told in the app. Also right after a send, so the line stands beside each member at once. Never throws. */
export async function readNotices(key: string): Promise<boolean> {
  try {
    const list = await listNotices(key);
    if (state.key === key) set({ notices: new Map(list.map((m) => [m.memberId, m])), noticesOff: false });
    return true;
  } catch (e) {
    if (noNoticesHere(e)) {
      if (state.key === key) set({ notices: new Map(), noticesOff: true });
      return true;
    }
    console.warn('[messages] who was told in the app was not read; trying again later', e);
    return false;
  }
}

/** Read the gym's lines, unless a reading runs or ended less than 10 seconds ago. False when there was no answer. */
export function readMessageMarks(key: string): Promise<boolean> {
  enterGym(key);
  if (flight?.key === key) return flight.done;
  const since = Date.now() - lastAt;
  if (since >= 0 && since < READ_GAP_MS) return Promise.resolve(true);
  lastAt = Date.now();
  const both = Promise.all([isDemoLocked() ? true : readNow(key), readNotices(key)]).then((ok) => ok.every(Boolean));
  const done: Promise<boolean> = both.finally(() => {
    if (flight?.done === done) flight = null;
  });
  flight = { key, done };
  return done;
}

let users = 0;
let stopPoll: (() => void) | null = null;

/** A page or a box with these lines opened; returns the way to leave. The first one starts the panel's one timer. */
export function openMessageMarks(key: string): () => void {
  enterGym(key);
  users += 1;
  if (users === 1) {
    stopPoll = startVisiblePoll(async () => {
      if (state.key) await readMessageMarks(state.key);
    }, EVERY_MS);
  } else void readMessageMarks(key);
  return () => {
    users -= 1;
    if (users > 0) return;
    stopPoll?.();
    stopPoll = null;
  };
}

/** Someone opened WhatsApp for this member here: show it now, then write it down. Never throws; nobody waits for it. */
export function noteMessageOpened(key: string, mark: { memberId: string; kind: MarkKind; byName: string | null }): void {
  enterGym(key);
  if (state.off) return;
  const once = newOnceAction();
  set({ own: [...state.own, { ...mark, key, once, at: Date.now(), state: 'waits' }] });
  void send(once);
}

/** The newest line of a member of the gym on screen (for tests and the hooks below). */
export function messageMarkOf(key: string | null, memberId: string): MessageMark | null {
  return key !== null && state.key === key ? (state.newest.get(memberId) ?? null) : null;
}

/** F687: the newest message in the app of a member of the gym on screen (for tests and the hooks below). */
export function noticeMarkOf(key: string | null, memberId: string): NoticeMark | null {
  return key !== null && state.key === key ? (state.notices?.get(memberId) ?? null) : null;
}
/** F687: this gym's server has no messages in the app. False until it answered. */
export const noticesOff = (key: string | null): boolean => key !== null && state.key === key && state.noticesOff;

/** The gym whose marks show. In the demo gym null, but for the messages in the app. */
function useMarksKey(inDemo = false): string | null {
  const { session } = useAuth();
  return session?.online && (inDemo || !isDemoLocked()) ? (session.ownerKey ?? null) : null;
}

/**
 * For a page or a box: it reads when it opens. `noteOpened` is for the tap that opens WhatsApp. `appOff` (F687): this gym's
 * server has no messages in the app, or this device has no online sign-in ("Start demo", a gym that is only on this device),
 * so the page offers only WhatsApp.
 */
export function useMessageMarks(): { markOf: (memberId: string) => MessageMark | null; noteOpened: (memberId: string, kind: MarkKind) => void; appOff: boolean } {
  const waKey = useMarksKey();
  const key = useMarksKey(true);
  const { name } = takerOf(useAuth().session);
  const s = useSyncExternalStore(subscribe, read, read);
  useEffect(() => (key ? openMessageMarks(key) : undefined), [key]);
  usePanelRefresh(() => (key ? readMessageMarks(key) : true), key !== null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `s` is what messageMarkOf reads
  const markOf = useCallback((memberId: string) => messageMarkOf(waKey, memberId), [waKey, s]);
  const noteOpened = useCallback(
    (memberId: string, kind: MarkKind) => {
      if (waKey) noteMessageOpened(waKey, { memberId, kind, byName: name });
    },
    [waKey, name],
  );
  return { markOf, noteOpened, appOff: key === null || noticesOff(key) };
}

/** The members with a line of the last 3 days, for the gym on screen. */
const writtenNow = (key: string | null): string[] => {
  const now = Date.now();
  return key !== null && state.key === key ? [...state.newest.values()].filter((m) => now - m.at < MARK_KEEP_MS).map((m) => m.memberId) : [];
};

/**
 * F592: the members to put at the end of a list on Today (logic/messageMarks.ts writtenLast). A row never moves under a
 * finger: the set changes with a reading only when nobody touched the page for a minute (a page that just opened was not
 * touched yet). Coming back from WhatsApp is a touch too; coming back after 10 minutes is a new visit.
 */
export function useWrittenOrder(): ReadonlySet<string> {
  const key = useMarksKey();
  const s = useSyncExternalStore(subscribe, read, read);
  const [ids, setIds] = useState<ReadonlySet<string>>(() => new Set(writtenNow(key)));
  const touchedAt = useRef(-Infinity);
  useEffect(() => {
    let awaySince: number | null = null;
    const touch = () => {
      touchedAt.current = Date.now();
    };
    const look = () => {
      if (document.visibilityState === 'hidden') awaySince = Date.now();
      else if (awaySince !== null) {
        touchedAt.current = Date.now() - awaySince < ORDER_AWAY_MS ? Date.now() : -Infinity;
        awaySince = null;
      }
    };
    for (const e of HANDS) window.addEventListener(e, touch, { capture: true, passive: true });
    document.addEventListener('visibilitychange', look);
    return () => {
      for (const e of HANDS) window.removeEventListener(e, touch, true);
      document.removeEventListener('visibilitychange', look);
    };
  }, []);
  useEffect(() => {
    if (Date.now() - touchedAt.current < ORDER_IDLE_MS) return;
    const next = writtenNow(key);
    setIds((old) => (next.length === old.size && next.every((id) => old.has(id)) ? old : new Set(next)));
  }, [key, s]);
  return ids;
}

/** For one row: the line that the page's reading brought. It never reads by itself. */
export function useMessageMark(memberId: string): MessageMark | null {
  const key = useMarksKey();
  useSyncExternalStore(subscribe, read, read);
  return messageMarkOf(key, memberId);
}

/** F687: the same, for who was told in the app. */
export function useNoticeMark(memberId: string): NoticeMark | null {
  const key = useMarksKey(true);
  useSyncExternalStore(subscribe, read, read);
  return noticeMarkOf(key, memberId);
}
