/**
 * "Member messages" (owner request, 12 Nov 2026; docs/plans/gym-member-messages.md): what members send from
 * "Message your gym" on the Gym tab of their app, and the gym's replies. Server:
 * supabase/migrations/0069_member_messages.sql (NOT live until the owner says yes; the page and its menu item
 * stay hidden until the server has it).
 *
 * PURE: the server's answers read defensively, the type filter, which conversations wait, the names shown, and
 * every word the owner or the desk reads on the page.
 *
 * Who sees what is the server's rule (_talk_visible): the owner sees every message; the front desk sees questions
 * and feedback; a trainer sees questions only (R-552, owner 14 Nov 2026: "Feedback goes to you and the front desk
 * only", 0087); nobody but the owner sees complaints. Feedback sent "without my name" reaches the gym with no name,
 * phone or member id at all (the server leaves them out), so this file has nothing to hide itself.
 *
 * R-586 (owner, 15 Nov 2026; 0096, NOT live until his yes): the member picks who reads it. A question goes to "Gym
 * owner" (the owner only) or one trainer by name (that trainer, and the owner can read it); feedback and complaints to
 * "Gym owner" or "Gym admin" (the owner and the front desk, never trainers). Each card says who it went to ("To: ...").
 * A message from an older app has no recipient and follows the rule above; a server without 0096 sends none.
 */

import { isStillSaving, ONCE_NOT_CONFIRMED_WORDS, ONCE_STILL_SAVING_WORDS } from '../../lib/onceId';
import { errorCode, errorWords } from '../shop/logic';
import { whenText } from './askQuestions';
import type { DateISO } from './dates';
import { isTalkTopic, type TalkTopic } from './talkTopics';

/** Longest reply (the server's limit). */
export const TALK_REPLY_MAX = 1000;
/** Lines in one conversation (the server's limit). */
export const TALK_THREAD_MAX = 50;

export type TalkKind = 'question' | 'feedback' | 'complaint';
export const TALK_KINDS: readonly TalkKind[] = ['question', 'feedback', 'complaint'];
/** R-586: who the member sent it to ('desk' = "Gym admin": the owner and the front desk). */
export type TalkTo = 'owner' | 'desk' | 'trainer';

export interface TalkLine {
  id: string;
  fromGym: boolean;
  /** Who at the gym wrote it (gym lines only). */
  who: string | null;
  text: string;
  at: number;
}

export interface TalkThread {
  id: string;
  kind: TalkKind;
  /** Feedback sent without the member's name: name, phone and ids are null. */
  anonymous: boolean;
  appId: string | null;
  /** The gym's list id, when the app member is matched to the list. */
  memberId: string | null;
  name: string | null;
  phone: string | null;
  createdAt: number;
  lastAt: number;
  /** Not done, and the member wrote last. */
  waiting: boolean;
  done: boolean;
  doneAt: number | null;
  doneBy: string | null;
  /** The member opened the gym's newest reply. */
  readByMember: boolean;
  /** R-586: who the member sent it to; null = sent before members could pick (or a server without 0096). */
  to: TalkTo | null;
  /** The trainer's name ('trainer' only). */
  toName: string | null;
  /** R-1008 (0158): what the member said it is about; null = an older message (it keeps its "To:" line). */
  topic: TalkTopic | null;
  /** Oldest first. */
  messages: TalkLine[];
}

export interface TalkList {
  role: 'owner' | 'staff';
  /** This person sees feedback (0087's 'feedback'; false for a trainer). A server without 0087: true, as before. */
  seesFeedback: boolean;
  /** R-1008 (0158): a staff login ticked Trainer (not the owner); false on an older server. */
  isTrainer: boolean;
  /** R-1008: the server routes by topic (0158). */
  topics: boolean;
  waiting: number;
  threads: TalkThread[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 200): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};
const first = (raw: unknown): unknown => (Array.isArray(raw) ? raw[0] : raw);

export const isTalkKind = (v: unknown): v is TalkKind => typeof v === 'string' && (TALK_KINDS as readonly string[]).includes(v);

function lineFrom(v: unknown): TalkLine | null {
  if (!isObj(v)) return null;
  const id = str(v.id, 64);
  const text = str(v.text, TALK_REPLY_MAX + 50);
  const at = num(v.at);
  if (!id || !text || at == null) return null;
  const fromGym = v.fromGym === true;
  return { id, fromGym, who: fromGym ? str(v.who, 80) || null : null, text, at };
}

