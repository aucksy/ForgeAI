/**
 * R-1206 (F401): "the desk answered a pause or a renewal". The membership card then reads the plan and the requests
 * again, so the new last day of the plan shows with no tap. Two things say so: the gym's pop-up (kind plan_request),
 * and any read of the requests that finds a waiting one answered (planRequest.answeredSince). On a phone with no
 * pop-ups, a waiting request is read again every 30 seconds while the card is on screen (watchWaiting).
 */
import { create } from 'zustand';

import { noteIdFromTap, noteKindFromTap } from './pushPlan';

/** How often the desk answered in this app run. The card that is open reads again when it goes up. */
export const usePlanRequestNews = create<{ n: number }>(() => ({ n: 0 }));

const KEEP = 20;
let counted: string[] = [];

/** One answer counts once: two listeners hear the same pop-up, and a read can find an answer again. '' always counts. */
export function bumpPlanRequestNews(key: string): void {
  if (key !== '' && counted.includes(key)) return;
  if (key !== '') counted = [...counted, key].slice(-KEEP);
  usePlanRequestNews.setState((s) => ({ n: s.n + 1 }));
}

/** A pop-up arrived with the app alive. Every other kind of note changes nothing. */
export function planRequestPushArrived(data: unknown): void {
  if (noteKindFromTap(data) !== 'plan_request') return;
  const id = noteIdFromTap(data);
  bumpPlanRequestNews(id ? `note:${id}` : '');
}

export const WAITING_READ_MS = 30_000;
/** 10 minutes on screen, then no more reads until the member comes back to the card or the app. */
export const WAITING_READS = 20;

/**
 * Reads again every 30 seconds, at most 20 times; the next wait begins when the read before it has ended. A turn with
 * the app in the background reads nothing. Returns the stop function.
 */
export function watchWaiting(o: { read: () => Promise<unknown>; inFront: () => boolean }): () => void {
  let left = WAITING_READS;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  const next = (): void => {
    if (stopped || left <= 0) return;
    timer = setTimeout(() => {
      left -= 1;
      const turn = o.inFront() ? o.read() : Promise.resolve();
      void turn.catch((e: unknown) => console.warn('[ForgeErr] plan requests: reading again', e)).then(next);
    }, WAITING_READ_MS);
  };
  next();
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}

/** Tests only. */
export function resetPlanRequestNewsForTests(): void {
  counted = [];
  usePlanRequestNews.setState({ n: 0 });
}
