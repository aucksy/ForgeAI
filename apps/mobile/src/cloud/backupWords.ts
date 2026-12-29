/**
 * Plain words for every Google Drive backup and restore problem (audit C9-8 to C9-14).
 *
 * Before, the Backup screen showed whatever was thrown: Google's raw sign-in text, "Drive request
 * failed (403)" with 140 characters of Google's JSON, or a SQLite message. Now a member only ever
 * reads a sentence written here, each with a next step; the technical detail goes to the log
 * (`[ForgeErr]`), where a developer can read it.
 *
 * PURE (no native imports), so the words are tested without a phone.
 */

/** An error whose message is plain words, safe to show a member as it is. */
export class PlainError extends Error {}

/**
 * 16 Oct 2026 review: the restore DID replace this phone's data, but a small step after it (taking
 * the demo badge off, say) failed. Before, the member read "Could not restore. Nothing was
 * changed." Its words say what is true; the Backup screen treats it as a restore.
 */
export class RestoredUntidyError extends PlainError {
  constructor() {
    super('Restored. Your history is back on this phone, but one small last step didn’t finish. Close MettleUp and open it again to finish it.');
  }
}

/** R-1153: one restore at a time. The first one goes on; the second changes nothing. */
export class RestoreRunningError extends PlainError {
  constructor() {
    super('Your backup is still being restored. Wait a minute, then try again.');
  }
}

/** A Google Drive problem. Its message is plain words; `detail` is the developer text (logged). */
export class DriveError extends PlainError {
  constructor(
    message: string,
    readonly detail?: string,
  ) {
    super(message);
    if (detail) console.warn(`[ForgeErr] drive: ${detail}`);
  }
}

/** Drive backup can't work in this build (no Google client, or the build's key isn't registered). */
export const DRIVE_NOT_IN_THIS_VERSION =
  'Google Drive backup isn’t working in this version of MettleUp. For now, keep a copy with Save my history (Settings → Save as a spreadsheet), and tell us in Settings → "Help and feedback".';

/** R-339: the iPhone build has no Google sign-in yet, so no Drive backup either. */
export const DRIVE_NOT_ON_IPHONE =
  'Google Drive backup is not on iPhone yet. It comes in a later update. For now, keep a copy with Settings → Save as a spreadsheet.';

export const DRIVE_NO_INTERNET = 'Couldn’t reach Google Drive. Check your internet and try again.';

/** The two buttons are on Settings, "Backup and restore" (components/settings/BackupCard.tsx). */
export const DRIVE_SIGN_IN_AGAIN =
  'Google Drive needs you to sign in again. Go to Settings → "Backup and restore". Tap "Unlink Google Drive", then "Find my Drive backup".';

/** R-1145: the welcome has no Settings, so these two lines are its own. */
export const DRIVE_SIGN_IN_AGAIN_WELCOME = 'Sign in with Google again, and we look for your backup.';
export const DRIVE_NOT_IN_THIS_VERSION_WELCOME =
  'Google Drive does not work in this version of MettleUp. For help with your backup, write to contact@mettleup.fit.';

/** A Drive web reply that was not OK → the member's words. PURE. */
export function driveStatusWords(status: number, body: string): string {
  const b = body.toLowerCase();
  if (status === 507 || b.includes('storagequotaexceeded') || b.includes('quotaexceeded')) {
    return 'Your Google Drive is full. Free some space in Drive, then tap Back up now.';
  }
  if (status === 429 || b.includes('ratelimitexceeded')) {
    return 'Google Drive is busy right now. Wait a minute, then try again.';
  }
  if (status === 401 || status === 403) return DRIVE_SIGN_IN_AGAIN;
  return DRIVE_NO_INTERNET;
}

/** R-1301: a backup that cannot be read, from Drive or from a file; found before anything is written. */
export const DAMAGED_BACKUP: string ='That backup file is damaged, so it can’t be restored. Make a new backup with Back up now.';

/** A backup file this version can't read → words with a next step. PURE. */
export function backupVersionWords(backupVersion: unknown, appVersion: number, os: 'android' | 'ios' = 'android'): string | null {
  if (typeof backupVersion !== 'number' || !Number.isFinite(backupVersion)) {
    return 'That backup file is damaged, so it can’t be restored. Make a new backup with Back up now.';
  }
  // Older backups restore: every column added since comes back empty (see snapshot.ts).
  if (backupVersion <= appVersion) return null;
  // R-715: name the store this phone really has.
  return `This backup was made by a newer MettleUp. Update MettleUp from the ${os === 'ios' ? 'App Store' : 'Play Store'}, then restore again.`;
}

/**
 * What the Backup screen shows for a thrown error: a PlainError's own words, otherwise the fixed
 * `fallback` (the raw text, which can be SQLite's or a file error, goes to the log). PURE apart
 * from the log line.
 */
export function shownBackupError(e: unknown, fallback: string, what: string): string {
  if (e instanceof PlainError) return e.message;
  console.warn(`[ForgeErr] backup: ${what} failed`, e);
  return fallback;
}

/** shownBackupError for the welcome. `signInAgain`: Google wants a new sign-in, so its button has to be there. */
export function welcomeDriveError(e: unknown, fallback: string, what: string): { words: string; signInAgain: boolean } {
  if (e instanceof PlainError && e.message === DRIVE_SIGN_IN_AGAIN) return { words: DRIVE_SIGN_IN_AGAIN_WELCOME, signInAgain: true };
  if (e instanceof PlainError && e.message === DRIVE_NOT_IN_THIS_VERSION) return { words: DRIVE_NOT_IN_THIS_VERSION_WELCOME, signInAgain: false };
  return { words: shownBackupError(e, fallback, what), signInAgain: false };
}
