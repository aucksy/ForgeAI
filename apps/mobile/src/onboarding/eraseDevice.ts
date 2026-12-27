/**
 * "Erase all data" beyond the database (Phase 1 — DS-13, EX-04, SH-14, AI-14, PH-05).
 *
 * Erase means a fresh install: the next person to use this phone inherits nothing. The
 * database is wiped in `db/dataActions.ts`; this file clears what lives elsewhere:
 *   - the member's own exercise photos and videos (documents/exercise-media/, up to 80 MB each),
 *   - the photos on workouts (documents/workout-photos/; their rows go in the database wipe),
 *   - which exercise clips she opened, and when (exercise-clips/_opened.json; the clips themselves stay),
 *   - exported spreadsheets (documents/forgeai-*.xlsx) and the member's files in the app's
 *     cache (picked or shared import files, data files, share pictures, routine files),
 *   - the AI keys (SecureStore) — the next person must not spend the last one's credit,
 *   - the gym link and its signed-in session, and the Drive link,
 *   - the Shop: the sample shop's bag and demo orders, and the gym shop's member key and lists,
 *   - the app's settings (units, AI choices, tracker and phone preferences),
 *   - R-632: progress photos and the profile photo (named when one stays), this phone's pop-up address,
 *     and, last, every other saved key the app owns except the few kept on purpose (eraseList.ts).
 *
 * NOT here, and said on the confirm instead: workouts already sent to Health Connect. Android
 * only lets an app remove what it can read back, and this erase must not hang on a permission
 * prompt; the member removes them in Health Connect.
 *
 * Every step is tried even when one before it fails — one stuck file must not leave the AI
 * keys behind. Device modules are imported lazily so the database layer stays light (and the
 * pure-TS tests can load it).
 *
 * R-680 (owner, 29 Nov 2026: "you may keep a try again button, but do not explain to the user what you're
 * doing"): a failed step is tried once more at once, quietly. The screen never names a step; it says only
 * "Something went wrong." (with a "Try again" button). What still fails after "Try again" is kept in a note
 * (ERASE_LEFT_KEY) and finished at the next start: the old file names always, other steps only while the
 * phone is still empty (retryEraseLeft).
 */
import { CLIP_TIMES_FILE, ERASE_LEFT_KEY, PHOTO_FOLDERS, PUSH_FORGET_KEY, RESTORE_COPY_FILE, SESSION_KEY, erasesSavedKey } from './eraseList';

export interface EraseStep {
  name: string;
  run: () => Promise<unknown>;
}

/**
 * Run every step; return the names of the ones that failed. A failed step is tried once more at once
 * (R-680: a busy file or a locked key store often works a moment later). Each failure is logged with
 * [ForgeErr] (silent-failure audit H1); the names never reach the screen.
 */
export async function runEraseSteps(steps: readonly EraseStep[]): Promise<string[]> {
  const failed: string[] = [];
  for (const step of steps) {
    try {
      await step.run();
    } catch (e) {
      console.warn(`[ForgeErr] erase step "${step.name}" failed, trying once more`, e);
      try {
        await step.run();
      } catch (again) {
        console.warn(`[ForgeErr] erase step "${step.name}" failed again`, again);
        failed.push(step.name);
      }
    }
  }
  return failed;
}

/**
 * PURE (C6-2). The line the Erase confirm adds while the phone is in a gym: the gym is told the
 * member left — at once, or when the phone is back online. Empty when in no gym.
 * R-680 fix 6 (G5 fresh eyes, 30 Nov 2026): no "also" — the line now comes first, so "also" pointed at nothing.
 * G5 feel review round 2 (30 Nov 2026): "You will leave <gym>." — the confirm comes before the tap, so it says what
 * will happen, not what has happened.
 */
export function eraseGymNote(gymName: string | null | undefined): string {
  if (!gymName) return '';
  return `You will leave ${gymName}. If you are offline, the gym is told when your phone is back online.`;
}

