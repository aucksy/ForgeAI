/**
 * R-1124 (F469): opens an alert's page from anywhere in the panel. A `/request/<alert id>` page is Today, asked to open
 * that request (ui/RequestLander.tsx). A tap inside the panel goes to "/" and asks here, so Back and Refresh never open
 * the request again; the address itself is only for a push alert (public/sw.js), which CrmApp turns into the same ask.
 */
import { useSyncExternalStore } from 'react';

import { requestIdOf, type RequestRow } from '../logic/openRequest';
import { pathFromHash } from './addressChanges';
import { navigate, replace } from './router';
import { forgetTyped } from './unsavedWork';

/** One ask: which alert, and when it was tapped. A second tap on the same alert is a new ask. */
export interface AskedRequest {
  id: string;
  at: number;
  /** F478: asked by a line of "Needs you", which names the row itself: no alert to look up (`id` is the row's). */
  row?: RequestRow;
}

let asked: AskedRequest | null = null;
const listeners = new Set<() => void>();

function set(next: AskedRequest | null): void {
  asked = next;
  for (const l of listeners) l();
}

export function askRequest(id: string): void {
  set({ id, at: Date.now() });
}

/** F478: the one request a line of "Needs you" names. */
export function askRow(kind: RequestRow['kind'], id: string): void {
  set({ id, at: Date.now(), row: { kind, id } });
}

/** This ask is over (landed, or its card was closed); a newer ask stays. */
export function endRequest(done: AskedRequest): void {
  if (asked === done) set(null);
}

export function useAskedRequest(): AskedRequest | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => asked,
    () => null,
  );
}

/** navigate(), and for a request's page: Today, opened at that request. */
export function openPanelRoute(route: string): void {
  const id = requestIdOf(route);
  navigate(id ? '/' : route);
  if (id) askRequest(id);
}

/**
 * After a sign-in the panel starts at Today, but the address of a request (an alert opened while signed out) stays: Today
 * then opens it. The sign-in forms put "/" there in every case, so the request was lost (cloud run 51419730508).
 */
export function homeAfterSignIn(): void {
  forgetTyped(); // the number and the PIN are used: "Reload" has nothing to ask about them
  if (requestIdOf(pathFromHash(window.location.hash)) === null) replace('/');
}

/** A join request or a desk request to open: its enquiry, and when it was landed on. A new object is a new tap. */
export interface JoinToOpen {
  id: string;
  at: number;
}

/** A sheet is open (kit.tsx Sheet): the desk's own work is never covered, and its keyboard never taken away. */
export function formIsOpen(): boolean {
  return document.querySelector('[aria-modal="true"]') !== null;
}

/** R-1189: the open sheet is the PIN question after a sign-in with a one-time code (auth/PinForms.tsx PinPrompt), not the desk's own work. */
export function pinPromptIsOpen(): boolean {
  return document.querySelector('[data-pin-prompt] [aria-modal="true"]') !== null;
}
