/**
 * F687 (openspec app-first-messages, D11): ready messages in the app, in the demo gym. The three calls answer as the gym
 * server does (supabase 0242): who gets it and why not (design D2), the words each member reads (D6), and who was told. All
 * of it is made-up and in this page's memory; nothing leaves the browser. The server is the source of the rules and words.
 */
import type { CrmSnapshot } from '../data/adapter';
import type { NoticeState } from '../logic/appNotice';
import { SETTLING_IN_DAYS } from '../logic/attendance';
import { addDays, diffDays, formatDay, partsOf, type DateISO } from '../logic/dates';
import { dueOnOf, snoozedOn, type DueFields } from '../logic/feeDue';
import { isBirthdayToday } from '../logic/homeTiles';
import { isBooked, unpaidForMembership } from '../logic/membership';
import { dayMonth, formatDayHi } from '../logic/messageWords';
import { formatINR, sumPaise } from '../logic/money';
import { gymTerms } from '../logic/pt';
import { validUpiId } from '../logic/upiPay';
import { gymName, greetingName, isReadyKind, yearsWithGym, type MessageKind } from '../logic/whatsapp';
import type { Member, Membership } from '../types';

type Row = Record<string, unknown>;
type Lang = 'en' | 'hi';

const TITLES: Record<MessageKind, Record<Lang, string>> = {
  fees: { en: 'Your gym fee is due', hi: 'आपकी जिम फ़ीस बाक़ी है' },
  ending: { en: 'Time to renew your gym plan', hi: 'जिम प्लान रिन्यू करने का समय' },
  ended: { en: 'Your plan has ended', hi: 'आपका प्लान ख़त्म हो गया है' },
  birthday: { en: 'Happy birthday!', hi: 'जन्मदिन की शुभकामनाएँ!' },
  welcome: { en: 'Welcome to the gym!', hi: 'जिम में आपका स्वागत है!' },
  away: { en: 'We miss you at the gym', hi: 'जिम में आपकी कमी महसूस हो रही है' },
  anniversary: { en: 'Thank you for training with us', hi: 'हमारे साथ ट्रेनिंग के लिए शुक्रिया' },
};
const NEW_TITLE: Record<Lang, string> = { en: 'How is your training going?', hi: 'आपकी ट्रेनिंग कैसी चल रही है?' };
/** The body of the message row: it names nobody. */
const FIXED: Record<Lang, string> = { en: 'Ask at the front desk for the details.', hi: 'ज़्यादा जानकारी के लिए फ्रंट डेस्क पर पूछें।' };

/** Each language alone, or the English and then the Hindi with an empty line between. */
const inLang = (lang: unknown, words: (l: Lang) => string): string => (lang === 'hi' ? words('hi') : lang === 'both' ? `${words('en')}\n\n${words('hi')}` : words('en'));

const isNew = (m: Member, today: DateISO): boolean => diffDays(m.joinedOn, today) <= SETTLING_IN_DAYS;

/** "5 Jan", with the year when it is not this year. */
function dayWords(day: DateISO, lang: Lang, today: DateISO): string {
  if (partsOf(day).year === partsOf(today).year) return dayMonth(day, lang) ?? '';
  return lang === 'hi' ? formatDayHi(day) : formatDay(day);
}

const earliest = (days: readonly DateISO[]): DateISO => days.reduce((a, b) => (b < a ? b : a));

/** What one member owes: the plans that are due now, and the ones with a pay-by day after today. */
function feesOf(gym: CrmSnapshot, memberId: string, today: DateISO) {
  const open = gym.memberships.filter((m) => m.memberId === memberId && !m.cancelled && unpaidForMembership(m, gym.payments) > 0);
  const rest = (ms: readonly Membership[]) => sumPaise(ms.map((m) => unpaidForMembership(m, gym.payments)));
  const isLater = (m: Membership) => (dueOnOf(m) ?? '') > today;
  const due = open.filter((m) => !isLater(m) && !isBooked(m, today));
  const later = open.filter(isLater);
  const laterDay = later.length > 0 ? earliest(later.map((m) => dueOnOf(m)!)) : null;
  return {
    dueP: rest(due),
    laterDay,
    laterP: rest(later.filter((m) => dueOnOf(m) === laterDay)),
    notedUntil: due.length > 0 && due.every((m) => snoozedOn(m, today)) ? earliest(due.map((m) => (m as Membership & DueFields).dueSnoozeUntil!)) : null,
  };
}

/** The last day of all gym plans that are not cancelled; with none, of the training packs. */
function lastDayOf(gym: CrmSnapshot, memberId: string): DateISO | null {
  const ends = gymTerms(gym.memberships.filter((m) => m.memberId === memberId)).flatMap((m) => (m.cancelled ? [] : [m.endsOn]));
  return ends.length > 0 ? ends.reduce((a, b) => (b > a ? b : a)) : null;
}

