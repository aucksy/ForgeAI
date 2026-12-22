/**
 * F446 (R-1099, design X5), QA builds only (the 'watchCard' stand-in that qa-device.yml writes into app.json): the
 * cloud phone has no Wear OS watch, so neither watch card (the first workout start, the Workout tab) could ever be
 * photographed there. mettleup://qa-watch?watch=missing (a watch that lacks MettleUp), ?watch=installed (every watch
 * has it) or ?watch=none (no watch connected) stands in for Wear OS's answer for this run, in readWatchState and
 * readWatchStateQuick (tracker/services/watchInstall.ts). Any other value (or no value) takes the stand-in back.
 * Read on the welcome by the root layout and after setup by the app/qa-watch route, so it works at any point of a
 * flow. Store and GitHub release builds carry no stand-in, so the link does nothing there. Kept in memory only (one
 * app run). This file reads no native module: the caller hands in the build's extra (expo-constants).
 */
import type { WatchState } from './watchInstall';

/** Does this build carry the stand-in (app.json extra.qaStandIns has 'watchCard')? PURE. */
export function hasWatchCardStandIn(extra: unknown): boolean {
  const list = extra && typeof extra === 'object' ? (extra as { qaStandIns?: unknown }).qaStandIns : undefined;
  return Array.isArray(list) && list.includes('watchCard');
}

/** The watch state a qa-watch link names; undefined = not a qa-watch link; null = take the stand-in back. PURE. */
export function qaWatchFromUrl(url: string | null | undefined): WatchState | null | undefined {
  const m = /^[a-z][a-z0-9+.-]*:\/\/\/?qa-watch\/?(?:\?(.*))?$/i.exec(String(url ?? '').trim());
  if (!m) return undefined;
  return qaWatchFromParam(/(?:^|&)watch=([a-z]+)/.exec(m[1] ?? '')?.[1]);
}

/** The watch state a link's `watch` value names; null = take the stand-in back. PURE. */
export function qaWatchFromParam(w: string | null | undefined): WatchState | null {
  return w === 'missing' || w === 'installed' || w === 'none' ? w : null;
}

let stood: WatchState | null = null;

/** The stood-in Wear OS answer for this run, or null (ask the real Wear OS). Always null in a store build. */
export function qaWatchState(): WatchState | null {
  return stood;
}

/** Sets (or takes back) the stand-in, only in a build that carries it. True when applied. Never throws. */
export function applyQaWatch(w: WatchState | null, extra: unknown): boolean {
  try {
    if (!hasWatchCardStandIn(extra)) return false;
    stood = w;
    console.log(`[QA] watch card stand-in: watch=${w ?? 'real'}`);
    return true;
  } catch (e) {
    console.warn('[QA] the watch link could not be applied', e);
    return false;
  }
}

/** A qa-watch link (the welcome's link reader): true when it was one and it was applied. Never throws. */
export function applyQaWatchLink(url: string | null | undefined, extra: unknown): boolean {
  const w = qaWatchFromUrl(url);
  if (w === undefined) return false;
  return applyQaWatch(w, extra);
}
