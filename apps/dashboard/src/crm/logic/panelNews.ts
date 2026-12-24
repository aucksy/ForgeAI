/**
 * R-1256 (F270, owner's list, 27 Nov 2026: "the admin panel refreshes every three seconds"). A look every 3 seconds would
 * use up the free plan's 100,000 requests a day with about 5 gyms (docs/designs/R-815.md: about 11 gyms today). So the page looks
 * when there is something to see: an alert that reaches this device tells the open page (public/sw.js tellPages), and every
 * repeating look of the page runs at once (logic/visiblePoll.ts, store.tsx). A device with alerts off keeps its own pace.
 */
export const NEWS_MESSAGE = 'mettleup-news';
const EVENT = 'mettleup:panel-news';

/** Looks never run more often than this, also when ten alerts come in together. */
export const NEWS_GAP_MS = 3_000;

/** The service worker said that something is new (ui/alertTaps.ts). */
export function sayNews(): void {
  window.dispatchEvent(new Event(EVENT));
}

/** Call `fn` each time something is new; returns the undo. */
export function onNews(fn: () => void): () => void {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}
