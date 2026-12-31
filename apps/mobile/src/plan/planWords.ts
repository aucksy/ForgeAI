/**
 * F56 MettleUp Plus (R-461): every word the member reads about the free and paid parts. PURE.
 * member-words skill, 12 Nov 2026: brief + Gemini 3.1 Pro pass on the longer lines (merged: "the watch app",
 * "suggested weight and reps", "if your gym uses MettleUp", "cancel ... there any time"; numbers kept as digits).
 * The rules behind them: packages/theme/src/memberPlan.ts.
 * R-899: iPhone words for Apple's in-app purchase (plusWordsFor('apple')), shown only with IPHONE_PAYMENTS_LIVE on.
 * R-721 (owner, 30 Nov 2026): Plus comes only from a gym (nothing to buy, no price shown while payments are off);
 * the free part is called "Basic" and has up to 4 routines of your own; the Plus page is the Plan page.
 */
import { FREE_CHART_MONTHS, FREE_OWN_EXERCISES, FREE_OWN_ROUTINES, PLUS_PRICES, planOnThisPhone, type MemberAccess, type PaidFeature, type PlusOption } from '@forgeai/theme';

import { tinyDateWithYear } from '@/lib/date';

import { iphonePaymentsLiveHere } from './memberPlan';

export const PLUS_NAME = 'MettleUp Plus';
export const BASIC_NAME = 'Basic';

/** "₹2,499" (Indian grouping). PURE. */
export function rupees(n: number): string {
  return `₹${n.toLocaleString('en-IN')}`;
}

/** What Plus adds, one line for each thing. The page of the gift points at these, so it can never list one twice. */
const PAID_LINE = {
  routines: 'As many routines of your own as you like',
  watch: 'MettleUp on your watch',
  charts: `Charts older than ${FREE_CHART_MONTHS} months`,
  // R-698 (owner yes, 5 Dec 2026 ~23:15 IST): "every exercise" was untrue (a move never done has nothing to suggest from).
  weights: 'Suggested weight and reps, from your own past workouts',
  calculators: 'The 1-rep max and plate calculators',
  // Not "More than 7": on the page of the gift nobody has read of a limit yet (2 fresh readers, 30 and 31 Dec 2026).
  exercises: 'As many exercises of your own as you like',
} as const;

export const PLUS_WORDS = {
  title: PLUS_NAME,
  freeTitle: BASIC_NAME,
  free: [
    'Log every workout, with no limit',
    'Your full workout history',
    `Up to ${FREE_OWN_ROUTINES} routines of your own (routines from your gym don't count)`,
    `Up to ${FREE_OWN_EXERCISES} exercises of your own`,
    'The rest timer on your phone',
    'Backup and export of your workouts',
    `Charts of the last ${FREE_CHART_MONTHS} months`,
  ],
  paidTitle: PLUS_NAME,
  paid: [
    'Everything in Basic',
    PAID_LINE.routines,
    PAID_LINE.watch,
    PAID_LINE.charts,
    PAID_LINE.weights,
    PAID_LINE.calculators,
    PAID_LINE.exercises,
  ],
  buyTitle: `Get ${PLUS_NAME}`,
  payNote: 'You pay through Google Play. You can cancel a monthly or yearly plan there any time.',
  restore: 'I already paid',
  restoreFound: `We found your ${PLUS_NAME}. Every feature is open.`,
  restoreNone: `This Google account has no ${PLUS_NAME}. Paid with another one? Choose it in Google Play, then tap "I already paid" again.`,
  gymTitle: 'Does your gym use MettleUp?',
  gymBody: `Members of a gym that uses MettleUp get ${PLUS_NAME} free. So do gym owners and desk staff.`,
  gymButton: 'Find my gym',
  testBuild: 'Test build: buying here takes no money.',
  testBuyButton: 'Buy (test, no money)',
  notLive: 'Buying opens soon.',
  cancelled: 'You did not pay. Nothing was charged.',
  pending: `Your payment is waiting. ${PLUS_NAME} opens when Google Play confirms it.`,
  failed: 'The payment did not go through. Nothing was charged. Try again.',
  noStore: 'Google Play is not available right now. Try again later.',
  thanks: `Thank you! ${PLUS_NAME} is open.`,
  // R-633: while the page asks Google Play (and our server) what this account already has, before any Buy button.
  checking: `We are asking Google Play if you already have ${PLUS_NAME}...`,
  // R-633: Google Play says this account already has Plus (also the answer to a Buy tap on a plan already owned).
  owned: `You already have ${PLUS_NAME}. Every feature is open.`,
  // R-633: the connection broke while paying, so money may have moved: never "nothing was charged".
  unclear: `Google Play did not answer in time. We are checking your payment. If it went through, ${PLUS_NAME} opens by itself.`,
  // R-633: a payment is still waiting at Google Play (UPI or cash at a shop); no Buy buttons meanwhile.
  waiting: `Your payment is still waiting at Google Play. ${PLUS_NAME} opens when it goes through.`,
  // R-870: the payment waits, but not in this phone's own store (paid on another phone).
  waitingElsewhere: `A payment for ${PLUS_NAME} is still waiting. Plus opens when it goes through.`,
  // R-870: the store or our server gave no answer: no Buy buttons, so nobody pays a second time.
  notChecked: `We could not check if you already have ${PLUS_NAME}. Try again before you buy, so you do not pay two times.`,
  tryAgain: 'Try again',
  // R-870: this Google account paid while another MettleUp account was signed in.
  otherAccount: `This Google account's ${PLUS_NAME} belongs to another MettleUp account. Sign in to that account, or write to us from Settings > Help.`,
  writeToUs: 'Write to us',
} as const;

