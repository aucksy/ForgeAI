/**
 * F687 (openspec app-first-messages, D5, D7, D8): which page a list with a ready message shows, who stands in which row, who
 * gets it in the app with the tap, who goes to WhatsApp, and the words with a number in them. ui/AppNoticeSheet.tsx only draws
 * it. PURE.
 */
import { t } from '../lang/lang';
import type { MemberView } from '../types';
import { NO_NEED, reasonOf, sortPeople, warnCount, type NoticeLook, type NoticePerson, type NoticeReason, type SortedPerson } from './appNotice';
import { asksForMoney, type MessageKind } from './whatsapp';

/** One send of this opening that the server confirmed, with 1 person or more. */
export interface SentNow {
  /** Who the panel asked for. */
  ids: readonly string[];
  /** The server's own number. */
  count: number;
  notSent: readonly NoticePerson[];
}

export interface PageFacts {
  kind: MessageKind;
  /** The list of this opening. It does not change while the page is open. */
  views: readonly MemberView[];
  /** How the newest question to the server ended. */
  end: 'waiting' | 'ok' | 'old' | 'failed';
  /** The newest answer there is, also when a later question failed. */
  look: NoticeLook | null;
  auto: 'waiting' | 'failed' | ((view: MemberView, reachedOnly?: boolean) => MessageKind | null);
  /** Members with a payment or a plan that is not saved yet. */
  held: ReadonlySet<string>;
  sent: SentNow | null;
  /** The server refused the send because of the safety stop. */
  stopped: boolean;
  /** The most people of one send. */
  most: number;
}

/**
 * waiting: grey. old: this server has only WhatsApp. failed: nobody knows who has the app. ready: the app button. sent: done.
 * stop: the safety stop of the day. whatsapp: nobody is left for the app. nobody: no message is needed at all.
 */
export type PageName = 'waiting' | 'old' | 'failed' | 'ready' | 'sent' | 'stop' | 'whatsapp' | 'nobody';
/** The word in the name of the WhatsApp button (D7). */
export type WhatsAppWord = 'all' | 'other' | 'these';

export interface NoticePage {
  page: PageName;
  /** Who gets it with the next tap, and whether more people are left after it. */
  part: { ids: string[]; more: boolean };
  /** How many people of `part` already got 2 or more messages today. */
  warn: number;
  app: { people: SortedPerson[]; line: 'before' | 'now' | 'today' };
  whatsapp: { people: SortedPerson[]; word: WhatsAppWord };
  none: SortedPerson[];
  /** Told in the app today, before this send. */
  told: number;
  /** The app reaches nobody of this list. */
  noApp: boolean;
  /** After a look with no answer: who is left out of WhatsApp, for each reason. */
  leftOut: { why: NoticeReason; n: number }[];
}

const plain = (view: MemberView): SortedPerson => ({ id: view.member.id, view, group: 'whatsapp', why: 'app', person: { id: view.member.id, state: 'app' } });

const EMPTY: NoticePage = {
  page: 'waiting',
  part: { ids: [], more: false },
  warn: 0,
  app: { people: [], line: 'before' },
  whatsapp: { people: [], word: 'all' },
  none: [],
  told: 0,
  noApp: false,
  leftOut: [],
};

/** Who got it with the send of this opening. */
export function gotIt(sent: SentNow | null): string[] {
  const not = new Set(sent?.notSent.map((p) => p.id));
  return (sent?.ids ?? []).filter((id) => !not.has(id));
}

/**
 * D8: nobody knows who has the app. WhatsApp for the list, without the people this device knows about. When the server did
 * answer (only the reminder settings were not read, or a later look failed), nobody who needs no message gets one: not a member
 * who paid, renewed or pays later.
 */
function failedPage(f: PageFacts): NoticePage {
  const told = new Set(gotIt(f.sent));
  const answered = new Map(f.look?.people.map((p) => [p.id, p.state] as const));
  const whyNot = (view: MemberView): NoticeReason | null => {
    if (told.has(view.member.id)) return 'told';
    const state = answered.get(view.member.id);
    if (state && NO_NEED.includes(state)) return state === 'snoozed' ? 'later' : state;
    if (asksForMoney(f.kind) && f.held.has(view.member.id)) return 'held';
    return typeof f.auto === 'function' && f.auto(view, true) === f.kind ? 'auto' : null;
  };
  const out = f.views.map(whyNot);
  const people = f.views.filter((_, i) => out[i] === null).map(plain);
  const leftOut = (['told', 'paid', 'later', 'renewed', 'not_now', 'gone', 'auto', 'held'] as const).map((why) => ({ why, n: out.filter((w) => w === why).length })).filter((x) => x.n > 0);
  return { ...EMPTY, page: 'failed', whatsapp: { people, word: people.length === f.views.length ? 'all' : 'these' }, leftOut };
}

