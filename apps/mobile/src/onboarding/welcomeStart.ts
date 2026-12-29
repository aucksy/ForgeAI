/**
 * R-131 (owner, 25 Oct 2026: "create three organized sections... I just want the user onboarding very
 * well organized and simple"): the words of the welcome's first view, and its pure helpers. Written with
 * the member-words skill; Gemini's second opinion gave the two questions ("Do you train at a gym?") and
 * the plainer replace warning. PURE.
 */
import { accountOffered } from '@/cloud/accountGate';
import { googleSignInHere } from '@/cloud/googleHere';
import { onIphone } from '@/lib/onIphone';

export const START_WORDS = {
  // R-273 / R-277 (owner, 1-2 Nov 2026): one hero screen. Approved words from the design canvas
  // (HgYB2U7cdYHvAJRRExDDSV): the headline, the line under it and the four ways in.
  title: 'Get stronger every week',
  sub: 'Log every set at the gym. See what you lifted the previous time.',
  googleButton: 'Continue with Google',
  // R-910 (owner approved, 5 Dec 2026): the privacy notice promises that before sign-in the app says body weight is saved.
  accountLine:
    'Signing in makes a MettleUp account that saves your workouts, routines, body weight and measurements. They come back when you sign in on a new phone.',
  joinGym: 'Join my gym',
  bringWorkouts: 'Bring workouts',
  useWithout: 'Use without an account',
  looking: 'Checking your Google Drive for a backup…',
  restoreButton: 'Restore my backup',
  notNow: 'Not now',
  nothing: 'No MettleUp backup in your Google Drive yet. Tap Next to set up the app.',
  /** After Google: on to the 3 setup questions. */
  next: 'Next',
  restoring: 'Bringing back your backup…',
  otherAccount: 'Use another Google account',
  // "Join my gym" screen.
  gymTitle: 'Join your gym',
  /** J3: under "Join your gym" for a signed-in member with no gym: the setup questions. */
  noGym: 'Continue without a gym',
  gymBody: "Check in, see your membership and get your trainer's plan.",
  scanTitle: 'Scan the poster at your gym',
  scanHint: 'It is on the wall near the front desk',
  orType: 'or type the gym code',
  codeLabel: 'Gym code',
  // "Bring workouts" screen.
  bringTitle: 'Bring your workouts',
  bringBody: 'Keep every set you logged before. Your history and best lifts come with it.',
  fromHevy: 'From Hevy',
  fromHevyHint: 'Export a file in Hevy. Pick it after 3 quick questions',
  fromStrong: 'From Strong',
  fromStrongHint: 'Export a file in Strong. Pick it after 3 quick questions',
  fromBackup: 'A MettleUp backup',
  fromBackupHint: 'A backup file saved on this phone',
  /** Only in a build whose Google button looks in the member's Google Drive (WelcomeGoogle goDrive). */
  driveNote: 'Saved a backup to Google Drive? Go back and tap Continue with Google to find it.',
  /** R-715: iPhone has no Google sign-in, so a Google Drive backup cannot be reached there. */
  driveNoteIphone:
    'Is your backup on Google Drive? On your old phone, open MettleUp and go to Settings > Backup and restore > Download my data. Send that file to this iPhone, then tap "A MettleUp backup" above.',
  /** The title of the backup-file view (also the Settings row's name). */
  restoreFile: 'Restore from a backup',
  replaceTitle: 'Replace the workouts on this phone?',
  replaceConfirm: 'Replace',
} as const;

