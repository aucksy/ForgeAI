/**
 * F207 (coordinator, 14 Nov 2026, the owner's hard rule "show a feature only when it is on"): every part of the gym web
 * page in this admin app (the "Your web page" menu row and screen, Set up your gym's step, "Asked on your web page" on
 * an enquiry) shows only while gym web pages are open to visitors. That is ONE switch: the panel Worker's var GYM_PAGES
 * set to "live" (deploy/panel/switches.js), the same one that opens join.mettleup.fit/<gym>. The Worker says it at
 * GET /api/switches.
 *
 * Asked when the panel opens, and at most once an hour after that, only while the page is in view (R-1264): a switch changes
 * only with a deploy, so an open panel shows a new feature within 75 minutes, and a reload shows it at once. Until the
 * Worker has answered, or when it cannot be asked, it is off. A failed re-ask, or an error of our server (429, 500 and
 * more), keeps what was known (one bad network moment hides nothing), and the next look asks again.
 *
 * R-555 (15 Nov 2026): the same answer carries the Worker's other "show it only when it is on" switches, read here so
 * the admin app asks once: `joinPay` (JOIN_PAY "live": pay online on the join page, held by the owner; while off the
 * "Take payments when people join online" switch and Today's Approve line are hidden) and `aiCharge`
 * (AI_CREDITS_CHARGE "on": members' AI answers use the gym's credits; while off the credits sheet shows nothing about
 * charging, because nothing is charged). Each is off until the Worker says exactly `true`.
 *
 * F208 (15 Nov 2026): `pageAi` (PAGE_AI "live", and only with GYM_PAGES live): the AI helper chat on gym web pages.
 * While off the owner's "AI helper on your page" switch and the chat inside an enquiry are hidden.
 *
 * R-1403: `deskCode` is not a deploy switch: the Worker says it while MettleUp's WhatsApp is down, so the front desk can verify a
 * member on Today. Today therefore also asks when it opens and the answer is older than 5 minutes (askSwitchesIfOlder), and
 * on "Refresh". No timer of its own.
 */
import { useSyncExternalStore } from 'react';

import { isDemoLocked } from '../../lib/demoLock';
import { demoServer } from '../../lib/demoServerSlot';
import { browserStore } from '../logic/sendQueue';
import { startVisiblePoll, type PollHost } from '../logic/visiblePoll';

/** How often an open page looks if it is time to ask, and how old an answer is before it asks. */
export const LOOK_MS = 15 * 60_000;
export const CHECK_GAP_MS = 60 * 60_000;
/** R-1403: how old an answer may be when Today opens. */
export const TODAY_GAP_MS = 5 * 60_000;
const TIMEOUT_MS = 4000;

/** The Worker's switches the admin app follows (GET /api/switches). */
export interface WorkerSwitches {
  gymPages: boolean;
  joinPay: boolean;
  aiCharge: boolean;
  /** F208: the AI helper chat on gym web pages. */
  pageAi: boolean;
  /** R-1403: WhatsApp is down, and the front desk may verify a member with the code on the member's phone. */
  deskCode: boolean;
}

export const ALL_OFF: Readonly<WorkerSwitches> = Object.freeze({ gymPages: false, joinPay: false, aiCharge: false, pageAi: false, deskCode: false });

/** /api/switches's answer: each switch on only when it says exactly `true`. PURE. */
export function switchesFrom(raw: unknown): WorkerSwitches {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...ALL_OFF };
  const r = raw as Record<string, unknown>;
  return { gymPages: r.gymPages === true, joinPay: r.joinPay === true, aiCharge: r.aiCharge === true, pageAi: r.gymPages === true && r.pageAi === true, deskCode: r.deskCode === true };
}

/** /api/switches's answer: on only when it says exactly `gymPages: true`. PURE. */
export function pagesOpenFrom(raw: unknown): boolean {
  return switchesFrom(raw).gymPages;
}

/** undefined: not answered yet. */
let known: WorkerSwitches | undefined;
let asking: Promise<void> | null = null;
/** When the Worker last gave a real answer; null = not yet. */
let answeredAt: number | null = null;
/** R-1360: what the last REAL answer said about join payments. A Wi-Fi sign-in page in its place turns nothing off. */
let joinPayAnswer: boolean | null = null;
const listeners = new Set<() => void>();

function setKnown(v: WorkerSwitches) {
  if (known && known.gymPages === v.gymPages && known.joinPay === v.joinPay && known.aiCharge === v.aiCharge && known.pageAi === v.pageAi && known.deskCode === v.deskCode) return;
  known = v;
  for (const f of listeners) f();
}

/** What is known now about gym web pages: undefined until the Worker has answered. */
export function pagesOpenNow(): boolean | undefined {
  return known?.gymPages;
}

/** R-555: every switch as known now: undefined until the Worker has answered. */
export function switchesNow(): WorkerSwitches | undefined {
  return known;
}

