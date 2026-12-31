/**
 * Every word a member reads about their ForgeAI account and the copy of their workouts (tracker #50,
 * #43). Written with the member-words skill: say where and what it does for them, one short line
 * each, the screens and buttons named exactly. Never "session", "PR", "volume" or "sync". Second opinion
 * from Gemini (gemini-3.1-flash-lite, 24 Oct 2026): "saved" instead of "copied", and the waiting line says
 * the changes go by themselves. Its shorter limit lines dropped "without a gym" and were not taken. PURE.
 *
 * The privacy line ("Only you can see what is saved...") is TRUE by the server's own rules (0032: no gym
 * policy on member_items). The privacy notice must get matching lines before launch (owner's words).
 */
import type { TooLong } from './accountMeta';
import type { SendFailure } from './copyPlan';

export const ACCOUNT_WORDS = {
  cardTitle: 'Keep your workouts on MettleUp',
  // R-320 (owner, 4 Nov 2026): the MettleUp account is the one backup. member-words: what it does for them first.
  cardBody:
    'Sign in with Google to keep your workouts safe. MettleUp saves your workouts, routines and body weight to your account automatically. On a new phone, sign in again to bring them back.',
  privacy: 'Only you can see what is saved. Your gym cannot. Progress photos stay on this phone.',
  signIn: 'Continue with Google',
  signedInAs: (email: string | null): string => (email ? `Signed in as ${email}` : 'Signed in with Google'),
  allCopied: (when: string): string => `Your workouts are saved to your MettleUp account automatically. Last saved: ${when}.`,
  notCopiedYet: 'Your workouts will be saved on MettleUp in a moment.',
  waiting: (n: number): string => `${n} ${n === 1 ? 'change is' : 'changes are'} waiting for the internet. They are saved by themselves when you are online.`,
  // R-942: changes wait for another reason than the internet (the server, a sign-in that just came back).
  notSavedYet: (n: number): string => `${n} ${n === 1 ? 'change is' : 'changes are'} not saved to your account yet. ${n === 1 ? 'It is' : 'They are'} safe on this phone, and MettleUp tries again by itself.`,
  // R-942: the server keeps refusing these; a person has to look.
  refusedWaiting: (n: number): string => `${n} ${n === 1 ? 'change' : 'changes'} could not be saved to your account. ${n === 1 ? 'It is' : 'They are'} safe on this phone. Please tell us in Settings, Help and feedback.`,
  // R-1132 D2 (R-947): longer than the account takes. A folder of routines is not in the spreadsheet: "item", no advice.
  tooLong: (t: TooLong): string => {
    const what = t.w === t.n ? 'workout' : 'item';
    const line = t.n === 1
      ? `1 ${what} is too long to save to your account. It stays on this phone only.`
      : `${t.n} ${what}s are too long to save to your account. They stay on this phone only.`;
    return t.w === t.n ? `${line} To keep a copy, use "Save my history" in Settings, "Save as a spreadsheet".` : line;
  },
  needsSignIn: 'Sign in again to keep saving your workouts on MettleUp.',
  // R-942 (owner's yes, 9 Dec 2026, board frame SignInAgain): Settings, Backup and restore after the sign-in was lost.
  signInAgainTitle: 'Sign in again',
  signInAgainBody:
    'Use the same phone number or Google account you used before. Your saved workouts are still in your account, and the workouts on this phone are safe.',
  // R-942 iPhone pictures (run 48253546964): no Google sign-in where it cannot run (iPhone), so name only the number.
  signInAgainBodyPhoneOnly:
    'Use the same phone number you used before. Your saved workouts are still in your account, and the workouts on this phone are safe.',
  // R-1057 S1 (15 Dec 2026): an account made with Sign in with Apple (iPhone) names only Apple.
  signInAgainBodyApple:
    'Use the same Apple account you used before. Your saved workouts are still in your account, and the workouts on this phone are safe.',
  // R-1057: the iPhone signs in with Apple or Google (the card for a member with no account yet).
  cardBodyIphone:
    'Sign in with Apple or Google to keep your workouts safe. MettleUp saves your workouts, routines and body weight to your account automatically. On a new phone, sign in again to bring them back.',
  appleSignIn: 'Continue with Apple',
  full: 'Your space on MettleUp is full, so new workouts stay on this phone only. Please tell us in Settings → "Help and feedback".',
  // R-1132 (D-14): the phone itself is full, so the app could not look at what changed.
  phoneFull:
    "Your phone's storage is full, so your newest changes are not saved to your account yet. Free some space on this phone, and MettleUp tries again by itself.",
  bringBack: 'Bring back my workouts',
  broughtBack: (workouts: number): string =>
    workouts === 0 ? 'Everything was already on this phone.' : `${workouts} ${workouts === 1 ? 'workout' : 'workouts'} brought back to this phone.`,
  /** R-1145: the bring-back stopped on the phone itself (not the internet, not our server). */
  bringBackFailed: 'Could not bring your workouts back. Try again in a few minutes.',
  signOut: 'Sign out',
  signOutTitle: 'Sign out of MettleUp?',
  signOutBody: 'Your workouts stay on this phone. New workouts are not saved on MettleUp until you sign in again.',
  deleteAccount: 'Delete my account',
  deleteTitle: 'Delete your MettleUp account?',
  // R-680: the account's saved copy is kept 7 days, then deleted permanently; said the same way as Start fresh.
  deleteBody: 'This deletes your MettleUp account. Everything saved in it is deleted permanently after 7 days. To get it back, write to contact@mettleup.fit within those 7 days. The workouts on this phone stay.',
  deleteConfirm: 'Delete account',
  // R-910 (owner approved, 5 Dec 2026): the 7-day hidden copy, the way back, the nightly backup (privacy notice 6 and 7).
  deleted:
    'We deleted your MettleUp account. We keep a hidden copy of your saved data for 7 days. To get it back, write to contact@mettleup.fit within those 7 days. After that we delete it for good, and our nightly backup can keep it for up to 7 more days. Your workouts stay on this phone. If you joined a gym, that gym keeps its own records about you.',
  deletedKeptSignIn:
    'We deleted your saved data on MettleUp, and we keep a hidden copy for 7 days. To get it back, write to contact@mettleup.fit within those 7 days. After that we delete it for good, and our nightly backup can keep it for up to 7 more days. Your sign-in stays because your gym uses it. Your workouts stay on this phone, and your gym keeps its own records about you.',
  /** Settings (Google and Apple). */
  otherPerson:
    'This phone has another person’s workouts. To use a different account, first erase this phone in Settings → "Erase or start over".',
  /** R-1132: the welcome, where the erase link stands under it (EraseForAnother.tsx). */
  otherPersonWelcome:
    'This phone has another person’s workouts. Sign in with that person’s account, or erase this phone below to use a different account.',
  finishWorkoutFirst: 'Finish your workout first, then try again.',
  signOutFailed: 'Could not sign out. Please try again.',
  welcomeAsk: 'Used MettleUp before? Sign in to bring your workouts back.',
  welcomeNothing: 'You are signed in. Nothing is saved yet, so answer the 3 questions to start.',
  demo: 'This phone has the demo data. Remove it first (Settings → "Erase or start over"), then try again.',
  notInThisVersion: 'Google sign-in is not ready in this version of the app yet.',
  /** R-339: the iPhone build has no Google sign-in yet (it needs an iPhone client id and Sign in with Apple). */
  notOnIphone: 'Google sign-in is not on iPhone yet. It comes in a later update.',
  noPlayServices: 'Google sign-in needs Google Play services, and this phone does not have it.',
  couldNotSignIn: 'Could not sign in with Google. Check your internet and try again.',
  /** R-1405: the last sentence of the delete question for a member with MettleUp Plus for life. */
  deleteLife: 'You also lose MettleUp Plus for life.',
  /** R-899 (Apple 5.1.1(v)): delete account on an iPhone with an Apple subscription running. Owner-approved words. */
  deleteAppleLine: 'Deleting your account does not stop your Apple subscription. Cancel it in your Apple Account settings, or Apple keeps charging you.',
  /** R-870: the same for a monthly or yearly plan paid in Google Play. */
  deleteGoogleLine: 'Deleting your account does not stop your Google Play subscription. Cancel it in Google Play, or Google keeps charging you.',
  // ios-store-review (Apple 5.1.1(v)): the delete questions. Each names the button of its own question.
  deleteAppleConfirm: 'When you tap "Delete account", Apple asks you to confirm, so we can also remove MettleUp from "Sign in with Apple".',
  deleteAppleConfirmErase: 'When you tap "Delete my account", Apple asks you to confirm, so we can also remove MettleUp from "Sign in with Apple".',
  deleteAppleConfirmUnder18: 'When you tap "Delete and continue", Apple asks you to confirm, so we can also remove MettleUp from "Sign in with Apple".',
  appleClosed: 'We did not delete your account because you closed Apple\'s screen. To delete it, tap "Delete my account" again and confirm with Apple.',
  appleLeftIphone:
    'We could not remove MettleUp from "Sign in with Apple". To remove it yourself, open iPhone Settings, tap your name, then "Sign-In & Security", then "Sign in with Apple", then MettleUp, and stop using it.',
  appleLeftAndroid:
    'Your account also uses "Sign in with Apple". To remove MettleUp from it, sign in at account.apple.com, open "Sign-In and Security", then "Sign in with Apple", then MettleUp, and stop using it.',
} as const;