/** One conversation; null when it is not one. PURE. */
export function talkThreadFrom(v: unknown): TalkThread | null {
  if (!isObj(v)) return null;
  const id = str(v.id, 64);
  const createdAt = num(v.createdAt);
  if (!id || !isTalkKind(v.kind) || createdAt == null || !Array.isArray(v.messages)) return null;
  const messages = v.messages
    .slice(0, TALK_THREAD_MAX + 10)
    .map(lineFrom)
    .filter((m): m is TalkLine => m !== null)
    .sort((a, b) => a.at - b.at);
  if (messages.length === 0) return null;
  // Only feedback can come without the name (a server mistake never hides a question's sender).
  const anonymous = v.anonymous === true && v.kind === 'feedback';
  const done = v.done === true;
  const lastFromMember = !messages[messages.length - 1].fromGym;
  // The same pairs the server allows (a trainer: questions only; "Gym admin": feedback and complaints only).
  const to: TalkTo | null =
    (v.to === 'trainer' && v.kind === 'question') || (v.to === 'desk' && v.kind !== 'question') || v.to === 'owner' ? (v.to as TalkTo) : null;
  return {
    id,
    kind: v.kind,
    anonymous,
    appId: anonymous ? null : str(v.appId, 64) || null,
    memberId: anonymous ? null : str(v.memberId, 64) || null,
    name: anonymous ? null : str(v.name, 60) || null,
    phone: anonymous ? null : str(v.phone, 30) || null,
    createdAt,
    lastAt: num(v.lastAt) ?? messages[messages.length - 1].at,
    waiting: !done && (typeof v.waiting === 'boolean' ? v.waiting : lastFromMember),
    done,
    doneAt: done ? num(v.doneAt) : null,
    doneBy: done ? str(v.doneBy, 80) || null : null,
    readByMember: v.readByMember === true,
    to,
    toName: to === 'trainer' ? str(v.toName, 80).replace(/\s+/g, ' ') || null : null,
    topic: isTalkTopic(v.topic) ? v.topic : null,
    messages,
  };
}

/** owner_talk_list's answer; null when it is not one. Newest first. PURE. */
export function talkListFrom(raw: unknown): TalkList | null {
  const r = first(raw);
  if (!isObj(r) || r.ok !== true || !Array.isArray(r.threads)) return null;
  const threads = r.threads
    .slice(0, 200)
    .map(talkThreadFrom)
    .filter((t): t is TalkThread => t !== null)
    .sort((a, b) => b.lastAt - a.lastAt);
  const waiting = num(r.waiting);
  return {
    role: r.role === 'staff' ? 'staff' : 'owner',
    // Only a staff answer can hide feedback: the owner always sees it, whatever a server says.
    seesFeedback: r.role !== 'staff' || r.feedback !== false,
    isTrainer: r.role === 'staff' && r.trainer === true,
    topics: r.topics === true,
    waiting: waiting != null ? Math.max(0, Math.floor(waiting)) : threads.filter((t) => t.waiting).length,
    threads,
  };
}

/** owner_talk_count's answer: the conversations waiting for a reply; null when it is not one. PURE. */
export function talkCountFrom(raw: unknown): number | null {
  const r = first(raw);
  if (!isObj(r) || r.ok !== true) return null;
  const n = num(r.waiting);
  return n == null ? null : Math.max(0, Math.floor(n));
}

/** owner_talk_reply's and owner_talk_done's answer: the conversation as it is now. PURE. */
export function talkThreadAnswerFrom(raw: unknown): TalkThread | null {
  const r = first(raw);
  return isObj(r) && r.ok === true ? talkThreadFrom(r.thread) : null;
}

// ---------------------------------------------------------------- the page

export type TalkFilter = 'all' | TalkKind;

/**
 * The type buttons on top: the front desk gets complaints only when a member sent one to "Gym admin" (R-586), so a
 * Complaints button only when the list has one; a trainer never gets feedback (R-552), so no Feedback button for them.
 * PURE.
 */
export function talkFilters(role: 'owner' | 'staff', seesFeedback = true, hasComplaints = false): TalkFilter[] {
  if (role === 'owner') return ['all', 'question', 'feedback', 'complaint'];
  const out: TalkFilter[] = seesFeedback ? ['all', 'question', 'feedback'] : ['all', 'question'];
  return hasComplaints ? [...out, 'complaint'] : out;
}

/**
 * The three parts of the page, after the type filter: waiting for a reply (the longest wait on top), replied
 * (still open, newest first), done (newest first). PURE.
 */
