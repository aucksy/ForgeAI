/**
 * R-319 item 8a (owner, 4 Nov 2026): "Needs you" on the gym admin panel. One count of everything that
 * waits for the desk or the owner: members' pause and renew requests (0044), numbers members typed at
 * the poster check-in (0048) and new shop orders. A red badge on Today, a list at the top of Today,
 * the count in the browser tab's title, and a short sound plus a browser notice when something NEW
 * arrives while the panel is open. PURE; the polling and the sound live in ui/NeedsYou.tsx.
 */


import { formatDay } from './dates';
import { formatINR } from './money';
import { requestName, type PlanRequestRow } from './planRequests';
import { enquiryBucket } from './enquiries';
import { noNumber } from './pageChat';
import { hasSelfJoinBlock, selfJoinOf, trialState, waitingOnlineJoins } from './selfJoin';
import type { DateISO, Enquiry } from '../types';

/**
 * What can wait. R-506 (14 Nov 2026): 'trainer-question' (members' "Ask a trainer" questions waiting for a reply,
 * 0053 owner_question_count) and 'member-message' ("Message your gym" conversations waiting for a reply, 0069
 * owner_talk_count) are read by ui/NeedsYou.tsx too, so they show here and ring (they never did: TODO 0053).
 * F592: 'call-today' is only a line of the card (callLine), never an item: it is in no count and never rings.
 */
export type NeedsKind = 'plan-request' | 'online-join' | 'phone-link' | 'desk-ask' | 'shop-order' | 'trainer-question' | 'member-message' | 'call-today' | 'shop-money';

export interface NeedsItem {
  kind: NeedsKind;
  id: string;
}

export interface NeedsInput {
  planRequests: readonly string[];
  phoneLinks: readonly string[];
  shopOrders: readonly string[];
  questions?: readonly string[];
  messages?: readonly string[];
  /** R-1097 1b: open desk requests ("Ask the desk to add me"), by enquiry id (openDeskAskIds). */
  deskAsks?: readonly string[];
  /** R-1124: online join requests to review, by enquiry id (joinsToReviewIds). */
  onlineJoins?: readonly string[];
}

