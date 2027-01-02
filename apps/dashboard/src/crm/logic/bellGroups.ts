/**
 * R-561 (owner, 15 Nov 2026): the bell panel in three groups, and payment notices that stand out.
 *  - "even the notifications panel has different sections ... These are also not easy to identify because the color is
 *    so muted". The panel's groups, in this order: "Your gym" (what members, the desk and joins did: the gym's alerts,
 *    supabase 0075 owner_alerts), "From MettleUp" (HQ's messages), "What's new" (the admin app's updates). A group with
 *    nothing in it is left out. Each heading shows how many are in it.
 *  - "each payment notification gets its own colour ... so the owner can single them out". A notice about money gets a
 *    tone: paid (green, a tick), to check (amber, a clock: someone said they paid and the bank is not checked yet), or a
 *    problem (red, a warning sign: a payment failed or a fee is overdue), always with the small "Payment" label and
 *    the tone in words for a screen reader, so the colour is never the only sign.
 *
 * R-1007 (owner, 12 Dec 2026, "yes to all 5, start building"; plan docs/plans/notifications-complaints-door.md slice 1):
 * the colour and the group come from the alert's KIND only, never a guess from its words. 'paid_online' (0075
 * hq_paid_alerts) and MettleUp's answer to the gym's own payment (0192) are about money. A future money kind adds a line to PAY_TONE_BY_KIND. PURE.
 */
import { todayISO } from './dates';
import type { GymAlert, GymAlertKind } from './gymAlerts';

export type PayTone = 'paid' | 'check' | 'problem';

/** The kinds that are about money, and how. */
const PAY_TONE_BY_KIND: Readonly<Partial<Record<GymAlertKind, PayTone>>> = {
  paid_online: 'paid',
  // R-1235: the gym's own payment to MettleUp.
  plan_paid: 'paid',
  plan_payment_refused: 'problem',
};

/** Is this alert about money, and how is it? null: not about money. By its kind only. PURE. */
export function paymentTone(a: Pick<GymAlert, 'kind'> & { line?: string }): PayTone | null {
  return PAY_TONE_BY_KIND[a.kind] ?? null;
}

// ---------------------------------------------------------------- R-1007: the gym's alerts in groups (Design A)

/**
 * The board's groups (https://claude.ai/artifact/PRAK9vyk15t9P17fp1avDN, Option A): Do now (a job for the person at
 * the counter now), Today (a job for today), For your info (news). One line per kind: a new kind adds its line here
 * and a test fails until it does. The news kinds (plus fee_due) equal the server's news list (_alert_needs, newest
 * migration; test/crm/alertNeedsSameList.test.ts). fee_due is news for the COUNT (R-1003: it leaves the bell number
 * once seen) but sits under Do now with its live list, as the board shows.
 */
export type BellBand = 'now' | 'today' | 'info';

export const BELL_BAND: Readonly<Record<GymAlertKind, BellBand>> = {
  phone_link: 'now',
  pin_reset: 'now',
  // R-1188: news for the count (they leave the bell number once seen), but a job for now, as fee_due.
  new_pin_ask: 'now',
  owner_back: 'now',
  // R-1224: MettleUp opened the gym's records.
  support_open: 'now',
  // R-1235: until the owner sends the payment again, the plan will end.
  plan_payment_refused: 'now',
  shop_order: 'now',
  online_join: 'now',
  // R-1097 1b (E15): a member is at the counter or waiting in the app to be added.
  desk_ask: 'now',
  member_complaint: 'now',
  fee_due: 'now',
  trainer_question: 'today',
  member_question: 'today',
  member_feedback: 'today',
  plan_request: 'today',
  page_question: 'today',
  friend_referred: 'today',
  // F658: news for the count, and on its own day a job for today (an older one is news: bellBand).
  stopped_coming: 'today',
  // F673: a job until each winner got the days or was skipped (0236 closes it then).
  challenge_winners: 'today',
  // R-1402: the app promises the member an answer within 24 hours.
  feed_report: 'today',
  paid_online: 'info',
  report_sent: 'info',
  member_joined: 'info',
  ai_credits_low: 'info',
  ai_members_limit: 'info',
  plan_paid: 'info',
};

/** The groups in panel order, with their headings (English; drawn through t()). */
export const BELL_BAND_ORDER: readonly BellBand[] = ['now', 'today', 'info'];
// member-words pass (Gemini, 12 Dec 2026): "Do today", not "Today", which is also the name of the Today page the cards
// point to ("Confirm it on Today").
export const BELL_BAND_WORDS: Readonly<Record<BellBand, string>> = { now: 'Do now', today: 'Do today', info: 'For your info' };

/**
 * One verb per job: a button under the card's line that opens the page where that job is done (the card's own page).
 * It never does the job by itself, so no verb claims a result. News has none (the card itself opens).
 */
export const BELL_VERB: Readonly<Record<GymAlertKind, string | null>> = {
  // Fresh eyes (12 Dec 2026): the card says "Confirm it on Today"; its button says the same verb.
  phone_link: 'Confirm number',
  pin_reset: 'Check staff',
  // R-1188: opens Today, where the question stands first on the page.
  new_pin_ask: 'Answer',
  owner_back: 'Check staff',
  support_open: 'See why',
  plan_payment_refused: 'See why',
  shop_order: 'See order',
  // member-words pass: "Add member" sounded as if the tap adds them; it opens the join request on Today.
  online_join: 'See request',
  // R-1124: each verb whose card opens Today opens that ONE request there (logic/openRequest.ts REQUEST_KINDS).
  desk_ask: 'See request',
  member_complaint: 'Reply',
  fee_due: 'See who',
  stopped_coming: 'See who',
  challenge_winners: 'See who',
  feed_report: 'See report',
  trainer_question: 'Reply',
  member_question: 'Reply',
  member_feedback: 'Reply',
  plan_request: 'Review',
  page_question: 'Reply',
  friend_referred: 'Open enquiry',
  paid_online: null,
  report_sent: null,
  member_joined: null,
  ai_credits_low: null,
  ai_members_limit: null,
  plan_paid: null,
};

