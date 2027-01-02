/**
 * Ready-typed WhatsApp messages the owner sends from their OWN WhatsApp (Gym Panel step 4,
 * 15 Oct 2026). Rival apps sell SMS credits for this; a wa.me link with the words typed in costs
 * nothing and arrives from the gym's own number, which members already know.
 *
 * Plain, short English. The owner can edit them before sending. PURE (no screen code).
 *
 * Review fixes (15 Oct 2026): the greeting and the first sentence share one line ("Hi Rahul, your
 * plan…"), as the enquiry follow-up does, so no line starts with a small letter; "Gold Plan" is
 * "your Gold plan", not "your Gold Plan plan"; "Mr. Rahul Sharma" is greeted as Rahul; and a gym
 * still called "My Gym" (never named) is left out of the words instead of being quoted.
 *
 * Messages & offers step 1 (22 Oct 2026, R-offers-notices.md §7 items 18-24): every message also in
 * Hindi (Devanagari, natural spoken Hindi: "नमस्ते Rahul जी, ..."), or both with the Hindi under the
 * English, and two new ones: "Haven't seen you" (the Away list; never an offer in it, the research
 * found an unasked offer made members leave more) and "Years with us" (the joining anniversary).
 * The receipt message stays English: the printed receipt is the record.
 */

import { SETTLING_IN_DAYS } from './attendance';
import { diffDays, formatDay, partsOf, type DateISO } from './dates';
import { isBirthdayToday } from './homeTiles';
import { formatDayHi, type MessageLang } from './messageWords';
import { IMPORTED_PLAN_NAME } from './importTerms';
import { endsInDays, lastPlanDay, unpaidForMembership } from './membership';
import { formatINR } from './money';
import { methodLabel } from './payments';
import { isPtMembership } from './pt';
import { ASK_THE_DESK, discountWords, extensionWords, overpaidWords, payByLineOf, termAsSold } from './receiptDoc';
import { longerPlanOffer, renewAmountP, type LongerPlanOffer } from './renewOffer';
import { payLines, validUpiId } from './upiPay';
import type { Membership, MemberView, Payment, Plan } from '../types';

export type MessageKind = 'fees' | 'ending' | 'ended' | 'birthday' | 'welcome' | 'away' | 'anniversary';
const KINDS: readonly unknown[] = ['fees', 'ending', 'ended', 'birthday', 'welcome', 'away', 'anniversary'] satisfies MessageKind[];
/** F687: is this a ready message the panel knows (from a server's answer)? */
export const isReadyKind = (x: unknown): x is MessageKind => KINDS.includes(x);

export interface GymWords {
  name: string;
  /**
   * Launch audit 3 Nov 2026: the gym's UPI ID (Settings -> Gym details). With it, the fees, renewal
   * and receipt messages carry the ID and a upi://pay link with the exact amount (logic/upiPay.ts).
   */
  upiId?: string | null;
  /** The gym's plans: the renewal price and the longer-plan line come from them (logic/renewOffer.ts). */
  plans?: readonly Plan[];
}

/** The payee name a UPI app shows: the gym's name, or "Gym" while it has none. */
function payee(gym: GymWords): string {
  return gymName(gym) ?? 'Gym';
}

/** The UPI lines for this amount, or nothing (no UPI ID, nothing to pay). */
function upiFor(gym: GymWords, amountP: number | null, note: string, lang: 'en' | 'hi'): string[] {
  if (amountP === null) return [];
  return payLines({ upiId: gym.upiId, payee: payee(gym), amountP, note }, lang) ?? [];
}