/** R-870: the message "Write to us" starts with; the member can change it. The code names nobody. PURE. */
export function otherAccountMessage(helpCode: string): string {
  return `My ${PLUS_NAME} is on another MettleUp account. My code is ${helpCode}.`;
}

/** R-899: the Plan page words with every line a string (so the Apple words fit the same shape). */
type Widen<T> = { readonly [K in keyof T]: T[K] extends string ? string : readonly string[] };

/** R-899: the words only the iPhone Plan page has (Apple's in-app purchase). */
export interface AppleOnlyWords {
  pricesLoading: string;
  pricesFailed: string;
  askToBuy: string;
  cancelAppleLine: string;
  termsLink: string;
  privacyLink: string;
}

export type PlusPageWords = Widen<typeof PLUS_WORDS> & Partial<AppleOnlyWords>;

/**
 * R-899: the iPhone Plan page words (Apple 2.3.10: no other store's name; 3.1.2: the renewal line, Restore
 * purchases, Terms of Use and Privacy policy). The lines quoted in docs/designs/R-899.md section 4 are the
 * owner-approved board's words, word for word; the other store lines are today's Android lines with "Google Play"
 * swapped for Apple. The watch line is left out (no Apple Watch app).
 */
export const APPLE_PLUS_WORDS: Widen<typeof PLUS_WORDS> & AppleOnlyWords = {
  ...PLUS_WORDS,
  paid: PLUS_WORDS.paid.filter((t) => !/watch/i.test(t)),
  payNote:
    'Payment is taken from your Apple Account. A monthly or yearly plan renews by itself until you cancel it in your Apple Account settings, at least 24 hours before the renewal day.',
  restore: 'Restore purchases',
  restoreNone: `This Apple Account has no ${PLUS_NAME}. Paid with another one? Sign in to it in your iPhone's Settings, then tap Restore purchases again.`,
  pending: `Your payment is waiting. ${PLUS_NAME} opens when Apple confirms it.`,
  noStore: 'The App Store is not available right now. Try again later.',
  checking: `We are asking Apple if you already have ${PLUS_NAME}...`,
  unclear: `Apple did not answer in time. We are checking your payment. If it went through, ${PLUS_NAME} opens by itself.`,
  waiting: `Your payment is still waiting at Apple. ${PLUS_NAME} opens when it goes through.`,
  pricesLoading: 'Loading prices from Apple...',
  pricesFailed: "Apple's prices did not load. Check your internet and try again.",
  askToBuy: "Waiting for approval in Apple's Family Sharing. Plus starts when it is approved.",
  cancelAppleLine: "If your gym gives you Plus, cancel your Apple plan in your Apple Account settings, so you don't pay twice.",
  otherAccount: "This Apple Account's MettleUp Plus belongs to another MettleUp account. Sign in to that account, or write to us from Settings > Help.",
  termsLink: 'Terms of Use',
  privacyLink: 'Privacy policy',
};