/** Files the app wrote into the documents folder for the member to share (spreadsheets). */
export function isExportFile(name: string): boolean {
  // Both names: files written before the new name (MettleUp, R-105) are the member's too.
  return /^(?:mettleup|forgeai)-.*\.(xlsx|csv|json)$/i.test(name);
}

/**
 * The member's own data in the app's cache: exports and data files ("mettleup-…", "forgeai-…"), the picker's
 * and share sheet's copies, and imported files (a whole workout history). Not the cache as a
 * whole: Expo keeps the app's own sounds and fonts there while it runs.
 */
export function isPrivateCacheEntry(name: string): boolean {
  // R-632: drive-upload/ holds the copies made for a Google Drive upload.
  return /^(?:mettleup|forgeai)/i.test(name) || /^(share|ImagePicker|DocumentPicker|drive-upload)$/i.test(name.replace(/\/$/, '')) || /\.(csv|xlsx|xls|json|db|sqlite)$/i.test(name);
}

interface FileApi {
  documentDirectory: string | null;
  cacheDirectory: string | null;
  deleteAsync: (uri: string, options: { idempotent: boolean }) => Promise<void>;
  readDirectoryAsync: (uri: string) => Promise<string[]>;
}

/** The file steps, against the real folders on the phone or stand-ins in tests. PURE wiring. */
export function fileEraseSteps(fs: FileApi): EraseStep[] {
  const docs = fs.documentDirectory ?? '';
  const cache = fs.cacheDirectory ?? '';
  return [
    {
      name: 'exercise-media',
      run: async () => {
        if (docs) await fs.deleteAsync(`${docs}exercise-media/`, { idempotent: true });
      },
    },
    {
      // 15 Oct 2026: photos on a workout (`tracker/services/workoutPhotos.ts`).
      name: 'workout-photos',
      run: async () => {
        if (docs) await fs.deleteAsync(`${docs}workout-photos/`, { idempotent: true });
      },
    },
    {
      // R-1295: which clips she opened, and when. The clips stay: they are the same for everybody.
      name: 'exercise-clip-times',
      run: async () => {
        for (const root of [docs, cache]) if (root) await fs.deleteAsync(`${root}${CLIP_TIMES_FILE}`, { idempotent: true });
      },
    },
    {
      // R-632: progress photos, their backup copies and the profile photo. Every folder is tried; one that
      // stays fails the step, so the Erase button names it (before: the screen said they were erased).
      name: 'progress-photos',
      run: async () => {
        if (!docs) return;
        const remove = async (): Promise<void> => {
          const left = await Promise.allSettled(PHOTO_FOLDERS.map((f) => fs.deleteAsync(`${docs}${f}`, { idempotent: true })));
          const failed = left.find((r): r is PromiseRejectedResult => r.status === 'rejected');
          if (failed) throw failed.reason;
        };
        // The cloud phone test (QA build only, mettleup://qa-fail?at=erase/progress-photos*2) fails this step
        // on purpose (twice: the quiet retry too), to photograph "Something went wrong". Other builds just remove.
        const qa = await import('@/lib/qaFault').catch(() => null);
        await (qa ? qa.qaRead('erase/progress-photos', remove) : remove());
      },
    },
    {
      name: 'exports',
      run: async () => {
        if (!docs) return;
        for (const name of await fs.readDirectoryAsync(docs)) {
          if (isExportFile(name)) await fs.deleteAsync(`${docs}${name}`, { idempotent: true });
        }
      },
    },
    {
      name: 'cache',
      run: async () => {
        if (!cache) return;
        // R-632: every file is tried; one that stays fails the step once (before: it was swallowed).
        const left: unknown[] = [];
        for (const name of await fs.readDirectoryAsync(cache)) {
          if (!isPrivateCacheEntry(name)) continue;
          await fs.deleteAsync(`${cache}${name}`, { idempotent: true }).catch((e: unknown) => left.push(e));
        }
        if (left.length > 0) throw left[0] instanceof Error ? left[0] : new Error(`${left.length} cache files left`);
      },
    },
  ];
}