/** The longer plan in words. R-1201 (D6): the saving names the plan it compares with, or is left out when it cannot. */
function longerPlanLine(offer: LongerPlanOffer, lang: 'en' | 'hi'): string {
  const { months, fromMonths, savingP } = offer;
  const price = formatINR(offer.priceP);
  if (lang === 'hi') {
    const take = `या ${months} महीने का प्लान ${price} में लें।`;
    if (savingP === null) return take;
    const than = fromMonths === 1 ? 'हर महीने फ़ीस देने' : `हर बार ${fromMonths} महीने का प्लान लेने`;
    return `${take} ${than} के मुक़ाबले ${formatINR(savingP)} की बचत।`;
  }
  const take = `Or take the ${months}-month plan for ${price}`;
  if (savingP === null) return `${take}.`;
  const than = fromMonths === 1 ? 'over paying month by month.' : `over renewing your ${fromMonths}-month plan each time.`;
  return `${take} and save ${formatINR(savingP)} ${than}`;
}

/** The renewal lines: the gym's longer plan when it saves money, then how to pay for a renewal. */
function renewLines(v: MemberView, gym: GymWords, lang: 'en' | 'hi'): string[] {
  const out: string[] = [];
  const offer = longerPlanOffer(v, gym.plans);
  if (offer) out.push(longerPlanLine(offer, lang));
  const amount = renewAmountP(v, gym.plans);
  out.push(...upiFor(gym, amount, `${greetingName(v.member.fullName)} renewal`.trim(), lang));
  return out;
}

const HONORIFIC = /^(mr|mrs|ms|dr|shri|smt|sri)\.?$/i;

/** The name a member is greeted by: the first word that is not a title (Mr, Smt, Dr…). PURE. */
export function greetingName(fullName: string | null | undefined): string {
  const words = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  return words.find((w) => !HONORIFIC.test(w)) ?? '';
}

/** "Gold Plan" -> "Gold", so the words read "your Gold plan". A name that is only "Plan" stays. */
export function planWord(planName: string): string {
  const name = planName.trim();
  const short = name.replace(/\s+plan$/i, '').trim();
  return short || name;
}

/** The gym's name, or null while it is still the placeholder the panel starts with. */
export function gymName(gym: GymWords): string | null {
  const name = gym.name.trim();
  return name && name.toLowerCase() !== 'my gym' ? name : null;
}

function hello(fullName: string): string {
  const n = greetingName(fullName);
  return n ? `Hi ${n},` : 'Hi,';
}

function helloHi(fullName: string): string {
  const n = greetingName(fullName);
  return n ? `नमस्ते ${n} जी,` : 'नमस्ते जी,';
}

/** The last line of every message: "– Iron Temple" (or "– Your gym" while it has no name). */
export function signLine(gym: GymWords, lang: 'en' | 'hi' = 'en'): string {
  return `– ${gymName(gym) ?? (lang === 'hi' ? 'आपका जिम' : 'Your gym')}`;
}

/**
 * Whole years since joining when today is the joining day's anniversary (a 29 Feb joiner is
 * remembered on 28 Feb in other years, as birthdays are), else null. Never 0: the day they joined
 * is not an anniversary. PURE.
 */
export function yearsWithGym(joinedOn: string | null | undefined, today: DateISO): number | null {
  if (!joinedOn || !isBirthdayToday(joinedOn, today)) return null;
  const years = partsOf(today).year - partsOf(joinedOn).year;
  return years >= 1 ? years : null;
}

/** R-1183: the message asks for money or for a new plan, so what is not saved on this device matters to it. PURE. */
export function asksForMoney(kind: MessageKind): boolean {
  return kind === 'fees' || kind === 'ending' || kind === 'ended';
}

/** In their first month (attendance.ts SETTLING_IN_DAYS, the same line as "New" in "Stopped coming"). */
function isNewMember(v: MemberView, today: DateISO): boolean {
  return diffDays(v.member.joinedOn, today) <= SETTLING_IN_DAYS;
}

