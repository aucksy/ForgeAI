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
import { gymAlertsFrom, type GymAlert } from './gymAlerts';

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
  const history = extras(hist, raw.history, true).sort((x, y) => (y.leftAt ?? 0) - (x.leftAt ?? 0) || x.id.localeCompare(y.id));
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
  const moved: InboxAlert = { ...a, read: true, left, leftAt: at, done: a.needs === 'info', doneBy: null };
  return recount({ ...inbox, open: inbox.open.filter((x) => x.id !== id), history: [moved, ...inbox.history.filter((x) => x.id !== id)] });
}

/** Its page was opened: news goes to History; an action item stays (read) until it is done. PURE. */
export function markOpened(inbox: AlertInbox, id: string, at: number): AlertInbox {
  const a = inbox.open.find((x) => x.id === id);
  if (!a) return inbox;
  if (a.needs === 'info') return moveToHistory(inbox, id, 'opened', at);
  return markRead(inbox, new Set([id]));
}

/** The X: off this person's list, into History. Never done. PURE. */
export function markRemoved(inbox: AlertInbox, id: string, at: number): AlertInbox {
  return moveToHistory(inbox, id, 'removed', at);
}

/** Undo the X: back in the main list, in its place by time. PURE. */
export function undoRemoved(inbox: AlertInbox, id: string): AlertInbox {
  const a = inbox.history.find((x) => x.id === id && x.left === 'removed');
  if (!a) return inbox;
  const back: InboxAlert = { ...a, read: true, left: undefined, leftAt: undefined, done: undefined, doneBy: undefined };
  const open = [...inbox.open.filter((x) => x.id !== id), back].sort((x, y) => y.at - x.at || x.id.localeCompare(y.id));
  return recount({ ...inbox, open, history: inbox.history.filter((x) => x.id !== id) });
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
    .map((a): InboxAlert => ({ ...a, read: true, left: 'removed', leftAt: removed.get(a.id), done: a.needs === 'info', doneBy: null }))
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
  notDoneYet: 'Not done yet',
  removedNotDone: 'Removed · Not done yet',
  // R-687 G5 round 4: the tag says what happened to the line, never its age (the time under it says that).
  old: 'Not opened',
  doneBy: 'Done by {name}',
  removeLabel: 'Remove from your list: {line}',
  removeTitle: 'Remove',
  undoLabel: 'Undo: put back {line}',
  newTag: 'New',
} as const;

/** The alert kinds that are about one enquiry (0077 online join, F147 friend, F207 page question). */
const ENQUIRY_KINDS = ['online_join', 'friend_referred', 'page_question'];

/**
 * R-687 G5 (30 Nov 2026): how each server line starts with the person it is about (0077, 0089, F207, 0096, 0094).
 * A friend's enquiry is left out on purpose: its line names the member who invited the friend, not the friend.
 */
const PERSON_AT_START: Record<string, RegExp> = {
  online_join: /^(.+?) (?:asked to join your gym online|started a free \d+-day trial online)/,
  page_question: /^(.+?) (?:asked a question on your web page|wants to join, from the chat|asked for a call, from the chat|asked something on your web page)/,
  phone_link: /^(.+?) typed their number at the check-in poster/,
  paid_online: /^(.+?) paid online/,
  member_joined: /^(.+?) joined your gym in the MettleUp app/,
};

/**
 * R-687 G5 (30 Nov 2026): the person a card is about, read from the start of its line (the alert carries no member
 * or enquiry id). Null when the server had no name ("A member", "A visitor") or the line is in other words. PURE.
 */
export function alertPerson(a: { kind: string; line: string }): string | null {
  const m = PERSON_AT_START[a.kind]?.exec(a.line.trim());
  const name = m?.[1]?.trim();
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
 * the server did not say. Drawn through t(). PURE.
 */
export const HISTORY_OUTCOMES = {
  joined: 'They became a member.',
  notInterested: 'They were marked not interested.',
  called: 'Their next call was moved to a later day.',
  chatDone: 'The chat was marked done.',
  numberChecked: 'Their number was checked at the desk.',
  requestAnswered: 'Their request was answered.',
  requestTakenBack: 'They took their request back.',
  questionAnswered: 'Their question was answered.',
  questionTakenBack: 'They took their question back.',
  replied: 'The gym replied.',
  chatClosed: 'The conversation was marked done.',
  enquiryDeleted: 'The enquiry was deleted.',
  numberRemoved: 'The number was removed.',
  questionRemoved: 'The question was removed.',
  chatRemoved: 'The conversation was removed.',
} as const;

const MESSAGE_KINDS = ['member_question', 'member_feedback', 'member_complaint'];

function historyOutcome(kind: string, how: string | null | undefined): string | null {
  const O = HISTORY_OUTCOMES;
  switch (how) {
    case 'joined': return O.joined;
    case 'not_interested': return O.notInterested;
    case 'called': return O.called;
    case 'chat_done': return O.chatDone;
    case 'decided': return kind === 'phone_link' ? O.numberChecked : kind === 'plan_request' ? O.requestAnswered : null;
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

/** The last sentence of a server line when it tells the reader what to do ("Make them a member on Today."). */
const ORDER_SENTENCE = /(?<=[.)!?])\s+(?:Please|If they join|Make|Confirm|Approve|Get|See|Open|Reply|Call|Answer|Check|Tap)\b[^.]*\.$/;

/**
 * R-687 G5 round 4 (feel review, 30 Nov 2026): a finished line in History reads as news, not an order. "Kiran asked
 * to join your gym online (Monthly, from 30 Nov). Make them a member on Today." becomes "Kiran asked to join your gym
 * online (Monthly, from 30 Nov)." with the outcome "They became a member." Lines still waiting, and news, keep their
 * words. PURE.
 */
export function historyLine(
  a: Pick<InboxAlert, 'kind' | 'needs' | 'done' | 'doneHow'>,
  line: string,
): { line: string; outcome: string | null } {
  if (a.needs !== 'action' || a.done !== true) return { line, outcome: null };
  let out = line.trim();
  for (let i = 0; i < 3; i += 1) {
    const next = out.replace(ORDER_SENTENCE, '');
    if (next === out) break;
    out = next;
  }
  return { line: out, outcome: historyOutcome(a.kind, a.doneHow) };
}

/** The small tag a History line carries. PURE. */
export function historyTag(a: Pick<InboxAlert, 'left' | 'done' | 'needs'>): string {
  if (a.left === 'opened') return INBOX_WORDS.opened;
  if (a.left === 'old') return INBOX_WORDS.old;
  if (a.left === 'removed') return a.needs === 'action' && a.done === false ? INBOX_WORDS.removedNotDone : INBOX_WORDS.removedTag;
  return INBOX_WORDS.done;
}