/** Everything that is not a file. */
function deviceSteps(): EraseStep[] {
  return [
    {
      name: 'ai-keys',
      run: async () => {
        const keys = await import('@/lib/keys');
        // Every key is tried; any one left behind fails the step (audit H1: it never failed).
        const results = await Promise.allSettled([keys.setOpenAiKey(''), keys.setAnthropicKey(''), keys.setGroqKey('')]);
        const left = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
        if (left) throw left.reason;
      },
    },
    {
      name: 'gym-link',
      run: async () => {
        const { signOutCloud } = await import('@/cloud/session');
        await signOutCloud();
      },
    },
    {
      // #50: the ForgeAI member account on THIS phone: signed out and its copy records emptied. The
      // copy on the server stays (Settings → Backup → "Delete my account" removes it); the database
      // wipe already removed the account mark, so no delete is ever sent for the erased workouts.
      name: 'member-account',
      run: async () => {
        const { stopWatchingCloudCopy } = await import('@/cloud/copySync');
        stopWatchingCloudCopy();
        const { clearCopyTables } = await import('@/cloud/copyLocal');
        await clearCopyTables();
        const { isAccountConfigured, signOutAccount } = await import('@/cloud/account');
        if (isAccountConfigured()) await signOutAccount();
        const { useAccount } = await import('@/store/accountStore');
        useAccount.setState({ account: null, status: null, note: null });
      },
    },
    {
      name: 'drive-link',
      run: async () => {
        const { useBackup } = await import('@/store/backupStore');
        await useBackup.getState().unlinkGoogle();
      },
    },
    {
      name: 'settings',
      // R-632 G5: each reset has its own try, so one that fails never leaves the ones after it untouched.
      // The step still fails (and is named on screen) when any did.
      run: async () => {
        const resets: (() => Promise<void>)[] = [
          async () => {
            const { useSettings } = await import('@/store/settingsStore');
            useSettings.setState(useSettings.getInitialState(), true);
          },
          async () => {
            const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
            useTrackerPrefs.setState(useTrackerPrefs.getInitialState(), true);
          },
          async () => {
            const { usePhonePrefs } = await import('@/tracker/phone/phonePrefs');
            usePhonePrefs.getState().reset();
          },
          // R-452: the help questions went with the database; the copy in memory goes too (before, the next
          // question saved every erased one back).
          async () => {
            const { useHelpHistory } = await import('@/lib/helpHistoryStore');
            useHelpHistory.getState().forget();
          },
          // R-632: the other workout settings stores, reset in memory first, so none writes the last person's
          // choices back after "saved-keys" removes their keys. Never the gym, inbox, plan or widget stores:
          // their own steps handle them (the gym step still needs the member key to tell the gym).
          async () => {
            const { useFolderOpen } = await import('@/tracker/store/folderOpenStore');
            useFolderOpen.setState(useFolderOpen.getInitialState(), true);
          },
          async () => {
            const { useMuscleTips } = await import('@/tracker/store/muscleTipsStore');
            useMuscleTips.setState(useMuscleTips.getInitialState(), true);
          },
          async () => {
            const { usePlateSetup } = await import('@/tracker/store/plateSetupStore');
            usePlateSetup.setState(usePlateSetup.getInitialState(), true);
          },
          async () => {
            const { useRestAlertPrefs } = await import('@/tracker/store/restAlertPrefsStore');
            useRestAlertPrefs.setState(useRestAlertPrefs.getInitialState(), true);
          },
          // Light or dark back to "Automatic": saved here; shown once the welcome screen is up
          // (onboardingStore). Shown now, the app re-draws from its root while the Erase screen still waits
          // to say what was left behind.
          async () => {
            const { writeLookChoice } = await import('@/theme/lookChoice');
            writeLookChoice('system');
          },
        ];
        let first: unknown;
        for (const reset of resets) {
          await reset().catch((e: unknown) => {
            first ??= e;
          });
        }
        if (first !== undefined) throw first instanceof Error ? first : new Error(String(first));
      },
    },
    {
      // S1: the Shop's bag and demo orders (AsyncStorage, not the database).
      name: 'shop',
      run: async () => {
        const { useShop } = await import('@/shop/shopStore');
        useShop.setState({ bag: [], orders: [] });
        const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
        await AsyncStorage.removeItem('forgeai-shop');
      },
    },
    {
      // R-917 (release phone run 47600289002, part ue): the gym-first join kept in memory (the joined gym, the Play
      // code, the number, the WhatsApp check) and a gym code waiting from a link or poster. Without this the
      // welcome after an erase reopened "Verify your gym membership". The Play referrer's read mark stays.
      name: 'gym-first',
      run: async () => {
        const { setPendingCheckIn, setPendingInvite } = await import('@/shop/pendingInvite');
        setPendingInvite(null);
        setPendingCheckIn(null);
        const { forgetGymFirst } = await import('./gymFirstApi');
        forgetGymFirst();
        // join-one-journey A3: the iPhone's "Find your gym" ask and "a sign-in went through" were the last person's.
        const { forgetFindGymAsk } = await import('./findGymAsk');
        await forgetFindGymAsk();
        // R-966: a proven number still waiting for setup, and the "she removed her number" mark, go with the data.
        const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
        const { PHONE_REMOVED_KEY, PROVEN_PHONE_KEY } = await import('./provenPhone');
        await AsyncStorage.removeItem(PROVEN_PHONE_KEY);
        await AsyncStorage.removeItem(PHONE_REMOVED_KEY);
      },
    },
    {
      // S2: the gym's real shop — its member key, cached list, orders and bag. Forgotten on the
      // phone first; then the server is told the key is retired (a few seconds at most, so an
      // erase offline never hangs). C6-2: with no signal, the key alone is kept and sent again on
      // the next start, so the gym still forgets the member's number (shop/pendingLeave.ts).
      name: 'gym-shop',
      run: async () => {
        const { GYM_SHOP_STORAGE_KEY, useGymShop } = await import('@/shop/gymStore');
        const key = useGymShop.getState().link?.memberKey ?? null;
        useGymShop.getState().unlink(null);
        // R-632: the gym is told the member left even when a clean-up below throws (finally), so a broken
        // clean-up never leaves the member's number with the gym. The step is still named as failed.
        try {
          const { GYM_INBOX_STORAGE_KEY, useGymInbox } = await import('@/shop/inboxStore');
          useGymInbox.getState().clear();
          const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
          await AsyncStorage.removeItem(GYM_SHOP_STORAGE_KEY);
          await AsyncStorage.removeItem(GYM_INBOX_STORAGE_KEY);
          // A gym link waiting for setup to finish (C6-7) goes too.
          const { PENDING_LINK_STORAGE_KEY } = await import('@/shop/pendingInvite');
          await AsyncStorage.removeItem(PENDING_LINK_STORAGE_KEY);
          // A Join's kept id (C6-6) too.
          const { JOIN_TRY_STORAGE_KEY } = await import('@/shop/gym');
          await AsyncStorage.removeItem(JOIN_TRY_STORAGE_KEY);
          // Which gyms were offered the home-screen logo (OWNER-INBOX #11): a fresh start offers again.
          const { SHORTCUT_OFFERED_KEY } = await import('@/shop/gymShortcut');
          await AsyncStorage.removeItem(SHORTCUT_OFFERED_KEY);
          // F56 MettleUp Plus (R-461): the staff and gym unlock and what Google Play said (the free month's first day stays).
          const { forgetOnErase } = await import('@/plan/memberPlanStore');
          forgetOnErase();
          // "My membership"'s kept answer (OWNER-INBOX #6).
          const { MEMBERSHIP_STORAGE_KEY } = await import('@/shop/membership');
          await AsyncStorage.removeItem(MEMBERSHIP_STORAGE_KEY);
          // The workout offer's consent record, a pending "Leave the offer" and the kept card (#49).
          const { OFFER_STORAGE_KEYS } = await import('@/shop/offer');
          for (const k of OFFER_STORAGE_KEYS) await AsyncStorage.removeItem(k);
          // R-86: the gym's automatic reminders: cancelled on Android and their kept answers forgotten.
          const { forgetGymReminders } = await import('@/shop/gymReminders');
          await forgetGymReminders({ erase: true });
          // Which gym plans already made a folder (a deleted one never comes back): a fresh start forgets.
          const { GYM_PLANS_KNOWN_KEY } = await import('@/tracker/services/gymPlansSync');
          await AsyncStorage.removeItem(GYM_PLANS_KNOWN_KEY);
          // F148: the trainer's video links kept on the phone.
          const { forgetTrainerVideos } = await import('@/tracker/services/trainerVideos');
          await forgetTrainerVideos();
          // R-120: the gym's measurements and diet plans kept on the phone.
          const { GYM_MEASURES_KEY, GYM_DIETS_KEY } = await import('@/tracker/services/gymBodySync');
          await AsyncStorage.removeItem(GYM_MEASURES_KEY);
          await AsyncStorage.removeItem(GYM_DIETS_KEY);
          // R-124: the gym's opening hours kept on the phone.
          const { GYM_HOURS_KEY } = await import('@/shop/gymTimingsSync');
          await AsyncStorage.removeItem(GYM_HOURS_KEY);
          // R-1208: check-in by location stops and empties its memory. Its kept values go with the database, so a
          // failure here leaves nothing behind and does not count as a failed step.
          await import('@/shop/nearCheckInRun')
            .then((m) => m.forgetNearCheckIn())
            .catch((e: unknown) => console.warn('[ForgeErr] erase: check-in by location', e));
        } finally {
          if (key) {
            const { leaveOnServer } = await import('@/shop/pendingLeave');
            await leaveOnServer(key);
          }
        }
      },
    },
    {
      // R-632: this phone's pop-up address (Firebase), so a reply to the last person's help question or a
      // gym message no longer pops up here. After the gym step, which has already told the gym.
      name: 'push-address',
      run: forgetPushAddress,
    },
    {
      name: 'pending-pick',
      run: async () => {
        const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
        await AsyncStorage.removeItem('forgeai.pendingPick');
      },
    },
    {
      // R-632: always last, after every store above is reset: every other saved key the app owns, and the
      // sign-in session, except the few kept on purpose (eraseList.ts). Another library's keys stay.
      name: 'saved-keys',
      run: async () => {
        const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
        const keys = (await AsyncStorage.getAllKeys()).filter(erasesSavedKey);
        if (keys.length > 0) await AsyncStorage.multiRemove(keys);
      },
    },
  ];
}

