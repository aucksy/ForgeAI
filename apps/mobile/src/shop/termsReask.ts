/**
 * R-630 slice B (design note docs/designs/R-630.md 3d): the terms and privacy notice changed, so members whose kept
 * tick is older are asked once per open until they tick. Until then the phone shares nothing new with the gym (the
 * trainer summary, machine use and the pop-up code wait; switching one off still goes through). The tick is kept on
 * the server too (0110): on the gym member record and on the MettleUp account, resent until the server confirms.
 *
 * PURE apart from the pause flag. termsTickRun.ts does the calls; app/terms-changed.tsx is the sheet.
 * Words finalized by Claude (owner rule 27 Nov 2026: he does not read privacy words; member-words rules).
 */
import { iphoneGymAlertsOn } from './iphoneGymAlerts';
import { agreementKept, TERMS_AGREED_VERSION } from './joinTerms';
import type { SharingChoice } from './joinSharing';

// ---------------------------------------------------------------- the pause

/**
 * Starts paused (the safe side): the check at every open (termsTickRun.startTermsCheck) opens it when the tick is
 * current or nothing leaves the phone. A tick (join, Google, the sheet) opens it at once.
 */
let paused = true;
/**
 * R-630 G5 code review (29 Nov 2026): a member whose age is under 18 shares NOTHING with the gym, not even the
 * leaderboard, and no tick lifts that (a join tick or the sheet only lifts `paused`). Starts on (the safe side);
 * startTermsCheck sets it from the saved age at every open, and the under-18 sheet's "Delete and continue" sets it.
 */
let under18Hold = true;
export const termsPaused = (): boolean => paused || under18Hold;
export function setTermsPaused(v: boolean): void {
  paused = v;
}
export const under18Held = (): boolean => under18Hold;
export function setUnder18Hold(v: boolean): void {
  under18Hold = v;
  if (!v) for (const go of ageWaits.splice(0)) go();
}
const ageWaits: (() => void)[] = [];
/** Goes on when the hold is off. At the start of the app the age is not read yet; for a member under 18 it never goes on. */
export const ageAllows = (): Promise<void> => (under18Hold ? new Promise((go) => void ageWaits.push(() => go())) : Promise.resolve());

// ---------------------------------------------------------------- who is asked

export interface ReaskFacts {
  /** The phone's kept tick (`meta` terms_agreed), raw. */
  kept: string | null | undefined;
  inGym: boolean;
  signedIn: boolean;
  /** The newest version the signed-in account ticked on any phone (0110), null when none or unknown. */
  accountVersion: string | null;
}

/** Ask again? Only people whose data leaves the phone (a gym or an account), and never after the current tick. PURE. */
export function reaskNeeded(f: ReaskFacts): boolean {
  if (!f.inGym && !f.signedIn) return false;
  if (agreementKept(f.kept)) return false;
  // R-630 G5 code review point 10 (29 Nov 2026): a tick on another phone counts here only when this phone is in no gym.
  // In a gym, the sheet asks, so the member chooses what THIS phone shares (its switches may be the old defaults).
  if (f.signedIn && f.accountVersion === TERMS_AGREED_VERSION && !f.inGym) return false;
  return true;
}

/** The sheet's sharing box starts from the member's switches as they are now. PURE. */
export function sharingFromPrefs(p: { shareWithTrainers: boolean; shareMachineUse: boolean; gymMessagesOn: boolean }): SharingChoice {
  return { trainers: p.shareWithTrainers, machines: p.shareMachineUse, messages: p.gymMessagesOn };
}

// ---------------------------------------------------------------- the tick on the server

export const TICK_PENDING_KEY = 'terms_tick_pending';
export type TickHow = 'join' | 'reask' | 'google' | 'phone';

export interface PendingTick {
  v: string;
  how: TickHow;
  /** The gym member id whose record has it (null = not sent yet). */
  gymSent: string | null;
  accountSent: boolean;
}

export function pendingTickRecord(p: PendingTick): string {
  return JSON.stringify(p);
}

