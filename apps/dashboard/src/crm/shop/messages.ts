/**
 * Gym messages, Phase 1 (14 Oct 2026): what the owner sends to every app member, and the Sent
 * list. The pure half — types, ready-made words per type, checks, and the server's answers read
 * into shapes. The server side is supabase/migrations/0008_gym_messages.sql; the member's side is
 * the app's inbox (apps/mobile src/shop/inbox*).
 *
 * Messages & offers step 1 (22 Oct 2026): the ready messages with boxes for the blanks, in English
 * and Hindi, are logic/messageTemplates.ts; the types below stay the "Write my own" starting words.
 * The server's limits are checked here before a send too (`capProblem`).
 */

import { addDays, dateISOFromEpoch, formatDay, IST_OFFSET_MS } from '../logic/dates';
import { letterCount } from '../logic/messageWords';
import { groupOf, type GroupNotes } from '../logic/sendQueue';
import { isReadyKind, type MessageKind as ReadyKind } from '../logic/whatsapp';
import type { MemberView } from '../types';
import { isStillSaving, ONCE_STILL_SAVING_WORDS } from '../../lib/onceId';
import { errorCode, errorWords } from './logic';

export type MessageKind = 'announcement' | 'closed' | 'timing' | 'offer' | 'event' | 'reminder';

export const TITLE_MAX = 60;
export const BODY_MAX = 300;

/**
 * The types in the order the owner picks from, each with words to start from (edited freely).
 */
export const MESSAGE_KINDS: readonly { kind: MessageKind; label: string; title: string; body: string }[] = [
  {
    kind: 'announcement',
    get label() {
      return 'Announcement';
    },
    title: '',
    body: '',
  },
  {
    kind: 'closed',
    get label() {
      return 'Gym closed';
    },
    get title() {
      return 'Gym closed on [day]';
    },
    get body() {
      return 'The gym is closed on [day] for [reason]. We open again on [day] at [time].';
    },
  },
  {
    kind: 'timing',
    get label() {
      return 'New timings';
    },
    get title() {
      return 'New gym timings';
    },
    get body() {
      return 'From [date], the gym is open [time] to [time]. Sunday: [time] to [time].';
    },
  },
  {
    kind: 'offer',
    get label() {
      return 'Offer';
    },
    get title() {
      return 'Offer: [what]';
    },
    get body() {
      return '[Offer] till [date]. Ask at the front desk.';
    },
  },
  {
    kind: 'event',
    get label() {
      return 'Event';
    },
    get title() {
      return '[Event] on [date]';
    },
    get body() {
      return 'Join us for [event] on [date] at [time]. Everyone is welcome.';
    },
  },
  {
    kind: 'reminder',
    get label() {
      return 'Reminder';
    },
    get title() {
      return 'Reminder: [what]';
    },
    body: '',
  },
];

export function kindLabel(kind: MessageKind): string {
  return MESSAGE_KINDS.find((k) => k.kind === kind)?.label ?? 'Message';
}

/** Offers and events are capped: 1 a day, 3 a week (the server checks too). */
export function isCapped(kind: MessageKind): boolean {
  return kind === 'offer' || kind === 'event';
}

export interface MessageDraft {
  kind: MessageKind;
  title: string;
  body: string;
}

/** What is wrong with a draft before it can go, or null. A template's [brackets] must be filled in. PURE. */
export function draftProblem(d: MessageDraft): string | null {
  const title = d.title.trim();
  const body = d.body.trim();
  if (!title) return 'Write a title.';
  // Letters as the server counts them (characters, not the browser's UTF-16 units).
  if (letterCount(title) > TITLE_MAX) return `Keep the title to ${TITLE_MAX} letters.`;
  if (letterCount(body) > BODY_MAX) return `Keep the message to ${BODY_MAX} letters.`;
  if (/[[\]]/.test(title) || /[[\]]/.test(body)) return 'Fill in the words in [brackets] first.';
  return null;
}

