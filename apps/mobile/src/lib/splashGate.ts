/**
 * R-1287: when the logo of the start leaves. It stays until the first page can be seen, never longer than its limits:
 * a start-up, a question or a page that gives no answer never keeps a member out of the app.
 *  - `splashMayGo` is the whole rule (PURE).
 *  - `splashWatch` holds its three timers. They count by themselves and do not compare clocks, because a phone may set
 *    its clock while it starts.
 *  - `noteFirstShown`: the first page is on the screen (or another page than the Workout tab opens first).
 */
import { create } from 'zustand';

import { SPLASH_APP_MS, SPLASH_HARD_MS, START_SLOW_MS } from './firstView';

export interface SplashFacts {
  /** Start-up answered, the fonts and the look are there. */
  ready: boolean;
  status: 'loading' | 'welcome' | 'ready' | 'error' | 'restore';
  /** A sign-in screen stands in the place of the app (status 'restore'). */
  signInShown: boolean;
  firstShown: boolean;
  /** A gym with its own look: its opening covers the loading. */
  gymOpening: boolean;
  sinceStartMs: number;
  sinceReadyMs: number;
  /** Since the app itself may show (ready, status 'ready'). */
  sinceAppMs: number;
}

/** PURE. May the logo leave now? The first row that fits decides. */
export function splashMayGo(f: SplashFacts): boolean {
  if (!f.ready) return f.sinceStartMs >= START_SLOW_MS;
  if (f.sinceReadyMs >= SPLASH_HARD_MS) return true;
  if (f.status === 'welcome' || f.status === 'error') return true;
  if (f.gymOpening) return true;
  if (f.status === 'restore') return f.signInShown;
  return f.firstShown || f.sinceAppMs >= SPLASH_APP_MS;
}

/** The facts without the times: `splashWatch` counts those. */
export type SplashNow = Omit<SplashFacts, 'sinceStartMs' | 'sinceReadyMs' | 'sinceAppMs'>;

export interface SplashWatch {
  set: (now: SplashNow) => void;
  stop: () => void;
}

/** Asks the rule when a fact changes and at each limit; calls `onGo` one time. */
export function splashWatch(onGo: () => void): SplashWatch {
  let gone = false;
  let now: SplashNow | null = null;
  const since = { sinceStartMs: 0, sinceReadyMs: 0, sinceAppMs: 0 };
  const timers = new Map<keyof typeof since, ReturnType<typeof setTimeout>>();
  const stop = (): void => {
    timers.forEach((t) => clearTimeout(t));
    timers.clear();
  };
  const look = (): void => {
    if (gone || !now || !splashMayGo({ ...now, ...since })) return;
    gone = true;
    stop();
    onGo();
  };
  const count = (key: keyof typeof since, ms: number): void => {
    if (timers.has(key)) return;
    timers.set(
      key,
      setTimeout(() => {
        since[key] = ms;
        look();
      }, ms),
    );
  };
  return {
    set: (next) => {
      if (gone) return;
      now = next;
      count('sinceStartMs', START_SLOW_MS);
      if (next.ready) count('sinceReadyMs', SPLASH_HARD_MS);
      if (next.ready && next.status === 'ready') count('sinceAppMs', SPLASH_APP_MS);
      look();
    },
    stop,
  };
}

export const useFirstShown = create<{ shown: boolean }>(() => ({ shown: false }));

/** The first page of this start can be seen: the logo may leave. Nothing takes it back. */
export function noteFirstShown(): void {
  if (!useFirstShown.getState().shown) useFirstShown.setState({ shown: true });
}
