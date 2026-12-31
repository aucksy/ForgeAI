/**
 * R-319 item 5 (owner, 4 Nov 2026: "Erase all data ... simply states that all your data will be
 * removed from this device. But is it expected to also remove their data from our servers? And if
 * they are using Google Drive backup ... should we tell them that it will not delete it from
 * there?"). "Erase all data" now says plainly where the member's data lives and what goes:
 *   - signed in to a MettleUp account: a choice — this phone only (the copy on MettleUp stays and
 *     comes back at the next sign-in), or this phone AND the account (the same delete as Settings →
 *     Backup → "Delete my account", done first, so nothing is erased if it fails);
 *   - Google Drive still linked on this phone: the backup file in Drive stays, and the line says so.
 *     R-320: Drive backup is no longer offered, so this line (and "Google Drive links" in what goes)
 *     shows only while a Drive link still exists (backupStore.driveUsedOnThisPhone);
 *   - neither: the one question as before. Health Connect and the gym keep their lines. PURE.
 *
 * R-680 (owner, 29 Nov 2026): the two choices are "Start over on this phone" and "Delete my account", each with one
 * plain line. Delete keeps the saved copy 7 days, then deletes it permanently, and says so (main chat's pick
 * overnight, owner to review). A result line never names a step or what was left: a failure says only
 * "Something went wrong." with a "Try again" button (G5 feel review round 2, 30 Nov 2026: the line no longer
 * says "Please try again." too, since the button already does).
 */
import { planGoesOnLine, type PlanStore } from '@/cloud/accountWords';

export type EraseScope = 'phone' | 'phone-and-account';

/** Said the same way on Start fresh (restoreAsk) and on both "Delete my account" pop-ups. */
export const KEPT_7_DAYS = 'is deleted permanently after 7 days. To get it back, write to contact@mettleup.fit within those 7 days.';

export const ERASE_WORDS = {
  title: 'Erase all data?',
  confirm: 'Erase everything',
  chooseTitle: 'What do you want to do?',
  startOver: 'Start over on this phone',
  startOverSub: 'It clears this phone. Your workouts stay saved in your MettleUp account for when you sign in again.',
  deleteAccount: 'Delete my account',
  // R-910 (owner approved, 5 Dec 2026): a hidden copy is kept 7 days, so not "everything".
  deleteAccountSub: 'This choice deletes your MettleUp account and clears this phone. You can get your saved data back within 7 days if you write to us.',
  cancel: 'Cancel',
  startOverTitle: 'Start over on this phone?',
  startOverConfirm: 'Start over',
  deleteTitle: 'Delete your account?',
  deleteConfirm: 'Delete my account',
  what: 'This erases from this phone: every workout, record, routine, body entry, photo and video,',
  stillSaved: 'Your workouts are still saved in your MettleUp account. Sign in again to get them back.',
  mediaNotSaved: 'Progress photos, videos and meals are not saved in your MettleUp account, so signing in will not bring them back.',
  unsent: 'Some of your latest changes are not saved to your account yet. Connect to the internet first, or they will be lost.',
  deleteWarn: `This deletes your MettleUp account. Everything saved in it ${KEPT_7_DAYS}`,
  neverSaved: 'Your workouts are not saved in a MettleUp account, so we cannot bring them back.',
  // R-917 fresh eyes (6 Dec 2026, ue-01): never a dead end; the backup file lives on Settings -> Backup and restore.
  keepCopyFirst: 'To save a backup file first, tap Cancel, then go to Settings, Backup and restore.',
  gymRecords: 'Your gym keeps its own records of your membership and visits.',
  driveStays: 'Your backup file in Google Drive stays. Delete it in Google Drive if you want it gone.',
  healthConnect: 'Workouts already sent to Health Connect stay there. You can remove them in Health Connect.',
  doneStartOver: 'This phone is cleared.',
  doneDelete: 'Your account is deleted.',
  // R-704 (approval item 16): the owner's own words, 29 Nov 2026.
  doneErase: 'Everything erased.',
  failed: 'Something went wrong.',
  accountNotDeleted: 'Your account was not deleted. Check your internet and try again.',
  tryAgain: 'Try again',
} as const;

/** Signed in to a MettleUp account: the member chooses; otherwise the one question as before. */
export function eraseNeedsChoice(signedIn: boolean): boolean {
  return signedIn;
}

/**
 * What the phone part of the erase removes, in one line. Names the Drive link only while there is one (R-320).
 * R-680 fix 4 then fix 6 (G5 fresh eyes, 30 Nov 2026): never "your gym link". A solo member has none, and a gym
 * member already read "You will leave <gym>." first, so naming the link again said the same thing twice.
 */
