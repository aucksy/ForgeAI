/**
 * verify-tap-answers (design D2): did the app leave for WhatsApp, and is it back? ONE record for each running check,
 * outside React, so two pages that draw the same check never disagree, and a page drawn afresh (gym colours) goes on.
 * React reads it through useWaCheck (components/WaCheckWaiting.tsx).
 *
 * By id and not "the last check only": two pages can be open on top of each other with a check of their own (a join
 * page, and Settings above it). With one record they would take it from each other at every draw, without end.
 */
import { AppState } from 'react-native';

import { awayAfter, NOT_AWAY, waCheckPhase, type Away, type WaCheckPhase } from './waCheckPhase';

export type CheckTrack = {
  id: string;
  away: Away;
  /** The page has given way to the waiting card, for good: the app was in the background, or the card was shown. */
  gone: boolean;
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
  const made: CheckTrack = { id, away: awayAfter(NOT_AWAY, state, Date.now()), gone: state === 'background' };
  tracks.set(id, made);
  return made;
}

/** The waiting card of this check was on the screen: it stays, also when "Open WhatsApp" is tapped on it. */
export function cardShown(id: string): void {
  const t = trackFor(id);
  if (!t.gone) put({ ...t, gone: true });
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
 */
export function checkView(t: CheckTrack | null, now: number, problem: boolean, openedAt: number | null): { phase: WaCheckPhase; here: boolean } {
  const phase = waCheckPhase(t?.away.backAt ?? null, now, problem, openedAt, t != null && t.away.away && t.away.backAt === null);
  return { phase, here: t != null && phase === 'opening' && !t.gone };
}