/** A pending tick from `meta`; null when none or unreadable. PURE. */
export function parsePendingTick(raw: string | null | undefined): PendingTick | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<PendingTick> | null;
    if (!o || typeof o.v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.v)) return null;
    const how = o.how === 'join' || o.how === 'reask' || o.how === 'google' || o.how === 'phone' ? o.how : null;
    if (!how) return null;
    return { v: o.v, how, gymSent: typeof o.gymSent === 'string' ? o.gymSent : null, accountSent: o.accountSent === true };
  } catch {
    // quiet: a damaged record is replaced by the next tick
    return null;
  }
}

/** Which parts still need sending, for the gym the phone is in now and the sign-in it has now. PURE. */
export function tickPartsToSend(p: PendingTick, now: { memberId: string | null; signedIn: boolean }): { gym: boolean; account: boolean } {
  return { gym: now.memberId != null && p.gymSent !== now.memberId, account: now.signedIn && !p.accountSent };
}

// ---------------------------------------------------------------- the words

/**
 * R-908 (owner, 5 Dec 2026: "the most minimalistic version ... One title ... 2 simple checkboxes with minimal
 * sentences, and then they can expand to learn a bit more"; then 3 optional feature switches in place of the one
 * sharing box). Every word of the sheet is here, in one block, so the words can change after his answer.
 * The meaning of the old paragraphs (what changed, what waits until the tick, "we ask again") lives in Learn more.
 */
export const REASK_WORDS = {
  title: "We've updated our terms",
  sub: 'Please read the changes and agree below.',
  featuresLabel: 'Optional features',
  /** In a gym only. Each switch maps to one of the three sharing switches; it starts as the switch is now. */
  features: [
    {
      key: 'trainers',
      title: 'Get coaching from your trainers',
      more: 'Your trainers see your workouts since you joined the gym, up to the last 12 months. They also get a weekly summary of your exercises, best sets and new bests. They never see your body weight or photos.',
    },
    {
      key: 'machines',
      title: 'See how busy the gym is',
      more: 'The app shares when you use a machine, without your name. This lets you see when the gym is quiet.',
    },
    {
      key: 'messages',
      title: 'Get news from your gym',
      // F444 R15 (Apple App Review 4.5.4: the consent names offers; member-words with Gemini, 18 Dec 2026).
      more: 'When "Messages" is on and your phone allows notifications, your gym\'s news and offers, like new opening hours, a holiday or a discount, and its replies to you pop up on your phone.',
    },
  ],
  stay: 'You stay in your gym even if you switch these off. You can change them anytime in Settings.',
  /** The required box: "I'm 18 or older and agree to the Terms and Privacy notice", the two names are links. */
  agreeLead: "I'm 18 or older and agree to the ",
  agreeTerms: 'Terms',
  agreeAnd: ' and ',
  agreePrivacy: 'Privacy notice',
  changedTitle: 'What changed since 1 December 2026:',
  // G2 (5 Dec 2026): exactly the notice's 4 Dec changes (docs/legal/privacy.body.html), Gemini-checked.
  // Legal words: the owner's yes is needed before release.
  changed: [
    'The app reminds you of the day a gym fee is due, and never the amount. You can switch these reminders off.',
    'The notice now says what we keep if you use the free month of MettleUp Plus or buy it from Apple or Google Play. It also says who checks the purchase and how long we keep this record.',
    'The notice now also covers the iPhone app.',
    // R-917 (owner yes to the notice lines, 5 Dec 2026): the 5 Dec changes, in the notice's own words, shortened.
    'If you are not signed in yet, verifying your gym membership with one WhatsApp message also signs you in to MettleUp with that number, so your workouts are backed up.',
    'When you join a gym, the three optional features start switched on. You can switch each one off before you tap "Join gym", or later in Settings.',
    "On Android, a small copy of your profile photo is kept in your phone's own backup, so it comes back when you install the app again.",
    // R-1057/R-1058 (15 Dec 2026): the notice's 15 Dec changes, shortened.
    'You now need a MettleUp account to use the app. Sign in with Google, or with Apple on an iPhone.',
    'Find my gym also finds members whose gym plan ended in the last 12 months or starts later. In those cases, your first name must match too.',
    'When you verify your number, we also see if it is already used to sign in to another MettleUp account.',
    // The notices of 25, 26 and 27 Dec 2026 asked nobody to tick (F378); this tick covers them too, so they stand here.
    'On a Wear OS watch, the app can now show the steps the watch counted today, if you allow it. MettleUp does not save or send them.',
    'When you verify your number with WhatsApp, we now keep the locked number for up to 30 minutes, so that a slow phone still gets the answer.',
    'If your gym sends you a receipt on WhatsApp, it now has a private link that opens the receipt. The link stops after 90 days.',
    'If your gym uses check-in by location, the app can save your visit when you work out there. This is off until you allow it. Your gym gets the visit, never your position.',
    // F444 (iphone-gym-alerts, design D10 / R14): the notice's line on iPhone pop-ups.
    'After 12 January 2027, gym pop-ups can reach iPhones, if you allow notifications and "Messages from my gym". Apple\'s push service then makes a code for your iPhone and carries the gym\'s name and message, as Google does on Android.',
    // R-1139 / R-1153: the notice's line on crash reports (section 4D), shortened.
    'If the app crashes and the report cannot go out at once, it waits on your phone and is sent later. The app now also reports when it freezes and then closes.',
    // The notices of 29 Dec 2026, 31 Dec 2026, 1 Jan and 3 Jan 2027 ask nobody to tick; who sees this page anyway reads them too.
    'The notice now also says what we keep about you if you get MettleUp Plus for life.',
    // R-1402: the Gym feed (sections 4B and 6). Its own yes stands at the share switch (FEED_TERMS_VERSION).
    'You can now share your workouts with gym mates in Feed. It is off until you turn it on. Gym mates who also share then see your name, photo, bio, Profile totals and workouts. Your gym\'s team sees them too.',
  ],
  /** Under the list, for everyone. "Next time" = the next start of the app, or its next return from the background (G5). */
  again: 'If you go back without agreeing, we ask you again next time you open the app.',
  /** Added after `again` for members in a gym: the leaderboard comes with the gym and keeps going (R-630 G5). */
  until: 'Until you agree, the optional features above are paused. Your gym still sees your name, check-ins, payments and daily numbers.',
  more: 'Learn more',
  less: 'Show less',
  continue: 'Continue',
  /**
   * G5 (5 Dec 2026): the tick could not be saved on the phone; the sheet stays open and Continue tries again. The
   * app's existing line (components/analytics/BalanceCard.tsx), no new words.
   */
  saveFailed: 'Could not save. Please try again.',
} as const;