/** R-1270: the watch's own copy (times, the gym's colour, its screen diary, a set that waits). Nothing on an iPhone, or with an older native part. */
const WATCH_STEP: EraseStep = {
  name: 'watch',
  run: async () => {
    const { clearWatch } = await import('@/tracker/services/restCard');
    clearWatch();
  },
};

/** R-1270: the watch forgets its copy. Not in `deviceSteps`: it must come after the rest and the workout are reset. Never throws. */
export async function eraseWatchCopy(): Promise<string[]> {
  return runEraseSteps([WATCH_STEP]);
}

/** Google's call that drops the pop-up address, given at most 8 seconds so an erase offline never hangs. */
async function dropPushAddress(): Promise<void> {
  const n = await import('expo-notifications');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      n.unregisterForNotificationsAsync(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('no answer from Google in 8 seconds')), 8000);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * The "push-address" step. Never fails the erase: the member can do nothing about it. With no internet it
 * keeps a note holding only the date, and the next start tries again (retryForgetPushAddress).
 */
async function forgetPushAddress(): Promise<void> {
  const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
  try {
    await dropPushAddress();
    await AsyncStorage.removeItem(PUSH_FORGET_KEY);
  } catch (e) {
    console.warn('[ForgeErr] erase: pop-up address not dropped, tried again at the next start', e);
    await AsyncStorage.setItem(PUSH_FORGET_KEY, JSON.stringify({ at: new Date().toISOString().slice(0, 10) })).catch(
      (w: unknown) => console.warn('[ForgeErr] erase: pop-up retry note not kept', w),
    );
  }
}

