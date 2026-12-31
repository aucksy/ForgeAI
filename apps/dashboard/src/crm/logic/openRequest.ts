/**
 * R-1124 (F469, owner, 22 Dec 2026): "clicking on see request does not open their own card to start actioning. It just
 * goes to the today page of the admin panel, and then they have to kind of find where to go."
 *
 * Four kinds of alert are a job on Today: a "Become a member" request (online_join), "Ask the desk to add me"
 * (desk_ask), a number typed at the check-in poster (phone_link) and a pause or renew request (plan_request). The server
 * gives all four the page "/". The panel turns that into `/request/<alert id>`, and Today opens THAT person: their row,
 * marked, and for a join request the form its button opens (joinOpenStep). Opening never answers a request.
 *
 * The alert carries no id of its person, only its kind and time; both were written in one database step
 * (alertHandled.ts), so the person is found by that time and never by a name: a wrong person is worse than none. PURE.
 */

import type { Enquiry } from '../types';
import { MATCH_MS } from './alertHandled';
import { firstName as nameOf } from './decline';
import { hasRealName } from './oneForm';
import { alertPerson, cardRoute, type InboxAlert } from './alertInbox';
import type { GymAlert, GymAlertKind } from './gymAlerts';
import type { NeedsKind } from './needsYou';
import { canApprove, joinPayFor, nextStep, openJoinPays } from './joinPay';
import { waitingDeskAsks } from './deskAsk';
import { waitingOnlineJoins } from './selfJoin';
import type { JoinPay } from '../pay/payApi';

/** The kinds whose job is done on Today, in one person's row. */
export const REQUEST_KINDS: readonly GymAlertKind[] = ['online_join', 'desk_ask', 'phone_link', 'plan_request'];

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Where a tap on this alert goes: its own request when its page is Today, else `route` as it is. PURE. */
export function requestRoute(a: Pick<GymAlert, 'id' | 'kind'>, route: string): string {
  return route === '/' && REQUEST_KINDS.includes(a.kind) && ID.test(a.id) ? `/request/${a.id}` : route;
}

/** The alert id in a `/request/<id>` page, or null for any other page. PURE. */
export function requestIdOf(route: string): string | null {
  const id = route.startsWith('/request/') ? route.slice('/request/'.length) : '';
  return ID.test(id) ? id : null;
}

interface DatedRow {
  id: string;
  status: string;
  createdAt: number;
}

export interface RequestFacts {
  /** Every alert the panel has: the bell's open list and History (0098), or the older list. */
  alerts: readonly (GymAlert | InboxAlert)[];
  enquiries: readonly Enquiry[] | null | undefined;
  /** The check-in numbers and the plan requests; null while not read. */
  links: readonly DatedRow[] | null;
  plans: readonly DatedRow[] | null;
}

export type FoundRequest =
  /** It waits: the row to land on (its id), and whether it is a "Joined online" row or a "Members not on your list" one. */
  | { state: 'open'; rowId: string; join: boolean; desk?: true }
  /** Someone finished it, or it is gone. `how`: as History says it (alertInbox.ts historyLine). */
  | { state: 'done'; alert: GymAlert; how: string | null; by: string | null }
  /** The alert still waits and requests of its kind wait too, but which one is not sure: their section, no ring. */
  | { state: 'list'; anchor: string }
  /** Not found (yet). */
  | { state: 'none' }
  /** Another kind of alert, whose page is Today itself. */
  | { state: 'today' };

const gap = (a: number | undefined, b: number): number => (typeof a === 'number' ? Math.abs(a - b) : Infinity);

/** The row with the time nearest to the alert's (within MATCH_MS); null when none, or when two are equally near. */
function nearest<R>(rows: readonly R[] | null, gapOf: (r: R) => number): R | null {
  const hits = (rows ?? []).filter((r) => gapOf(r) <= MATCH_MS).sort((x, y) => gapOf(x) - gapOf(y));
  return hits.length === 0 || (hits.length > 1 && gapOf(hits[0]!) === gapOf(hits[1]!)) ? null : hits[0]!;
}

const firstName = (name: string | null | undefined): string => (name ?? '').trim().split(/\s+/)[0]!.toLowerCase();

