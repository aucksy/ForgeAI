/**
 * How many times the address has changed to another page since the app opened, counted from the browser's own
 * hashchange events. React may draw two quick changes as one (Money, then straight back to Today, before Money was
 * ever drawn), so a screen that stays on screen across that still sees the count move: it was left, and came back.
 * No React here, so the counting is testable under Node (test/crm/addressChanges.test.ts); router.tsx wraps it.
 */

/** `#/members/mem_1` (or `#members`, or nothing) -> `/members/mem_1` (or `/members`, or `/`). PURE. */
export function pathFromHash(hash: string): string {
  const raw = hash.replace(/^#/, '') || '/';
  return raw.startsWith('/') ? raw : `/${raw}`;
}

/** R-1124: `/request/<alert id>` IS Today (opened at one request), so going there from Today is not leaving Today. */
function pageOf(path: string): string {
  return path.startsWith('/request/') ? '/' : path;
}

let addressChanges = 0;
let lastPath: string | null = null;
const listeners = new Set<() => void>();

/**
 * The page this change went to, or null when the event does not say. A real browser hashchange carries it (newURL);
 * replace() sends its own HashChangeEvent with newURL '' (after it has set the address), which counts as not saying.
 */
function pathOfEvent(e: Event): string | null {
  const url = (e as Partial<HashChangeEvent>).newURL;
  if (!url) return null;
  const i = url.indexOf('#');
  return pathFromHash(i >= 0 ? url.slice(i) : '');
}

/**
 * The browser changes the address at once but runs each hashchange event later, so by the time an event runs the
 * address may already have moved on (Money, then straight back to Today): reading only the address would see Today
 * twice and count nothing. So a change is counted when EITHER the page the event went to OR the page the address is on
 * now differs from the last one counted. The last one counted is always the address now, never the event's page: an
 * older event that runs after replace() must not leave it pointing at a page that is no longer on screen.
 */
function onAddressChange(e: Event): void {
  const event = pathOfEvent(e);
  const went = event === null ? null : pageOf(event);
  const now = pageOf(pathFromHash(window.location.hash));
  const moved = now !== lastPath || (went !== null && went !== lastPath);
  lastPath = now;
  if (!moved) return;
  addressChanges += 1;
  for (const l of listeners) l();
}

/** Listen for page changes (for useSyncExternalStore). */
export function subscribeAddress(l: () => void): () => void {
  if (listeners.size === 0) {
    lastPath = pageOf(pathFromHash(window.location.hash));
    window.addEventListener('hashchange', onAddressChange);
  }
  listeners.add(l);
  return () => {
    listeners.delete(l);
    if (listeners.size === 0) window.removeEventListener('hashchange', onAddressChange);
  };
}

/** The number of page changes so far; it moves each time the page is left. */
export function addressChangeCount(): number {
  return addressChanges;
}