/**
 * R-632, at every start: drop the pop-up address an offline erase left. Only while the phone has no gym link
 * and no sign-in: once a new person links a gym or signs in, the address is theirs, so only the note goes.
 * Never throws.
 */
export async function retryForgetPushAddress(): Promise<void> {
  try {
    const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
    if (!(await AsyncStorage.getItem(PUSH_FORGET_KEY))) return;
    const { useGymShop } = await import('@/shop/gymStore');
    if (!useGymShop.persist.hasHydrated()) await useGymShop.persist.rehydrate();
    const signedIn = (await AsyncStorage.getAllKeys()).some((k) => SESSION_KEY.test(k));
    if (!useGymShop.getState().link && !signedIn) await dropPushAddress();
    await AsyncStorage.removeItem(PUSH_FORGET_KEY);
  } catch (e) {
    console.warn('[ForgeErr] pop-up address retry (tried again at the next start)', e);
  }
}

/**
 * R-632 G5: a new person finished the welcome screen, so the pop-up address on this phone is now theirs (a
 * help question asked from here gets its reply that way, with no gym and no sign-in). Only the note goes; the
 * address stays. Never throws.
 */
export async function forgetPushRetryNote(): Promise<void> {
  try {
    const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
    await AsyncStorage.removeItem(PUSH_FORGET_KEY);
  } catch (e) {
    console.warn('[ForgeErr] pop-up retry note not forgotten', e);
  }
}