/** The store that keeps charging after the account is deleted. */
export type PlanStore = 'apple' | 'google';

/**
 * R-870: the store of a monthly or yearly plan that runs, by the kept record (it names the store that sold it, not the
 * phone), or null: no plan, a plan for life, or buying is off (`live`). PURE.
 */
export function runningPlanStore(bought: { option: string; store?: 'apple' | null } | null, live: boolean): PlanStore | null {
  if (!live || !bought || bought.option === 'lifetime') return null;
  return bought.store === 'apple' ? 'apple' : 'google';
}

/** R-870: the line that says the store goes on, or null. PURE. */
export function planGoesOnLine(store: PlanStore | null): string | null {
  return store === 'apple' ? ACCOUNT_WORDS.deleteAppleLine : store === 'google' ? ACCOUNT_WORDS.deleteGoogleLine : null;
}

/**
 * R-899, R-870: the delete-account question's body; for an account made with Apple on an iPhone (`appleAccount`), what Apple
 * asks next; with a monthly or yearly plan running (`store`, runningPlanStore), that store's line after it. R-1405: `life` =
 * the member has MettleUp Plus for life; its line comes at the end. PURE.
 */
export function deleteAccountBody(store: PlanStore | null, life: boolean = false, appleAccount: boolean = false): string {
  return [ACCOUNT_WORDS.deleteBody, appleAccount ? ACCOUNT_WORDS.deleteAppleConfirm : null, planGoesOnLine(store), life ? ACCOUNT_WORDS.deleteLife : null].filter(Boolean).join(' ');
}