/** The most messages a gym can send in one day (the server's TOO_MANY, 0008; 20 -> 10 in 0042, R-195). */
export const DAY_MAX = 10;
/**
 * R-1251 (0198): true when this send may stand apart from the gym's 10 a day and pop up: an announcement, now, to exactly
 * one app member ("Well done"). The server gives a place apart to the first 2 a day to one member (50 for the gym) and
 * treats any further one as an ordinary message, with its ordinary refusal. False until a row of the Sent list carries the
 * mark's key: a server before 0198 counts every message. `to` null = every app member. PURE.
 */
export function standsApart(kind: MessageKind, to: readonly string[] | null | undefined, timed: boolean, sent: readonly SentMessage[] | null): boolean {
  if (kind !== 'announcement' || timed || !to || new Set(to).size !== 1) return false;
  return (sent ?? []).some((m) => m.apart !== undefined);
}

/** Offers and events: at most this many a day and in any 7 days (OFFER_TODAY / OFFER_WEEK). */
export const OFFERS_A_DAY = 1;
export const OFFERS_A_WEEK = 3;

/**
 * The server's limits checked BEFORE sending, from the Sent list (Messages & offers step 1, 22 Oct
 * 2026), so the owner learns it at once and can still use WhatsApp. Days are India days, like the
 * server's. A message taken back does not count here; the server still counts one taken back more
 * than 10 minutes after it went (0009), and its answer is shown then. Null when nothing stops it. PURE.
 */
export function capProblem(kind: MessageKind, sent: readonly SentMessage[] | null, now: number, at: number = now): string | null {
  if (!sent) return null;
  const today = dateISOFromEpoch(now);
  // 0025: a timed message counts on the day it appears (the server's rule too).
  const target = dateISOFromEpoch(at);
  const weekStart = addDays(target, -6);
  const sentDay = (m: SentMessage) => dateISOFromEpoch(m.createdAt);
  const dayOf = (m: SentMessage) => dateISOFromEpoch(m.sendAt ?? m.createdAt);
  // R-1251: personal and prize messages (0198) are not in the 10.
  if (sent.filter((m) => !m.apart && sentDay(m) === today).length >= DAY_MAX) {
    return `You sent ${DAY_MAX} messages today. That is the most for one day. Send it in the app tomorrow, or on WhatsApp now.`;
  }
  if (!isCapped(kind)) return null;
  const offers = sent.filter((m) => isCapped(m.kind) && !m.withdrawn);
  if (offers.filter((m) => dayOf(m) === target).length >= OFFERS_A_DAY) {
    return target === today
      ? 'You already sent an offer or event today. Members get at most one a day in the app. Send it tomorrow, or on WhatsApp now.'
      : 'An offer or event already goes out that day. Members get at most one a day in the app. Pick another day.';
  }
  if (offers.filter((m) => dayOf(m) >= weekStart && dayOf(m) <= target).length >= OFFERS_A_WEEK) {
    return `You sent ${OFFERS_A_WEEK} offers or events this week. Members get at most ${OFFERS_A_WEEK} a week in the app. Wait a few days, or use WhatsApp now.`;
  }
  return null;
}

/** R-195: the calm line shows from this in-app message of a day (and members get it with no phone pop-up, 0042). */
export const CALM_DAY = 3;
/** ...or from this in-app message in any 7 days. */
export const CALM_WEEK = 8;

/** R-1199 (0196): the kinds that ring members' phones at any number of the day. The server's `always_rings` in _message_quiet says the same. */
export const ALWAYS_RINGS: readonly MessageKind[] = ['closed'];
/** 0196: ... while fewer than this many messages stand on that day (timed ones of earlier days count). */
const RINGS_UP_TO = 10;

/** 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st. PURE. */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th'}`;
}