/** The messages that fit this member today, most useful first. */
export function messageKindsFor(
  v: MemberView,
  birthday: boolean,
  /** `today` finds a booked plan that ends soon (R-1390); without it only a running plan is looked at. */
  more: { away?: boolean; yearsWithGym?: number | null; today?: DateISO } = {},
): MessageKind[] {
  const kinds: MessageKind[] = [];
  if (v.dueNowP > 0) kinds.push('fees');
  // R-1186: a member whose next plan is booked is renewed, so nobody asks them to renew.
  const left = endsInDays(more.today ? v : { ...v, bookedUntil: null }, more.today ?? '');
  if (left !== null && left <= 15) kinds.push('ending');
  if (v.state === 'expired') kinds.push('ended');
  if (more.away) kinds.push('away');
  if (birthday) kinds.push('birthday');
  if (more.yearsWithGym) kinds.push('anniversary');
  kinds.push('welcome');
  return kinds;
}

export function kindLabel(kind: MessageKind): string {
  switch (kind) {
    case 'fees':
      return 'Fees reminder';
    case 'ending':
      return 'Plan ending';
    case 'ended':
      return 'Plan ended';
    case 'birthday':
      return 'Birthday wish';
    case 'welcome':
      return 'Welcome';
    case 'away':
      return 'Haven’t seen you';
    case 'anniversary':
      return 'Years with us';
  }
}

function englishLines(kind: MessageKind, v: MemberView, gym: GymWords, today: DateISO): string[] {
  const hi = hello(v.member.fullName);
  const plan = v.current?.planName ? planWord(v.current.planName) : 'membership';
  // R-1207: a sentence that names the plan says the last day of THAT plan, not of the plans booked after it.
  const until = v.coversUntil && v.current ? v.current.endsOn : null;
  const sign = signLine(gym, 'en');
  switch (kind) {
    case 'fees': {
      // desk-day-fixes: "or on UPI" only when the message can carry the UPI lines (a gym with no UPI ID cannot take it).
      const upi = upiFor(gym, v.dueNowP, `${greetingName(v.member.fullName)} fees`.trim(), 'en');
      return [
        upi.length > 0
          ? `${hi} ${formatINR(v.dueNowP)} of your fees is due. Please pay at the front desk or on UPI.`
          : `${hi} ${formatINR(v.dueNowP)} of your fees is due. Please pay at the front desk.`,
        ...upi,
        sign,
      ];
    }
    case 'ending': {
      const end = lastPlanDay(v) ?? today; // R-1390: a booked plan's own last day, never "today"
      const when = end === today ? 'today' : `on ${formatDay(end)}`;
      // R-1207: the day is the end of all their plans; when that is another plan's day, no plan is named.
      const ending = v.current?.endsOn === end ? plan : 'membership';
      return [`${hi} your ${ending} plan ends ${when}. Renew at the desk to keep training without a break.`, ...renewLines(v, gym, 'en'), sign];
    }
    case 'ended': {
      const ended = v.current?.endsOn ? formatDay(v.current.endsOn) : '';
      const words = ended
        ? `your ${plan} plan ended on ${ended}. We miss you at the gym. Renew and come back any day.`
        : 'we miss you at the gym. Renew and come back any day.';
      return [`${hi} ${words}`, ...renewLines(v, gym, 'en'), sign];
    }
    case 'birthday': {
      const n = greetingName(v.member.fullName);
      const wish = n
        ? `Happy birthday, ${n}! Wishing you a great year and great workouts.`
        : 'Happy birthday! Wishing you a great year and great workouts.';
      return [wish, sign];
    }
    case 'welcome': {
      const name = gymName(gym);
      const welcome = name ? `welcome to ${name}!` : 'welcome to the gym!';
      const runs = until ? ` Your ${plan} plan runs till ${formatDay(until)}.` : '';
      return [`${hi} ${welcome}${runs}`, 'See you at the gym.', sign];
    }
    case 'away': {
      // About training only, never money or an offer (R-offers-notices §2, frequency rules).
      const n = v.daysSinceVisit;
      const since = n === null ? 'we haven’t seen you at the gym yet.' : `we haven’t seen you in ${n === 1 ? '1 day' : `${n} days`}.`;
      // F658: no plan date and no fee here. A new member did not stop: they are asked if they need help to start.
      if (isNewMember(v, today)) return [`${hi} how is your training going? If you need help to start, ask us at the gym.`, sign];
      return [`${hi} ${since} All well? See you soon.`, sign];
    }
    case 'anniversary': {
      const years = yearsWithGym(v.member.joinedOn, today) ?? 1;
      const span = years === 1 ? '1 year' : `${years} years`;
      const name = gymName(gym);
      const where = name ? `with ${name}` : 'at the gym';
      return [`${hi} today you complete ${span} ${where}. Thank you for training with us!`, sign];
    }
  }
}