/**
 * R-632: the member's own exercise photos and videos. Loading the demo deletes them too, as its warning says.
 * Throws when the folder stays.
 */
export async function eraseExerciseMedia(): Promise<void> {
  const fs = await import('expo-file-system/legacy');
  if (fs.documentDirectory) await fs.deleteAsync(`${fs.documentDirectory}exercise-media/`, { idempotent: true });
}

/** R-1132: the copy kept for "Undo the last restore". Loading the sample data deletes it too. Throws when it stays. */
export async function eraseRestoreCopy(): Promise<void> {
  const fs = await import('expo-file-system/legacy');
  if (fs.documentDirectory) await fs.deleteAsync(`${fs.documentDirectory}${RESTORE_COPY_FILE}`, { idempotent: true });
}

/** The phone's file calls, or null where there are none (tests). */
async function phoneFiles(): Promise<FileApi | null> {
  try {
    const fs = await import('expo-file-system/legacy');
    // A test's strict mock of the shared native stub throws on this first read: then there is no file system.
    void fs.documentDirectory;
    return fs;
  } catch {
    return null;
  }
}

/** Clear everything outside the database. Never throws. */
export async function eraseDeviceData(): Promise<string[]> {
  const fs = await phoneFiles();
  // no file system (tests): the other steps still run
  return runEraseSteps([...(fs ? fileEraseSteps(fs) : []), ...deviceSteps()]);
}

/** R-680: what an erase could not finish, kept for the next start. Never anything about the person. */
interface EraseLeftNote {
  /** Steps to run again, only while the phone is still empty. */
  steps: string[];
  /**
   * The old files to delete, by name: always safe, a new member's files have other names. R-1152: "<folder>/<name>"
   * inside the documents folder, because an iPhone may move that folder before the next start (`oldFileName`).
   */
  files: string[];
  /**
   * Review G5 #1: a sign-in or gym link the failed erase itself left behind. Without this, the left-over
   * sign-in looked like "someone new uses this phone" and the steps that remove it were dropped for good.
   */
  leftSignIn?: boolean;
  leftGymLink?: boolean;
}

/** Is a sign-in saved on this phone, and is a gym linked? Never throws (false when it cannot tell). */
async function signInAndLink(): Promise<{ signIn: boolean; gymLink: boolean }> {
  let signIn = false;
  let gymLink = false;
  try {
    const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
    signIn = (await AsyncStorage.getAllKeys()).some((k) => SESSION_KEY.test(k));
  } catch {
    // cannot tell: treated as none
  }
  try {
    const { useGymShop } = await import('@/shop/gymStore');
    if (!useGymShop.persist.hasHydrated()) await useGymShop.persist.rehydrate();
    gymLink = !!useGymShop.getState().link;
  } catch {
    // cannot tell: treated as none
  }
  return { signIn, gymLink };
}