export function noticePage(f: PageFacts): NoticePage {
  if (f.end === 'old') return { ...EMPTY, page: 'old', whatsapp: { people: f.views.map(plain), word: 'all' } };
  if (f.end === 'waiting' || f.auto === 'waiting') return EMPTY;
  if (f.end === 'failed' || f.auto === 'failed' || !f.look) return failedPage(f);

  const changed = new Map(f.sent?.notSent.map((p) => [p.id, p] as const));
  const people = f.look.people.map((p) => changed.get(p.id) ?? p);
  const got = new Set(gotIt(f.sent));
  const sorted = sortPeople({ people }, f.views, { kind: f.kind, held: f.held, autoToday: f.auto }).map((p): SortedPerson => (got.has(p.id) ? { ...p, group: 'none', why: 'told' } : p));
  const app = sorted.filter((p) => p.group === 'app');
  const whatsapp = sorted.filter((p) => p.group === 'whatsapp');
  const none = sorted.filter((p) => p.group === 'none');
  const toldBefore = none.filter((p) => p.why === 'told' && !got.has(p.id));
  const base = { ...EMPTY, told: toldBefore.length, noApp: !sorted.some((p) => p.person.state === 'app' || p.why === 'told') };

  const stop = app.length > 0 && (f.stopped || f.look.full);
  if (app.length > 0 && !stop) {
    const part = app.slice(0, f.most);
    return { ...base, page: 'ready', part: { ids: part.map((p) => p.id), more: app.length > part.length }, warn: warnCount(part), app: { people: app, line: 'before' }, whatsapp: { people: whatsapp, word: 'other' }, none };
  }
  if (f.sent && !stop) {
    return { ...base, page: 'sent', app: { people: none.filter((p) => got.has(p.id)), line: 'now' }, whatsapp: { people: whatsapp, word: 'other' }, none: none.filter((p) => !got.has(p.id)) };
  }
  // Nobody is left for the app: row 1 shows who has it already.
  const told = none.filter((p) => p.why === 'told');
  const toWhatsApp = stop ? [...whatsapp, ...app] : whatsapp;
  const word: WhatsAppWord = toWhatsApp.length === f.views.length ? 'all' : told.length > 0 ? 'other' : 'these';
  return {
    ...base,
    page: stop ? 'stop' : toWhatsApp.length > 0 ? 'whatsapp' : 'nobody',
    app: { people: told, line: 'today' },
    whatsapp: { people: toWhatsApp, word },
    none: none.filter((p) => p.why !== 'told'),
  };
}

const num = (n: number): string => n.toLocaleString('en-IN');

export function sendName(part: NoticePage['part']): string {
  const n = part.ids.length;
  if (part.more) return t('Send to the first {n} in the app', { n: num(n) });
  return n === 1 ? t('Send to 1 member in the app') : t('Send to {n} in the app', { n: num(n) });
}

export function whatsAppName(word: WhatsAppWord, n: number): string {
  if (n === 1) return word === 'other' ? t('WhatsApp the other member') : t('Send to this member on WhatsApp');
  if (word === 'all') return t('WhatsApp all {n}, one by one', { n: num(n) });
  return word === 'other' ? t('WhatsApp the other {n}, one by one', { n: num(n) }) : t('WhatsApp these {n}, one by one', { n: num(n) });
}

/** The button at the end of an open row. `instead`: the same people stand on the app button of this page. */
export function rowWhatsAppName(n: number, instead = false): string {
  if (instead) return n === 1 ? t('WhatsApp this member instead') : t('WhatsApp these {n} instead', { n: num(n) });
  return n === 1 ? t('Send to this member on WhatsApp') : t('Send to these {n} on WhatsApp', { n: num(n) });
}

export const sentLine = (n: number): string => (n === 1 ? t('Sent to 1 member in the app.') : t('Sent to {n} members in the app.', { n: num(n) }));
export const toldLine = (n: number): string => (n === 1 ? t('1 member already got it in the app today.') : t('{n} members already got it in the app today.', { n: num(n) }));
/** `name`: the one person who did not get it. */
export const notSentLine = (n: number, name: string): string => (n === 1 ? t('{name} did not get it. See the reason below.', { name }) : t('{n} members did not get it. See the reasons below.', { n: num(n) }));
export const tomorrowLine = (n: number): string => (n === 1 ? t('Send it on WhatsApp now. 1 of these members can get it in the app tomorrow.') : t('Send it on WhatsApp now. {n} of these members can get it in the app tomorrow.', { n: num(n) }));

export function leftOutLine(x: { why: NoticeReason; n: number }): string {
  const reason = x.why === 'later' ? t('Pays on a later day') : reasonOf(x.why) ?? '';
  return x.n === 1 ? t('1 member is left out. Reason: {reason}.', { reason }) : t('{n} members are left out. Reason: {reason}.', { n: num(x.n), reason });
}

/** The warning before a send. `name`: the page is about one person. */
export function warnLine(n: number, name: string | null): string {
  if (name !== null) return t('{name} already got 2 or more messages from your gym today.', { name });
  return n === 1 ? t('1 of these members already got 2 or more messages from your gym today.') : t('{n} of these members already got 2 or more messages from your gym today.', { n: num(n) });
}