/**
 * R-195 (30 Oct 2026): one calm line above "Send in the app" when this would be the 3rd (or later)
 * in-app message of its India day, or the 8th (or later) in the 7 days ending that day. Sending is
 * still allowed. Counted like capProblem: India days, a timed message on the day it appears, a
 * message taken back not at all. The pop-up sentence shows only once the server says it marks
 * messages quiet (0042 live: its rows carry "quiet"). Null below those counts. PURE.
 * R-1199 (0196): a kind in ALWAYS_RINGS still rings, and the line says so. A message to many is quiet only after two that
 * were not a note to one single member; `toOne`: this one is such a note, so every message of the day counts for it.
 */
export function calmNudge(sent: readonly SentMessage[] | null, now: number, at: number = now, kind?: MessageKind, toOne = false): string | null {
  if (!sent) return null;
  const today = dateISOFromEpoch(now);
  const target = dateISOFromEpoch(at);
  const weekStart = addDays(target, -6);
  const live = sent.filter((m) => !m.withdrawn && !m.apart); // R-1251: as the server's quiet rule (0198)
  const dayOf = (m: SentMessage) => dateISOFromEpoch(m.sendAt ?? m.createdAt);
  const sameDay = live.filter((m) => dayOf(m) === target);
  const thisDay = sameDay.length + 1;
  const loud = sameDay.filter((m) => toOne || !(m.toGroup && m.recipients === 1)).length;
  const ignore = 'Members who get many messages start to ignore them';
  if (thisDay >= CALM_DAY) {
    const day = target === today ? 'today' : 'for that day';
    const always = kind !== undefined && ALWAYS_RINGS.includes(kind);
    if (always && sameDay.length < RINGS_UP_TO) {
      return `This is your ${ordinal(thisDay)} message ${day}. A “${kindLabel(kind)}” message still shows a phone pop-up.`;
    }
    const quietLive = sent.some((m) => m.quiet !== undefined);
    return quietLive && (always || loud >= CALM_DAY - 1)
      ? `This is your ${ordinal(thisDay)} message ${day}, so members get it in the app without a phone pop-up. ${ignore}.`
      : `This is your ${ordinal(thisDay)} message ${day}. ${ignore}, so send only what matters.`;
  }
  const thisWeek = live.filter((m) => dayOf(m) >= weekStart && dayOf(m) <= target).length + 1;
  if (thisWeek >= CALM_WEEK) {
    return `This is your ${ordinal(thisWeek)} message ${target === today ? 'this week' : 'that week'}. ${ignore}, so send only what matters.`;
  }
  return null;
}

export interface SentMessage {
  id: string;
  kind: MessageKind;
  title: string;
  body: string;
  /** Epoch ms. */
  createdAt: number;
  /** App members when it was sent. */
  recipients: number;
  /** Members whose inbox has shown it. */
  seen: number;
  withdrawn: boolean;
  /** 0025: when a timed message appears in the inbox (epoch ms); null = when it was sent. */
  sendAt: number | null;
  /** 0025: sent to a group of members, not every app member. */
  toGroup: boolean;
  /**
   * 0042 (R-195): members got it in the app with no phone pop-up (the 3rd or later of its day).
   * Absent while the server does not say (0042 not live yet).
   */
  quiet?: boolean;
  /**
   * R-1251 (0198): not in the gym's 10 a day: 'person' = a personal message to one member, 'prize' = a challenge
   * winner's message, 'notice' = a ready message that staff sent in the app (F687, 0242); null = an ordinary message.
   * Absent while the server does not say (0198 not live yet).
   */
  apart?: 'person' | 'prize' | 'notice' | null;
  /** F687: which ready message it was. Each member got their own words, so the Sent list shows none. Only on a notice. */
  notice?: ReadyKind;
  /** F687: who sent the notice; null for a sign-in with no person. Only on a notice. */
  byName?: string | null;
}

const KINDS = new Set<string>(MESSAGE_KINDS.map((k) => k.kind));

