/**
 * F56 MettleUp Plus (R-461): every word the member reads about the free and paid parts. PURE.
 * member-words skill, 12 Nov 2026: brief + Gemini 3.1 Pro pass on the longer lines (merged: "the watch app",
 * "suggested weight and reps", "if your gym uses MettleUp", "cancel ... there any time"; numbers kept as digits).
 * The rules behind them: packages/theme/src/memberPlan.ts.
 */
import { FREE_CHART_MONTHS, FREE_OWN_EXERCISES, PLUS_PRICES, type MemberAccess, type PaidFeature, type PlusOption } from '@forgeai/theme';

import { tinyDateWithYear } from '@/lib/date';

export const PLUS_NAME = 'MettleUp Plus';

/** "₹2,499" (Indian grouping). PURE. */
export function rupees(n: number): string {
  return `₹${n.toLocaleString('en-IN')}`;
}

export const PLUS_WORDS = {
  title: PLUS_NAME,
  freeTitle: 'Free for everyone, always',
  free: [
    'Log every workout, with no limit',
    'Your full workout history',
    'Routines, as many as you like',
    'The rest timer on your phone',
    'Backup and export of your workouts',
    `Charts of the last ${FREE_CHART_MONTHS} months`,
  ],
  paidTitle: `With ${PLUS_NAME}`,
  paid: [
    'MettleUp on your watch',
    `Charts older than ${FREE_CHART_MONTHS} months`,
    'Suggested weight and reps for every exercise',
    'The 1-rep max and plate calculators',
    `More than ${FREE_OWN_EXERCISES} exercises of your own`,
  ],
  buyTitle: `Get ${PLUS_NAME}`,
  payNote: 'You pay through Google Play. You can cancel a monthly or yearly plan there any time.',
  restore: 'I already paid',
  restoreFound: `We found your ${PLUS_NAME}. Every feature is open.`,
  restoreNone: `This Google account has no ${PLUS_NAME}.`,
  gymTitle: 'Does your gym use MettleUp?',
  gymBody: 'Members of a gym that uses MettleUp get every feature free. So do gym owners and desk staff.',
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
} as const;

/** The buy button's words, with the price Google Play shows (else ours). PURE. */
export function buyLabel(option: PlusOption, playPrice: string | null): string {
  const p = playPrice ?? rupees(PLUS_PRICES[option]);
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
    case 'free':
      if (a.gymEnded) return `Your plan at ${a.gymEnded.gymName} has ended. Renew there to get every feature free again, or get ${PLUS_NAME}.`;
      return 'Your free month has ended. Everything under "Free for everyone" stays free.';
  }
}

/** The pop-up when a paid feature is tapped on the free part. PURE. */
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
  }
}
export const LOCKED_BODY = 'Your workouts, history and routines stay free. Members of a gym that uses MettleUp get every feature free.';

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
export const OWN_EXERCISES_LIMIT_LINE = `Free members can have ${FREE_OWN_EXERCISES}.`;

/** The pop-up's body for one feature: own exercises first say the limit and where more are. PURE. */
export function lockedBody(feature: PaidFeature): string {
  // R-708 words check (fresh reader): say this one is not saved, and that "Not now" keeps the form as typed.
  if (feature === 'ownExercises')
    return `Free members can have ${FREE_OWN_EXERCISES}, so this one is not saved. More are part of ${PLUS_NAME}. "Not now" keeps what you typed. ${LOCKED_BODY}`;
  return LOCKED_BODY;
}
export const SEE_PLUS = `See ${PLUS_NAME}`;
export const NOT_NOW = 'Not now';

/**
 * R-716 (30 Nov 2026): the locked pop-up for one feature. Android: as before (title, body, "See MettleUp Plus").
 * iPhone has no App Store purchase, so the only lock there is a gym plan that ended at a gym that locks the
 * extras: the pop-up names the gym plan, says nothing was lost, and has one Close button (no Plus, no price, no
 * call to pay, no "free" promise). `gymName` null = "Your gym plan has ended." PURE.
 */
