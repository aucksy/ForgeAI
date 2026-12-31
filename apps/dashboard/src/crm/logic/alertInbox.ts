/**
 * R-604 (owner, 16 Nov 2026, "yes alerts fix"): the bell is the to-do list, and the SERVER decides what is done and
 * what each person has read (supabase/migrations/0098_alerts_done_and_read.sql owner_alert_list). His words: "opening
 * the notification panel is considered it read but it probably should not go away until the user has acted on it ...
 * anything that they have done should go away".
 *
 * The rules (the server's; this file only reads its answer and keeps the panel steady while it is open):
 *  - An ACTION item (a message, a question, a request, a check-in number, an order, an enquiry) stays in the main list
 *    until it is done in its own page (a reply, "Mark as done", approve, confirm ...). The X takes it off THIS person's
 *    list (into History) and never makes it done: the member's page and Today still show it waiting.
 *  - An INFO item (someone joined, a payment came, a report came, AI limits) stays until THIS person opens it (taps it
 *    and its page opens), removes it with the X, or it is 7 days old.
 *  - History, at the top of the panel and folded: the last 7 days of what left the main list; every line still opens
 *    its page.
 *  - The bell's number: action items not done (and not removed) + info items not read yet. Opening the panel reads
 *    everything it shows: news then stays in the list without a number until it is opened.
 *  - Nothing moves while the panel is open, except a card the person removes with the X (it goes to History at once,
 *    with "Removed. Undo").
 * Each person (the owner key, the owner as a person, each desk person, each trainer) has their own read, opened and
 * removed; done is the same for everyone. PURE.
 */

import { dateISOFromEpoch } from './dates';
import { enquiriesFindPath, enquiriesPath } from './enquiries';
import { alertAge, gymAlertsFrom, type GymAlert } from './gymAlerts';
import type { PhoneLinkRow } from './phoneLinks';
import type { Enquiry, Member, Membership } from '../types';

export type AlertNeeds = 'action' | 'info';
/** Why an item is in History: done (action), opened (info), removed with the X, or 7 days old (info). */
export type AlertLeft = 'done' | 'opened' | 'removed' | 'old';

export interface InboxAlert extends GymAlert {
  needs: AlertNeeds;
  /** This person has seen it in the bell (no "New" mark, not in the new-count or the summary push). */
  read: boolean;
  /** In History: why it left the main list, and when (ms). */
  left?: AlertLeft;
  leftAt?: number;
  /** In History: the thing itself is done (an action item removed with the X but not done yet: false). */
  done?: boolean;
  /** Who handled it, when the server knows ("Dinesh"). */
  doneBy?: string | null;
  /** In History: how it was handled, when the server knows (0098 handled_how: 'joined', 'not_interested', ...). */
  doneHow?: string | null;
}