/** A row from owner_send_message / owner_messages. Null when it is not one. PURE. */
export function sentFromRow(raw: unknown): SentMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' ? r.id : null;
  const kind = typeof r.kind === 'string' && KINDS.has(r.kind) ? (r.kind as MessageKind) : null;
  const title = typeof r.title === 'string' ? r.title : null;
  const createdAt = typeof r.createdAt === 'string' ? Date.parse(r.createdAt) : NaN;
  if (!id || !kind || title === null || !Number.isFinite(createdAt)) return null;
  return {
    id,
    kind,
    title,
    body: typeof r.body === 'string' ? r.body : '',
    createdAt,
    recipients: Number(r.recipients) || 0,
    seen: Number(r.seen) || 0,
    withdrawn: r.withdrawn === true,
    sendAt: typeof r.sendAt === 'string' && Number.isFinite(Date.parse(r.sendAt)) ? Date.parse(r.sendAt) : null,
    toGroup: r.toGroup === true,
    ...(typeof r.quiet === 'boolean' ? { quiet: r.quiet } : {}),
    ...('apart' in r ? { apart: r.apart === 'person' || r.apart === 'prize' || r.apart === 'notice' ? r.apart : null } : {}),
    ...(r.apart === 'notice' ? { byName: typeof r.byName === 'string' && r.byName.trim() ? r.byName.trim() : null } : {}),
    ...(r.apart === 'notice' && isReadyKind(r.notice) ? { notice: r.notice } : {}),
  };
}

/** A timed message that has not appeared in members' inboxes yet. PURE. */
export function isWaiting(m: Pick<SentMessage, 'sendAt'>, now: number): boolean {
  return m.sendAt !== null && m.sendAt > now;
}

/** R-1253: how long after a message went out its line in the Sent list still offers WhatsApp. */
export const WHATSAPP_DAYS = 7;

/** R-1253: a message that waits, or went out in the past 7 days, and was not taken back. PURE. */
export function whatsAppOpen(m: Pick<SentMessage, 'withdrawn' | 'sendAt' | 'createdAt'>, now: number): boolean {
  return !m.withdrawn && now - (m.sendAt ?? m.createdAt) <= WHATSAPP_DAYS * 24 * 60 * 60_000;
}

/**
 * R-1253: who a line of the Sent list offers WhatsApp to. `noApp` = the gym's members without the app now; the answer is
 * `noApp` itself for a message to everyone; for a group, its members without the app
 * when it was sent who are still in `views` (the gym's list), also one who got the app since: the server never shows it to them. 'unknown' = the group was picked in
 * another browser. null = nothing to say: too old, taken back, praise or a prize (its one member has the app), or a notice
 * (F687: it goes only to members the app reaches, and the page of the send offers WhatsApp for the others). PURE.
 */
export function whatsAppLeft(m: SentMessage, noApp: readonly MemberView[], views: readonly MemberView[], notes: GroupNotes, now: number): readonly MemberView[] | 'unknown' | null {
  if (!whatsAppOpen(m, now) || m.apart === 'notice') return null;
  if (!m.toGroup) return noApp;
  // The note first: the server marks a group with only one app member 'person' too (0198).
  const group = groupOf(notes, m);
  if (group) {
    const ids = new Set(group);
    return views.filter((v) => ids.has(v.member.id));
  }
  const praise = m.kind === 'announcement' && m.recipients === 1 && m.sendAt === null;
  return m.apart || praise ? null : 'unknown';
}

/** Was this message written for one person? A picked group with only one app member is still a group. PURE. */
export function toOneMember(m: SentMessage, notes: GroupNotes): boolean {
  // The note holds the members without the app: somebody in it was meant too.
  if ((groupOf(notes, m)?.length ?? 0) > 0) return false;
  return m.apart === 'person' || m.recipients === 1;
}

/** R-1253: the Messages page says so after a cancel, so an open AI Assistant reads the Sent list again. */
export const MESSAGES_CHANGED = 'mettleup:messages-changed';

