/**
 * R-1202 (openspec desk-small-truths, D1): is there work on this page that a reload would lose? Two ways to know it:
 * a screen says so itself (`useUnsavedWork`: also work done by taps only, a picked template or an import under review), and
 * the page remembers where something was typed. Read by the button "Reload" (ui/UpdateLine.tsx).
 */
import { useEffect, useSyncExternalStore } from 'react';

import { pathFromHash } from './addressChanges';

let holding = 0;
let running = 0;
const listeners = new Set<() => void>();

/** One screen holds work; `runs`: it is being saved right now. Returns the end of it (safe to call twice). */
export function holdWork(runs = false): () => void {
  let over = false;
  const count = (n: number) => {
    holding += n;
    if (runs) running += n;
    for (const l of [...listeners]) l();
  };
  count(1);
  return () => {
    if (over) return;
    over = true;
    count(-1);
  };
}

/** A screen with work that is not saved calls this with `on`; `runs` while the work is being saved. */
export function useUnsavedWork(on: boolean, runs = false): void {
  useEffect(() => (on ? holdWork(runs) : undefined), [on, runs]);
}

/** The same for a screen that knows it only while it draws (after its "Loading" pages). */
export function UnsavedWork({ on }: { on: boolean }): null {
  useUnsavedWork(on);
  return null;
}

/** Work is being saved right now (an import): a reload would cut it in the middle. */
export const workRuns = (): boolean => running > 0;

export function useWorkRuns(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    workRuns,
    () => false,
  );
}

/** The page (address) where something was typed last. */
let typedAt: string | null = null;

/** Something was typed. Not counted: a picked file, a search, and a pop-up form (an open one is seen by itself, a closed one is over). */
export function noteTyped(e: Event): void {
  const box = e.target as HTMLInputElement | null;
  if (box?.type === 'file' || box?.type === 'search' || box?.closest?.('[aria-modal="true"]')) return;
  typedAt = pathFromHash(window.location.hash);
}

/** What was typed is saved, or done with (a sign-in). */
export function forgetTyped(): void {
  typedAt = null;
}

/** A reload now would lose work of this page. */
export function workWaits(): boolean {
  return holding > 0 || typedAt === pathFromHash(window.location.hash);
}