export interface AlertInbox {
  /** The main list, newest first. */
  open: InboxAlert[];
  /** The last 7 days of what left it, newest first. */
  history: InboxAlert[];
  /** The bell's number for the gym's alerts. */
  count: number;
  /** How many are new (not read). */
  newCount: number;
  /** The server's clock (ms). */
  now: number;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/**
 * R-1224 (F552, supabase 0179): "MettleUp opened your records" is a job on the server, so it never leaves the bell
 * unseen, but there is nothing to finish: once this person opened it, it is over. The server then keeps it off their
 * list as "removed, not done", the same as after the X, so History cannot say which it was: it says "Seen" for both.
 */
const overOnceOpened = (a: Pick<GymAlert, 'kind'>): boolean => a.kind === 'support_open';
const LEFT: readonly AlertLeft[] = ['done', 'opened', 'removed', 'old'];

function extras(list: readonly GymAlert[], raw: unknown[], history: boolean): InboxAlert[] {
  const byId = new Map<string, Record<string, unknown>>();
  for (const r of raw) if (isObj(r) && typeof r.id === 'string') byId.set(r.id, r);
  return list.map((a) => {
    const r = byId.get(a.id) ?? {};
    const needs: AlertNeeds = r.needs === 'info' ? 'info' : 'action';
    const out: InboxAlert = { ...a, needs, read: history ? true : r.read === true };
    if (history) {
      out.left = LEFT.includes(r.left as AlertLeft) ? (r.left as AlertLeft) : 'done';
      const at = Number(r.leftAt);
      out.leftAt = Number.isFinite(at) ? at : a.at;
      out.done = r.done !== false;
      if (overOnceOpened(a)) {
        out.done = true;
        if (out.left === 'removed') out.left = 'opened';
      }
      out.doneBy = typeof r.doneBy === 'string' && r.doneBy.trim() ? r.doneBy.trim() : null;
      out.doneHow = typeof r.doneHow === 'string' && r.doneHow.trim() ? r.doneHow.trim() : null;
    }
    return out;
  });
}

/** owner_alert_list's answer, checked; null when it is not one. PURE. */
export function alertInboxFrom(raw: unknown): AlertInbox | null {
  if (!isObj(raw) || raw.ok !== true || !Array.isArray(raw.open) || !Array.isArray(raw.history)) return null;
  const open = gymAlertsFrom({ ok: true, alerts: raw.open });
  const hist = gymAlertsFrom({ ok: true, alerts: raw.history });
  if (!open || !hist) return null;
  const history = extras(hist, raw.history, true).sort((x, y) => historyAt(y) - historyAt(x) || x.id.localeCompare(y.id));
  const inbox: AlertInbox = { open: extras(open, raw.open, false), history, count: 0, newCount: 0, now: Number(raw.now) || Date.now() };
  return recount(inbox);
}

/** The bell's number and the new-count, from the lists (so a change made here counts at once). PURE. */
export function recount(inbox: AlertInbox): AlertInbox {
  return {
    ...inbox,
    count: inbox.open.filter((a) => a.needs === 'action' || !a.read).length,
    newCount: inbox.open.filter((a) => !a.read).length,
  };
}

/** The panel opened: these were shown, so they are read (the server is told too). PURE. */
export function markRead(inbox: AlertInbox, ids: ReadonlySet<string>): AlertInbox {
  if (ids.size === 0) return inbox;
  return recount({ ...inbox, open: inbox.open.map((a) => (ids.has(a.id) && !a.read ? { ...a, read: true } : a)) });
}

/** The ids the panel shows that are not read yet (what opening it marks read). PURE. */
export function unreadIds(inbox: AlertInbox): string[] {
  return inbox.open.filter((a) => !a.read).map((a) => a.id);
}

function moveToHistory(inbox: AlertInbox, id: string, left: AlertLeft, at: number): AlertInbox {
  const a = inbox.open.find((x) => x.id === id);
  if (!a) return inbox;
  const moved: InboxAlert = { ...a, read: true, left, leftAt: at, done: a.needs === 'info' || overOnceOpened(a), doneBy: null };
  return recount({ ...inbox, open: inbox.open.filter((x) => x.id !== id), history: [moved, ...inbox.history.filter((x) => x.id !== id)] });
}

/** Its page was opened: news (and "MettleUp opened your records") goes to History; an action item stays (read) until it is done. PURE. */
export function markOpened(inbox: AlertInbox, id: string, at: number): AlertInbox {
  const a = inbox.open.find((x) => x.id === id);
  if (!a) return inbox;
  if (a.needs === 'info' || overOnceOpened(a)) return moveToHistory(inbox, id, 'opened', at);
  return markRead(inbox, new Set([id]));
}

/** The X: off this person's list, into History. Never done. PURE. */
export function markRemoved(inbox: AlertInbox, id: string, at: number): AlertInbox {
  return moveToHistory(inbox, id, 'removed', at);
}

/** Undo the X: back in the main list, in its place by time. PURE. */
export function undoRemoved(inbox: AlertInbox, id: string): AlertInbox {
  const a = inbox.history.find((x) => x.id === id && (x.left === 'removed' || overOnceOpened(x)));
  if (!a) return inbox;
  const back: InboxAlert = { ...a, read: true, left: undefined, leftAt: undefined, done: undefined, doneBy: undefined };
  const open = [...inbox.open.filter((x) => x.id !== id), back].sort((x, y) => y.at - x.at || x.id.localeCompare(y.id));
  return recount({ ...inbox, open, history: inbox.history.filter((x) => x.id !== id) });
}

/** An X (`removed`) or its Undo made here. `savedAt`: when the server had it (the same counter as the reads), else null. */
export interface HereChange {
  removed: boolean;
  savedAt: number | null;
}

/**
 * F588: a list that the server read BEFORE it had an X (or its Undo) must not take that X back on the screen. `startedAt`:
 * when that read began, on the same counter. PURE.
 */
export function keepHere(inbox: AlertInbox, here: ReadonlyMap<string, HereChange>, startedAt: number, at: number): AlertInbox {
  let out = inbox;
  for (const [id, c] of here) {
    if (c.savedAt !== null && c.savedAt < startedAt) continue;
    out = c.removed ? markRemoved(out, id, at) : undoRemoved(out, id);
  }
  return out;
}

/**
 * F588: the lines of Today that have an X: news only. A request stays until it is done. Today's fees line stays too: its
 * X would also take the live "Due amount reminders" card out of the bell, and that card has no X there. PURE.
 */
export function canRemoveOnToday(a: Pick<GymAlert, 'kind'> & { needs?: unknown }): boolean {
  return a.needs === 'info' && a.kind !== 'fee_due';
}

/**
 * What the open panel shows (R-604: "nothing leaves the open panel while it is open"). `frozen`: the main list as it
 * was when the panel opened. Every card stays where it was; one that is done meanwhile (on this phone or another) gets
 * its "Done" tag in place; one removed with the X here leaves at once (`removed`). Nothing new is slipped in: it shows
 * the next time the panel opens. PURE.
 */
export function shownWhileOpen(frozen: readonly InboxAlert[], latest: AlertInbox, removed: ReadonlyMap<string, number>): { alert: InboxAlert; doneNow: boolean }[] {
  const doneNow = new Set(latest.history.filter((a) => a.left === 'done').map((a) => a.id));
  return frozen.filter((a) => !removed.has(a.id)).map((a) => ({ alert: a, doneNow: doneNow.has(a.id) }));
}

/**
 * History as the open panel shows it: what was there when it opened, with the cards removed here (`removed`: id -> when)
 * on top, newest removal first. PURE.
 */
export function historyWhileOpen(frozenOpen: readonly InboxAlert[], frozenHistory: readonly InboxAlert[], removed: ReadonlyMap<string, number>): InboxAlert[] {
  const here = frozenOpen
    .filter((a) => removed.has(a.id))
    .map((a): InboxAlert => ({ ...a, read: true, left: 'removed', leftAt: removed.get(a.id), done: a.needs === 'info' || overOnceOpened(a), doneBy: null }))
    .sort((x, y) => (y.leftAt ?? 0) - (x.leftAt ?? 0));
  return [...here, ...frozenHistory.filter((a) => !removed.has(a.id))];
}

/**
 * Today's "Latest from your members" from the server's truth: the last 24 hours, newest first; an action item until it
 * is done (removing it from the bell does not take it off Today: it is still not done); news until this person opens
 * it, and (as R-593) not again after it was on Today in an earlier visit (`seenOnToday`). PURE.
 */
export function todayFromInbox(inbox: AlertInbox, seenOnToday: ReadonlySet<string>, now: number, max = 5): InboxAlert[] {
  const day = 24 * 60 * 60 * 1000;
  const removedAction = inbox.history.filter((a) => a.left === 'removed' && a.needs === 'action' && a.done === false);
  return [...inbox.open, ...removedAction]
    .filter((a) => now - a.at < day)
    .filter((a) => a.needs === 'action' || !seenOnToday.has(a.id))
    .sort((x, y) => y.at - x.at || x.id.localeCompare(y.id))
    .slice(0, max);
}

/** The words of the panel's own lines (member-words: plain, complete sentences). Drawn through t(). */
export const INBOX_WORDS = {
  history: 'History',
  historyHint: 'What was done, opened or removed in the last 7 days, and older news you did not open. Tap a line to open it.',
  historyEmpty: 'Nothing here yet. What you finish or remove shows here for 7 days.',
  allDone: 'Nothing is waiting for you. New messages and requests from your members will show here.',
  removed: 'Removed from your list.',
  undo: 'Undo',
  done: 'Done',
  opened: 'Opened',
  removedTag: 'Removed',
  // R-1224 (F552): "MettleUp opened your records", opened or closed with the X.
  seen: 'Seen',
  notDoneYet: 'Not done yet',
  removedNotDone: 'Removed · Not done yet',
  // R-687 G5 round 4: the tag says what happened to the line, never its age (the time under it says that).
  old: 'Not opened',
  doneBy: 'Done by {name}',
  // Code review 4: the History line says which time it shows (see historyWhen).
  doneAt: 'Done {when}',
  openedAt: 'Opened {when}',
  removedAt: 'Removed {when}',
  seenAt: 'Seen {when}',
  cameIn: 'Came in {when}',
  removeLabel: 'Remove from your list: {line}',
  removeTitle: 'Remove',
  undoLabel: 'Undo: put back {line}',
  newTag: 'New',
  // R-1007 (12 Dec 2026): R-1003's "Waiting for you" tag became the bell's groups (Do now, Today; logic/bellGroups.ts).
  /** A job's one-verb button, said in full to a screen reader: "Reply: Asha asked a workout question." */
  verbLabel: '{verb}: {line}',
} as const;

/** The alert kinds that are about one enquiry (0077 online join, F147 friend, F207 page question, R-1097 desk ask). */
const ENQUIRY_KINDS = ['online_join', 'friend_referred', 'page_question', 'desk_ask'];

/**
 * R-687 G5 (30 Nov 2026): how each server line starts with the person it is about (0077, 0089, F207, 0096, 0094).
 * A friend's enquiry is left out on purpose: its line names the member who invited the friend, not the friend.
 */
const PERSON_AT_START: Record<string, RegExp> = {
  online_join: /^(.+?) (?:asked to join your gym online|started a free \d+-day trial online)/,
  page_question: /^(.+?) (?:asked a question on your web page|wants to join, from the chat|asked for a call, from the chat|asked something on your web page)/,
  // R-1259 (0204): "Sonu typed Rahul's number ..." is about Rahul, the member who has the number.
  phone_link: /^(?:.+? typed (.+?)'s|(.+?) typed their) number at the check-in poster/,
  paid_online: /^(.+?) paid online/,
  member_joined: /^(.+?) joined your gym in the MettleUp app/,
  // R-1097 1b (E1), F479 (0175): "{name} asked your gym to add them as a member. ..."; alerts sent before it start
  // "{first} says they are a member".
  desk_ask: /^(.+?) (?:says they are a member|asked your gym to add them as a member)/,
};

/**
 * R-687 G5 (30 Nov 2026): the person a card is about, read from the start of its line (the alert carries no member
 * or enquiry id). Null when the server had no name ("A member", "A visitor") or the line is in other words. PURE.
 */
export function alertPerson(a: { kind: string; line: string }): string | null {
  const m = PERSON_AT_START[a.kind]?.exec(a.line.trim());
  const name = (m?.[1] ?? m?.[2])?.trim();
  if (!name || /^an? /i.test(name) || name.length > 60) return null;
  return name;
}

/**
 * R-687 (F232, owner find 18 Nov 2026): where a bell card opens, in the main list and in History. Today lists only
 * what still waits, so a finished online join opens Enquiries and a finished check-in number opens Members; one that
 * still waits opens its own page, and every other card its own page too.
 * G5 feel review + code review 2 (30 Nov): the page must show THAT person first, so a card that knows the name opens
 * the page with it in the search box: Enquiries on All (a chip worked out from how it was handled went stale: a
 * "called back" person is due again, or joins later), Members, Money on the period that holds the day the money came
 * (/money/paid/<day>/<name>), Joined in the app scrolled to them. PURE.
 */
export function cardRoute(a: { kind: string; line: string; at: number; done?: boolean }, route: string): string {
  const name = alertPerson(a);
  const enc = name ? `/${encodeURIComponent(name)}` : '';
  if (a.kind === 'paid_online' && route === '/money') return `/money/paid/${dateISOFromEpoch(a.at)}${enc}`;
  if (a.kind === 'member_joined' && route === '/members/app') return name ? `/members/app/find${enc}` : route;
  if (a.done !== true) return route;
  if (ENQUIRY_KINDS.includes(a.kind) && (route === '/' || route === '/enquiries')) {
    return name ? enquiriesFindPath(name) : enquiriesPath('all');
  }
  if (a.kind === 'phone_link' && route === '/') return name ? `/members/find${enc}` : '/members';
  return route;
}

/**
 * R-687 G5 round 4 (30 Nov 2026): what happened, in the past tense, for a finished line in History. Keyed by how the
 * server says it was handled (0098 handled_how); null when the line already says it (a shop order's own status) or
 * the server did not say. Drawn through t(), on its own line under the server's words. PURE.
 * Code review 4 (30 Nov 2026): it must tell the same story as the page it opens. "Joined" on an enquiry only says a
 * member record was made or linked (Enquiries does that BEFORE Sell membership, which can be closed without a sale),
 * so "They became a member." is said only when a membership was really sold; a check-in number the desk turned down
 * never reads as accepted; a request that is gone may have been deleted by staff, not taken back by the member.
 */
export const HISTORY_OUTCOMES = {
  joined: 'They became a member.',
  joinedNoSale: 'They were added to Members. No membership has been sold yet.',
  joinedExisting: 'They were already in Members. No new membership has been sold yet.',
  joinedUnknown: 'They are in Members now.',
  notInterested: 'They were marked not interested.',
  // R-1097 1b: a desk request closed with "Close as not a member" (the member is told the same, E11).
  deskNotMember: 'The desk could not find their membership.',
  called: 'Their next call was moved to a later day.',
  chatDone: 'The chat was marked done.',
  numberApproved: 'The desk confirmed it is their number.',
  numberDeclined: 'The desk said it is not their number.',
  numberDecided: 'The desk answered this number.',
  requestAnswered: 'Their request was answered.',
  requestTakenBack: 'The request was taken back or deleted.',
  questionAnswered: 'Their question was answered.',
  questionTakenBack: 'They took their question back.',
  replied: 'The gym replied.',
  chatClosed: 'The conversation was marked done.',
  enquiryDeleted: 'The enquiry was deleted.',
  numberRemoved: 'The number was removed.',
  questionRemoved: 'The question was closed or removed.',
  chatRemoved: 'The conversation was removed.',
} as const;

const MESSAGE_KINDS = ['member_question', 'member_feedback', 'member_complaint'];

/**
 * What the panel already knows that the alert does not say (the alert carries no enquiry, member or receipt id, only
 * a first name): the gym's records and the check-in numbers of the last 14 days (owner_phone_links). Each list may be
 * missing (not loaded yet): the outcome then says only what is always true.
 */
export interface HistoryFacts {
  enquiries?: readonly Pick<Enquiry, 'name' | 'status' | 'memberId' | 'createdAt'>[];
  members?: readonly Pick<Member, 'id' | 'fullName' | 'createdAt'>[];
  memberships?: readonly Pick<Membership, 'memberId' | 'cancelled' | 'createdAt'>[];
  phoneLinks?: readonly Pick<PhoneLinkRow, 'status' | 'memberName' | 'appName' | 'decidedAt'>[] | null;
}

/** The first word of a name, for matching the alert's first name ("Kiran Patel" -> "kiran"). PURE. */
function firstWord(name: string): string {
  return name.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
}

/**
 * Code review 4 (30 Nov 2026): the ONE row whose name is exactly the card's person (their first name, as the alert
 * names them, or their whole name); null when there is none or more than one. Never the first partial match: "Kiran"
 * must not ring "Ravi Kiran" when Kiran is gone. PURE.
 */
export function foundExactly<T>(rows: readonly T[], nameOf: (row: T) => string, wanted: string): T | null {
  const hits = rows.filter((r) => isExactly(nameOf(r), wanted));
  return hits.length === 1 ? hits[0] : null;
}

/** Whether `name` is the card's person: their whole name, or a first name equal to `wanted`. PURE. */
export function isExactly(name: string, wanted: string): boolean {
  const w = wanted.trim().toLowerCase();
  if (!w) return false;
  const n = name.trim().toLowerCase();
  return n === w || firstWord(n) === w;
}

function nearest<T>(rows: readonly T[], at: number, when: (r: T) => number | null): T | null {
  return [...rows].sort((x, y) => Math.abs((when(x) ?? 0) - at) - Math.abs((when(y) ?? 0) - at))[0] ?? null;
}

function joinedOutcome(person: string | null, at: number, f: HistoryFacts): string {
  const O = HISTORY_OUTCOMES;
  if (!person || !f.enquiries || !f.members || !f.memberships) return O.joinedUnknown;
  const p = person.toLowerCase();
  const joined = f.enquiries.filter((e) => e.status === 'joined' && e.memberId && firstWord(e.name) === p);
  const enquiry = nearest(joined, at, (e) => e.createdAt);
  const member = enquiry ? f.members.find((m) => m.id === enquiry.memberId) : undefined;
  if (!enquiry || !member) return O.joinedUnknown;
  const sold = f.memberships.some((ms) => ms.memberId === member.id && !ms.cancelled && ms.createdAt >= enquiry.createdAt);
  if (sold) return O.joined;
  return member.createdAt < enquiry.createdAt ? O.joinedExisting : O.joinedNoSale;
}

function numberOutcome(person: string | null, at: number, f: HistoryFacts): string {
  const O = HISTORY_OUTCOMES;
  if (!person || !f.phoneLinks) return O.numberDecided;
  const p = person.toLowerCase();
  const mine = f.phoneLinks.filter((r) => r.status !== 'pending' && (firstWord(r.memberName) === p || firstWord(r.appName) === p));
  const row = nearest(mine, at, (r) => r.decidedAt);
  if (!row) return O.numberDecided;
  return row.status === 'approved' ? O.numberApproved : O.numberDeclined;
}

function historyOutcome(a: Pick<InboxAlert, 'kind' | 'at' | 'doneHow'> & { line?: string; leftAt?: number }, line: string, f: HistoryFacts): string | null {
  const O = HISTORY_OUTCOMES;
  const { kind } = a;
  // The person is read from the server's own line when the alert carries it (the shown line may be translated).
  const who = { kind, line: a.line ?? line };
  switch (a.doneHow) {
    case 'joined': return joinedOutcome(alertPerson(who), a.at, f);
    case 'not_interested': return kind === 'desk_ask' ? O.deskNotMember : O.notInterested;
    case 'called': return O.called;
    case 'chat_done': return O.chatDone;
    case 'decided':
      if (kind === 'phone_link') return numberOutcome(alertPerson(who), a.leftAt ?? a.at, f);
      return kind === 'plan_request' ? O.requestAnswered : null;
    case 'taken_back': return O.requestTakenBack;
    case 'answered': return O.questionAnswered;
    case 'withdrawn': return O.questionTakenBack;
    case 'reply': return O.replied;
    case 'done': return O.chatClosed;
    case 'gone':
      if (ENQUIRY_KINDS.includes(kind)) return O.enquiryDeleted;
      if (kind === 'phone_link') return O.numberRemoved;
      if (kind === 'trainer_question') return O.questionRemoved;
      if (MESSAGE_KINDS.includes(kind)) return O.chatRemoved;
      return null;
    default: return null;
  }
}

/**
 * The orders the server's lines end with (supabase/migrations: 0075, 0077, 0080, 0081, 0085, 0086, 0088, 0089, 0094),
 * word for word. Code review 4: a list of verbs also cut a real last sentence ("Check" matched "Check-in ...") and
 * missed the free-trial order ("Let them in until ..."); only these exact endings are taken off.
 */
const ORDER_ENDINGS: readonly RegExp[] = [
  /\s+Let them in until [^.]+, and make them a member on Today when they join\.$/,
  /\s+If they join, make them a member from Today\.$/,
  /\s+Please let them in until [^.]+\.$/,
  /\s+Make them a member on Today\.$/,
  /\s+Approve or say no on Today\.$/,
  /\s+Confirm it on Today\.$/,
  /\s+Get it ready on Shop\.$/,
  /\s+Reply from Enquiries\.$/,
  /\s+Open Enquiries to (?:call them|read the chat)\.$/,
  /\s+Call them from Enquiries\.$/,
  /\s+Open (?:Questions|Member questions|Member messages) to (?:reply|read it)\.$/,
  /\s+Open it to read the reply\.$/,
  // R-1097 1b (E1): the desk request's order.
  /\s+Open "Today" to see the request\.$/,
  // F479 (0175): what the desk can do, in the new words; the line above stays for alerts already sent.
  /\s+You can add them or close the request\.$/,
  /\s+You can update the record or close the request\.$/,
  // R-1235 (0192): a refused payment that was sent again.
  /\s+Open Pay MettleUp to see the reason and send the details again\.$/,
];
/** The friend line's order is inside its last sentence: "Ravi already asked about joining: call them from Enquiries today." */
const FRIEND_ORDER = /: call them from Enquiries today\.$/;

/**
 * R-687 G5 round 4 (feel review, 30 Nov 2026): a finished line in History reads as news, not an order. "Kiran asked
 * to join your gym online (Monthly, from 30 Nov). Make them a member on Today." becomes "Kiran asked to join your gym
 * online (Monthly, from 30 Nov)." with what happened under it ("They became a member." when a membership was sold).
 * Lines still waiting, and news, keep their words. PURE.
 */
export function historyLine(
  a: Pick<InboxAlert, 'kind' | 'at' | 'needs' | 'done' | 'doneHow'> & { line?: string; leftAt?: number },
  line: string,
  facts: HistoryFacts = {},
): { line: string; outcome: string | null } {
  if (a.needs !== 'action' || a.done !== true) return { line, outcome: null };
  let out = line.trim().replace(FRIEND_ORDER, '.');
  for (let i = 0; i < 3; i += 1) {
    const next = ORDER_ENDINGS.reduce((s, re) => s.replace(re, ''), out);
    if (next === out) break;
    out = next;
  }
  return { line: out, outcome: historyOutcome(a, line, facts) };
}

/** The small tag a History line carries. PURE. */
export function historyTag(a: Pick<InboxAlert, 'left' | 'done' | 'needs'> & { kind?: InboxAlert['kind'] }): string {
  if (a.kind && overOnceOpened({ kind: a.kind })) return INBOX_WORDS.seen;
  if (a.left === 'opened') return INBOX_WORDS.opened;
  if (a.left === 'old') return INBOX_WORDS.old;
  if (a.left === 'removed') return a.needs === 'action' && a.done === false ? INBOX_WORDS.removedNotDone : INBOX_WORDS.removedTag;
  return INBOX_WORDS.done;
}

/**
 * Code review 4 (30 Nov 2026, the pick: sort by when it was dealt with, and say so): the moment a History line is
 * about. Done, opened or removed: when that happened. News nobody opened: when it came in. History is sorted by it,
 * newest first, so the times read in order. PURE.
 */
export function historyAt(a: Pick<InboxAlert, 'at' | 'left' | 'leftAt'>): number {
  return a.left === 'old' ? a.at : (a.leftAt ?? a.at);
}

/** Which time the History line shows, and its words: "Done 2 h ago", "Opened yesterday", "Came in 8 days ago". PURE. */
export function historyWhen(a: Pick<InboxAlert, 'at' | 'left' | 'leftAt'> & { kind?: InboxAlert['kind'] }, now: number): { words: string; when: string } {
  const age = alertAge(historyAt(a), now);
  const when = age === 'Just now' || age === 'Yesterday' ? age.toLowerCase() : age;
  const W = INBOX_WORDS;
  if (a.kind && overOnceOpened({ kind: a.kind })) return { words: W.seenAt, when };
  const words = a.left === 'old' ? W.cameIn : a.left === 'opened' ? W.openedAt : a.left === 'removed' ? W.removedAt : W.doneAt;
  return { words, when };
}