/** An enquiry as openDeskAskIds needs it (types.ts Enquiry; the block is read defensively, as selfJoinOf does). */
export interface DeskAskEnquiryLike {
  id: string;
  status: string;
  selfJoin?: unknown;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * R-1097 1b (E15): the open desk requests "Needs you" counts: open enquiries with a readable `deskAsk` block (its
 * time; the app member and name may already be tidied away, types.ts EnquiryDeskAsk). One with a "Become a member" request too is left out: the join request wins and
 * Today shows it under "Joined online" (build answer B). PURE.
 */
export function openDeskAskIds(enquiries: readonly DeskAskEnquiryLike[] | null | undefined): string[] {
  const out: string[] = [];
  for (const e of enquiries ?? []) {
    if (!isRecord(e) || e.status !== 'open' || typeof e.id !== 'string') continue;
    if (hasSelfJoinBlock(e)) continue;
    const ask = (e as unknown as { deskAsk?: unknown }).deskAsk;
    if (!isRecord(ask) || typeof ask.at !== 'number' || !Number.isFinite(ask.at)) continue;
    out.push(e.id);
  }
  return out;
}

/**
 * R-1124: the online join requests "Needs you" counts: the rows of "Joined online" that wait for the desk now. A free
 * trial that has not ended is not one (there is nothing to do but let them in), nor a request the desk moved to a later
 * day: a number that cannot be brought down is no help. F658: somebody who paid waits for the desk whatever the day is
 * (F592: "always on Today"); without a line their card would stay shut. PURE.
 */
export function joinsToReviewIds(enquiries: readonly Enquiry[] | null | undefined, today: DateISO): string[] {
  return waitingOnlineJoins(enquiries)
    .filter(({ enquiry, join }) => {
      const trial = trialState(join, today);
      return join.paid || ((!trial || trial.kind === 'ended') && !(typeof enquiry.followUpOn === 'string' && enquiry.followUpOn > today));
    })
    .map(({ enquiry }) => enquiry.id);
}

/**
 * F592: the people to call today: open enquiries whose call-back day is today or past. A "Become a member" request and an
 * "Ask the desk to add me" request have their own lines, so they are not in this number, nor is a chat visitor who left no number. PURE.
 */
export function callsToday(enquiries: readonly Enquiry[] | null | undefined, today: DateISO): number {
  const list = enquiries ?? [];
  const asks = new Set(openDeskAskIds(list));
  return list.filter((e) => ['overdue', 'today'].includes(enquiryBucket(e, today)) && selfJoinOf(e) === null && !asks.has(e.id) && !noNumber(e)).length;
}

export interface NeedsLine {
  kind: NeedsKind;
  count: number;
  text: string;
  /** Where the line takes you: a place on Today ('#…' anchor) or a page ('/shop'). */
  to: string;
  /** F478: the one request that waits, for the kinds with rows on Today; null when several wait, or for a page. */
  one: string | null;
  /** F658: the same words for t(): the English line and its values. Without it `text` is the key. */
  say?: { key: string; vars: Record<string, string | number> };
}

/** `text` in English and the same line for t(): "{n} member questions to answer". PURE. */
function counted(n: number, one: string, many: string): Pick<NeedsLine, 'count' | 'text' | 'say'> {
  const key = n === 1 ? one : many;
  return { count: n, text: key.replace('{n}', String(n)), say: { key, vars: { n } } };
}

export const NEEDS_WORDS = {
  title: 'Needs you',
  alertsOff: 'Turn on alerts to hear a sound and see a notice when a new request or order comes in while this page is open.',
  alertsButton: 'Turn on alerts',
  alertsOn: 'Alerts are on for this browser.',
  alertsBlocked: 'Alerts are blocked in this browser. Allow notifications for this site in the browser settings to get them.',
  noticeTitle: 'MettleUp: needs you',
} as const;

/** The word on the button of each line: one waits, several wait. Each has its Hinglish (needsYou.test.ts). */
export const NEEDS_ACTION: Readonly<Record<NeedsLine['kind'], readonly [one: string, many: string]>> = {
  'phone-link': ['Confirm', 'Confirm'],
  'plan-request': ['Answer', 'Answer'],
  'online-join': ['Review', 'Review'],
  // "Add" opens the Add member form. When the desk must decide something first, the line says "Review" (deskOpenStep).
  'desk-ask': ['Add', 'Review'],
  'member-message': ['Reply', 'Reply'],
  'trainer-question': ['Reply', 'Reply'],
  'shop-order': ['Open', 'Open'],
  'shop-money': ['Open', 'Open'],
  'call-today': ['See who', 'See who'],
};

/** Every waiting item, one list. PURE. */
export function needsItems(input: NeedsInput): NeedsItem[] {
  return [
    ...input.planRequests.map((id) => ({ kind: 'plan-request' as const, id })),
    ...(input.onlineJoins ?? []).map((id) => ({ kind: 'online-join' as const, id })),
    ...input.phoneLinks.map((id) => ({ kind: 'phone-link' as const, id })),
    ...(input.deskAsks ?? []).map((id) => ({ kind: 'desk-ask' as const, id })),
    ...input.shopOrders.map((id) => ({ kind: 'shop-order' as const, id })),
    ...(input.questions ?? []).map((id) => ({ kind: 'trainer-question' as const, id })),
    ...(input.messages ?? []).map((id) => ({ kind: 'member-message' as const, id })),
  ];
}

/**
 * Ids for a count the server gives without a list ("3 questions waiting"): 'q:1'..'q:3'. A count that goes up
 * has a new id, so it rings once. PURE.
 */
export function countIds(prefix: string, n: number): string[] {
  const k = Number.isFinite(n) ? Math.max(0, Math.min(Math.floor(n), 500)) : 0;
  return Array.from({ length: k }, (_, i) => `${prefix}:${i + 1}`);
}

/** `first`: they never had a plan here ("Become a member" on the app's "No plan yet" card sends the same request as a renewal). */
type AskedPlan = Pick<PlanRequestRow, 'id' | 'kind' | 'memberName'> & { first?: boolean };

/** Who asks, by the id of the item: an enquiry's name, or the member of a number to confirm. */
export interface Asker {
  id: string;
  name: string;
}

/**
 * F402, F658: what waits, the name first: "Ravi Kumar asks to pause their plan" for one; "3 requests to answer" for more, with "Ravi:
 * pause. Asha: renewal. 1 more." under it (todayCalm.ts planAskers). An id that is not in `plans` (not read yet): the
 * number alone. PURE.
 */
function planLine(ids: readonly string[], plans: readonly AskedPlan[]): Pick<NeedsLine, 'count' | 'text' | 'say'> {
  const rows = ids.map((id) => plans.find((p) => p.id === id)).filter((p): p is AskedPlan => p !== undefined);
  if (ids.length === 1 && rows.length === 1) {
    const [r] = rows;
    const key = r.kind === 'freeze' ? '{name} asks to pause their plan' : r.first ? '{name} asks for a plan' : '{name} asks to renew their plan';
    return requestName(r) === r.memberName ? named(r.memberName, key) : counted(1, '{n} request to answer', '{n} requests to answer');
  }
  return counted(ids.length, '{n} request to answer', '{n} requests to answer');
}

/** One line that starts with who it is about. PURE. */
function named(name: string, key: string): Pick<NeedsLine, 'count' | 'text' | 'say'> {
  return { count: 1, text: key.replace('{name}', () => name), say: { key, vars: { name } } };
}

/** What a person chose when they asked to join: "3 Months · ₹6,000", or that their free trial is over. Null: nothing to say. PURE. */
export function joinChosen(e: Pick<Enquiry, 'selfJoin'>, today: DateISO): { key: string; vars: Record<string, string> } | null {
  const join = selfJoinOf(e);
  if (!join) return null;
  const trial = trialState(join, today);
  if (trial) return { key: 'Their free trial ended on {date}', vars: { date: formatDay(trial.trial.endsOn) } };
  return join.planName ? { key: '{plan} · {total}', vars: { plan: join.planName, total: formatINR(join.totalP) } } : null;
}

/**
 * The lines at the top of Today, only the kinds that have something. `plans`: the plan requests as read; `askers`: the
 * names, so that one request starts with who it is. Owner, 29 Dec 2026: the jobs a gym gets most stand first ("approving a
 * member or adding someone to the database"); a number typed at the poster, which hardly anybody does now, stands last on
 * the page (ui/TodayNeeds.tsx puts the other jobs of the desk between them). PURE.
 */
export function needsLines(items: readonly NeedsItem[], plans: readonly AskedPlan[] = [], askers: readonly Asker[] = []): NeedsLine[] {
  const count = (k: NeedsKind) => items.filter((i) => i.kind === k).length;
  const only = (k: NeedsKind) => (count(k) === 1 ? items.find((i) => i.kind === k)!.id : null);
  /** One with a known name: the line that starts with it; else the number. */
  const who = (k: NeedsKind, byName: string, one: string, many: string) => {
    const name = askers.find((a) => a.id === only(k))?.name.trim();
    return name ? named(name, byName) : counted(count(k), one, many);
  };
  const lines: NeedsLine[] = [];
  // R-1097 1b (E15): Today's "Members not on your list" section (Today.tsx, id needs-desk-asks). First: of the live gyms'
  // jobs in the 30 days to 29 Dec 2026 it is the most usual one.
  const desk = count('desk-ask');
  if (desk) lines.push({ kind: 'desk-ask', ...who('desk-ask', '{name} asks to be added', '{n} person asks to be added', '{n} people ask to be added'), to: '#needs-desk-asks', one: only('desk-ask') });
  // R-1124 (owner, 22 Dec 2026: "in the case of become a member journey, nothing comes on the top").
  const join = count('online-join');
  if (join) lines.push({ kind: 'online-join', ...who('online-join', '{name} wants to join', '{n} person wants to join', '{n} people want to join'), to: '#needs-online-joins', one: only('online-join') });
  const plan = count('plan-request');
  if (plan) lines.push({ kind: 'plan-request', ...planLine(items.filter((i) => i.kind === 'plan-request').map((i) => i.id), plans), to: '#needs-plan-requests', one: only('plan-request') });
  const m = count('member-message');
  if (m) lines.push({ kind: 'member-message', ...counted(m, '{n} member message to reply to', '{n} member messages to reply to'), to: '/member-messages', one: null });
  const q = count('trainer-question');
  if (q) lines.push({ kind: 'trainer-question', ...counted(q, '{n} member question to answer', '{n} member questions to answer'), to: '/questions', one: null });
  const shop = count('shop-order');
  if (shop) lines.push({ kind: 'shop-order', ...who('shop-order', '{name} ordered from your shop', '{n} new shop order to get ready', '{n} new shop orders to get ready'), to: '/shop', one: null });
  const phone = count('phone-link');
  if (phone) lines.push({ kind: 'phone-link', ...who('phone-link', '{name} needs their number confirmed', '{n} check-in number to confirm', '{n} check-in numbers to confirm'), to: '#needs-phone-links', one: only('phone-link') });
  return lines;
}

/** F592: "2 people to call today", the last line of the card; null at 0. Never an item of needsItems, so it is in no count and never rings. PURE. */
export function callLine(n: number): NeedsLine | null {
  return n > 0 ? { kind: 'call-today', ...counted(n, '{n} person to call today', '{n} people to call today'), to: '/enquiries', one: null } : null;
}

/** R-1381: "1 shop order has online money to give back"; null at 0. A line only, as callLine: the owner makes the refund at the company. PURE. */
export function moneyBackLine(n: number): NeedsLine | null {
  return n > 0 ? { kind: 'shop-money', ...counted(n, '{n} shop order has online money to give back', '{n} shop orders have online money to give back'), to: '/shop', one: null } : null;
}

/** "(3) MettleUp for Gyms"; the plain title at 0; 99+ past 99. PURE. */
export function titleWithCount(base: string, n: number): string {
  if (!Number.isFinite(n) || n <= 0) return base;
  return `(${n > 99 ? '99+' : Math.floor(n)}) ${base}`;
}

const key = (i: NeedsItem) => `${i.kind}:${i.id}`;

/**
 * The items that were not there last time. The first look (`before` null) finds nothing new, so
 * opening the panel never rings for what was already waiting. PURE.
 */
export function newArrivals(before: ReadonlySet<string> | null, now: readonly NeedsItem[]): NeedsItem[] {
  if (before === null) return [];
  return now.filter((i) => !before.has(key(i)));
}

export function itemKeys(items: readonly NeedsItem[]): Set<string> {
  return new Set(items.map(key));
}

/** The notice's one line for what just came in. PURE. */
export function arrivalLine(items: readonly NeedsItem[]): string {
  if (items.length === 0) return '';
  if (items.length > 1) return `${items.length} new things need you. Open Today to see them.`;
  const k = items[0].kind;
  if (k === 'plan-request') return 'A member asked to pause or renew their plan.';
  if (k === 'online-join') return 'Someone sent the form to join your gym online. Open Today to see their request.';
  if (k === 'phone-link') return 'A member typed their number at the check-in poster. Confirm it on Today.';
  if (k === 'desk-ask') return 'Someone asked your gym to add them as a member. Their phone number is not on your list. You can add them or close the request.';
  if (k === 'shop-order') return 'A new shop order came in.';
  if (k === 'member-message') return 'A member sent your gym a message. Open Member messages to reply.';
  return 'A member asked a workout question. Open Member questions to reply.';
}