/** R-899: the Plan page words for this phone's store: 'play' = Android, unchanged; 'apple' = iPhone. PURE. */
export function plusWordsFor(store: 'apple' | 'play'): PlusPageWords {
  return store === 'apple' ? APPLE_PLUS_WORDS : PLUS_WORDS;
}

const MONTH_WORDS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** R-899 (Apple 3.1.1 free-month disclosure): the line above the iPhone buy buttons, "Your free month ends on 3 January." PURE. */
export function freeMonthEndsLine(lastDay: string): string {
  const [, m, d] = lastDay.split('-').map(Number);
  return `Your free month ends on ${d} ${MONTH_WORDS[(m || 1) - 1]}.`;
}

/**
 * The buy button's words, with the price the store shows. Google Play: else our own approved price. R-899 Apple
 * (`store` 'apple'): only Apple's own price; none = null (no button, never our own number). PURE.
 */
export function buyLabel(option: PlusOption, storePrice: string | null): string;
export function buyLabel(option: PlusOption, storePrice: string | null, store: 'apple' | 'play'): string | null;
export function buyLabel(option: PlusOption, storePrice: string | null, store: 'apple' | 'play' = 'play'): string | null {
  if (store === 'apple' && !storePrice) return null;
  const p = storePrice ?? rupees(PLUS_PRICES[option]);
  if (option === 'monthly') return `${p} a month`;
  if (option === 'yearly') return `${p} a year`;
  return `${p} once, for life`;
}

const dayWord = (n: number): string => (n === 1 ? '1 more day' : `${n} more days`);
const shortDate = (iso: string, today: string): string => tinyDateWithYear(iso, today);

/** The line at the top of the MettleUp Plus screen and under "MettleUp Plus" in Settings. PURE. */
export function accessLine(a: MemberAccess, today: string): string {
  switch (a.why) {
    case 'off':
      return 'Every feature is free.';
    case 'trial':
      return a.daysLeft <= 1 ? 'Your free month ends today. Every feature is open until then.' : `Your free month: every feature is open for ${dayWord(a.daysLeft)}.`;
    case 'staff':
      return `You work at ${a.gymName}, so every feature is free for you.`;
    case 'gym':
      if (a.endedOn && a.graceEndsOn && today <= a.graceEndsOn) {
        return `Your plan at ${a.gymName} ended on ${shortDate(a.endedOn, today)}. Every feature stays open until ${shortDate(a.graceEndsOn, today)}. Renew at ${a.gymName} to keep them free.`;
      }
      return `${a.gymName} gives you every feature free, because you are a member there.`;
    case 'bought':
      if (a.option === 'lifetime') return `You have ${PLUS_NAME} for life. Thank you!`;
      // R-633: a plan type Google named but we do not know: never say "every month" or "every year".
      if (a.known === false) return `You have ${PLUS_NAME}. Thank you!`;
      return `You have ${PLUS_NAME}, paid every ${a.option === 'monthly' ? 'month' : 'year'}. Thank you!`;
    case 'gift':
      return `${PLUS_NAME} is yours, free for life. Every feature is open.`;
    case 'free':
      // R-721: no buy hint ("or get MettleUp Plus" is gone): Plus comes only from a gym.
      if (a.gymEnded) return `Your plan at ${a.gymEnded.gymName} has ended, so you are on Basic. Renew there to get every feature free again.`;
      return 'Your free month has ended, so you are on Basic. Nothing you logged was deleted.';
  }
}

/**
 * R-721: the short second line under "Plan" in Settings, per plan. Starts with the plan's name, so a glance says
 * which one is on. PURE.
 */
export function planSubLine(a: MemberAccess, today: string): string {
  switch (a.why) {
    case 'off':
      return 'Every feature is free';
    case 'trial':
      return a.daysLeft <= 1 ? `${PLUS_NAME}, free month ends today` : `${PLUS_NAME}, free month: ${a.daysLeft} days left`;
    case 'staff':
      return `${PLUS_NAME}, you work at ${a.gymName}`;
    case 'gym':
      if (a.endedOn && a.graceEndsOn && today <= a.graceEndsOn) return `${PLUS_NAME} from ${a.gymName} until ${shortDate(a.graceEndsOn, today)}`;
      return `${PLUS_NAME} from ${a.gymName}`;
    case 'bought':
      return PLUS_NAME;
    case 'gift':
      return `${PLUS_NAME}, free for life`;
    case 'free':
      return a.gymEnded ? `${BASIC_NAME}, your plan at ${a.gymEnded.gymName} has ended` : BASIC_NAME;
  }
}

