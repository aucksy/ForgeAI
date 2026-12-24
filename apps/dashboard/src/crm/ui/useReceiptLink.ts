/**
 * F484 (openspec/changes/receipt-link-on-whatsapp, design D11): the private link of one receipt, asked for when the screen
 * opens, so that "Send on WhatsApp" is a real link and opens WhatsApp in one tap. The button never waits for it longer
 * than 4 seconds: without a link it sends the plain message of F455.
 *
 * `nextLinkState` is the whole table of D11, pure. `followLink` is when the desk asks. The hook joins them to the screen.
 * The secret is kept in this tab's memory only, and never written to a log.
 */
import { useEffect, useRef, useState } from 'react';

import { isDemoLocked } from '../../lib/demoLock';
import { formatDay, isValidDateISO, todayISO, type DateISO } from '../logic/dates';
import { validateE164 } from '../logic/members';
import { greetingName, type ReceiptLink } from '../logic/whatsapp';
import { isNoSuchFunction } from '../logic/workoutOffer';
import { ownerReceiptLink } from '../shop/api';
import { receiptLinkUrl } from '../shop/invite';
import { useShop } from '../shop/ShopProvider';
import { useCrm } from '../store';
import { useOffline } from './offlineContext';

/** The desk's lines, shown through t(): the grey button, then the line under it for each state. member-words */
export const RECEIPT_SEND_WORDS = {
  making: 'Making the receipt link…',
  ready: 'This sends {name} a short message with a link to the full receipt. Anyone with the link can open it, without signing in, until {day}.',
  /** The same line for a member with no name to greet. */
  readyNoName: 'This sends the member a short message with a link to the full receipt. Anyone with the link can open it, without signing in, until {day}.',
  text: 'The receipt link is not ready yet. Wait a few seconds for it, or tap the button now to send the receipt as plain text.',
  moved: `This member's mobile number was just changed. The new number shows here in a few seconds, and then "{label}" comes back.`,
  gone: 'This receipt was just cancelled at another desk. Do not give it to the member.',
  offline: 'There is no internet. “{label}” comes back when you are connected.',
} as const;

/**
 * none: today's button and message, no new line. making: the grey button. ready: the short message with the link.
 * text: today's message, and the line that says the link is late. gone, moved: no button, only the line.
 */
export type LinkState = { kind: 'none' | 'making' | 'text' | 'gone' | 'moved' } | { kind: 'ready'; link: ReceiptLink };

/** The line under the button for t(), or null when there is none. `label`: the button's own words in that place. PURE. */
export function sendLine(state: LinkState, memberName: string, label: string): { words: string; values: Record<string, string> } | null {
  switch (state.kind) {
    case 'ready': {
      const name = greetingName(memberName);
      const day = formatDay(state.link.endsOn);
      return name ? { words: RECEIPT_SEND_WORDS.ready, values: { name, day } } : { words: RECEIPT_SEND_WORDS.readyNoName, values: { day } };
    }
    case 'text':
      return { words: RECEIPT_SEND_WORDS.text, values: {} };
    case 'moved':
      return { words: RECEIPT_SEND_WORDS.moved, values: { label } };
    case 'gone':
      return { words: RECEIPT_SEND_WORDS.gone, values: {} };
    default:
      return null;
  }
}

export type LinkEvent =
  /** The screen draws: `server` = an online gym that can make links and has internet; `waiting` = the payment, the member or the plan is not sent yet. */
  | { type: 'look'; server: boolean; waiting: boolean; kept: ReceiptLink | null }
  /** The gym server answered owner_receipt_link. */
  | { type: 'answer'; answer: unknown }
  | { type: 'failed'; error: unknown }
  /** 4 seconds passed. */
  | { type: 'slow' };

/** The link in the server's answer, or null when it is not a whole one. */
function linkIn(answer: unknown): ReceiptLink | null {
  const a = answer as { ok?: unknown; ticket?: unknown; endsOn?: unknown } | null;
  if (a?.ok !== true || typeof a.ticket !== 'string' || !/^[0-9a-f]{48}$/.test(a.ticket)) return null;
  return typeof a.endsOn === 'string' && isValidDateISO(a.endsOn) ? { url: receiptLinkUrl(a.ticket), endsOn: a.endsOn } : null;
}

/** Design D11's table: the state after an event. `state` null: this receipt and number are new on the screen. PURE. */
export function nextLinkState(state: LinkState | null, event: LinkEvent): LinkState {
  switch (event.type) {
    case 'look':
      // Nothing brings the button back over these two: it would send a cancelled receipt, or go to the old number.
      if (state?.kind === 'gone' || state?.kind === 'moved') return state;
      if (!event.server) return { kind: 'none' };
      if (event.waiting) return { kind: 'text' };
      return event.kept ? { kind: 'ready', link: event.kept } : (state ?? { kind: 'making' });
    case 'slow':
      return state && state.kind !== 'making' ? state : { kind: 'text' };
    case 'failed':
      return { kind: isNoSuchFunction(event.error) ? 'none' : 'text' };
    case 'answer': {
      const link = linkIn(event.answer);
      if (link) return { kind: 'ready', link };
      switch ((event.answer as { error?: unknown } | null)?.error) {
        case 'CANCELLED':
          return { kind: 'gone' };
        case 'PHONE_CHANGED':
          return { kind: 'moved' };
        case 'TOO_MANY':
        case 'NO_MEMBER':
          return { kind: 'none' };
        default:
          return { kind: 'text' };
      }
    }
  }
}