/** The folders (inside documents) each photo step clears, so a stuck one keeps its old file names. */
const STEP_FOLDERS: Record<string, readonly string[]> = {
  'exercise-media': ['exercise-media/'],
  'workout-photos': ['workout-photos/'],
  'progress-photos': PHOTO_FOLDERS,
};

/**
 * R-1152: "<folder>/<name>" of one old file of the note, or null when the line does not name one file directly in one
 * of the photo folders above (it then deletes nothing). `line` = that short form, or the whole address that an older
 * version noted: only its folder and name count. PURE.
 */
function oldFileName(line: string): string | null {
  const path = `/${line}`;
  for (const folder of Object.values(STEP_FOLDERS).flat()) {
    const at = path.lastIndexOf(`/${folder}`);
    if (at < 0) continue;
    const name = path.slice(at + 1 + folder.length);
    let plain = name;
    try {
      plain = decodeURIComponent(name);
    } catch {
      // quiet: a "%" that is part of the name itself; the name is judged as it is
    }
    if (plain !== '' && plain !== '.' && plain !== '..' && !/[\\/]/.test(plain)) return `${folder}${name}`;
  }
  return null;
}

async function writeEraseLeft(note: EraseLeftNote): Promise<void> {
  const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
  if (note.steps.length === 0 && note.files.length === 0) {
    await AsyncStorage.removeItem(ERASE_LEFT_KEY);
    return;
  }
  // The left-over marks matter only while a step waits, and only when true.
  const kept: EraseLeftNote = { steps: note.steps, files: note.files };
  if (note.steps.length > 0 && note.leftSignIn === true) kept.leftSignIn = true;
  if (note.steps.length > 0 && note.leftGymLink === true) kept.leftGymLink = true;
  await AsyncStorage.setItem(ERASE_LEFT_KEY, JSON.stringify(kept));
}

/**
 * R-680: after "Try again" still failed, keep what is left for the next start. A photo step keeps the names of
 * the files still in its folders (so a new member's photos are never touched later); a folder that cannot even
 * be read, and every other step, keeps the step's name. Never throws.
 */
export async function keepEraseLeft(failed: readonly string[], fs?: FileApi): Promise<void> {
  try {
    const files = fs ?? (await phoneFiles());
    const docs = files?.documentDirectory ?? '';
    const note: EraseLeftNote = { steps: [], files: [] };
    for (const name of new Set(failed)) {
      const folders = STEP_FOLDERS[name];
      if (!folders || !files || !docs) {
        note.steps.push(name);
        continue;
      }
      let read = false;
      for (const folder of folders) {
        try {
          for (const entry of await files.readDirectoryAsync(`${docs}${folder}`)) note.files.push(`${folder}${entry}`);
          read = true;
        } catch {
          // this folder is gone (or unreadable); the others may still list their files
        }
      }
      if (!read) note.steps.push(name);
    }
    if (note.steps.length > 0) {
      const now = await signInAndLink();
      note.leftSignIn = now.signIn;
      note.leftGymLink = now.gymLink;
    }
    await writeEraseLeft(note);
  } catch (e) {
    console.warn('[ForgeErr] erase: what was left could not be kept for the next start', e);
  }
}

/**
 * No profile, and no gym link or sign-in other than the ones the failed erase left: nobody new uses this
 * phone yet. A left-over sign-in cannot be told from a new one; a new member signs in on the welcome screen
 * and has a profile right after (restore or setup), so at worst one is signed out once mid-setup.
 */
async function phoneStillEmpty(hasProfile: boolean, note: EraseLeftNote): Promise<boolean> {
  if (hasProfile) return false;
  const now = await signInAndLink();
  if (now.signIn && note.leftSignIn !== true) return false;
  return !(now.gymLink && note.leftGymLink !== true);
}

/**
 * R-680, at every start: finish what an erase left. The old files go always (by name). Other steps run again
 * only while the phone is still empty; once a new member has a profile, a gym link or a sign-in, they are
 * dropped and logged, never run over the new member's data. Never throws.
 */