/** After a delete that left MettleUp's link at Apple: how she removes it, on this phone. PURE. */
export function appleLeftLine(iphone: boolean): string {
  return iphone ? ACCOUNT_WORDS.appleLeftIphone : ACCOUNT_WORDS.appleLeftAndroid;
}

/** R-1132: the refusal ("This phone has another person’s workouts. ...") for a phone that holds no workout. PURE. */
export function otherPersonNoWorkouts(words: string): string {
  return words.replace('another person’s workouts', 'another person’s data');
}

/** R-1132: the refusal on a welcome screen that shows the erase link under it. PURE. */
export function welcomeRefusal(noWorkouts: boolean): string {
  return noWorkouts ? otherPersonNoWorkouts(ACCOUNT_WORDS.otherPersonWelcome) : ACCOUNT_WORDS.otherPersonWelcome;
}

/** The line under "Signed in as…": what is waiting, or when the workouts were last saved. PURE. */
export function copyStatusLine(
  s: { waiting: number; lastAt: number | null; needsSignIn: boolean; full: boolean; reason?: 'offline' | 'signed-out' | 'server' | 'refused' | null; tooLong?: TooLong | null; mergePending?: 'offline' | 'soon' | null; scanFailed?: 'full' | 'other' | null } | null,
  when: (ms: number) => string,
): string {
  if (!s) return ACCOUNT_WORDS.notCopiedYet;
  if (s.needsSignIn) return ACCOUNT_WORDS.needsSignIn;
  if (s.full) return ACCOUNT_WORDS.full;
  if (s.scanFailed === 'full') return s.lastAt ? `${ACCOUNT_WORDS.phoneFull} Last saved: ${when(s.lastAt)}.` : ACCOUNT_WORDS.phoneFull;
  if (s.waiting > 0) {
    // R-942: the internet is named only when the internet was the reason; the last save is said too.
    const line =
      s.reason === 'offline' ? ACCOUNT_WORDS.waiting(s.waiting) : s.reason === 'refused' ? ACCOUNT_WORDS.refusedWaiting(s.waiting) : ACCOUNT_WORDS.notSavedYet(s.waiting);
    return s.lastAt ? `${line} Last saved: ${when(s.lastAt)}.` : line;
  }
  if (s.mergePending) {
    // R-1132: what is new here waits for the saved copy to come back; how much is not known, so no count and no "saved".
    const line = s.mergePending === 'offline' ? bringBackFailureWords('offline') : ACCOUNT_WORDS.notCopiedYet;
    return s.lastAt ? `${line} Last saved: ${when(s.lastAt)}.` : line;
  }
  // R-1132 (D-14): the app could not look at what changed, so it never says "saved".
  if (s.scanFailed === 'other') return s.lastAt ? `${ACCOUNT_WORDS.notCopiedYet} Last saved: ${when(s.lastAt)}.` : ACCOUNT_WORDS.notCopiedYet;
  if (s.tooLong) {
    const line = ACCOUNT_WORDS.tooLong(s.tooLong);
    return s.lastAt ? `${line} Last saved: ${when(s.lastAt)}.` : line;
  }
  return s.lastAt ? ACCOUNT_WORDS.allCopied(when(s.lastAt)) : ACCOUNT_WORDS.notCopiedYet;
}

