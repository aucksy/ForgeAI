/**
 * verify-tap-answers (design D2): did the app leave for WhatsApp, and is it back? ONE record for each running check,
 * outside React, so two pages that draw the same check never disagree, and a page drawn afresh (gym colours) goes on.
 * React reads it through useWaCheck (components/WaCheckWaiting.tsx).
 *
 * By id and not "the last check only": two pages can be open on top of each other with a check of their own (a join
 * page, and Settings above it). With one record they would take it from each other at every draw, without end.
 */
import { AppState } from 'react-native';

import type { CheckStatus, DownWords, WaDown } from '@/shop/findGym';

import { awayAfter, NOT_AWAY, waCheckPhase, type Away, type WaCheckPhase } from './waCheckPhase';

export type CheckTrack = {
  id: string;
  away: Away;
  /** The page has given way to the waiting card, for good: the app was in the background, or the card was shown. */
  gone: boolean;
  /** F590 (R-1138): when the line "another number" first showed for this check; null = it did not. */
  lineAt: number | null;
  /** F590: WhatsApp was opened again after that line. */
  again?: boolean;
  /** R-1403: what the server last said about WhatsApp (findGym.DownWords), and `lost` = its newest answer did not come. */
  down?: WaDown;
  desk?: true;
  lost?: boolean;
  /** R-1403: this check was 'number' at some time: WhatsApp did not open by itself then (cameBack). */
  shut?: boolean;
};

const tracks = new Map<string, CheckTrack>();
const readers = new Set<() => void>();
let listening = false;

function put(t: CheckTrack): void {
  tracks.set(t.id, t);
  readers.forEach((f) => f());
}

function note(state: string): void {
  const now = Date.now();
  for (const t of [...tracks.values()]) {
    const away = awayAfter(t.away, state, now);
    const gone = t.gone || state === 'background';
    if (away !== t.away || gone !== t.gone) put({ ...t, away, gone });
  }
}

/** The record of this check; the same object until something changes. A new id starts a new one. */
export function trackFor(id: string): CheckTrack {
  const known = tracks.get(id);
  if (known) return known;
  if (!listening) {
    listening = true;
    AppState.addEventListener('change', note);
  }
  // WhatsApp may have covered the app before this first look (it opens on the same tap): that counts as leaving too.
  const state = AppState.currentState;
  const made: CheckTrack = { id, away: awayAfter(NOT_AWAY, state, Date.now()), gone: state === 'background', lineAt: null };
  tracks.set(id, made);
  return made;
}

/** The waiting card of this check was on the screen: it stays, also when "Open WhatsApp" is tapped on it. */
export function cardShown(id: string): void {
  const t = trackFor(id);
  if (!t.gone) put({ ...t, gone: true });
}

/** F590: the line of the other number is on the screen. The first time counts. */
export function otherNumberShown(id: string): void {
  const t = trackFor(id);
  if (t.lineAt === null) put({ ...t, lineAt: Date.now() });
}

/** F590: WhatsApp was opened again after that line: from now on the card says that her message is still not here. */
export function openedAgain(id: string): void {
  const t = trackFor(id);
  if (!t.again) put({ ...t, again: true });
}

/**
 * R-1403: the newest answer of the server for this check; null = none came. Kept only while WhatsApp is down: with no such
 * word, now or before, the record stays as it is. An answer that ends the check says nothing about WhatsApp.
 */
export function serverSaid(id: string, a: (DownWords & Partial<Pick<CheckStatus, 'state'>>) | null): void {
  const known = tracks.get(id);
  if (a === null) {
    if (known?.down && !known.lost) put({ ...known, lost: true });
    return;
  }
  if (a.state !== undefined && a.state !== 'waiting' && a.state !== 'wrong_number') return;
  if (!a.down && !known?.down) return;
  const t = trackFor(id);
  if (t.down === a.down && t.desk === a.desk && !t.lost) return;
  put({ ...t, down: a.down, desk: a.desk, lost: false, shut: t.shut || a.down === 'number' });
}

/** R-1403: the words that came with the code. Not when the check runs already: a later answer is newer. */
export function startSaid(id: string, a: DownWords): void {
  if (!tracks.has(id)) serverSaid(id, a);
}

/** The check ended ("Start again", the proof came): a later one with the same id (test builds) starts new. */
export function dropTrack(id: string): void {
  tracks.delete(id);
}

/** For useSyncExternalStore: `f` runs at each change; the answer stops it. */
export function subscribe(f: () => void): () => void {
  readers.add(f);
  return () => void readers.delete(f);
}

/**
 * What a page draws for the check `t` (null = none runs): the phase of the waiting card, with the rules of
 * waCheckPhase, and `here` = the page stays in place of the card, because WhatsApp is opening and the app is still here. PURE.
 *
 * `other` (F590, R-1138): the server says that the newest message came from another number. It says so until the right
 * message comes. So when she opened WhatsApp again after that line, the page is the one of a normal check, and only 20
 * seconds after she is back the line shows again: it never blames the message that she sent a moment ago.
 */
export function checkView(t: CheckTrack | null, now: number, problem: boolean, openedAt: number | null, other = false): { phase: WaCheckPhase; here: boolean } {
  if (t?.down === 'number') return { phase: waCheckPhase(null, now, problem, openedAt, false, t.down, t.lost), here: false };
  if (t && other && sentAgain(t, openedAt)) {
    const phase = waCheckPhase(backSince(t, openedAt), now, false, openedAt, t.away.away);
    return { phase: phase === 'slow' ? 'send' : phase, here: false };
  }
  const back = cameBack(t, openedAt);
  const phase = waCheckPhase(back, now, problem, openedAt, t != null && t.away.away && back === null);
  return { phase, here: t != null && phase === 'opening' && !t.gone };
}

/**
 * When she came back from WhatsApp. R-1403: after a time with WhatsApp down, only a return from the WhatsApp that the app
 * opened counts: a locked phone at the front desk is no reason for "Verifying your number…". PURE.
 */
export function cameBack(t: CheckTrack | null, openedAt: number | null): number | null {
  if (!t) return null;
  if (!t.shut) return t.away.backAt;
  return openedAt === null ? null : backSince(t, openedAt);
}

/** F590: WhatsApp was opened again after the line of the other number showed. PURE. */
export function sentAgain(t: CheckTrack, openedAt: number | null): boolean {
  return t.lineAt !== null && openedAt !== null && openedAt > t.lineAt;
}

/** F590: when she came back from the WhatsApp that was opened at `openedAt`; an older return does not count. PURE. */
export function backSince(t: CheckTrack, openedAt: number | null): number | null {
  const back = t.away.backAt;
  return back !== null && openedAt !== null && back < openedAt ? null : back;
}
