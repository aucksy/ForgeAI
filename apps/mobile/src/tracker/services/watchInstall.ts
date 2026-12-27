/**
 * F67 "Install the watch app from the phone" (owner-approved spec, 29 Oct 2026).
 *
 * The phone asks Wear OS (native: WearSync.watchAppState, NodeClient + CapabilityClient with the
 * watch app's capability "forgeai_watch_app", android/wear res/values/wear.xml) whether a watch is
 * connected and whether every connected watch has the MettleUp watch app. Then:
 *  - Workout tab: after the member's first finished workout, with a watch connected and the app
 *    missing, ONE card (F446 look, components/WatchOfferCard.tsx: the watch picture, "Install MettleUp on your
 *    watch" + "Not now"; after a tap the result line + "Got it"). It goes
 *    for good after "Not now", after the watch's Play Store opened, or once the app is seen on the
 *    watch (meta key `watch_install_card` = 'done', like lib/layoutHints.ts). No watch, no card.
 *  - Settings: a "Your watch" row that says "Installed" or "Install on watch" (left out with no
 *    watch, or when Wear OS cannot say).
 * "Install on watch" asks the watch to open its Play Store on the MettleUp page (native:
 * WearSync.installOnWatch, RemoteActivityHelper + market://details?id=com.mettleup.app). Anything
 * that goes wrong (no Play services, the watch refuses, a timeout) never crashes: it is logged and
 * the member reads the fallback "Open Play Store on your watch and search MettleUp."
 *
 * The watch app is not on Play yet (it waits on the owner); the link is the right one for when it is.
 */
import { getMeta, setMeta } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';

import { qaWatchState } from './qaWatch';
import { nativeInstallOnWatch, nativeWatchAppState } from './restCard';

/** What Wear OS says: no watch, every watch has MettleUp, one lacks it, or it could not say. */
export type WatchState = 'none' | 'installed' | 'missing' | 'unknown';

/** What "Install on watch" did. */
export type InstallResult = 'opened' | 'installed' | 'none' | 'failed' | 'unknown';

const STATES: readonly WatchState[] = ['none', 'installed', 'missing', 'unknown'];
const RESULTS: readonly InstallResult[] = ['opened', 'installed', 'none', 'failed', 'unknown'];

/** The native answer as a state; anything else (null, an older build, junk) is 'unknown'. PURE. */
export function parseWatchState(raw: unknown): WatchState {
  return typeof raw === 'string' && (STATES as readonly string[]).includes(raw) ? (raw as WatchState) : 'unknown';
}

/** The native answer to "Install on watch"; anything else is 'failed'. PURE. */
export function parseInstallResult(raw: unknown): InstallResult {
  return typeof raw === 'string' && (RESULTS as readonly string[]).includes(raw) ? (raw as InstallResult) : 'failed';
}

export const CARD_KEY = 'watch_install_card';
/** The stored mark: the card never shows again. */
export const CARD_DONE = 'done';

export interface WatchCardInput {
  /** What Wear OS says now. */
  state: WatchState;
  /** The member has at least one saved workout (null = not read yet). */
  hasWorkouts: boolean | null;
  /** The welcome demo's sample workouts are loaded (they are not the member's own). */
  demo: boolean;
  /** The stored mark (`CARD_KEY`), null = never closed; undefined = not read yet. */
  stored: string | null | undefined;
}

/**
 * The Workout tab's card shows only after a finished workout of the member's own, with a watch
 * connected that lacks the app, and never once closed or done. Unknown counts as no. PURE.
 */
export function watchCardShows(o: WatchCardInput): boolean {
  if (o.stored === undefined || o.stored === CARD_DONE) return false;
  if (o.hasWorkouts !== true || o.demo) return false;
  return o.state === 'missing';
}

/** Once the app is on the watch the card is never needed again: store the mark. PURE. */
export function stateEndsCard(state: WatchState): boolean {
  return state === 'installed';
}

/** After a tap on "Install on watch": the card is done when the Play Store opened or the app is there. PURE. */
export function resultEndsCard(r: InstallResult): boolean {
  return r === 'opened' || r === 'installed';
}