export async function retryEraseLeft(opts: { hasProfile: boolean; fs?: FileApi }): Promise<void> {
  try {
    const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
    const raw = await AsyncStorage.getItem(ERASE_LEFT_KEY);
    if (!raw) return;
    let parsed: Partial<EraseLeftNote> | null = null;
    try {
      parsed = JSON.parse(raw) as Partial<EraseLeftNote>;
    } catch {
      console.warn('[ForgeErr] erase: the note of what was left could not be read; dropped');
    }
    const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
    const left: EraseLeftNote = {
      steps: strings(parsed?.steps),
      files: strings(parsed?.files),
      leftSignIn: parsed?.leftSignIn === true,
      leftGymLink: parsed?.leftGymLink === true,
    };
    const fs = opts.fs ?? (await phoneFiles());
    const files: string[] = [];
    for (const line of left.files) {
      const file = oldFileName(line);
      if (!file) {
        console.warn('[ForgeErr] erase: a line of the note names no photo file; dropped');
        continue;
      }
      try {
        if (!fs?.documentDirectory) throw new Error('no file system');
        await fs.deleteAsync(`${fs.documentDirectory}${file}`, { idempotent: true });
      } catch (e) {
        console.warn('[ForgeErr] erase: an old file is still busy; tried again at the next start', e);
        files.push(file);
      }
    }
    let steps: string[] = [];
    if (left.steps.length > 0) {
      if (await phoneStillEmpty(opts.hasProfile, left)) {
        // R-1270: the watch first, right after the check: a slow step before it could give the member time to start a
        // workout, and a "forget" that is made then would close it on the watch.
        const all = [WATCH_STEP, ...(fs ? fileEraseSteps(fs) : []), ...deviceSteps()];
        steps = await runEraseSteps(all.filter((s) => left.steps.includes(s.name)));
      } else {
        console.warn(`[ForgeErr] erase: dropped ${left.steps.join(', ')}: someone new uses this phone now`);
      }
    }
    await writeEraseLeft({ steps, files, leftSignIn: left.leftSignIn, leftGymLink: left.leftGymLink });
  } catch (e) {
    console.warn('[ForgeErr] erase: finishing what was left failed; tried again at the next start', e);
  }
}

/**
 * PH-05: has this phone been sending workouts to Health Connect? Read BEFORE the erase (the
 * erase switches it off). Then the confirm says the copies there stay.
 */
export async function healthConnectWasUsed(): Promise<boolean> {
  try {
    const { usePhonePrefs } = await import('@/tracker/phone/phonePrefs');
    return usePhonePrefs.getState().healthConnect === true;
  } catch {
    return false;
  }
}

/** The phone's own tables a MettleUp account does not copy: a sign-in will not bring these back. */
const NOT_COPIED_TABLES = ['meals', 'progress_photos', 'workout_photos'] as const;

/**
 * R-680: does this phone hold progress photos, workout photos, exercise videos or meals? Start over then says they
 * do not come back with a sign-in. A table never made on this phone counts as empty; any other doubt says yes,
 * so the member is told rather than surprised. Never throws.
 */
export async function phoneHasMediaNotInCopy(): Promise<boolean> {
  try {
    const { getDb } = await import('@/db');
    const db = getDb();
    for (const table of NOT_COPIED_TABLES) {
      try {
        if (await db.getFirstAsync<{ n: number }>(`SELECT 1 AS n FROM ${table} LIMIT 1`)) return true;
      } catch (e) {
        if (!/no such table/i.test(String(e))) throw e;
      }
    }
    const fs = await phoneFiles();
    const docs = fs?.documentDirectory;
    if (fs && docs) {
      // No folder (nothing ever added) reads as empty.
      const videos = await fs.readDirectoryAsync(`${docs}exercise-media/`).catch(() => [] as string[]);
      if (videos.length > 0) return true;
    }
    return false;
  } catch (e) {
    console.warn('[ForgeErr] erase: could not check for photos and meals; the line about them is shown', e);
    return true;
  }
}