/** The words that this one member reads (design D6, `_notice_words` of 0242). */
function wordsFor(gym: CrmSnapshot, m: Member, kind: MessageKind, lang: Lang, today: DateISO): string {
  const hi = lang === 'hi';
  const n = greetingName(m.fullName);
  const hello = hi ? `नमस्ते ${n ? `${n} ` : ''}जी,` : `Hi${n ? ` ${n}` : ''},`;
  const name = gymName(gym.gym);
  const last = lastDayOf(gym, m.id) ?? today;
  switch (kind) {
    case 'fees': {
      const upi = validUpiId(gym.gym.upiId);
      const upiLine = upi ? `\nUPI ID: ${upi}` : '';
      const f = feesOf(gym, m.id, today);
      if (f.dueP > 0) {
        return hi
          ? `${hello} आपकी ${formatINR(f.dueP)} फ़ीस बाक़ी है। कृपया डेस्क पर ${upi ? 'या UPI से ' : ''}जमा करें। अगर जमा कर दी है, तो धन्यवाद।${upiLine}`
          : `${hello} ${formatINR(f.dueP)} of your fees is due. Please pay at the front desk${upi ? ' or on UPI' : ''}. If you have already paid, thank you.${upiLine}`;
      }
      const by = dayWords(f.laterDay ?? today, lang, today);
      return hi ? `${hello} कृपया अपनी ${formatINR(f.laterP)} फ़ीस ${by} तक जमा करें।${upiLine}` : `${hello} please pay ${formatINR(f.laterP)} of your fees by ${by}.${upiLine}`;
    }
    case 'ending':
      return hi
        ? `${hello} आपका प्लान ${last === today ? 'आज' : `${dayWords(last, lang, today)} को`} ख़त्म हो रहा है। बिना ब्रेक ट्रेनिंग जारी रखने के लिए डेस्क पर रिन्यू करें।`
        : `${hello} your plan ends ${last === today ? 'today' : `on ${dayWords(last, lang, today)}`}. Renew at the front desk to keep training without a break.`;
    case 'ended':
      return hi
        ? `${hello} आपका प्लान ${dayWords(last, lang, today)} को ख़त्म हो गया। जिम में आपकी कमी महसूस हो रही है। कभी भी रिन्यू करके वापस आइए।`
        : `${hello} your plan ended on ${dayWords(last, lang, today)}. We miss you at the gym. Renew and come back any day.`;
    case 'birthday':
      return hi
        ? `जन्मदिन की बहुत-बहुत शुभकामनाएँ${n ? `, ${n} जी` : ''}! आपका साल शानदार रहे।`
        : `Happy birthday${n ? `, ${n}` : ''}! Wishing you a great year and great workouts.`;
    case 'welcome':
      return hi ? `${hello} ${name ?? 'जिम'} में आपका स्वागत है! जिम में मिलते हैं।` : `${hello} welcome to ${name ?? 'the gym'}! See you at the gym.`;
    case 'away':
      if (isNew(m, today)) {
        return hi
          ? `${hello} आपकी ट्रेनिंग कैसी चल रही है? शुरू करने में मदद चाहिए तो जिम में हमसे पूछिए।`
          : `${hello} how is your training going? If you need help to start, ask us at the gym.`;
      }
      return hi ? `${hello} आप कुछ दिनों से जिम नहीं आए। सब ठीक है? जल्द मिलते हैं।` : `${hello} we haven’t seen you at the gym for some time. All well? See you soon.`;
    case 'anniversary': {
      const years = yearsWithGym(m.joinedOn, today) ?? 1;
      return hi
        ? `${hello} आज ${name ? `${name} के साथ` : 'जिम में'} ${years === 1 ? 'आपका 1 साल पूरा हुआ' : `आपके ${years} साल पूरे हुए`}। हमारे साथ ट्रेनिंग के लिए शुक्रिया!`
        : `${hello} today you complete ${years === 1 ? '1 year' : `${years} years`} ${name ? `with ${name}` : 'at the gym'}. Thank you for training with us!`;
    }
  }
}

/** One send of this visit. `row` = its line in "Sent in the app": taken back there, it does not count any more. */
interface DemoSend {
  kind: MessageKind;
  at: number;
  byName: string;
  people: string[];
  row: Row;
}

interface Person {
  id: string;
  state: NoticeState;
  body: string | null;
  payBy: DateISO | null;
  got: number | null;
}

export interface DemoNotices {
  look(args: Row): Promise<Row>;
  send(args: Row): Promise<Row>;
  marks(): Row[];
}