const SLOW_MS = 4_000;
const AGAIN_MS = 15_000;
const AGAIN_TIMES = 4;

/**
 * Asks for the link at once, then every 15 seconds while no link came (4 times at most, never two calls at a time).
 * `moved`: this screen is behind another desk (an old number, or a receipt cancelled there), said once. Returns the stop.
 */
export function followLink(o: { ask: () => Promise<unknown>; put: (event: LinkEvent) => void; moved: () => void }): () => void {
  let live = true;
  let again = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = setTimeout(() => o.put({ type: 'slow' }), SLOW_MS);
  const run = async () => {
    const from = Date.now();
    const event = await o.ask().then(
      (answer): LinkEvent => ({ type: 'answer', answer }),
      (error: unknown): LinkEvent => ({ type: 'failed', error }),
    );
    if (!live) return;
    o.put(event);
    const { kind } = nextLinkState(null, event);
    if (kind === 'moved' || kind === 'gone') o.moved();
    if (kind !== 'text' || again >= AGAIN_TIMES) return;
    again += 1;
    timer = setTimeout(() => void run(), Math.max(0, AGAIN_MS - (Date.now() - from)));
  };
  void run();
  return () => {
    live = false;
    clearTimeout(slow);
    clearTimeout(timer);
  };
}

/** The links of this tab, by gym, payment and phone number: the same receipt opened again makes no second link. */
const kept = new Map<string, ReceiptLink>();
const asking = new Map<string, Promise<unknown>>();

/** The link this tab already has, while it still opens. */
export function keptLink(key: string, today: DateISO): ReceiptLink | null {
  const link = kept.get(key);
  return link && link.endsOn >= today ? link : null;
}

/** One call at a time for one key; a link it brings is kept, also when the desk has left the screen by then. */
export function askOnce(key: string, make: () => Promise<unknown>): Promise<unknown> {
  const now = asking.get(key);
  if (now) return now;
  const call = make()
    .then((answer) => {
      const link = linkIn(answer);
      if (link) kept.set(key, link);
      return answer;
    })
    .finally(() => asking.delete(key));
  asking.set(key, call);
  return call;
}

/** The gym's server is from before 0177: remembered until the page is reloaded. */
let noFunction = false;

/**
 * The state of one receipt's button. `phone` is the member's number NOW (`snapshot.members`), and the same number must go
 * into the wa.me address: the server gives no link for any other number. Null while the member has no usable number.
 */
export function useReceiptLink(o: { paymentId: string; memberId: string; membershipId: string | null; phone: string | null }): LinkState {
  const { desk, refreshNow } = useCrm();
  const { cloud } = useShop();
  const { offline, waitingIds } = useOffline();
  const phone = o.phone ? validateE164(o.phone) : null;
  const ownerKey = cloud?.online && !isDemoLocked() ? cloud.ownerKey : null;
  const server = ownerKey !== null && phone !== null && !offline && !noFunction;
  const waiting =
    waitingIds.has(o.paymentId) ||
    waitingIds.has(o.memberId) ||
    (o.membershipId !== null && waitingIds.has(o.membershipId)) ||
    (desk?.unconfirmedIds.includes(o.paymentId) ?? false);
  const key = `${cloud?.gymId ?? ''}:${o.paymentId}:${phone ?? ''}`;
  // What happened for `key`. Another receipt or number starts anew in the same draw, so an old link never shows for it.
  const [held, setHeld] = useState<{ key: string; state: LinkState } | null>(null);

  const refresh = useRef(refreshNow);
  refresh.current = refreshNow;
  useEffect(() => {
    if (!server || ownerKey === null || phone === null) return undefined;
    const put = (event: LinkEvent) => setHeld((h) => ({ key, state: nextLinkState(h?.key === key ? h.state : null, event) }));
    if (waiting) {
      // Kept as "text", so the button does not go grey again when the record is sent and the link is asked for.
      put({ type: 'look', server, waiting, kept: null });
      return undefined;
    }
    if (keptLink(key, todayISO())) return undefined;
    return followLink({
      ask: () =>
        askOnce(key, () => ownerReceiptLink(ownerKey, o.paymentId, phone)).catch((e: unknown) => {
          if (isNoSuchFunction(e)) noFunction = true;
          else console.warn('[receipt link] no answer; the plain message is sent', e);
          throw e;
        }),
      put,
      moved: () => void refresh.current(),
    });
  }, [key, server, waiting, ownerKey, phone, o.paymentId]);

  return nextLinkState(held?.key === key ? held.state : null, { type: 'look', server, waiting, kept: keptLink(key, todayISO()) });
}
