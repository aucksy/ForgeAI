/**
 * A ~70-line hash router.
 *
 * Deliberately not a dependency: the CRM is one console with a handful of routes,
 * and hash routing means the built SPA can be opened from a file, a LAN address or
 * any static host with no server rewrite rules — which matters for a product whose
 * first users are gyms on a shared PC behind whatever their ISP gave them.
 *
 * Routes are `#/members`, `#/members/:id`, `#/plans` …; the back button, deep links
 * and refresh all behave normally because it is real browser history.
 */

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { addressChangeCount, pathFromHash, subscribeAddress } from './addressChanges';

export interface Route {
  /** Path segments after the `#/`, e.g. `['members', 'mem_1']`. */
  segments: string[];
  /** The raw path, always leading-slashed: `/members/mem_1`. */
  path: string;
}

function currentRoute(): Route {
  const path = pathFromHash(window.location.hash);
  return { path, segments: path.split('/').filter(Boolean).map(decodeURIComponent) };
}

/** Navigate, pushing history. */
export function navigate(path: string): void {
  const next = path.startsWith('/') ? path : `/${path}`;
  if (window.location.hash === `#${next}`) return;
  window.location.hash = next;
}

/** Replace the current entry — for redirects that shouldn't trap the back button. */
export function replace(path: string): void {
  const next = path.startsWith('/') ? path : `/${path}`;
  window.history.replaceState(null, '', `#${next}`);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

// ---------------------------------------------------------------- address changes, as the browser sees them

/**
 * The number of page changes so far (addressChanges.ts: counted from each hashchange event's own address, R-670);
 * it moves each time the page is left, even when React draws Money-then-Today as one change.
 */
export function useAddressChanges(): number {
  return useSyncExternalStore(subscribeAddress, addressChangeCount, () => 0);
}

// ---------------------------------------------------------------- the same page opened again

/**
 * R-687 code review 2 (finding 2, 30 Nov 2026): a bell card whose page is already open. navigate() does nothing then,
 * so a page that opened at a person ("Kiran" in its search box) and was since searched for someone else stayed so.
 * reopenPage() tells the open page to apply its address again (search, chip, scroll) without rebuilding it, so an
 * Undo bar or an open sheet stays.
 */
const REOPEN_EVENT = 'crm:reopen-page';
let reopens = 0;

export function reopenPage(): void {
  reopens += 1;
  window.dispatchEvent(new Event(REOPEN_EVENT));
}

function subscribeReopen(onChange: () => void): () => void {
  window.addEventListener(REOPEN_EVENT, onChange);
  return () => window.removeEventListener(REOPEN_EVENT, onChange);
}

/** Moves each time the open page is asked to apply its address again (reopenPage). */
export function useReopenCount(): number {
  return useSyncExternalStore(subscribeReopen, () => reopens, () => 0);
}

/** Subscribe to the current route. */
export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() =>
    typeof window === 'undefined' ? { path: '/', segments: [] } : currentRoute(),
  );

  useEffect(() => {
    const onChange = () => setRoute(currentRoute());
    window.addEventListener('hashchange', onChange);
    // The hash may already be set before this effect runs (deep link, refresh).
    onChange();
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return route;
}

/** Send an old address to its new place, without trapping the back button (`replace`). */
export function Redirect({ to }: { to: string }): null {
  useEffect(() => replace(to), [to]);
  return null;
}

/** `useRoute` plus the helpers a screen usually wants. */
export function useNavigation() {
  const route = useRoute();
  const go = useCallback((path: string) => navigate(path), []);
  const back = useCallback(() => window.history.back(), []);
  return useMemo(() => ({ route, go, back }), [route, go, back]);
}

/** An anchor that routes without a full page load. */
export function Link({
  to,
  children,
  style,
  title,
}: {
  to: string;
  children: React.ReactNode;
  style?: React.CSSProperties;
  title?: string;
}) {
  return (
    <a
      href={`#${to.startsWith('/') ? to : `/${to}`}`}
      title={title}
      style={{ textDecoration: 'none', color: 'inherit', ...style }}
    >
      {children}
    </a>
  );
}