export function makeDemoNotices(o: {
  today: DateISO;
  now: () => number;
  /** The sample gym as it is now, with what the visitor saved. */
  gym: () => Promise<CrmSnapshot>;
  appMembers: readonly Member[];
  byName: () => string;
  refusal: (code: string) => Error;
  /** A send goes on top of "Sent in the app". */
  addSent: (row: Row) => Row;
}): DemoNotices {
  const { today } = o;
  const sends: DemoSend[] = [];
  const answers = new Map<string, Row>();
  const live = () => sends.filter((s) => s.row.withdrawn !== true);

  // Of the members with the app, 7 of 10 get it there. The others show the two reasons an owner will meet most.
  const reach = new Map<string, NoticeState>(o.appMembers.map((m, i) => [m.id, i % 10 === 3 || i % 10 === 6 ? 'no_popup' : i % 10 === 8 ? 'not_seen' : 'app']));

  /** The first state that fits, in the order of 0242. For one person alone "later" and "snoozed" are not used. */
  function stateOf(gym: CrmSnapshot, m: Member | undefined, kind: MessageKind, one: boolean): { state: NoticeState; payBy?: DateISO } {
    if (!m) return { state: 'gone' };
    if (kind === 'fees') {
      const f = feesOf(gym, m.id, today);
      if (f.dueP <= 0 && !f.laterDay) return { state: 'paid' };
      if (f.dueP <= 0 && f.laterDay && !one) return { state: 'later', payBy: f.laterDay };
      if (f.notedUntil && !one) return { state: 'snoozed', payBy: f.notedUntil };
    }
    if (kind === 'ending' || kind === 'ended') {
      const last = lastDayOf(gym, m.id);
      if (last && last > (kind === 'ending' ? addDays(today, 15) : today)) return { state: 'renewed' };
      if (!last || (kind === 'ending' ? last < today : last === today)) return { state: 'not_now' };
    }
    if (kind === 'birthday' && !isBirthdayToday(m.dateOfBirth, today)) return { state: 'not_now' };
    if (kind === 'anniversary' && yearsWithGym(m.joinedOn, today) === null) return { state: 'not_now' };
    if (live().some((s) => s.kind === kind && s.people.includes(m.id))) return { state: 'told' };
    if (m.archived) return { state: 'archived' };
    return { state: reach.get(m.id) ?? 'no_app' };
  }

  async function ask(args: Row): Promise<{ kind: MessageKind; single: Member | null; people: Person[] }> {
    const kind = args.p_kind;
    const ids = Array.isArray(args.p_people) ? [...new Set(args.p_people.map(String))] : [];
    if (!isReadyKind(kind) || !['en', 'hi', 'both'].includes(String(args.p_lang)) || ids.length === 0) throw o.refusal('INVALID');
    const gym = await o.gym();
    const byId = new Map(gym.members.map((m) => [m.id, m]));
    const people = ids.map((id): Person => {
      const m = byId.get(id);
      const { state, payBy } = stateOf(gym, m, kind, ids.length === 1);
      const gets = state === 'app' && m;
      return {
        id,
        state,
        body: gets ? inLang(args.p_lang, (l) => wordsFor(gym, m, kind, l, today)) : null,
        payBy: payBy ?? null,
        got: gets ? live().filter((s) => s.people.includes(id)).length : null,
      };
    });
    return { kind, single: ids.length === 1 ? (byId.get(ids[0]!) ?? null) : null, people };
  }

  const titleOf = (kind: MessageKind, single: Member | null, lang: unknown): string => {
    const l: Lang = lang === 'hi' ? 'hi' : 'en';
    return kind === 'away' && single && isNew(single, today) ? NEW_TITLE[l] : TITLES[kind][l];
  };

  return {
    async look(args) {
      const { kind, single, people } = await ask(args);
      return { ok: true, title: titleOf(kind, single, args.p_lang), full: false, people };
    },

    async send(args) {
      const once = String(args.p_once ?? '');
      const before = answers.get(once);
      if (before) return { ...before, again: true };
      const { kind, single, people } = await ask(args);
      const own = typeof args.p_text === 'string' ? args.p_text.trim() : null;
      if (own !== null && (people.length !== 1 || own.length === 0 || own.length > 400)) throw o.refusal('INVALID');
      const told = people.filter((p) => p.state === 'app').map((p) => p.id);
      let messageId: unknown = null;
      if (told.length > 0) {
        const byName = o.byName();
        const row = o.addSent({
          kind: ['fees', 'ending', 'ended'].includes(kind) ? 'reminder' : 'announcement',
          title: titleOf(kind, single, args.p_lang),
          body: inLang(args.p_lang, (l) => FIXED[l]),
          recipients: told.length,
          apart: 'notice',
          notice: kind,
          byName,
        });
        messageId = row.id;
        sends.push({ kind, at: o.now(), byName, people: told, row });
      }
      const answer: Row = { ok: true, messageId, sent: told.length, again: false, notSent: people.filter((p) => p.state !== 'app').map(({ id, state, payBy }) => ({ id, state, payBy })) };
      answers.set(once, answer);
      return answer;
    },

    /** The newest one for each member, newest first. */
    marks() {
      const newest = new Map<string, Row>();
      for (const s of live()) for (const id of s.people) newest.set(id, { memberId: id, kind: s.kind, at: s.at, byName: s.byName });
      return [...newest.values()].sort((a, b) => Number(b.at) - Number(a.at));
    },
  };
}