/**
 * R-721: the connect card on the Plan page (R-782, 2 Dec 2026: no longer on the Gym tab, which has one way in). It finds the gym by the
 * member's mobile number (Find my gym), so no join code is needed. PURE.
 */
export function connectCardWords(a: MemberAccess): { title: string; body: string; button: string } {
  return {
    // member-words fresh reader (30 Nov 2026): "Unlock" read as paying; "We check ... with one WhatsApp message" left
    // who sends it unclear; "No join code needed" confused a member who never saw a code. G5 feel review (30 Nov 2026):
    // "your number" read as a membership number, so it says "mobile number".
    title: a.why === 'trial' ? 'Keep every feature after your free month' : 'Get every feature free through your gym',
    body: `If your gym uses MettleUp, your membership gives you ${PLUS_NAME} free. To verify your mobile number, you send us one WhatsApp message.`,
    button: 'Connect your gym membership',
  };
}

/** R-721: the pill under the logo in the Workout tab's corner, and what a screen reader says for it. */
export const PLAN_LABEL = { text: 'PLUS', spoken: `${PLUS_NAME} is on. Opens your plan.` } as const;

/** R-1405: the page a member sees once, when MettleUp Plus for life is given (app/plus-for-life.tsx). */
export const LIFE = {
  title1: `${PLUS_NAME} is yours.`,
  title2: 'Free for life.',
  body: 'You finished 4 workouts.',
  gym: 'It stays yours when your gym plan ends.',
  more: (n: number): string => `See ${n} more`,
  less: 'See less',
  done: 'Done',
  /** R-1425: the closed gift (design B). */
  boxTitle: 'You have a gift',
  open: 'Open your gift',
  /** R-1425: what it is worth. Shown only with a price of the store or our own approved one (never typed here). */
  worth: 'One-time price',
  youPay: 'You pay',
  zero: (price: string): string => (price.startsWith('₹') ? '₹0' : 'Nothing'),
  worthSpoken: (price: string): string =>
    price.startsWith('₹') ? `One-time price, ${price.slice(1).trim()} rupees. You pay 0 rupees.` : `One-time price, ${price}. You pay nothing.`,
} as const;

/**
 * R-1425: the words on the member card (the page of the gift, and the Plan page). "First members" with no number: a place of
 * a paused gift goes to a second member (plus-gift-two-pools), and the card stays for life. "Free for life" is not on it: the
 * headline of the gift page and the line under the card on the Plan page say it. "Since", because a day alone on a bank card
 * reads as the day it ends (fresh reader, 30 Dec 2026).
 */
export const LIFE_CARD = {
  line: 'One of our first members',
  since: (day: string): string => `Since ${day}`,
  spoken: `Your ${PLUS_NAME} card`,
} as const;

/**
 * R-1425: the 4 best things, open on the page of the gift; `line` = the line of the Plus list that says the same. iPhone has
 * no watch app, so it names the calculators. PURE.
 */
export function lifeBest(iphone: boolean): readonly { icon: 'trend' | 'watch' | 'list' | 'chart' | 'scale'; text: string; line: string }[] {
  return [
    { icon: 'trend', text: 'Suggested weights', line: PAID_LINE.weights },
    iphone
      ? { icon: 'scale', text: '1-rep max and plate calculators', line: PAID_LINE.calculators }
      : { icon: 'watch', text: 'MettleUp on your watch', line: PAID_LINE.watch },
    { icon: 'list', text: 'Unlimited routines', line: PAID_LINE.routines },
    { icon: 'chart', text: 'Full chart history', line: PAID_LINE.charts },
  ];
}

/** R-1425: what "See 2 more" opens: the lines of the Plus list that the 4 best things do not say yet. PURE. */
export function lifeMore(iphone: boolean): readonly string[] {
  const said = lifeBest(iphone).map((b) => b.line);
  return plusPaidLines(iphone)
    .slice(1) // "Everything in Basic"
    .filter((line) => !said.includes(line));
}

/** R-1405: the quiet line on the finish page; `n` = the workouts still to do (1 to 3). PURE. */
export function lifeLine(n: number): string {
  return `${n} more ${n === 1 ? 'workout' : 'workouts'} and ${PLUS_NAME} is yours, free for life. 200 places.`;
}