/** "8 Nov 2026, 7:30 am" (India time) for a timed message. PURE. */
export function whenWords(ms: number): string {
  const ist = new Date(ms + IST_OFFSET_MS);
  const h = ist.getUTCHours();
  const m = ist.getUTCMinutes();
  const clock = `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
  return `${formatDay(dateISOFromEpoch(ms))}, ${clock}`;
}

/** The earliest and latest a message can be timed: 5 minutes from now, 30 days ahead (0025). */
export const SEND_AT_MIN_MS = 5 * 60_000;
export const SEND_AT_MAX_MS = 30 * 24 * 60 * 60_000;

/**
 * A "Pick a day and time" box's value ('2026-11-08T07:30', India time) as an ISO time with +05:30,
 * or a problem in plain words. PURE.
 */
export function sendAtFromLocal(local: string, now: number): { ok: true; iso: string; at: number } | { ok: false; problem: string } {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return { ok: false, problem: 'Pick a day and a time.' };
  const iso = `${local}:00+05:30`;
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return { ok: false, problem: 'Pick a day and a time.' };
  if (at < now + SEND_AT_MIN_MS) return { ok: false, problem: 'Pick a time at least 5 minutes from now.' };
  if (at > now + SEND_AT_MAX_MS) return { ok: false, problem: 'Pick a time within the next 30 days.' };
  return { ok: true, iso, at };
}

export function sentFromRows(raw: unknown): SentMessage[] {
  return (Array.isArray(raw) ? raw : []).map(sentFromRow).filter((m): m is SentMessage => m !== null);
}

/** "Seen by 12 of 40" — never more seen than sent (a member can join after it went). PURE. */
export function seenText(m: Pick<SentMessage, 'seen' | 'recipients'>): string {
  if (m.recipients === 0) return 'No app members yet';
  return `Seen by ${Math.min(m.seen, m.recipients)} of ${m.recipients}`;
}

/** The line under a message of the Sent list: when it goes out, that a cancelled one will not, or who saw it. PURE. */
export function sentLine(m: Pick<SentMessage, 'seen' | 'recipients' | 'sendAt' | 'withdrawn'>, now: number): string {
  if (m.sendAt === null || !isWaiting(m, now)) return seenText(m);
  const when = whenWords(m.sendAt);
  return m.withdrawn ? `It was planned for ${when}. It will not go out.` : `Goes out ${when} · ${m.recipients === 1 ? '1 member' : `${m.recipients} members`}`;
}

/** The words for a failed send or take-back. PURE. */
export function messageErrorWords(err: unknown): string {
  const text = err instanceof Error ? err.message : typeof err === 'object' && err ? String((err as { message?: unknown }).message ?? '') : String(err ?? '');
  if (/\bOFFER_TODAY\b/.test(text))
    return 'You already sent an offer or event today. Members get at most one a day. Send it tomorrow.';
  if (/\bOFFER_WEEK\b/.test(text))
    return 'You sent 3 offers or events this week. Members get at most 3 a week. Wait a few days.';
  if (/\bTOO_MANY\b/.test(text))
    return `You sent ${DAY_MAX} messages today. That is the most for one day. Send it tomorrow.`;
  if (/\bTOO_LONG\b/.test(text))
    return `Keep the title to ${TITLE_MAX} letters and the message to ${BODY_MAX}.`;
  if (/\bEMPTY\b/.test(text)) return 'Write a title.';
  if (/\bNO_ONE\b/.test(text)) return 'Nobody in this group has the MettleUp app. Send it on WhatsApp instead.';
  if (/\bBAD_TIME\b/.test(text)) return 'Pick a time within the next 30 days.';
  // R-946: the first try of this same send is still running: the approved line alone (it already says to check).
  if (isStillSaving(err)) return ONCE_STILL_SAVING_WORDS;
  // A send that timed out may still have gone: say so, so the owner looks before sending again. R-946 G5 feel review:
  // no answer at all = the approved "could not confirm" words, not "Can't reach the internet ... try again".
  if (errorCode(err) === 'OFFLINE') return 'We could not confirm this was sent. Check the Sent list below before sending it again.';
  return `${errorWords(err)} Check the Sent list below before sending it again.`;
}