export function splitTalk(list: readonly TalkThread[], filter: TalkFilter): { waiting: TalkThread[]; replied: TalkThread[]; done: TalkThread[] } {
  const shown = filter === 'all' ? list : list.filter((t) => t.kind === filter);
  return {
    waiting: shown.filter((t) => t.waiting).sort((a, b) => a.lastAt - b.lastAt),
    replied: shown.filter((t) => !t.waiting && !t.done).sort((a, b) => b.lastAt - a.lastAt),
    done: shown.filter((t) => t.done).sort((a, b) => b.lastAt - a.lastAt),
  };
}

/** How many of a type wait for a reply. PURE. */
export function waitingOf(list: readonly TalkThread[], filter: TalkFilter): number {
  return list.filter((t) => t.waiting && (filter === 'all' || t.kind === filter)).length;
}

/**
 * The number on a type button: every card that button shows (waiting, replied and done), so "All 3" sits over
 * three cards. A fresh-eyes review (12 Nov 2026) found "All 1" over three cards when it counted only the waiting
 * ones; the waiting count lives in the "Waiting for a reply (n)" heading and the menu badge. PURE.
 */
export function shownOf(list: readonly TalkThread[], filter: TalkFilter): number {
  return list.filter((t) => filter === 'all' || t.kind === filter).length;
}

/**
 * The words on a type button (fresh eyes, 14 Nov 2026). A bare number was read two ways: "All 1" over three cards (12
 * Nov), then "All 3" while one waits (14 Nov). So the button says it in words, and only for what waits: "All · 1
 * waiting", "Complaints · 1 waiting", or just "Feedback" when nothing of that type waits. PURE.
 */
export function talkChipLabel(list: readonly TalkThread[], filter: TalkFilter): string {
  const n = waitingOf(list, filter);
  return n > 0 ? `${MEMBER_MESSAGE_WORDS.filter[filter]} · ${MEMBER_MESSAGE_WORDS.waitingCount(n)}` : MEMBER_MESSAGE_WORDS.filter[filter];
}

/** A type from the address (`/member-messages/complaint`), or 'all'. PURE. */
export function talkFilterFrom(seg: string | undefined, role: 'owner' | 'staff', seesFeedback = true): TalkFilter {
  const f = seg as TalkFilter;
  return seg && talkFilters(role, seesFeedback).includes(f) ? f : 'all';
}

/** The member's name as the page shows it. PURE. */
export function talkName(t: Pick<TalkThread, 'anonymous' | 'name'>): string {
  if (t.anonymous) return MEMBER_MESSAGE_WORDS.anonName;
  return t.name ?? MEMBER_MESSAGE_WORDS.aMember;
}

/** R-586: who the member sent it to, for the card; null for a message from an older app. PURE. */
export function talkToLine(t: Pick<TalkThread, 'to' | 'toName'> & { topic?: TalkTopic | null }): string | null {
  // R-1008: a topic thread shows its topic chip instead; the gym's table decided who reads it.
  if (t.topic) return null;
  if (t.to === 'owner') return MEMBER_MESSAGE_WORDS.toOwner;
  if (t.to === 'desk') return MEMBER_MESSAGE_WORDS.toDesk;
  if (t.to === 'trainer') return MEMBER_MESSAGE_WORDS.toTrainer(t.toName);
  return null;
}

/** Who wrote a line, with when. PURE. */
export function talkLineHead(t: Pick<TalkThread, 'anonymous' | 'name'>, m: TalkLine, today: DateISO): string {
  const who = m.fromGym ? MEMBER_MESSAGE_WORDS.gymLine(m.who) : t.anonymous ? MEMBER_MESSAGE_WORDS.theMember : (t.name ?? MEMBER_MESSAGE_WORDS.aMember);
  return `${who} · ${whenText(m.at, today)}`;
}

/** The line under a conversation (done, read, or nothing). PURE. */
export function talkStatusLine(t: TalkThread, today: DateISO): string | null {
  if (t.done) return MEMBER_MESSAGE_WORDS.doneBy(t.doneBy, t.doneAt != null ? whenText(t.doneAt, today) : null);
  if (!t.waiting && t.readByMember) return MEMBER_MESSAGE_WORDS.readByMember;
  if (!t.waiting) return MEMBER_MESSAGE_WORDS.notReadYet;
  return null;
}