// ------------------------------------------------------------------ words (member-words skill)
export const WATCH_WORDS = {
  cardTitle: 'MettleUp works on your watch too', // member-words (Settings > "Your watch" row)
  install: 'Install on watch', // member-words
  notNow: 'Not now', // member-words
  gotIt: 'Got it', // member-words
  rowTitle: 'Your watch', // member-words
  installed: 'Installed', // member-words
  opened: 'Check your watch: its Play Store is open on MettleUp. Tap Install there.', // member-words
  already: 'MettleUp is already on your watch. When you start a workout, it opens on your watch too.', // member-words (UAT 1 Nov 2026: says what happens next)
  noWatch: 'Your watch is not connected. Open Play Store on your watch and search MettleUp.', // member-words
  fallback: 'Open Play Store on your watch and search MettleUp.', // member-words
  opening: 'Opening on your watch…', // member-words
  // F446 "design B, short" (owner yes 18 Dec 2026 19:53 IST): both watch cards, no title and no body line.
  installFull: 'Install MettleUp on your watch', // member-words (his words)
  pictureLabel: 'MettleUp on your watch: rest timer, next set and heart rate', // member-words (screen reader)
  // R-1277: the watch is behind the phone. Play may have no newer watch app yet, so no line promises an update. member-words
  older: 'Older version on your watch',
  olderTitle: 'Your watch has an older version of MettleUp',
  olderTap: 'Tap to look for the update on your watch',
  // R-1277: with "Open MettleUp on my watch" switched off. member-words
  alreadyByHand: 'MettleUp is already on your watch. Open it there when you start a workout.',
} as const;

/** F446: the watch cards' picture words, the same in every state (picture words, not instructions). */
export const WATCH_PICTURE = {
  rest: 'REST',
  time: '1:24',
  nextLabel: 'NEXT SET',
  next: '60 × 9',
  heartLabel: 'HEART',
  heart: '132',
} as const;

/** What the watch card's footer shows. `install` null = no Install button (after a tap, whatever the result). */
export interface WatchOfferView {
  /** The primary button's label, or null once Install was tapped. */
  install: string | null;
  /** The result line after a tap, or null before. */
  note: string | null;
  /** The text button that closes the card: "Not now" before a tap, "Got it" after. Always there. */
  close: string;
}

/** F446 (X4): the footer before and after a tap on Install. The card ALWAYS has a way to close. PURE. */
export function watchOfferView(busy: boolean, note: string | null): WatchOfferView {
  if (note != null) return { install: null, note, close: WATCH_WORDS.gotIt };
  return { install: busy ? WATCH_WORDS.opening : WATCH_WORDS.installFull, note: null, close: WATCH_WORDS.notNow };
}

/**
 * The Settings row's grey line; null = leave the row out (no watch, or Wear OS cannot say). R-1277: `older` = a connected
 * watch has an older MettleUp than this phone (watchUpdate.ts 'update-ready'). PURE.
 */
export function watchRowLine(state: WatchState, older = false): string | null {
  if (state === 'installed') return older ? WATCH_WORDS.older : WATCH_WORDS.installed;
  if (state === 'missing') return WATCH_WORDS.install;
  return null;
}

/** The one line the member reads after "Install on watch". `opensByItself`: "Open MettleUp on my watch" is on. PURE. */
export function installNote(r: InstallResult, opensByItself = true): string {
  switch (r) {
    case 'opened':
      return WATCH_WORDS.opened;
    case 'installed':
      return opensByItself ? WATCH_WORDS.already : WATCH_WORDS.alreadyByHand;
    case 'none':
      return WATCH_WORDS.noWatch;
    default:
      return WATCH_WORDS.fallback;
  }
}

// ------------------------------------------------------------------ the phone
/** The JS side waits at most this long for Wear OS (native has its own, shorter timeouts). */
const STATE_WAIT_MS = 10_000;
const INSTALL_WAIT_MS = 20_000;

function within<T>(p: Promise<T>, ms: number, late: T, what: string): Promise<T> {
  return new Promise<T>((resolve) => {
    const t = setTimeout(() => {
      console.warn(`[watch install] ${what} timed out`);
      resolve(late);
    }, ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(t);
        console.warn(`[watch install] ${what} failed`, e);
        resolve(late);
      },
    );
  });
}

/** What Wear OS says now; 'unknown' with no native piece, an error or a timeout. Never throws. */
export async function readWatchState(): Promise<WatchState> {
  // F446 (X5), QA builds only: mettleup://qa-watch stands in for Wear OS (null in a store build: the real answer).
  const qa = qaWatchState();
  const raw = qa ?? (await within(nativeWatchAppState(), STATE_WAIT_MS, null, 'watch lookup'));
  const s = parseWatchState(raw);
  if (raw != null && s === 'unknown') console.warn('[watch install] Wear OS could not say', raw);
  if (stateEndsCard(s)) markWatchCardDone().catch((e: unknown) => console.warn('[watch install] could not save the card mark', e));
  return offerableState(s);
}