/** R-1405: one time, to a member who saw the line above. */
export const LIFE_TAKEN = `All 200 places for ${PLUS_NAME} for life are taken.`;

/** R-721: the Plan page (Settings, Plan). */
export const PLAN_PAGE = {
  title: 'Your plan',
  active: 'Active',
  /** A member in a gym whose membership is not linked to their number yet (joined with a code). */
  linkTitle: (gymName: string): string => `Link your membership at ${gymName}`,
  linkBody: `To verify your mobile number on your gym's list, you send us one WhatsApp message. If your membership is there, ${PLUS_NAME} opens at once.`,
  linkButton: 'Verify my number',
} as const;

/**
 * R-721: the line under the routine pop-up when a file, a ready program or a built plan would go over the limit:
 * its size and the room left. `room` 0 = nothing can be added. PURE.
 */
export function routinesImportOverLine(inFile: number, room: number, what: 'file' | 'program' | 'plan' = 'file'): string {
  // member-words fresh reader: "you can add 2 more" asked "which 2?". The whole file waits, so say none were added.
  const file = `This ${what} has ${inFile} ${inFile === 1 ? 'routine' : 'routines'}.`;
  return room > 0 ? `${file} On Basic you have room for ${room} more, so none were added.` : `${file} On Basic you have no room for more, so none were added.`;
}

/** R-729: the question when a routine file's new exercises would pass Basic's 7 of your own. PURE. */
export function exerciseFileTitle(adding: number): string {
  return `This file has ${adding} new ${adding === 1 ? 'exercise' : 'exercises'}`;
}

/** R-729: the question's body: the limit, the count now, what fits, and what "Add routines" does. PURE. */
export function exerciseFileBody(q: { have: number; room: number; over: number }): string {
  // G5 member-words (fresh reader): "of your own" puzzled a reader of a friend's file, and "the other 2"
  // asked "which 2?". The ones that fit are the first new ones in the file (plansService), so say so.
  const fits = q.room <= 0 ? 'none of these fit' : q.room === 1 ? '1 of these fits' : `${q.room} of these fit`;
  const ask =
    q.room <= 0
      ? 'Add the routines without them?'
      : `Add the routines with the first ${q.room === 1 ? 'one' : q.room} and leave out the rest?`;
  return `On Basic you can have ${FREE_OWN_EXERCISES} exercises of your own (ones not in the app's list). You have ${q.have}, so ${fits}. ${ask} ${PLUS_NAME} has no limit, and it is free through a gym that uses MettleUp.`;
}

/** R-729: the question's yes ("Not now" adds nothing). */
export const EXERCISE_FILE_YES = 'Add routines';

/** R-729: the line in the "Routines added" notice naming the exercises left out. PURE. */
export function overLimitLine(names: readonly string[]): string {
  return `Left out of the routines (over Basic's ${FREE_OWN_EXERCISES} exercises of your own): ${names.join(', ')}.`;
}

/**
 * The gym card on the MettleUp Plus screen. A member whose gym plan ended (and whose gym locks the extras) sees
 * "Renew at <gym>": renewing happens at the gym's desk, so it only tells them, with no button (coordinator, 12 Nov
 * 2026). Everyone else sees "Does your gym use MettleUp?" with "Find my gym". PURE.
 */
export function plusGymCard(a: MemberAccess): { title: string; body: string; findGym: boolean } {
  if (!a.all && a.why === 'free' && a.gymEnded) {
    return { title: `Renew at ${a.gymEnded.gymName}`, body: 'Your gym plan gave you every MettleUp feature free. Renew it at the desk to get them back.', findGym: false };
  }
  return { title: PLUS_WORDS.gymTitle, body: PLUS_WORDS.gymBody, findGym: true };
}

export function lockedTitle(feature: PaidFeature, have?: number | null): string {
  switch (feature) {
    case 'watch':
      return `MettleUp on your watch is part of ${PLUS_NAME}`;
    case 'olderCharts':
      return `Charts older than ${FREE_CHART_MONTHS} months are part of ${PLUS_NAME}`;
    case 'weightSuggestions':
      return `Suggested weight and reps are part of ${PLUS_NAME}`;
    case 'calculators':
      return `The calculators are part of ${PLUS_NAME}`;
    case 'ownExercises':
      return ownExercisesHeading(have);
    case 'ownRoutines':
      return ownRoutinesHeading(have);
  }
}
/** R-721: no longer "routines stay free" (Basic has up to 4 of your own). */
export const LOCKED_BODY = 'Your workouts and history stay free, and nothing is deleted. Members of a gym that uses MettleUp get every feature free.';