/** Every word on the Member messages page. New (12 Nov 2026): member-words; the owner checks them at UAT. */
export const MEMBER_MESSAGE_WORDS = {
  title: 'Member messages',
  navHint: 'Questions, feedback and complaints from members',
  intro: 'Members write to you from "Message your gym" on the Gym tab of their app. Your reply shows in their app, and on their phone if notifications are on.',
  // R-586: members now pick who reads a message; older messages follow the old rule (complaints: the owner only).
  staffNote: 'Messages a member sent only to the owner or to a trainer are not shown here. Complaints show here only when the member picked "Gym admin".',
  /** A trainer's note (R-552): no feedback and no complaints on their page; R-600: nor questions sent to someone else. */
  trainerNote: 'You see messages about "My workout". Messages about a trainer, the front desk and other topics go to the owner and the front desk.',
  /** A trainer on a server without 0158 (the 0087 rule). */
  trainerNoteOld: 'Feedback and complaints never go to trainers, so they are not shown here. Neither are questions a member sent only to the owner or another trainer.',
  /** R-1008: the front desk on a server with 0158. */
  deskTopicNote: 'Feedback and complaints about a trainer or the front desk go only to the owner, so they are not shown here. Neither are messages about "My workout".',
  keptNote: 'Messages are deleted 180 days after the last one in a conversation, or as soon as the member leaves the gym.',
  filterLabel: 'Show',
  waitingCount: (n: number): string => `${n} waiting`,
  filter: { all: 'All', question: 'Questions', feedback: 'Feedback', complaint: 'Complaints' } as Record<TalkFilter, string>,
  kind: { question: 'Question', feedback: 'Feedback', complaint: 'Complaint' } as Record<TalkKind, string>,
  waiting: 'Waiting for a reply',
  noneWaiting: 'No messages are waiting for a reply.',
  replied: 'Replied',
  done: 'Done',
  noneYet: 'No messages yet. Members find "Message your gym" on the Gym tab of their app.',
  noneOfKind: 'No messages of this type yet.',
  aMember: 'A member',
  theMember: 'The member',
  anonName: 'A member (name hidden)',
  // R-586: who the member sent it to (what the member picked in their app).
  toOwner: 'To: Gym owner',
  toDesk: 'To: Gym admin',
  toTrainer: (name: string | null): string => `To: ${name ?? 'a trainer'}`,
  anonNote: 'The member sent this without their name. You can still reply here.',
  gymLine: (who: string | null): string => (who ? `${who} replied` : 'The gym replied'),
  replyLabel: 'Your reply',
  replyHint: 'The member reads it in their app and can write back.',
  counter: (n: number): string => `${n} of ${TALK_REPLY_MAX} letters`,
  send: 'Send reply',
  sending: 'Sending…',
  sent: 'Reply sent.',
  markDone: 'Mark as done',
  reopen: 'Mark as not done',
  doneBy: (who: string | null, when: string | null): string =>
    `Marked as done${who ? ` by ${who}` : ''}${when ? `, ${when}` : ''}. If the member writes again, it moves back to Waiting for a reply.`,
  readByMember: 'The member has read your reply.',
  notReadYet: 'The member has not opened your reply yet.',
  full: 'This conversation is full. The member can send a new message.',
  notReady: 'Member messages are not switched on for your gym yet.',
  needsOnline: 'Member messages need your gym online',
  needsOnlineBody: 'Put your gym online first (Settings → Sign-in & data).',
  loadFailed: 'Could not load the messages. Check the internet and try again.',
  tryAgain: 'Try again',
  refresh: 'Refresh',
} as const;

/**
 * R-946 G5 feel review (10 Dec 2026): the words for a reply that did not go through. No answer at all (the line
 * dropped) = it may have been saved, so the approved "could not confirm" line, never "Can't reach the internet". PURE.
 */
export function talkSendErrorWords(e: unknown): string {
  return talkErrorWords(e) ?? (errorCode(e) === 'OFFLINE' ? ONCE_NOT_CONFIRMED_WORDS : errorWords(e));
}

/** Plain words for a refused reply or "done", or null when it is not one of these. PURE. */
export function talkErrorWords(e: unknown): string | null {
  const t = e instanceof Error ? e.message : isObj(e) && typeof e.message === 'string' ? e.message : String(e ?? '');
  if (/\bNOT_FOUND\b/.test(t)) return 'This message is no longer here, so nothing was sent or changed. The member may have left the gym.';
  if (/\bTHREAD_FULL\b/.test(t)) return MEMBER_MESSAGE_WORDS.full;
  if (/\bINVALID\b/.test(t)) return `Please type a reply (up to ${TALK_REPLY_MAX} letters).`;
  if (/\bSUSPENDED\b/.test(t)) return 'Your gym is paused, so replies cannot be sent now.';
  // R-946: the first try of this same reply is still running.
  if (isStillSaving(e)) return ONCE_STILL_SAVING_WORDS;
  return null;
}