/** A failure in the member's words. PURE. */
export function copyFailureWords(f: SendFailure | 'demo'): string {
  switch (f) {
    case 'demo':
      return ACCOUNT_WORDS.demo;
    case 'signed-out':
      return ACCOUNT_WORDS.needsSignIn;
    case 'full':
      return ACCOUNT_WORDS.full;
    case 'not-ready':
      return 'Saving workouts on MettleUp is not switched on yet. Your workouts are safe on this phone.';
    case 'refused':
      return 'Something on this phone could not be saved on MettleUp. Your workouts are safe here. Please try again later.';
    case 'offline':
    default:
      return 'Could not reach MettleUp. Your workouts are safe on this phone. Check your internet, or try again in a few minutes.';
  }
}

/** A bring-back that failed. The phone can be new and empty, so the line never says that the workouts are on it (R-1145). PURE. */
export function bringBackFailureWords(f: SendFailure | 'demo'): string {
  if (f === 'offline') return 'Could not reach MettleUp to bring your workouts back. Check your internet, or try again in a few minutes.';
  return copyFailureWords(f);
}

/** An error the member reads (`message`) with the technical reason kept for the log only. */
export class AccountError extends Error {
  readonly detail: string;
  constructor(words: string, detail: string) {
    super(words);
    this.name = 'AccountError';
    this.detail = detail;
  }
}

/**
 * R-1057 S1: the "Sign in again" line names the way the stored account was made with: a phone-number account names
 * only the number, an Apple account only Apple, anything else the number or Google (the R-942 board words). PURE.
 */
export function signInAgainWords(way: 'google' | 'apple' | 'phone' | null): string {
  if (way === 'phone') return ACCOUNT_WORDS.signInAgainBodyPhoneOnly;
  if (way === 'apple') return ACCOUNT_WORDS.signInAgainBodyApple;
  return ACCOUNT_WORDS.signInAgainBody;
}

/** R-1057 S1: the stored account's way in (older accounts have none: a phone ending means a phone-number account). PURE. */
export function storedWay(account: { way?: 'google' | 'apple' | 'phone'; phoneEnd?: string | null } | null): 'google' | 'apple' | 'phone' | null {
  if (!account) return null;
  if (account.way) return account.way;
  return account.phoneEnd ? 'phone' : null;
}
