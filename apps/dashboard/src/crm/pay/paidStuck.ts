/**
 * R-775 (D-66): the online payments that could not become a receipt by themselves, shared between the
 * sweep that finds them (paidOnlineJob.tsx, mounted on every admin page) and the Today card that shows
 * them (PaidOnline.tsx). One list for the whole panel, so the card shows what the last sweep found even
 * when that sweep ran while another page was open.
 */
import { useSyncExternalStore } from 'react';

import type { PayRequest } from './payApi';

/** Why a paid request could not become a receipt by itself (see stuckWhy in PaidOnline.tsx). */
export type StuckWhy = 'NO_MEMBERSHIP' | 'MORE_THAN_DUE' | 'TEST_MODE' | 'JOIN_NOT_APPROVED' | 'REFUNDED';
export type StuckPaid = { r: PayRequest; why: StuckWhy };

const EMPTY: readonly StuckPaid[] = [];
let stuck: readonly StuckPaid[] = EMPTY;
const listeners = new Set<() => void>();

export function getStuckPaid(): readonly StuckPaid[] {
  return stuck;
}

/** Replace the list (a sweep's result), or change it from the last one (the desk saved one by hand). */
export function setStuckPaid(next: readonly StuckPaid[] | ((old: readonly StuckPaid[]) => readonly StuckPaid[])): void {
  stuck = typeof next === 'function' ? next(stuck) : next;
  for (const l of [...listeners]) l();
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useStuckPaid(): readonly StuckPaid[] {
  return useSyncExternalStore(subscribe, getStuckPaid, getStuckPaid);
}
