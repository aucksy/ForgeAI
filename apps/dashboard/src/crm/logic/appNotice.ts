/**
 * F687 (openspec app-first-messages): a ready message goes to members in the MettleUp app first, and on WhatsApp to the
 * others. The server says who gets it and writes the words (0242); here are only the groups and the lines of the page. PURE.
 * PICTURES ONLY on a try/ branch: this file is not the build.
 */
import { t } from '../lang/lang';
import { formatDayShort } from './dates';
import type { MessageKind } from './whatsapp';

export type NoticeState =
  | 'app' | 'auto'
  | 'archived' | 'no_app' | 'no_popup' | 'not_seen'
  | 'gone' | 'paid' | 'later' | 'renewed' | 'told' | 'held';

export interface NoticePerson {
  id: string;
  state: NoticeState;
  /** The words this member reads; only for state 'app'. */
  body?: string;
  payBy?: string;
}

export interface NoticeLook {
  ok: boolean;
  /** How many of the 10 messages of this day are left. */
  left: number;
  /** For one person: a personal place is free. */
  place?: boolean;
  people: NoticePerson[];
}

export interface NoticeSent {
  ok: boolean;
  sent: number;
}

const OUTSIDE: readonly NoticeState[] = ['archived', 'no_app', 'no_popup', 'not_seen'];

export const groupOf = (s: NoticeState): 'app' | 'auto' | 'out' | 'none' => (s === 'app' || s === 'auto' ? s : OUTSIDE.includes(s) ? 'out' : 'none');

/** The line of one group, with its number in it. */
export function groupLine(group: 'app' | 'auto' | 'out' | 'none', n: number): string {
  const one = n === 1;
  if (group === 'app') return one ? t('1 gets it in the app') : t('{n} get it in the app', { n });
  if (group === 'auto') return one ? t('1 should get today’s automatic reminder') : t('{n} should get today’s automatic reminder', { n });
  if (group === 'out') return one ? t('1 does not get it in the app') : t('{n} do not get it in the app', { n });
  return one ? t('1 needs no message now') : t('{n} need no message now', { n });
}

/** Why the app does not reach them, or why they need no message. */
export function reasonOf(p: NoticePerson): string | null {
  switch (p.state) {
    case 'no_app':
      return t('No MettleUp app');
    case 'no_popup':
      return t('Pop-ups are off, or an iPhone');
    case 'not_seen':
      return t('App not opened for 7 days');
    case 'archived':
      return t('Archived member');
    case 'told':
      return t('Told in the app today');
    case 'paid':
      return t('Paid already');
    case 'renewed':
      return t('Renewed already');
    case 'later':
      return t('Pays by {date}', { date: p.payBy ? formatDayShort(p.payBy) : '' });
    case 'held':
      return t('Payment not saved yet');
    case 'gone':
      return t('Not on the list any more');
    default:
      return null;
  }
}

/** The title of the message, the same for everybody in the send. */
export function noticeTitle(kind: MessageKind, lang: string): string {
  const hi = lang === 'hi';
  switch (kind) {
    case 'fees':
      return hi ? 'आपकी जिम फ़ीस बाक़ी है' : 'Your gym fee is due';
    case 'ending':
      return hi ? 'जिम प्लान रिन्यू करने का समय' : 'Time to renew your gym plan';
    case 'ended':
      return hi ? 'आपका प्लान ख़त्म हो गया है' : 'Your plan has ended';
    case 'birthday':
      return hi ? 'जन्मदिन की शुभकामनाएँ!' : 'Happy birthday!';
    case 'welcome':
      return hi ? 'जिम में आपका स्वागत है!' : 'Welcome to the gym!';
    case 'away':
      return hi ? 'जिम में आपकी कमी महसूस हो रही है' : 'We miss you at the gym';
    default:
      return hi ? 'हमारे साथ ट्रेनिंग के लिए शुक्रिया' : 'Thank you for training with us';
  }
}