function hindiLines(kind: MessageKind, v: MemberView, gym: GymWords, today: DateISO): string[] {
  const hi = helloHi(v.member.fullName);
  const plan = v.current?.planName ? `आपका ${planWord(v.current.planName)} प्लान` : 'आपका प्लान';
  const until = v.coversUntil && v.current ? v.current.endsOn : null; // R-1207: as in English
  const sign = signLine(gym, 'hi');
  switch (kind) {
    case 'fees': {
      const upi = upiFor(gym, v.dueNowP, `${greetingName(v.member.fullName)} fees`.trim(), 'hi');
      return [
        upi.length > 0
          ? `${hi} आपकी ${formatINR(v.dueNowP)} फ़ीस बाक़ी है। कृपया डेस्क पर या UPI से जमा करें।`
          : `${hi} आपकी ${formatINR(v.dueNowP)} फ़ीस बाक़ी है। कृपया डेस्क पर जमा करें।`,
        ...upi,
        sign,
      ];
    }
    case 'ending': {
      const end = lastPlanDay(v) ?? today;
      const when = end === today ? 'आज' : `${formatDayHi(end)} को`;
      const ending = v.current?.endsOn === end ? plan : 'आपका प्लान';
      return [`${hi} ${ending} ${when} ख़त्म हो रहा है। बिना ब्रेक ट्रेनिंग जारी रखने के लिए डेस्क पर रिन्यू करें।`, ...renewLines(v, gym, 'hi'), sign];
    }
    case 'ended': {
      const words = v.current?.endsOn
        ? `${plan} ${formatDayHi(v.current.endsOn)} को ख़त्म हो गया। जिम में आपकी कमी महसूस हो रही है। कभी भी रिन्यू करके वापस आइए।`
        : 'जिम में आपकी कमी महसूस हो रही है। कभी भी रिन्यू करके वापस आइए।';
      return [`${hi} ${words}`, ...renewLines(v, gym, 'hi'), sign];
    }
    case 'birthday': {
      const n = greetingName(v.member.fullName);
      const wish = n
        ? `जन्मदिन की बहुत-बहुत शुभकामनाएँ, ${n} जी! आपका साल शानदार रहे।`
        : 'जन्मदिन की बहुत-बहुत शुभकामनाएँ! आपका साल शानदार रहे।';
      return [wish, sign];
    }
    case 'welcome': {
      const name = gymName(gym);
      const runs = until ? ` ${plan} ${formatDayHi(until)} तक है।` : '';
      return [`${hi} ${name ?? 'जिम'} में आपका स्वागत है!${runs}`, 'जिम में मिलते हैं।', sign];
    }
    case 'away': {
      const n = v.daysSinceVisit;
      const since = n === null ? 'आप अभी तक जिम नहीं आए।' : `${n} दिन से आप जिम नहीं आए।`;
      if (isNewMember(v, today)) return [`${hi} आपकी ट्रेनिंग कैसी चल रही है? शुरू करने में मदद चाहिए तो जिम में हमसे पूछिए।`, sign];
      return [`${hi} ${since} सब ठीक है? जल्द मिलते हैं।`, sign];
    }
    case 'anniversary': {
      const years = yearsWithGym(v.member.joinedOn, today) ?? 1;
      const span = years === 1 ? 'आपका 1 साल पूरा हुआ' : `आपके ${years} साल पूरे हुए`;
      const name = gymName(gym);
      const where = name ? `${name} के साथ` : 'जिम में';
      return [`${hi} आज ${where} ${span}। हमारे साथ ट्रेनिंग के लिए शुक्रिया!`, sign];
    }
  }
}