/** R-721: the routine pop-up heading: the real count (1 = "1 routine"); missing = the limit. PURE. */
export function ownRoutinesHeading(have?: number | null): string {
  const n = typeof have === 'number' && Number.isFinite(have) && have >= 0 ? Math.floor(have) : FREE_OWN_ROUTINES;
  return `You have ${n} ${n === 1 ? 'routine' : 'routines'} of your own`;
}

/**
 * R-708 (item 22, 30 Nov 2026): the own-exercises pop-up heading is only the count, short enough for the sheet's
 * two title lines on a 360 dp phone with large text (it used to be cut to "You have made 7 exercises of your
 * own. ..."). The limit and "part of MettleUp Plus" move to the body. The line above Name on New exercise is this
 * heading plus the limit, word for word. `have` is the real count (never under the limit); missing = the limit.
 */
export function ownExercisesHeading(have?: number | null): string {
  const n = typeof have === 'number' && Number.isFinite(have) ? Math.max(Math.floor(have), FREE_OWN_EXERCISES) : FREE_OWN_EXERCISES;
  return `You have ${n} exercises of your own`;
}
/** R-721: "Free members" became "On Basic" (the free part has a name now). */
export const OWN_EXERCISES_LIMIT_LINE = `On Basic you can have ${FREE_OWN_EXERCISES}.`;

/** The pop-up's body for one feature: own exercises and own routines first say the limit and where more are. PURE. */
export function lockedBody(feature: PaidFeature): string {
  // R-708 words check (fresh reader): say this one is not saved, and that "Not now" keeps the form as typed.
  if (feature === 'ownExercises')
    return `On Basic you can have ${FREE_OWN_EXERCISES}, so this one is not saved. More are part of ${PLUS_NAME}. "Not now" keeps what you typed. ${LOCKED_BODY}`;
  // R-721: why, what does not count, what stays, and where more come from (a gym; nothing to buy).
  if (feature === 'ownRoutines')
    return `On Basic you can make up to ${FREE_OWN_ROUTINES} routines of your own. Routines from your gym or your trainer don't count. Nothing you made is deleted. ${PLUS_NAME} has no limit, and it is free through a gym that uses MettleUp.`;
  return LOCKED_BODY;
}
/** R-721: the lock pop-ups open the Plan page (Basic and Plus side by side). */
export const SEE_PLUS = 'See your plan';
export const NOT_NOW = 'Not now';

/** R-899: the iPhone locked pop-up's button (section 4: it names MettleUp Plus and opens the Plan page). */
export const SEE_PLUS_IPHONE = `See ${PLUS_NAME}`;

/**
 * R-716 (30 Nov 2026): the locked pop-up for one feature. Android: as before (title, body, "See your plan").
 * R-899: iPhone with IPHONE_PAYMENTS_LIVE on: the Android pop-up, with "See MettleUp Plus" (Plus can be bought
 * with Apple). iPhone with it off (no App Store purchase): the only lock there would be a gym plan that ended, so
 * the pop-up names the gym plan, says nothing was lost, and has one Close button (no Plus, no price, no call to
 * pay, no "free" promise). `gymName` null = "Your gym plan has ended." PURE.
 */
