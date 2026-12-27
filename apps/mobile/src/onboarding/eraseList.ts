/**
 * R-632: the phone's list of where a person's data lives, and what "Erase all data" does with each place.
 * PURE data, no app code imported. Each entry names its row in docs/legal/data-flows.json (R-631), so the
 * phone list and the privacy list never drift apart. The design note is docs/designs/R-632.md, section 9.
 *
 * The rule: after an erase the phone is a fresh install. Every saved key the app owns goes (the last erase
 * step, "saved-keys"), except the few below, each kept for a reason that protects the person or their money.
 * test/onboarding/eraseCoverage.test.ts seeds every key the app's source uses and checks only these remain.
 */

/** A place kept on purpose, with why and its data-flows row. */
export interface KeptPlace {
  why: string;
  flow: string;
}

/** The pop-up address still to drop after an erase with no internet: the erase date only, nothing about the person. */
export const PUSH_FORGET_KEY = 'mettleup-push-forget';
/** R-680: the erase steps that still failed after Try again (and the old file names of a file step), kept until they finish. */
export const ERASE_LEFT_KEY = 'mettleup-erase-left';

/** Saved keys the erase keeps. Everything else with an app prefix goes. */
export const KEPT_STORAGE_KEYS: Readonly<Record<string, KeptPlace>> = {
  'mettleup-member-plan': {
    why: "the free month's first day only (forgetOnErase clears the rest), so a free month is not given twice",
    flow: 'phone-local-db',
  },
  'forgeai-gym-leave-pending': {
    why: 'a gym leave that could not be sent offline: the gym must still be told the member left',
    flow: 'phone-local-db',
  },
  'forgeai-widget-token': { why: "the home-screen widget's own key; nothing about the person", flow: 'phone-local-db' },
  [PUSH_FORGET_KEY]: { why: 'the date of an offline erase, until the pop-up address is dropped', flow: 'member-push-token' },
  'mettleup-qa-play-stand-in': { why: "test builds only: the made-up answer of Google Play, which an erase cannot change either", flow: 'none (test builds only)' },
  [ERASE_LEFT_KEY]: { why: 'the erase steps still to finish, and the old file names they delete; nothing about the person', flow: 'phone-local-db' },
};

/** Keys the app owns: every key it writes starts with one of these. */
export const APP_KEY_PREFIX = /^(?:forgeai|mettleup)/i;

/**
 * The sign-in session the cloud library keeps (cloud/address.ts sessionKey: `sb-<ref>-auth-token`, plus its
 * `-code-verifier` and `-user` keys). It has no app prefix. Signed out already by the sign-in steps; this
 * catches a sign-out that failed offline (data-flows row member-google-sign-in).
 */
export const SESSION_KEY = /^sb-[a-z0-9]+-auth-token(?:-code-verifier|-user)?$/i;

/** PURE. Does the last erase step remove this saved key? Never another library's key. */
export function erasesSavedKey(key: string): boolean {
  if (Object.prototype.hasOwnProperty.call(KEPT_STORAGE_KEYS, key)) return false;
  return APP_KEY_PREFIX.test(key) || SESSION_KEY.test(key);
}

/** Folders in the app's documents folder the erase keeps, and why. Every other folder of the member's is deleted. */
export const KEPT_FOLDERS: Readonly<Record<string, KeptPlace>> = {
  'SQLite/': { why: 'the database itself, emptied by the erase', flow: 'phone-local-db' },
  // On the iPhone this folder stands in the caches folder (R-1295); the erase keeps it there too.
  'exercise-clips/': { why: "the app's own library clips, the same for everyone", flow: 'none (app files)' },
};

/**
 * R-1295: the note of which clips were opened, and when. That is the member's, so the erase takes it out of the kept
 * folder, on Android (documents folder) and on the iPhone (caches folder). The same file as OPENED_FILE in clipCache.ts.
 */
export const CLIP_TIMES_FILE = 'exercise-clips/_opened.json';

/**
 * The copy a restore keeps for "Undo the last restore" (store/backupStore.ts), in the documents folder. The erase's
 * "exports" step deletes it by its name (isExportFile); loading the sample data deletes it by itself (R-1132).
 */
export const RESTORE_COPY_FILE = 'forgeai-before-restore.json';

/**
 * The member's photo folders in the documents folder, deleted by the "progress-photos" step.
 * R-917 (F325): `profile-backup/` holds the Profile photo's small backup copy.
 */
export const PHOTO_FOLDERS = ['progress-photos/', 'photo-backup/', 'profile-photo/', 'profile-backup/'] as const;
