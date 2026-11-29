/**
 * "Erase all data" beyond the database (Phase 1 — DS-13, EX-04, SH-14, AI-14, PH-05).
 *
 * Erase means a fresh install: the next person to use this phone inherits nothing. The
 * database is wiped in `db/dataActions.ts`; this file clears what lives elsewhere:
 *   - the member's own exercise photos and videos (documents/exercise-media/, up to 80 MB each),
 *   - the photos on workouts (documents/workout-photos/; their rows go in the database wipe),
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
 */
import { PHOTO_FOLDERS, PUSH_FORGET_KEY, SESSION_KEY, erasesSavedKey } from './eraseList';

export interface EraseStep {
  name: string;
  run: () => Promise<unknown>;
}

/**
 * Run every step; return the names of the ones that failed. Each failure is logged, and the
 * names reach the Erase button, which says what was left behind (silent-failure audit H1).
 */
export async function runEraseSteps(steps: readonly EraseStep[]): Promise<string[]> {
  const failed: string[] = [];
  for (const step of steps) {
    try {
      await step.run();
    } catch (e) {
      console.warn(`[ForgeErr] erase step "${step.name}" failed`, e);
      failed.push(step.name);
    }
  }
  return failed;
}

/** What each erase step clears, in the member's words. */
const STEP_WORDS: Record<string, string> = {
  'exercise-media': 'exercise photos and videos',
  'workout-photos': 'workout photos',
  exports: 'saved spreadsheets',
  cache: 'shared and imported files',
  'ai-keys': 'AI keys',
  'gym-link': 'gym sign-in',
  'member-account': 'MettleUp sign-in',
  'drive-link': 'Google Drive link',
  settings: 'settings',
  shop: 'shop bag and orders',
  'gym-shop': 'gym shop',
  'pending-pick': 'picked photo',
  'progress-photos': 'progress and profile photos',
  'saved-keys': 'other saved settings',
};

/**
 * PURE (C6-2). The line the Erase confirm adds while the phone is in a gym: the gym is told the
 * member left — at once, or the next time the app is online. Empty when in no gym.
 */
export function eraseGymNote(gymName: string | null | undefined): string {
  if (!gymName) return '';
  return `You also leave ${gymName}. With no internet, the gym is told the next time the app is online.`;
}

/** PURE. A failed step's name in plain words. */
export function eraseStepWords(name: string): string {
  return STEP_WORDS[name] ?? name;
}

/**
 * PURE (audit H1). The message under "Erase all data" when the workouts went but some steps
 * did not: it names what is still on the phone and how to finish.
 */
export function eraseLeftBehindText(failed: readonly string[]): string {
  const words = [...new Set(failed.map(eraseStepWords))];
  const list = words.length <= 1 ? (words[0] ?? 'some data') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
  // R-632 item 10 (owner yes, 29 Nov 2026): when a photo or video stayed, say they are the app's own copies, so
  // the member does not fear for the pictures in the phone's Gallery.
  const media = failed.some((f) => MEDIA_STEPS.has(f)) ? " (the app's own copies, not your phone's Gallery)" : '';
  return `Everything else was erased, but not your ${list}${media}. Tap Try again below.`;
}

/** Erase steps whose files are photos or videos the app keeps in its own folders (never the phone's Gallery). */
const MEDIA_STEPS = new Set(['exercise-media', 'workout-photos', 'pending-pick', 'progress-photos']);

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
        // The cloud phone test (QA build only, mettleup://qa-fail?at=erase/progress-photos) fails this step
        // once on purpose, to photograph the left-behind line. Other builds just remove.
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
          // Light or dark back to "Same as phone": saved here; shown once the welcome screen is up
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
          await forgetGymReminders();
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

/** Clear everything outside the database. Never throws. */
export async function eraseDeviceData(): Promise<string[]> {
  let files: EraseStep[] = [];
  try {
    const fs = await import('expo-file-system/legacy');
    files = fileEraseSteps(fs);
  } catch {
    // no file system (tests); the other steps still run
  }
  return runEraseSteps([...files, ...deviceSteps()]);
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