/**
 * One member's message. `lang` "both" is the English, a blank line, then the Hindi, signed once at
 * the end.
 */
export function buildMessage(kind: MessageKind, v: MemberView, gym: GymWords, today: DateISO, lang: MessageLang = 'en'): string {
  if (lang === 'hi') return hindiLines(kind, v, gym, today).join('\n');
  const en = englishLines(kind, v, gym, today);
  if (lang === 'en') return en.join('\n');
  // "Both": the UPI ID and pay link once, under the Hindi, not twice.
  const enText = en.slice(0, -1).filter((l) => !l.startsWith('upi://') && !/^Pay ₹[\d,.]+ on UPI to /.test(l));
  return `${enText.join('\n')}\n\n${hindiLines(kind, v, gym, today).join('\n')}`;
}

/**
 * A receipt as a WhatsApp message (the printed receipt stays the record). `stillDueP`: what the
 * member still owes after this payment (every plan); with a UPI ID the message carries the UPI ID and a pay link.
 * F455: with `extra`, the payment's plan in the printed receipt's own terms (dates as sold, extensions, discount,
 * total), and what is still due on THIS plan apart from any other dues, so the two copies never disagree.
 */
export function receiptMessage(
  p: Pick<Payment, 'amountP' | 'paidOn' | 'method' | 'receiptNo'> & Partial<Pick<Payment, 'collectedByName'>>,
  memberName: string,
  gym: GymWords,
  stillDueP = 0,
  extra?: { membership: Membership | null; memberPayments: readonly Payment[] },
): string {
  // UAT U-A1: who took the money, when the receipt has a name (an old one may not).
  const taker = p.collectedByName?.trim();
  const pay = stillDueP > 0 ? upiFor(gym, stillDueP, `${greetingName(memberName)} fees`.trim(), 'en') : [];
  return [
    `${hello(memberName)} we received your ${formatINR(p.amountP)} on ${formatDay(p.paidOn)} (${methodLabel(p.method)}). Receipt no. ${p.receiptNo}.${taker ? ` Received by ${taker}.` : ''}`,
    ...(extra?.membership
      ? receiptPlanLines(extra.membership, extra.memberPayments, stillDueP)
      : stillDueP > 0
        ? [`${formatINR(stillDueP)} is still due.`]
        : []),
    ...pay,
    'Thank you!',
    signLine(gym),
  ].join('\n');
}

/** The private link to a receipt, as the gym server gave it, and the last day it opens (F484). */
export interface ReceiptLink {
  url: string;
  endsOn: DateISO;
}

/**
 * F484 (design D10): the short WhatsApp receipt with one private link. The whole receipt and the UPI payment for this plan
 * are on the page behind the link; dues of other plans are only said here. With no link, `receiptMessage` above is sent as
 * before. `stillDueP`: what the member owes on every plan. member-words. PURE.
 */
export function receiptLinkMessage(
  p: Pick<Payment, 'amountP' | 'paidOn' | 'method' | 'receiptNo'>,
  memberName: string,
  gym: GymWords,
  stillDueP: number,
  extra: { membership: Membership | null; memberPayments: readonly Payment[] },
  link: ReceiptLink,
): string {
  const m = extra.membership;
  const upiId = validUpiId(gym.upiId);
  const planDueP = m && !m.cancelled ? unpaidForMembership(m, extra.memberPayments) : 0;
  const otherP = stillDueP - planDueP;
  return [
    `${hello(memberName)} we received your ${formatINR(p.amountP)} on ${formatDay(p.paidOn)} (${methodLabel(p.method)}). Receipt no. ${p.receiptNo}.`,
    ...(m ? [linkPlanLine(m)] : []),
    ...(planDueP > 0 ? [`${formatINR(planDueP)} is still due on this plan.${upiId ? ' You can pay it by UPI when you open the receipt.' : ''}`] : []),
    ...(otherP > 0
      ? [`${m ? `Other dues: ${formatINR(otherP)}.` : `${formatINR(otherP)} is still due.`} You can pay this at the front desk${upiId ? `, or by UPI to ${upiId}` : ''}.`]
      : []),
    `Open your full receipt here: ${link.url}`,
    `Anyone with this link can see your receipt, so keep it private. It works until ${formatDay(link.endsOn)}.`,
    'Thank you!',
    signLine(gym),
  ].join('\n');
}