/**
 * The one enquiry this request alert is about: the one sent, or first made, at the alert's time. When the alert says a
 * first name, a person with another name is never the one. A person who sent the request again moved its time on, so an
 * older alert is theirs when it lies between their first and newest send, it carries their first name, no second person
 * fits and the server does not say the request is gone (reviews 22 Dec 2026). Never a guess.
 */
function requestEnquiry(a: GymAlert, list: readonly Enquiry[]): Enquiry | null {
  const ask = (e: Enquiry) => (a.kind === 'desk_ask' ? e.deskAsk : e.selfJoin);
  const name = firstName(alertPerson(a));
  const mine = list.filter((e) => typeof ask(e)?.at === 'number' && (!name || firstName(e.name) === name || firstName(ask(e)?.name) === name));
  const near = (e: Enquiry) => Math.min(gap(ask(e)?.at, a.at), gap(e.createdAt, a.at));
  if (mine.some((e) => near(e) <= MATCH_MS)) return nearest(mine, near);
  if (!name || (a as Partial<InboxAlert>).doneHow === 'gone') return null;
  const between = mine.filter((e) => e.createdAt - MATCH_MS <= a.at && a.at <= ask(e)!.at + MATCH_MS);
  return between.length === 1 ? between[0]! : null;
}

/** Each kind's section on Today (screens/Today.tsx). */
const SECTION: Readonly<Partial<Record<GymAlertKind, string>>> = {
  online_join: 'needs-online-joins',
  desk_ask: 'needs-desk-asks',
  phone_link: 'needs-phone-links',
  plan_request: 'needs-plan-requests',
};

/** The request behind this alert, as the panel knows it now. A row that still waits always wins over "done". PURE. */
export function findRequest(id: string, f: RequestFacts): FoundRequest {
  const alert = f.alerts.find((a) => a.id === id);
  if (!alert) return { state: 'none' };
  if (!REQUEST_KINDS.includes(alert.kind)) return { state: 'today' };
  const past = alert as Partial<InboxAlert>;
  const finished = (how: string | null): FoundRequest => ({ state: 'done', alert, how: past.doneHow ?? how, by: past.doneBy ?? null });
  let waits = 0;

  if (alert.kind === 'phone_link' || alert.kind === 'plan_request') {
    const rows = alert.kind === 'phone_link' ? f.links : f.plans;
    const row = nearest(rows, (r) => gap(r.createdAt, alert.at));
    if (row) return row.status === 'pending' ? { state: 'open', rowId: row.id, join: false } : finished('decided');
    waits = (rows ?? []).filter((r) => r.status === 'pending').length;
  } else {
    const list = f.enquiries ?? [];
    const e = requestEnquiry(alert, list);
    if (e && e.status !== 'open') return finished(e.status === 'joined' ? 'joined' : 'not_interested');
    // A desk request from someone who also sent "Become a member" waits in "Joined online" (the join request wins).
    if (e && waitingOnlineJoins([e]).length > 0) return { state: 'open', rowId: e.id, join: true };
    if (e && waitingDeskAsks([e]).length > 0) return { state: 'open', rowId: e.id, join: false, desk: true };
    waits = (alert.kind === 'desk_ask' ? waitingDeskAsks(list) : waitingOnlineJoins(list)).length;
  }
  if (past.done === true) return finished(null);
  return waits > 0 ? { state: 'list', anchor: SECTION[alert.kind]! } : { state: 'none' };
}

/** F478: one row that a line of "Needs you" names: its kind and its id (logic/needsYou.ts NeedsLine `one`). */
export interface RequestRow {
  kind: NeedsKind;
  id: string;
}

/**
 * The request a line of "Needs you" names, as the panel knows it now; 'none' when it no longer waits. The line has the
 * row's own id, so no alert is needed and nobody else is ever opened. PURE.
 */
export function findRow(row: RequestRow, f: Pick<RequestFacts, 'enquiries' | 'links' | 'plans'>): FoundRequest {
  if (row.kind === 'phone-link' || row.kind === 'plan-request') {
    const r = ((row.kind === 'phone-link' ? f.links : f.plans) ?? []).find((x) => x.id === row.id);
    return r?.status === 'pending' ? { state: 'open', rowId: r.id, join: false } : { state: 'none' };
  }
  if (row.kind !== 'online-join' && row.kind !== 'desk-ask') return { state: 'none' };
  const mine = (f.enquiries ?? []).filter((e) => e.id === row.id);
  // The join request wins, as in findRequest.
  if (waitingOnlineJoins(mine).length > 0) return { state: 'open', rowId: row.id, join: true };
  if (waitingDeskAsks(mine).length > 0) return { state: 'open', rowId: row.id, join: false, desk: true };
  return { state: 'none' };
}