/** The line under "What changed": the gym part only for members in a gym. PURE. */
export const reaskAfterList = (inGym: boolean): string => (inGym ? `${REASK_WORDS.again} ${REASK_WORDS.until}` : REASK_WORDS.again);

/**
 * Which optional features the sheet shows (G2, 5 Dec 2026). F444 (R1): gym news pop-ups now reach iPhones, so
 * "messages" shows on both phones (each switch starts at the member's saved value: an iPhone member saved OFF before
 * starts OFF). Busy machines only when the member's gym has the feature on (machineBusySync answer.on, as Settings ->
 * What your gym sees). A hidden feature is saved OFF when the member agrees (choiceToSave).
 * While the switch for gym pop-ups on iPhone is off (iphoneGymAlerts.ts), an iPhone does not show "messages", as before.
 */
export function shownFeatures(f: { os: string; machinesOn: boolean }): Array<(typeof REASK_WORDS.features)[number]> {
  const messages = f.os !== 'ios' || iphoneGymAlertsOn();
  return REASK_WORDS.features.filter((x) => !(x.key === 'messages' && !messages) && !(x.key === 'machines' && !f.machinesOn));
}

/**
 * G5 review (5 Dec 2026): what Continue saves. A switch the member never saw on this sheet is saved OFF. Before, it
 * kept its old value (machine use starts ON), so a "yes" the member was never asked for went out with the tick.
 * The member can switch it on in Settings. PURE.
 */
export function choiceToSave(choice: SharingChoice, shown: ReadonlyArray<{ key: keyof SharingChoice }>): SharingChoice {
  const seen = new Set(shown.map((f) => f.key));
  return {
    trainers: seen.has('trainers') && choice.trainers,
    machines: seen.has('machines') && choice.machines,
    messages: seen.has('messages') && choice.messages,
  };
}

/** The full words of the required box (its TalkBack name). PURE. */
export const reaskAgreeLabel = (): string => `${REASK_WORDS.agreeLead}${REASK_WORDS.agreeTerms}${REASK_WORDS.agreeAnd}${REASK_WORDS.agreePrivacy}`;