type Placed = Pick<GymAlert, 'kind' | 'route'> & { at?: number };

/**
 * This alert's group: its kind's, except a friend who is already a member (their member page), which is news (0085),
 * and an older day's "fees due" (code review, 12 Dec 2026: it stays up to 7 days as news; only TODAY's is a job, with
 * its live card), which is news too; so is today's when nobody is left to pay (`feesClear`, own pictures 12 Dec 2026:
 * "Everyone due today has paid" sat under Do now). `now`: the time to judge "today" by (India day). PURE.
 */
export function bellBand(a: Placed, now: number = Date.now(), feesClear = false): BellBand {
  if (a.kind === 'friend_referred' && a.route !== '/enquiries') return 'info';
  const olderDay = typeof a.at === 'number' && todayISO(new Date(a.at)) !== todayISO(new Date(now));
  if (a.kind === 'fee_due' && (feesClear || olderDay)) return 'info';
  if (a.kind === 'stopped_coming' && olderDay) return 'info';
  return BELL_BAND[a.kind] ?? 'today';
}

/** This alert's verb, or null for news. PURE. */
export function bellVerb(a: Placed, now: number = Date.now(), feesClear = false): string | null {
  return bellBand(a, now, feesClear) === 'info' ? null : (BELL_VERB[a.kind] ?? null);
}

/** The cards in their groups, in panel order; each group keeps the list's order; an empty group is left out. PURE. */
export function splitBands<T extends { alert: Placed }>(items: readonly T[], now: number = Date.now(), feesClear = false): { band: BellBand; items: T[] }[] {
  return BELL_BAND_ORDER.map((band) => ({ band, items: items.filter((i) => bellBand(i.alert, now, feesClear) === band) })).filter((g) => g.items.length > 0);
}

/** The words: the label on every money notice, and the tone in words (said to a screen reader after the label). */
export const PAY_WORDS = {
  label: 'Payment',
  paid: 'Paid',
  check: 'Check this payment',
  problem: 'Payment problem',
} as const;

export type BellGroupId = 'gym' | 'mettleup' | 'news';

/** The headings, in panel order (English; drawn through t()). */
export const BELL_GROUPS: readonly { id: BellGroupId; title: string }[] = [
  { id: 'gym', title: 'Your gym' },
  { id: 'mettleup', title: 'From MettleUp' },
  { id: 'news', title: "What's new" },
];

/** How many of the gym's alerts the bell lists (the newest; the rest are on Today and their pages). */
export const BELL_ALERTS = 8;

/**
 * The groups to draw, with their counts, in order; an empty group is left out. `news`: the changes in the newest
 * update (0 when there is none). PURE.
 */
export function bellGroups(counts: { gym: number; mettleup: number; news: number }): { id: BellGroupId; title: string; count: number }[] {
  return BELL_GROUPS.map((g) => ({ ...g, count: counts[g.id] })).filter((g) => g.count > 0);
}

// ---------------------------------------------------------------- which alerts are new to the bell

/**
 * Fresh-eyes review (15 Nov 2026): each branch has its own alerts, so each gym id keeps its own seen time
 * (`BELL_SEEN_PREFIX` + gym id). The one time every branch shared before (BELL_SEEN_KEY) is read for a gym that has no
 * time of its own yet and copied to it once, so nobody suddenly sees every old alert as new. It is left in place for
 * a tab still running an older version.
 */
export const BELL_SEEN_KEY = 'forgeai.bell.alertsSeen.v1';
export const BELL_SEEN_PREFIX = 'forgeai.bell.alertsSeen.v2.';

/** A browser that never opened the bell counts the alerts of the last day as new. */
export const FIRST_LOOK_MS = 24 * 60 * 60 * 1000;

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

function seenTime(raw: string | null): number | null {
  const v = Number(raw);
  return raw !== null && Number.isFinite(v) && v > 0 ? v : null;
}

/**
 * The newest alert time this browser saw in this gym's bell; null when it never opened it (or cannot keep it). A gym
 * with no time of its own takes the old shared time, copied to it once.
 */
export function readBellSeen(store: Store | null, gymId: string): number | null {
  if (!store) return null;
  try {
    const own = seenTime(store.getItem(BELL_SEEN_PREFIX + gymId));
    if (own !== null) return own;
    const shared = seenTime(store.getItem(BELL_SEEN_KEY));
    if (shared !== null) store.setItem(BELL_SEEN_PREFIX + gymId, String(shared));
    return shared;
  } catch (e) {
    console.warn('[bell] seen time unreadable', e);
    return null;
  }
}

export function saveBellSeen(store: Store | null, gymId: string, at: number): void {
  if (!store || !(at > 0)) return;
  try {
    store.setItem(BELL_SEEN_PREFIX + gymId, String(at));
  } catch (e) {
    console.warn('[bell] could not keep the seen time', e);
  }
}

/** The alerts the bell's number counts: newer than the last look (or of the last day, before any look). PURE. */
export function unseenAlerts<T extends Pick<GymAlert, 'at'>>(list: readonly T[], seen: number | null, now: number): T[] {
  const after = seen ?? now - FIRST_LOOK_MS;
  return list.filter((a) => a.at > after);
}