/** Ask the Worker. Never throws. */
export function checkPagesOpen(fetchImpl: typeof fetch = fetch, timeoutMs = TIMEOUT_MS): Promise<void> {
  if (asking) return asking;
  asking = (async () => {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), timeoutMs);
    try {
      // The demo gym asks no server; its pretend one says only what a test opened (demo/demoServer.ts).
      const demo = isDemoLocked() ? demoServer() : null;
      if (demo) {
        setKnown(switchesFrom(await demo.answer('api_switches', {})));
        answeredAt = Date.now();
        return;
      }
      const r = await fetchImpl('/api/switches', { cache: 'no-store', signal: stop.signal });
      const type = r.headers.get('Content-Type') ?? '';
      // R-1264: our server is ill, or the free requests of the day are used up: that says nothing about the switches.
      if (r.status === 429 || r.status >= 500) throw new Error(`answer ${r.status}`);
      const real = r.ok && type.includes('json');
      // An address without the answer (an older Worker, a dev server) is "off", not an error.
      const next = real ? switchesFrom(await r.json()) : { ...ALL_OFF };
      if (real) {
        answeredAt = Date.now();
        joinPayAnswer = next.joinPay;
        rememberJoinPay(next.joinPay);
      }
      setKnown(next);
    } catch (e) {
      console.info('[web page] /api/switches not answered; web page parts stay as they were', e instanceof Error ? e.message : e);
      if (known === undefined) setKnown({ ...ALL_OFF });
    } finally {
      clearTimeout(timer);
      asking = null;
    }
  })();
  return asking;
}

/** R-1403: ask now if there is no answer yet, or the last one is this old. Never throws. */
export async function askSwitchesIfOlder(ms: number = TODAY_GAP_MS, fetchImpl: typeof fetch = fetch): Promise<void> {
  if (answeredAt === null || Date.now() - answeredAt >= ms) await checkPagesOpen(fetchImpl);
}

/** Looks while the page is in view, and asks when the last real answer is an hour old. Returns the stop. */
export function startPagesLook(host?: PollHost): () => void {
  return startVisiblePoll(
    async () => {
      if (answeredAt === null || Date.now() - answeredAt >= CHECK_GAP_MS) await checkPagesOpen();
    },
    LOOK_MS,
    host,
  );
}

let watching = false;
function watch() {
  if (watching || typeof window === 'undefined') return;
  watching = true;
  startPagesLook();
}

function subscribe(f: () => void) {
  listeners.add(f);
  watch();
  return () => listeners.delete(f);
}

/** Are gym web pages open? undefined until the Worker has answered (show nothing yet), then true or false. */
export function usePagesOpenState(): boolean | undefined {
  return useSyncExternalStore(subscribe, () => known?.gymPages, () => undefined);
}

/** Show the web page parts? false until the Worker says they are open. */
export function usePagesOpen(): boolean {
  return usePagesOpenState() === true;
}

/** R-555: is pay online on the join page switched on (JOIN_PAY)? false until the Worker says so. */
export function useJoinPayOn(): boolean {
  return useSyncExternalStore(subscribe, () => known?.joinPay === true, () => false);
}

const JOIN_PAY_KEY = 'mettleup:join-pay-live';
/** R-1360: the last real answer about join payments stays on this device, for the seconds before the next one and for a bad network. */
function rememberJoinPay(live: boolean): void {
  try {
    if (live) browserStore()?.setItem(JOIN_PAY_KEY, '1');
    else browserStore()?.removeItem(JOIN_PAY_KEY);
  } catch (e) {
    console.info('[web page] the switch for join payments was not kept on this device', e instanceof Error ? e.message : e);
  }
}

/** [useJoinPayHeld], read once. */
export function joinPayHeldNow(): boolean {
  if (known?.joinPay) return false;
  if (joinPayAnswer !== null) return !joinPayAnswer;
  try {
    return browserStore()?.getItem(JOIN_PAY_KEY) !== '1';
  } catch {
    return true;
  }
}

/**
 * R-1360: are join payments held (nobody can pay on the join page)? Then "not paid" is true without a question. false: they
 * are live, or they were when this device had its last answer: useJoinPayOn alone reads "no answer" as "held", and a
 * person who paid must then not read as "not paid". A device that never had an answer: held, as every gym was.
 */
export function useJoinPayHeld(): boolean {
  return useSyncExternalStore(subscribe, joinPayHeldNow, () => true);
}

/** R-555: are AI questions charged on the gym's credits (AI_CREDITS_CHARGE)? false until the Worker says so. */
export function useAiChargeOn(): boolean {
  return useSyncExternalStore(subscribe, () => known?.aiCharge === true, () => false);
}

/** F208: is the AI helper chat on gym web pages switched on (PAGE_AI)? false until the Worker says so. */
export function usePageAiOn(): boolean {
  return useSyncExternalStore(subscribe, () => known?.pageAi === true, () => false);
}

/** R-1403: may the front desk verify a member with the code on the member's phone? Only while the Worker says so. */
export function useDeskCodeOn(): boolean {
  return useSyncExternalStore(subscribe, () => known?.deskCode === true, () => false);
}

/** For tests: set or forget the gym web pages answer (the other switches stay as they are, off when unknown). */
export function setPagesOpenForTests(v: boolean | undefined): void {
  asking = null;
  known = v === undefined ? undefined : { ...(known ?? ALL_OFF), gymPages: v };
  for (const f of listeners) f();
}

/** R-555, for tests: set some switches (the rest stay as they were, off when unknown), or forget them all. */
export function setSwitchesForTests(v: Partial<WorkerSwitches> | undefined): void {
  asking = null;
  answeredAt = null;
  joinPayAnswer = null;
  known = v === undefined ? undefined : { ...(known ?? ALL_OFF), ...v };
  for (const f of listeners) f();
}