export function lockedSheet(
  feature: PaidFeature,
  iphone: boolean,
  gymName: string | null,
  have?: number | null,
  iphonePaymentsLive: boolean = iphonePaymentsLiveHere(),
): { title: string; body: string; seePlus: boolean; button?: string } {
  // Android exactly as before (no button field: locked.ts says "See your plan").
  if (!iphone) return { title: lockedTitle(feature, have), body: lockedBody(feature), seePlus: true };
  if (planOnThisPhone('ios', true, false, iphonePaymentsLive, false).split) {
    return { title: lockedTitle(feature, have), body: lockedBody(feature), seePlus: true, button: SEE_PLUS_IPHONE };
  }
  const name = gymName?.trim();
  const ended = `${name ? `Your plan at ${name} has ended.` : 'Your gym plan has ended.'} Everything you have logged stays in the app.`;
  const shut = (title: string, body: string) => ({ title, body, seePlus: false, button: CLOSE });
  switch (feature) {
    case 'ownExercises':
      return shut(ownExercisesHeading(have), `More than ${FREE_OWN_EXERCISES} came with your gym plan, so this one is not saved. "Close" keeps what you typed. ${ended}`);
    case 'watch':
      return shut('MettleUp on your watch came with your gym plan', ended);
    case 'olderCharts':
      return shut(`Charts older than ${FREE_CHART_MONTHS} months came with your gym plan`, ended);
    case 'weightSuggestions':
      return shut('Suggested weight and reps came with your gym plan', ended);
    case 'calculators':
      return shut('The calculators came with your gym plan', ended);
    case 'ownRoutines':
      // R-721: never reached (iPhone answers everything open while its switch is off), kept so every feature has words.
      return shut(ownRoutinesHeading(have), `More than ${FREE_OWN_ROUTINES} came with your gym plan. ${ended}`);
  }
}

/** Once, in the free month's last 5 days. PURE. */
export function trialSoonTitle(daysLeft: number): string {
  if (daysLeft <= 1) return 'Your free month ends today';
  return `Your free month has ${daysLeft} days left`;
}
/** R-721: names the routine limit; Plus comes from a gym (nothing to buy). */
export const TRIAL_SOON_BODY = `After that you are on Basic: logging, history and up to ${FREE_OWN_ROUTINES} routines of your own stay free. The watch app, charts older than ${FREE_CHART_MONTHS} months, suggested weight and reps, the calculators, and more than ${FREE_OWN_ROUTINES} routines or ${FREE_OWN_EXERCISES} exercises of your own need ${PLUS_NAME}. It is free if your gym uses MettleUp.`;
export const TRIAL_SOON_BUTTON = 'See your plan';

/** Once, the first time the app opens after the free month. */
export const TRIAL_ENDED_TITLE = 'Your free month has ended';
export const TRIAL_ENDED_BODY = `You are on Basic now. Your workouts and history stay free, and nothing was deleted, not even routines over the limit. The watch app, charts older than ${FREE_CHART_MONTHS} months, suggested weight and reps, the calculators, and more than ${FREE_OWN_ROUTINES} routines or ${FREE_OWN_EXERCISES} exercises of your own now need ${PLUS_NAME}. Members of a gym that uses MettleUp get it free.`;
/** The second button on both free-month pop-ups (a button names what it does, never "OK"). */
export const CLOSE = 'Close';

/** "Do you run a gym on MettleUp?" (R-458's door), while MettleUp Plus is switched on. */
export const STAFF_DOOR_PLUS = `Gym owners and desk staff also get every feature of ${PLUS_NAME} free.`;

/** The small line on an exercise in a workout where the suggestion would be. */
export const SUGGESTION_LOCKED_LINE = `Suggested weight and reps: ${PLUS_NAME}`;
/**
 * R-716: the same line on iPhone while IPHONE_PAYMENTS_LIVE is off, where the only lock is a gym plan that ended (no
 * Plus to buy there). R-899: with it on, the Plus line, as on Android. PURE.
 */
export function suggestionLockedLine(iphone: boolean, iphonePaymentsLive: boolean = iphonePaymentsLiveHere()): string {
  if (!iphone || planOnThisPhone('ios', true, false, iphonePaymentsLive, false).split) return SUGGESTION_LOCKED_LINE;
  return 'Suggested weight and reps ended with your gym plan';
}

/** What the watch shows during a workout on the free part (tiny screen: short). */
// R-721: no buy hint ("to get it"): Plus comes from a gym.
// R-730: three short sentences, each its own block on the watch (WatchCopy.lockLines), so none is cut on a small
// round watch; the title already names MettleUp Plus, so the body says "Plus"; and what to do now (the phone).
export const WATCH_LOCKED = {
  title: PLUS_NAME,
  text: 'The watch app is part of Plus. It is free if your gym uses MettleUp. Keep logging on your phone.',
} as const;

/**
 * R-715 (30 Nov 2026): the "With MettleUp Plus" lines for this phone. The iPhone build has no watch app yet, so
 * its list leaves the watch out; Android keeps every line. PURE.
 */
export function plusPaidLines(iphone: boolean): readonly string[] {
  return iphone ? PLUS_WORDS.paid.filter((t) => !/watch/i.test(t)) : PLUS_WORDS.paid;
}