export function lockedSheet(
  feature: PaidFeature,
  iphone: boolean,
  gymName: string | null,
  have?: number | null,
): { title: string; body: string; seePlus: boolean } {
  if (!iphone) return { title: lockedTitle(feature, have), body: lockedBody(feature), seePlus: true };
  const name = gymName?.trim();
  const ended = `${name ? `Your plan at ${name} has ended.` : 'Your gym plan has ended.'} Everything you have logged stays in the app.`;
  switch (feature) {
    case 'ownExercises':
      return {
        title: ownExercisesHeading(have),
        body: `More than ${FREE_OWN_EXERCISES} came with your gym plan, so this one is not saved. "Close" keeps what you typed. ${ended}`,
        seePlus: false,
      };
    case 'watch':
      return { title: 'MettleUp on your watch came with your gym plan', body: ended, seePlus: false };
    case 'olderCharts':
      return { title: `Charts older than ${FREE_CHART_MONTHS} months came with your gym plan`, body: ended, seePlus: false };
    case 'weightSuggestions':
      return { title: 'Suggested weight and reps came with your gym plan', body: ended, seePlus: false };
    case 'calculators':
      return { title: 'The calculators came with your gym plan', body: ended, seePlus: false };
  }
}

/** Once, in the free month's last 5 days. PURE. */
export function trialSoonTitle(daysLeft: number): string {
  if (daysLeft <= 1) return 'Your free month ends today';
  return `Your free month has ${daysLeft} days left`;
}
export const TRIAL_SOON_BODY = `After that, logging, history and routines stay free. The watch app, charts older than ${FREE_CHART_MONTHS} months, suggested weight and reps, the calculators and more than ${FREE_OWN_EXERCISES} exercises of your own need ${PLUS_NAME}. You get them free if your gym uses MettleUp.`;
export const TRIAL_SOON_BUTTON = 'See what stays free';

/** Once, the first time the app opens after the free month. */
export const TRIAL_ENDED_TITLE = 'Your free month has ended';
export const TRIAL_ENDED_BODY = `Your workouts, history and routines stay free, and nothing was deleted. The watch app, charts older than ${FREE_CHART_MONTHS} months, suggested weight and reps, the calculators and more than ${FREE_OWN_EXERCISES} exercises of your own now need ${PLUS_NAME}.`;
/** The second button on both free-month pop-ups (a button names what it does, never "OK"). */
export const CLOSE = 'Close';

/** "Do you run a gym on MettleUp?" (R-458's door), while MettleUp Plus is switched on. */
export const STAFF_DOOR_PLUS = `Gym owners and desk staff also get every feature of ${PLUS_NAME} free.`;

/** The small line on an exercise in a workout where the suggestion would be. */
export const SUGGESTION_LOCKED_LINE = `Suggested weight and reps: ${PLUS_NAME}`;
/** R-716: the same line on iPhone, where the only lock is a gym plan that ended (no Plus to buy there). PURE. */
export function suggestionLockedLine(iphone: boolean): string {
  return iphone ? 'Suggested weight and reps ended with your gym plan' : SUGGESTION_LOCKED_LINE;
}

/** What the watch shows during a workout on the free part (tiny screen: short). */
export const WATCH_LOCKED = { title: PLUS_NAME, text: 'Your watch needs MettleUp Plus. Open MettleUp on your phone to get it.' } as const;

/**
 * R-715 (30 Nov 2026): the "With MettleUp Plus" lines for this phone. The iPhone build has no watch app yet, so
 * its list leaves the watch out; Android keeps every line. PURE.
 */
export function plusPaidLines(iphone: boolean): readonly string[] {
  return iphone ? PLUS_WORDS.paid.filter((t) => !/watch/i.test(t)) : PLUS_WORDS.paid;
}
