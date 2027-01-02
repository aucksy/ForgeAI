/**
 * F687 (openspec app-first-messages): a ready message goes to members in the MettleUp app first, and on WhatsApp to the
 * others. The server says who gets it and writes the words and the title (0242); here are only the groups of the page, the
 * reasons and the warning. PURE.
 */
import { t } from '../lang/lang';
import type { MemberView } from '../types';
import { formatDayShort } from './dates';
import { MARK_KEEP_MS, markLine, whenLine, type MessageMark } from './messageMarks';
import { asksForMoney, isReadyKind, kindLabel, type MessageKind } from './whatsapp';

/** What the server says about one person of the list (0242, `_notice_who`). */
export const NOTICE_STATES = ['app', 'archived', 'no_app', 'no_popup', 'not_seen', 'gone', 'paid', 'later', 'snoozed', 'renewed', 'not_now', 'told'] as const;
export type NoticeState = (typeof NOTICE_STATES)[number];

export interface NoticePerson {
  id: string;
  state: NoticeState;
  /** The words this member reads; only for state 'app'. */
  body?: string;
  /** The agreed day (later), or the day the desk picked for "remind later" (snoozed). */
  payBy?: string | null;
  /** Only for state 'app': how many messages of this gym reached this person on this India day. */
  got?: number;
}

/** The answer of desk_notice_look. */
export interface NoticeLook {
  ok: boolean;
  /** The title of this send, the same for everybody; it never holds an amount. */
  title: string;
  /** The safety stop: this gym sent 300 of these messages today. */
  full: boolean;
  people: NoticePerson[];
}

/** The answer of desk_notice_send. */
export interface NoticeSent {
  ok: boolean;
  /** Null when nobody was left to send to. */
  messageId?: string | null;
  sent: number;
  notSent: NoticePerson[];
  /** True: this is the answer of the first tap, given again. */
  again?: boolean;
}

/** Two reasons that only this device knows: a payment that is not saved yet, and the phone's own reminder of today. */
export type NoticeReason = NoticeState | 'held' | 'auto';
export type NoticeGroup = 'app' | 'whatsapp' | 'none';

export interface SortedPerson {
  id: string;
  view: MemberView;
  group: NoticeGroup;
  why: NoticeReason;
  person: NoticePerson;
}

/** The server says that this person needs no message now. */
export const NO_NEED: readonly NoticeState[] = ['gone', 'paid', 'later', 'snoozed', 'renewed', 'not_now', 'told'];

export interface SortRules {
  kind: MessageKind;
  /** Members with a payment or a plan that is not saved on the server yet (R-1183). */
  held: ReadonlySet<string>;
  /** The one reminder that the member's own phone shows today (logic/appSends.ts `autoToday`). */
  autoToday: (view: MemberView) => MessageKind | null;
}

/** Design D7, the three groups: for one person, the first of the five steps that fits. */
function placeOf(p: NoticePerson, view: MemberView, o: SortRules): { group: NoticeGroup; why: NoticeReason } {
  if (NO_NEED.includes(p.state)) return { group: 'none', why: p.state };
  if (asksForMoney(o.kind) && o.held.has(p.id)) return { group: 'none', why: 'held' };
  if (p.state !== 'app') return { group: 'whatsapp', why: p.state };
  if (o.autoToday(view) === o.kind) return { group: 'none', why: 'auto' };
  return { group: 'app', why: 'app' };
}

/**
 * Everybody of the list, in the order of the list. A person the server did not answer about counts as "gone": the page never
 * sends to somebody it knows nothing about.
 */
export function sortPeople(look: Pick<NoticeLook, 'people'>, views: readonly MemberView[], o: SortRules): SortedPerson[] {
  const byId = new Map(look.people.map((p) => [p.id, p]));
  return views.map((view) => {
    const id = view.member.id;
    const person: NoticePerson = byId.get(id) ?? { id, state: 'gone' };
    return { id, view, person, ...placeOf(person, view, o) };
  });
}

/** From this many messages of one day on, the page warns before the send (the owner, 2 Jan 2027: a warning, no limit). */
export const WARN_FROM = 2;

/** How many of the people who get it in the app already got 2 or more messages of this gym today. */
export function warnCount(people: readonly SortedPerson[]): number {
  return people.filter((p) => p.group === 'app' && (p.person.got ?? 0) >= WARN_FROM).length;
}

/** The people of an open row who can still be written to on WhatsApp: nobody who paid, renewed, is gone or waits to be saved. */
export function canStillWhatsApp(p: Pick<SortedPerson, 'why'>): boolean {
  return !(['paid', 'renewed', 'not_now', 'gone', 'held'] as readonly NoticeReason[]).includes(p.why);
}

/** Why the app does not reach them, or why they need no message. Null for a person who gets it in the app. */
export function reasonOf(why: NoticeReason, payBy?: string | null): string | null {
  const date = payBy ? formatDayShort(payBy) : '';
  switch (why) {
    case 'auto':
      return t('Automatic reminder today, if it is on');
    case 'no_app':
      return t('No MettleUp app');
    case 'no_popup':
      return t('Notifications are off, or it is an iPhone');
    case 'not_seen':
      return t('App not opened for 7 days');
    case 'archived':
      return t('Archived member');
    case 'told':
      return t('Told in the app today');
    case 'paid':
      return t('No fee is due');
    case 'renewed':
      return t('Renewed already');
    case 'not_now':
      return t('This message does not fit today');
    case 'later':
      return t('Pays by {date}', { date });
    case 'snoozed':
      return t('You set a reminder for {date}', { date });
    case 'held':
      return t('Payment not saved yet');
    case 'gone':
      return t('Not on the list any more');
    case 'app':
      return null;
  }
}

/** The newest ready message that the desk sent to a member in the app (desk_notice_marks, 0242). */
export interface NoticeMark {
  memberId: string;
  kind: MessageKind;
  /** When it was sent (epoch ms). */
  at: number;
  /** Who sent it; null for a sign-in with no person. */
  byName: string | null;
}

/** desk_notice_marks' answer; a row that is not readable is left out. */
export function noticeMarksFromAnswer(raw: unknown): NoticeMark[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x: unknown): NoticeMark[] => {
    const r = (x ?? {}) as Record<string, unknown>;
    if (typeof r.memberId !== 'string' || r.memberId === '' || typeof r.at !== 'number' || !Number.isFinite(r.at) || !isReadyKind(r.kind)) return [];
    return [{ memberId: r.memberId, kind: r.kind, at: r.at, byName: typeof r.byName === 'string' && r.byName.trim() ? r.byName.trim() : null }];
  });
}

/** "Meena told them in the app: “Plan ending” (today, 10:40 am)", or null when there is none or it is 3 days old. */
export function noticeMarkLine(mark: NoticeMark | null | undefined, now: number): string | null {
  if (!mark || now - mark.at >= MARK_KEEP_MS) return null;
  const kind = t(kindLabel(mark.kind));
  const when = whenLine(mark.at, now);
  return mark.byName ? t('{name} told them in the app: “{kind}” ({when})', { name: mark.byName, kind, when }) : t('Told in the app: “{kind}” ({when})', { kind, when });
}

/** The line beside a member: the newer of "opened WhatsApp" and "told them in the app". Null when both are none or 3 days old. */
export function newerLine(opened: MessageMark | null, told: NoticeMark | null, now: number): string | null {
  return opened && (!told || opened.at > told.at) ? markLine(opened, now) : noticeMarkLine(told, now);
}