/**
 * R-267 UAT (1 Nov 2026): the watch app is not on Play yet (it waits on the owner's answer to Play's
 * health question, inbox #71). Until it is, "Install on watch" ends in a Play Store search that finds
 * nothing, so no screen offers it: a watch that lacks the app reads as 'unknown' (no intro screen,
 * no Workout cards, no Settings row).
 * R-269 (owner, 1 Nov): back on. Registered testers can install the watch app from Play, and the
 * same link works once it is in production.
 */
export const WATCH_APP_ON_PLAY = true;

/** The state the offers may use: 'missing' only once the watch app is on Play. PURE. */
export function offerableState(s: WatchState, onPlay: boolean = WATCH_APP_ON_PLAY): WatchState {
  return s === 'missing' && !onPlay ? 'unknown' : s;
}

/** "Install on watch": opens the watch's Play Store on MettleUp. Never throws. */
export async function installOnWatch(): Promise<InstallResult> {
  const raw = await within(nativeInstallOnWatch(), INSTALL_WAIT_MS, 'failed', 'watch Play Store');
  const r = parseInstallResult(raw);
  if (r === 'failed' || r === 'unknown') console.warn('[watch install] the watch Play Store did not open', raw);
  if (resultEndsCard(r)) markWatchCardDone().catch((e: unknown) => console.warn('[watch install] could not save the card mark', e));
  return r;
}

/** The stored card mark, or null. Never throws (a failed read hides the card this time). */
export async function readWatchCardMark(): Promise<string | null> {
  try {
    return await getMeta(CARD_KEY);
  } catch (e) {
    console.warn('[watch install] could not read the card mark', e);
    return CARD_DONE;
  }
}

/** "Not now", the Play Store opened, or the app is on the watch: the card never shows again. */
export async function markWatchCardDone(): Promise<void> {
  await enqueueWrite(() => setMeta(CARD_KEY, CARD_DONE));
}

// ------------------------------------------------------------------ R-248: at the first workout start
/**
 * R-248 (owner 31 Oct 2026: "we give them a notification when they start the workout for the first
 * time"): the first time a member STARTS a workout with a watch that lacks the app, a slim card at
 * the top of the workout screen offers the watch app. In the app, not a phone notification: the
 * workout and rest notifications are already in the shade, and the notification permission may be
 * off (FotMob's in-app prompt doubled its watch installs). Shown once (`START_KEY`); the
 * after-workout card above stays as the one second chance, unless the watch's Play Store opened.
 */
export const START_KEY = 'watch_install_start';

export interface StartCardInput {
  /** What Wear OS says now. */
  state: WatchState;
  /** A live workout that has just begun (watchOpen.ts START_WINDOW_MS): not a resume, an edit or a past log. */
  freshStart: boolean;
  /** The welcome demo's sample workouts are loaded. */
  demo: boolean;
  /** The stored `START_KEY` mark; undefined = not read yet. */
  startStored: string | null | undefined;
  /** The stored `CARD_KEY` mark; 'done' = the watch app was already offered to the end. */
  cardStored: string | null | undefined;
}

/** The workout screen's card: a fresh start, a watch that lacks the app, never shown before. Unknown counts as no. PURE. */
export function watchStartCardShows(o: StartCardInput): boolean {
  if (o.startStored === undefined || o.startStored === CARD_DONE) return false;
  if (o.cardStored === undefined || o.cardStored === CARD_DONE) return false;
  if (!o.freshStart || o.demo) return false;
  return o.state === 'missing';
}

/** The stored start-card mark, or null. Never throws (a failed read hides the card this time). */
export async function readStartCardMark(): Promise<string | null> {
  try {
    return await getMeta(START_KEY);
  } catch (e) {
    console.warn('[watch install] could not read the start card mark', e);
    return CARD_DONE;
  }
}

/**
 * R-248 review: the watch state, or 'unknown' after [ms]. The start card waits
 * only this long, so nothing pops in or changes after the member has started (the full wait is 10 s).
 */
export function readWatchStateQuick(ms: number): Promise<WatchState> {
  // F446 (X5), QA builds only: the stood-in answer at once, never the timeout's 'unknown'.
  if (qaWatchState() != null) return readWatchState();
  return within(readWatchState(), ms, 'unknown', 'quick watch lookup');
}

/** The start card was shown: it never shows again. */
export async function markStartCardDone(): Promise<void> {
  await enqueueWrite(() => setMeta(START_KEY, CARD_DONE));
}