/** "20 Oct 2026" from an ISO time; '' when it cannot be read. PURE. */
export function backupDay(iso: string): string {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

/** "We found your backup from 20 Oct 2026 with 412 workouts. Bring it back to this phone?" PURE. */
export function foundBackupLine(modifiedTime: string, workouts: number | null): string {
  const day = backupDay(modifiedTime);
  const from = day ? ` from ${day}` : '';
  const count = workouts == null ? '' : ` with ${workouts} ${workouts === 1 ? 'workout' : 'workouts'}`;
  return `We found your backup${from}${count}. Bring it back to this phone?`;
}

/** The replace warning when this phone already holds workouts (kept after "Remove demo data"). PURE. */
export function replaceBody(workouts: number): string {
  return workouts === 1
    ? 'The 1 workout on this phone is deleted and your backup takes its place.'
    : `The ${workouts} workouts on this phone are deleted and your backup takes their place.`;
}

/** Said when a backup came back but held no profile: the welcome stays up for the name. */
export const RESTORED_NO_PROFILE = 'Your workouts are back. Tap Next and add your name to carry on.';

/** The start view's line when workouts are kept on this phone (after "Remove demo data"). PURE. */
export function keptWorkoutsLine(n: number): string {
  return `Your ${n} workout${n === 1 ? ' is' : 's are'} still here. Tap "${START_WORDS.useWithout}" and add your details to carry on.`;
}

/**
 * After a welcome restore (even one whose tidy-up failed): 'open' when the app now opens on the backup,
 * else 'needs-name' — the welcome must stop waiting and say RESTORED_NO_PROFILE (UAT 1 Nov 2026: the
 * tidy-up path left the start view held with a spinning button for good). PURE.
 */
export function welcomeRestoreOutcome(status: string): 'open' | 'needs-name' {
  return status === 'ready' ? 'open' : 'needs-name';
}

/** R-1346: a tap on "Load demo data instead" when own data came to the phone since the page was drawn. */
export const DEMO_OVER_OWN_DATA = 'This phone already has your own data. The demo would delete it, so it did not load.';

/** A way in on the welcome's first screen. */
export type StartButton =
  | 'phone'
  | 'otherWays'
  | 'google'
  | 'useWithout'
  | 'joinGym'
  | 'bringWorkouts'
  | 'useWithoutLink'
  | 'demo'
  /** R-917: the orange "Join my gym" (scan the poster or type the gym code), first. */
  | 'joinGymMain';

/**
 * Which ways in the first screen shows, top to bottom. PURE.
 * R-587 (owner, 15 Nov 2026: "the only option that they should see is the phone number login, and other options may
 * be hidden"): with the phone sign-in on, only "Continue with phone number" and the "Other ways to start" link; the
 * link opens every other way (Google when this build can sign in, Join my gym, Bring workouts, Use without an
 * account, the demo). `others` is open too when this phone keeps its own workouts (after "Remove demo data"): that
 * member is not new and is told to tap "Use without an account". Off: the R-277 screen exactly as before.
 * R-1346: no demo while the phone holds anything of the member's own (`ownData`), because the demo deletes it.
 */
export function startButtons(i: { phoneOn: boolean; others: boolean; googleShown: boolean; ownData: boolean }): StartButton[] {
  const demo: StartButton[] = i.ownData ? [] : ['demo'];
  const rest: StartButton[] = ['joinGym', 'bringWorkouts'];
  if (!i.phoneOn) return [i.googleShown ? 'google' : 'useWithout', ...rest, ...(i.googleShown ? (['useWithoutLink'] as const) : []), ...demo];
  // R-917 (owner-approved prototype "welcomeMain", 5 Dec 2026): "Join my gym" first, then "Other ways to start" (the
  // rest, unchanged). L9 (onboarding-signup-fixes D11, owner yes 17 Dec 2026): no returning-member link.
  if (!i.others) return ['joinGymMain', 'otherWays'];
  return ['joinGymMain', ...(i.googleShown ? (['google'] as const) : []), 'bringWorkouts', 'useWithoutLink', ...demo];
}

/**
 * R-910: the "Signing in makes a MettleUp account ..." line under the first screen's buttons. Only where a button
 * that signs in to a MettleUp account shows: the phone button, or the Google button when it signs in to an account
 * (`googleMakesAccount` = accountOffered); never under a Google button that only restores a Drive backup, and never on
 * a build that cannot sign in. PURE.
 */
export function accountLineShown(shown: readonly StartButton[], googleMakesAccount: boolean): boolean {
  return shown.includes('phone') || (shown.includes('google') && googleMakesAccount);
}

/**
 * Is the welcome's Google section shown at all? PURE. R-715 (30 Nov 2026): never on iPhone. App Review
 * rule 4.8 asks for Sign in with Apple beside any third-party sign-in, so the iPhone build starts with
 * phone sign-in only; Android is unchanged.
 */
export function welcomeGoogleShown(
  i: { driveReady: boolean; configured: boolean; inGym: boolean; gymCodeWaiting: boolean },
  iphone: boolean = onIphone(),
): boolean {
  if (!googleSignInHere(iphone)) return false;
  return i.driveReady || accountOffered({ configured: i.configured, inGym: i.inGym, gymCodeWaiting: i.gymCodeWaiting });
}