export function erasePhoneWhat(withCoach: boolean, driveLinked = false): string {
  const links = driveLinked ? 'your Google Drive link' : '';
  const extra = [withCoach ? 'your AI keys' : '', links].filter(Boolean).map((x) => `${x}, `).join('');
  return `${ERASE_WORDS.what} ${extra}and your settings. The app will be like new.`;
}

/**
 * R-680 fix 1 and 2 (G5 pictures, 30 Nov 2026): the erase card says ONE thing at a time. Before, the done line
 * showed while "Erasing…" and both grey lines were still there (four messages at once), and after a failure the
 * grey lines ("Deletes everything…", "Your training is stored on this phone.") read as false. PURE.
 */
export type EraseCardState = 'normal' | 'erasing' | 'done' | 'failed';

export function eraseCardState(s: { erasing: boolean; done: boolean; failed: boolean }): EraseCardState {
  if (s.done) return 'done';
  if (s.erasing) return 'erasing';
  if (s.failed) return 'failed';
  return 'normal';
}

/**
 * What each state shows. `link`: "Erase all data" (its label says "Erasing…" while erasing). `captions`: the two
 * grey lines, the second one also the hidden demo switch (normal state only). `demo`: the demo badge and "Remove
 * demo data". The failure state adds only the owner's line and "Try again" (no word about what is left).
 */
export function eraseCardShows(state: EraseCardState): { link: boolean; captions: boolean; demo: boolean } {
  if (state === 'done') return { link: false, captions: false, demo: false };
  if (state === 'erasing') return { link: true, captions: false, demo: false };
  if (state === 'failed') return { link: true, captions: false, demo: true };
  return { link: true, captions: true, demo: true };
}

/** The short line shown for about a second after everything finished, before the welcome screen. */
export function eraseDoneLine(scope: EraseScope | null): string {
  if (scope === 'phone') return ERASE_WORDS.doneStartOver;
  if (scope === 'phone-and-account') return ERASE_WORDS.doneDelete;
  return ERASE_WORDS.doneErase;
}

/**
 * R-704 (approval item 16, point 1): after a full erase the first screen (the intro, then the welcome) shows the
 * done line in a short bar. Its clock starts at the erase, so a redrawn first screen (the look goes back to
 * Automatic right after the erase, which redraws the app) shows only the time left. Held in memory only.
 */
export const ERASED_NOTE_MS = 5000;
export interface ErasedNote {
  line: string;
  until: number;
}
/** How long the bar still shows, in ms (0 = not at all). PURE. */
export function erasedNoteLeft(note: ErasedNote | null | undefined, now: number): number {
  if (!note || !note.line) return 0;
  return Math.max(0, note.until - now);
}

/**
 * The final confirm's body for one choice. `scope` null = not signed in (the old single question).
 * Delete: the account line first, then (R-870) the store whose monthly or yearly plan goes on. Then the gym the member leaves (and, on Delete, that the gym keeps its own
 * records). Then what goes from the phone; Start over: still saved, photos and meals that do not come back, changes
 * not sent yet; not signed in and never saved: cannot bring them back. Then the Drive file and Health Connect.
 */
export function eraseConfirmBody(opts: {
  scope: EraseScope | null;
  withCoach: boolean;
  driveUsed: boolean;
  healthConnectUsed: boolean;
  gymNote: string;
  hasMedia?: boolean;
  unsent?: boolean;
  neverSaved?: boolean;
  /** R-870: the store of a plan that deleting does not stop; said only when the account goes too. */
  planStore?: PlanStore | null;
}): string {
  const lines: string[] = [];
  if (opts.scope === 'phone-and-account') {
    lines.push(ERASE_WORDS.deleteWarn);
    const goesOn = planGoesOnLine(opts.planStore ?? null);
    if (goesOn) lines.push(goesOn);
  }
  // R-680 fix 5 (G5 pictures): leaving the gym is the news, so it comes first (after the account line on Delete).
  if (opts.gymNote) {
    lines.push(opts.gymNote);
    if (opts.scope === 'phone-and-account') lines.push(ERASE_WORDS.gymRecords);
  }
  lines.push(erasePhoneWhat(opts.withCoach, opts.driveUsed));
  if (opts.scope === 'phone') {
    lines.push(ERASE_WORDS.stillSaved);
    if (opts.hasMedia) lines.push(ERASE_WORDS.mediaNotSaved);
    if (opts.unsent) lines.push(ERASE_WORDS.unsent);
  }
  const cannotComeBack = opts.scope === null && opts.neverSaved && !opts.driveUsed;
  if (cannotComeBack) lines.push(ERASE_WORDS.neverSaved);
  if (opts.driveUsed) lines.push(ERASE_WORDS.driveStays);
  if (opts.healthConnectUsed) lines.push(ERASE_WORDS.healthConnect);
  if (cannotComeBack) lines.push(ERASE_WORDS.keepCopyFirst);
  return lines.join(' ');
}