/** F484: the plan in one line: its dates as sold, and the day it ends now when free days were added. PURE. */
function linkPlanLine(m: Membership): string {
  if (m.cancelled) return 'This plan was cancelled.';
  const sold = termAsSold(m);
  const now = sold.extensions.length > 0 ? ` It now ends on ${formatDay(m.endsOn)}.` : '';
  return `${isPtMembership(m) ? 'Your PT pack' : 'Your plan'}: ${namedPlan(m)}${formatDay(sold.startsOn)} to ${formatDay(sold.endsOn)}.${now}`;
}

/** "Monthly, ", or nothing for an imported plan with no name of its own. PURE. */
function namedPlan(m: Membership): string {
  const name = m.planName.trim();
  return name && name !== IMPORTED_PLAN_NAME ? `${name}, ` : '';
}

/** F455 (design D2-D7): the plan's lines of the WhatsApp receipt, in the printed receipt's terms. member-words. PURE. */
function receiptPlanLines(m: Membership, memberPayments: readonly Payment[], stillDueP: number): string[] {
  // A cancelled plan has no total and nothing due on it; what is owed on other plans is still said.
  const planDueP = m.cancelled ? 0 : unpaidForMembership(m, memberPayments);
  const otherP = stillDueP - planDueP;
  const other = otherP > 0 ? [`Other dues: ${formatINR(otherP)}.`] : [];
  if (m.cancelled) return ['This plan was cancelled.', ...other];

  const stop = (line: string) => (line.endsWith('.') ? line : `${line}.`);
  const sold = termAsSold(m);
  const dates = `${formatDay(sold.startsOn)} to ${formatDay(sold.endsOn)}`;
  const named = namedPlan(m);
  const discount = discountWords(m);
  const payBy = payByLineOf(m, planDueP);
  const pt = isPtMembership(m);
  const overP = memberPayments.reduce((sum, p) => (!p.voided && p.membershipId === m.id ? sum + p.amountP : sum), 0) - (m.priceP + m.joiningFeeP);
  return [
    `${pt ? 'Your PT pack' : 'Your plan'}: ${named}${dates}.`,
    ...sold.extensions.map((e) => stop(extensionWords(e))),
    ...(discount ? [stop(discount)] : []),
    m.joiningFeeP > 0
      ? `Plan total: ${formatINR(m.priceP + m.joiningFeeP)} (${formatINR(m.priceP)} for the plan + ${formatINR(m.joiningFeeP)} joining fee).`
      : `Plan total: ${formatINR(m.priceP)}.`,
    // The last of several payments looked like money was still missing: the balance is always said, as on the paper.
    ...(planDueP > 0
      ? [`${formatINR(planDueP)} is still due on this plan.`]
      : overP > 0
        ? [`${overpaidWords(overP, pt)}. ${ASK_THE_DESK}`]
        : [`You have paid for this ${pt ? 'PT pack' : 'plan'} in full.`]),
    ...(payBy ? [stop(payBy)] : []),
    ...other,
  ];
}

/** The words a message needs from the gym: its name, UPI ID and plans. PURE. */
export function messageGym(s: { gym: { name: string; upiId?: string | null }; plans: readonly Plan[] }): GymWords {
  return { name: s.gym.name, upiId: s.gym.upiId ?? null, plans: s.plans };
}