/**
 * F478: what opening a desk request ("Ask the desk to add me") may do by itself. Clean (no old record, nobody on the
 * list with the same name, and internet): the Add member form. Else only the row, which says what the desk must decide
 * first. `showAdd` and the names are the row's own (logic/deskAsk.ts deskAskRow). PURE.
 */
export function deskOpenStep(x: { showAdd: boolean; sameName: boolean; offline: boolean }): 'add' | 'row' {
  return x.showAdd && !x.sameName && !x.offline ? 'add' : 'row';
}

/**
 * What opening a join request may do by itself: 'approve' or 'make' opens the form that the row's own button opens;
 * 'row' only shows the row. "Make member" first CLOSES an online payment that is still open (R-542), and a form that
 * says "not paid yet" must never open for someone who has paid: so with one open, with the payments unread or not
 * known (`pay` 'unknown': the pay state has not answered), or with no internet, only the desk's own tap goes on. A
 * free trial that has not ended needs no form: its row says until when to let them in. `listed`: they are on the gym's list
 * with a plan already, so the next step is "Close the request" on the row, not a second plan. PURE.
 */
export function joinOpenStep(x: {
  enquiryId: string;
  trial: 'soon' | 'on' | 'ended' | null;
  paid: boolean;
  pay: 'on' | 'off' | 'unknown';
  pays: readonly JoinPay[] | null;
  offline: boolean;
  listed?: boolean;
}): 'approve' | 'make' | 'row' {
  if (x.offline || x.pay === 'unknown' || x.trial === 'soon' || x.trial === 'on') return 'row';
  if (x.pay === 'on') {
    if (!x.pays) return 'row';
    if (!x.trial && !x.paid && canApprove(joinPayFor(x.enquiryId, x.pays))) return 'approve';
    if (openJoinPays(x.enquiryId, x.pays).length > 0) return 'row';
    // R-1360: the payment company did not answer about a closed one.
    if (!x.trial && !x.paid && nextStep(x.pays, x.enquiryId) === 'unsure') return 'row';
  }
  if (x.listed && !x.paid) return 'row';
  return 'make';
}

/**
 * Where the "already finished" card's button goes. Its words and its button name the same page (picture review, 22 Dec
 * 2026: "They are in Members now." stood above "Open Enquiries"): a person made a member opens in Members, at them; the
 * rest open where a finished card of the bell opens (cardRoute). PURE.
 */
export function donePage(alert: GymAlert, how: string | null): string {
  const enquiry = alert.kind === 'online_join' || alert.kind === 'desk_ask';
  if (enquiry && how === 'joined') {
    const name = alertPerson(alert);
    return name ? `/members/find/${encodeURIComponent(name)}` : '/members';
  }
  const to = cardRoute({ ...alert, done: true }, '/');
  return to === '/' ? '/members' : to;
}

/** The words of Today's small card about a request (English; drawn through t()). */
export const REQUEST_WORDS = {
  opening: 'Opening the request…',
  done: 'This request is already finished.',
  doneNamed: '{name}’s request is already finished.', // member-words
  none: 'We could not find this request. It may be old, or from another branch. Look for the person in Enquiries.',
  failed: 'We could not load your requests. Check your internet, then tap "Try again".',
  offline: 'You have no internet, so we cannot open this request. Connect to the internet, then tap "Try again".',
  tryAgain: 'Try again',
  openEnquiries: 'Open Enquiries',
  openMembers: 'Open Members',
  close: 'Close',
} as const;

/** Design check (24 Dec 2026): the finished card says whose request it was; with no real name, the line without one. PURE. */
export function finishedLine(name: string | null | undefined): { words: string; values?: Record<string, string> } {
  const n = name ?? '';
  return hasRealName(n) ? { words: REQUEST_WORDS.doneNamed, values: { name: nameOf(n) } } : { words: REQUEST_WORDS.done };
}
