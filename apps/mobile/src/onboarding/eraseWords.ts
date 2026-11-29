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
 * "Something went wrong. Please try again." with "Try again".
 */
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
  deleteAccountSub: 'It deletes your MettleUp account and everything saved in it. It also clears this phone.',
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
  gymRecords: 'Your gym keeps its own records of your membership and visits.',
  driveStays: 'Your backup file in Google Drive stays. Delete it in Google Drive if you want it gone.',
  healthConnect: 'Workouts already sent to Health Connect stay there. You can remove them in Health Connect.',
  doneStartOver: 'This phone is cleared.',
  doneDelete: 'Your account is deleted.',
  doneErase: 'Everything is erased.',
  failed: 'Something went wrong. Please try again.',
  accountNotDeleted: 'Your account was not deleted. Check your internet and try again.',
  tryAgain: 'Try again',
} as const;

/** Signed in to a MettleUp account: the member chooses; otherwise the one question as before. */
export function eraseNeedsChoice(signedIn: boolean): boolean {
  return signedIn;
}

/** What the phone part of the erase removes, in one line. Names the Drive link only while there is one (R-320). */
export function erasePhoneWhat(withCoach: boolean, driveLinked = false): string {
  const links = driveLinked ? 'your gym and Google Drive links' : 'your gym link';
  return `${ERASE_WORDS.what} ${withCoach ? 'your AI keys, ' : ''}${links}, and your settings. The app will be like new.`;
}

/** The short line shown for about a second after everything finished, before the welcome screen. */
export function eraseDoneLine(scope: EraseScope | null): string {
  if (scope === 'phone') return ERASE_WORDS.doneStartOver;
  if (scope === 'phone-and-account') return ERASE_WORDS.doneDelete;
  return ERASE_WORDS.doneErase;
}

/**
 * The final confirm's body for one choice. `scope` null = not signed in (the old single question).
 * Delete: the account line first. Then what goes from the phone; Start over: still saved, photos and meals that
 * do not come back, changes not sent yet; not signed in and never saved: cannot bring them back. Then the Drive
 * file, Health Connect, the gym (and, on Delete, that the gym keeps its own records).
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
}): string {
  const lines: string[] = [];
  if (opts.scope === 'phone-and-account') lines.push(ERASE_WORDS.deleteWarn);
  lines.push(erasePhoneWhat(opts.withCoach, opts.driveUsed));
  if (opts.scope === 'phone') {
    lines.push(ERASE_WORDS.stillSaved);
    if (opts.hasMedia) lines.push(ERASE_WORDS.mediaNotSaved);
    if (opts.unsent) lines.push(ERASE_WORDS.unsent);
  }
  if (opts.scope === null && opts.neverSaved && !opts.driveUsed) lines.push(ERASE_WORDS.neverSaved);
  if (opts.driveUsed) lines.push(ERASE_WORDS.driveStays);
  if (opts.healthConnectUsed) lines.push(ERASE_WORDS.healthConnect);
  if (opts.gymNote) {
    lines.push(opts.gymNote);
    if (opts.scope === 'phone-and-account') lines.push(ERASE_WORDS.gymRecords);
  }
  return lines.join(' ');
}
