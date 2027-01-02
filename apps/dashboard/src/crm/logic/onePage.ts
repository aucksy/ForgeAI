/**
 * F687 (openspec app-first-messages, D7 "One member", D8, D10): which way the page of one member shows, why, and what stands
 * above the message. ui/MessageSheet.tsx only draws it. PURE.
 */
import { t } from '../lang/lang';
import type { MemberView } from '../types';
import { reasonOf, sortPeople, warnCount, type NoticeLook, type NoticeReason, type NoticeSent } from './appNotice';
import type { PageFacts } from './noticePage';
import type { MessageKind } from './whatsapp';

export type OneWay = 'app' | 'whatsapp';

export interface OneFacts {
  kind: MessageKind;
  view: MemberView;
  /** How the question about THIS kind and language ended. Never the answer of another kind. */
  end: 'waiting' | 'ok' | 'old' | 'failed';
  /** The server's answer for this kind and language. After a failed question: what a refused send said about the member. */
  look: NoticeLook | null;
  auto: PageFacts['auto'];
  held: ReadonlySet<string>;
  /** The server refused the send because of the safety stop. */
  stopped: boolean;
  /** The 2 seconds are over (WAIT_MS): WhatsApp waits no longer, and the page stays there when the answer comes. */
  slow: boolean;
  /** The tab the desk tapped. */
  picked: OneWay | null;
  /** What the page showed before this question, so nothing jumps while it is grey. */
  before: { tabs: boolean; way: OneWay } | null;
}

export interface OnePage {
  /** Nobody knows yet who gets it where. */
  waits: boolean;
  /** The boxes are grey and the button is off. */
  grey: boolean;
  tabs: boolean;
  way: OneWay;
  /** A plain line: why it does not go in the app. */
  line: string | null;
  /** In the yellow card: why this member may not need it. */
  note: string | null;
  /** The quiet button "Try again". */
  again: boolean;
  /** In the yellow card: they already got 2 or more messages today. */
  warn: boolean;
}

/** WhatsApp never waits longer than this. */
export const WAIT_MS = 2_000;

const WHATSAPP: OnePage = { waits: false, grey: false, tabs: false, way: 'whatsapp', line: null, note: null, again: false, warn: false };

export function onePage(f: OneFacts): OnePage {
  if (f.end === 'old') return WHATSAPP;
  const { id, fullName: name } = f.view.member;
  const note = (why: NoticeReason, payBy?: string | null) => t('{name} may not need this message. Reason: {reason}.', { name, reason: reasonOf(why, payBy) ?? '' });
  const stop = { ...WHATSAPP, line: t('Your gym already sent 300 messages in the app today. That is the most for one day. Send this one on WhatsApp.') };

  const rule = typeof f.auto === 'function' ? f.auto : null;
  const sort = (look: Pick<NoticeLook, 'people'>, reachedOnly: boolean) => sortPeople(look, [f.view], { kind: f.kind, held: f.held, autoToday: (v) => rule?.(v, reachedOnly) ?? null })[0];
  const p = f.look && f.end !== 'waiting' ? sort(f.look, false) : null;

  if (!p || (p.group === 'app' && (f.end === 'failed' || rule === null))) {
    // Nobody knows whether the app may send it. This device still knows about a payment that waits, and today's reminder.
    const own = sort({ people: [{ id, state: 'app' }] }, true);
    const mine = own.group === 'none' ? note(own.why) : null;
    if (f.end === 'waiting' || (f.end === 'ok' && f.auto === 'waiting')) {
      if (f.slow) return { ...WHATSAPP, waits: true, line: mine ? null : t('Looking for {name} in the app…', { name }), note: mine };
      const tabs = f.before?.tabs ?? false;
      return { ...WHATSAPP, waits: true, grey: true, tabs, way: (tabs ? f.picked : null) ?? f.before?.way ?? 'app' };
    }
    if (f.stopped) return stop;
    return { ...WHATSAPP, line: t('We could not see who has the app.'), note: mine, again: true };
  }
  if (p.why === 'told') return { ...WHATSAPP, line: t('{name} already got this message in the app today.', { name }) };
  if (p.group === 'none') return { ...WHATSAPP, note: note(p.why, p.person.payBy) };
  if (p.group === 'whatsapp') return { ...WHATSAPP, line: t('{name} does not get messages in the app. Reason: {reason}.', { name, reason: reasonOf(p.why) ?? '' }) };
  if (f.stopped || f.look?.full) return stop;
  const way = f.picked ?? (f.slow ? 'whatsapp' : 'app');
  return { ...WHATSAPP, tabs: true, way, warn: way === 'app' && warnCount([p]) > 0 };
}

/** The desk's own words for the send, or null when they are the words of the server. */
export function ownWords(text: string, body: string): string | null {
  return text.trim() === body.trim() ? null : text.trim();
}

/** How many letters the desk must take out before it fits in the app; 0 = it fits. Counted as the server counts. */
export const lettersOver = (own: string | null, most: number): number => Math.max(0, [...(own ?? '')].length - most);

export const tooLongLine = (n: number): string =>
  n === 1 ? t('This is too long for the app. Take out 1 letter, or send it on WhatsApp.') : t('This is too long for the app. Take out {n} letters, or send it on WhatsApp.', { n: n.toLocaleString('en-IN') });

/**
 * Did the message on the page go to this member? `same` = it is the message that was tried first. After a lost answer the
 * server gives the answer of the first try again; when the desk changed the message meanwhile, that is not about this one.
 */
export const itWent = (sent: NoticeSent, same: boolean): boolean => sent.sent > 0 && (same || sent.again !== true);
