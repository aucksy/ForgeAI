/**
 * Boot gate + the data lifecycle actions, as UI state — Phase O2 (W1).
 *
 * `status` decides what the root layout renders:
 *   'loading'  DB is still opening
 *   'welcome'  no profile row → a real first run, show the welcome flow
 *   'ready'    a profile exists → the app
 *   'error'    start-up failed (see `bootError`) → the error screen, never the app
 *
 * Erasing flips the app back to 'welcome' in place, with no restart, because the
 * welcome flow is rendered instead of the navigator rather than pushed onto it.
 */
import { create } from 'zustand';

import { initDb, isStaleDbHandle, reopenDb, resetDb } from '@/db';
import { startupStep } from '@/db/startupError';
import { inOneStep } from '@/db/oneStep';
import { enqueueWrite } from '@/db/writeQueue';
import { markWelcomeDone } from '@/onboarding/connectGym';
import { useChat } from '@/store/chatStore';
import { syncExerciseCatalog } from '@/tracker/catalog/catalogSync';
import { ensureHistoryIndexes } from '@/tracker/db/historyIndexes';
import { initTrackerSchema } from '@/tracker/db/trackerSchema';
import { initWorkoutPhotoSchema } from '@/tracker/db/workoutPhotoRepo';
import { initCloudCopySchema } from '@/cloud/copyLocal';
import { takeWaitingUnit } from '@/cloud/unitKeeper';
import { useDashboard } from '@/store/dashboardStore';
import { useSettings } from '@/store/settingsStore';
import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';
import { phoneAfterErase, type CleanWhy } from '@/tracker/phone/phoneSync';
import { useRestTimer } from '@/tracker/store/restTimerStore';
import { useTrackerPrefs } from '@/tracker/store/trackerPrefsStore';

import { bootFailureFrom, type BootFailure } from '../bootFailure';
import { ERASED_NOTE_MS, type ErasedNote } from '../eraseWords';
import { eraseWatchCopy, forgetPushRetryNote, keepEraseLeft, retryEraseLeft, retryForgetPushAddress } from '../eraseDevice';
import { initMemberSchema } from '../db/memberSchema';
import type { OnboardingInput } from '../form';
import {
  ExistingDataError,
  completeOnboarding,
  eraseAllData,
  hasMemberProfile,
  isDemoData,
  loadDemoData,
} from '../db/dataActions';

/** Wave-2 review: the one-time lighter-set record fix runs this long after start-up. */
const LIGHTER_SET_FIX_DELAY_MS = 5000;

export type BootStatus = 'loading' | 'welcome' | 'ready' | 'error';

export interface OnboardingState {
  status: BootStatus;
  /** True when the CURRENT data is the loaded demo, so the UI can say so. */
  demo: boolean;
  busy: boolean;
  /** Why start-up failed, when `status` is 'error' (null otherwise). */
  bootError: BootFailure | null;
  /**
   * R-704: the done line of the last full erase and when its short bar ends (memory only; null = no bar).
   * The first screen (intro or welcome) shows it in ErasedNote until `until`.
   */
  erasedNote: ErasedNote | null;
  /**
   * The whole start-up, called once from the root layout: open the database, run EVERY
   * upgrade step, sync the bundled exercise library, then `boot()`. Any open or upgrade
   * failure lands on 'error' — the app never opens on a half-upgraded database (DS-08).
   */
  start: () => Promise<void>;
  /** The error screen's "Try again": drop the database handle and run `start()` again (SH-11). */
  retry: () => Promise<void>;
  /** Read the DB and decide what to render (the database must already be open). */
  boot: () => Promise<void>;
  /** Re-read the demo flag only (a restore/import can clear it mid-session). */
  refreshDemoFlag: () => Promise<void>;
  complete: (input: OnboardingInput) => Promise<void>;
  loadDemo: () => Promise<void>;
  /**
   * Erase everything. Resolves with the names of the steps outside the database that failed
   * ([] = all gone, and the app is back on the welcome screen). With a failed step the app
   * stays where it is, so the screen can say what was left (audit H1). `beforeWelcome` runs
   * only on full success, just before the welcome screen replaces the app (it leaves Settings).
   * R-680 `lastTry` (the member's "Try again"): what still fails is kept for the next start
   * (keepEraseLeft) and the welcome screen follows anyway, so the member is never stuck.
   * `beforeWelcome` gets what was kept (on the last try) and may take its time: the screen shows its short
   * done line there, then leaves.
   * R-704 `doneLine`: when nothing stayed, the first screen repeats it in a short bar (`erasedNote`).
   * Throws when the database could not be wiped: nothing was deleted.
   */
  erase: (opts?: {
    beforeWelcome?: (kept: readonly string[]) => void | Promise<void>;
    lastTry?: boolean;
    doneLine?: string;
  }) => Promise<string[]>;
  /** After a partial erase, the member chose to go on: the welcome screen. */
  welcomeAfterErase: (beforeWelcome?: () => void) => Promise<void>;
}

/** Leave the current screen, and give the navigator a moment to take it before it unmounts. */
async function leaveFirst(
  beforeWelcome?: (kept: readonly string[]) => void | Promise<void>,
  kept: readonly string[] = [],
): Promise<void> {
  if (!beforeWelcome) return;
  await beforeWelcome(kept);
  await new Promise((r) => setTimeout(r, LEAVE_SETTLE_MS));
}

/** How long the navigator gets to apply a "leave" before the welcome screen replaces it. */
export const LEAVE_SETTLE_MS = 120;

/**
 * Drop every in-memory cache that could still be holding pre-wipe rows (an
 * in-progress workout draft pointing at deleted exercises, a running rest timer,
 * the chat log, the dashboard snapshot). Without this the DB is empty but the UI
 * keeps showing ghosts until a restart.
 *
 * Best-effort by design: the DB transaction has already COMMITTED by the time this
 * runs, so a failure here must never make the caller report that the (irreversible)
 * action failed — that would show "nothing happened" over an emptied database.
 */
async function resetInMemoryState(why: CleanWhy): Promise<void> {
  const wiped = why !== 'set-up';
  // R-632: each part on its own, so one that fails never skips the rest (before: a failed workout reset
  // skipped the phone clean-up, and the reminders kept coming).
  const part = async (what: string, run: () => unknown): Promise<void> => {
    try {
      await run();
    } catch (e) {
      console.warn(`[ForgeErr] reset after a data change: ${what}`, e);
    }
  };
  await part('rest timer', () => useRestTimer.getState().skip());
  // R-1132 (D7b): the erase and the demo load clear both keys of the saved workout: nothing waits any more.
  if (wiped) await part('saved workout', () => useActiveWorkout.setState({ savedWorkout: 'none' }));
  await part('workout', () => useActiveWorkout.getState().discard());
  await part('screens', () => Promise.all([useDashboard.getState().refresh(), useChat.getState().load()]));
  // v0.27.0: reminders and Health Connect sending off, widgets blank (a fresh start). R-1278: what the join page saved
  // stays at the end of the set-up, and every gym setting stays with the demo.
  await part('phone clean-up', () => phoneAfterErase(why));
}

/**
 * R-632, after an erase only: every reminder still waiting is cancelled and every pop-up shown is cleared, after
 * the rest timer and workout are reset so nothing sets one again. Never on finishing the welcome screen or
 * loading the demo: a gym joined there sets its reminders.
 */
async function clearPopUps(): Promise<void> {
  try {
    const n = await import('expo-notifications');
    await n.cancelAllScheduledNotificationsAsync().catch((e: unknown) => console.warn('[ForgeErr] erase: reminders not cancelled', e));
    await n.dismissAllNotificationsAsync().catch((e: unknown) => console.warn('[ForgeErr] erase: pop-ups not cleared', e));
  } catch (e) {
    console.warn('[ForgeErr] erase: pop-ups', e);
  }
}

/**
 * R-632: once the welcome screen is up, light or dark is shown as "Automatic" (the erase saved it). Not
 * earlier: the app re-draws from its root, and the Erase screen may still be saying what was left behind.
 */
async function showFreshLook(): Promise<void> {
  try {
    const { setLookChoice } = await import('@/theme/appearance');
    setLookChoice('system');
  } catch (e) {
    console.warn('[ForgeErr] erase: look not reset', e);
  }
}

/** One start-up at a time: a double tap on "Try again" joins the run already going. */
let startRun: Promise<void> | null = null;
/** R-1287: the same for "Try again", from the moment it lets go of the database: two taps never close or open it twice. */
let retryRun: Promise<void> | null = null;

/** A one-time repair that failed never stops the start; its "done" mark stays clear. */
function repairFailed(name: string, e: unknown): void {
  console.warn(`[ForgeErr] start-up repair: ${name} failed (tries again next start)`, e);
}

async function openAndUpgrade(): Promise<void> {
  await initDb(); // tags its own failures 'open' / 'upgrade'
  await startupStep('upgrade', async () => {
    await initTrackerSchema(); // additive tracker columns
    await initMemberSchema(); // additive member columns (phone)
    await initWorkoutPhotoSchema(); // additive: photos on a workout (15 Oct 2026)
    await initCloudCopySchema(); // additive: the cloud copy's two tables (tracker #50)
  });
  // R-1152: an iPhone may move the app's folder (an update, a new iPhone): the photo rows follow it, before any photo
  // is read or removed. Never blocks start-up; a failure tries again next launch.
  const placesRight = await import('@/tracker/services/photoPaths')
    .then(({ rebasePhotoPaths }) => rebasePhotoPaths())
    .then(
      () => true,
      (e: unknown) => {
        repairFailed('photo addresses', e);
        return false;
      },
    );
  // R-1153: photos of a restore that was closed half way, and old pictures after "Replace" that no undo needs. Waited
  // for, and only once in a process, so it never runs beside a restore. Then the photos whose workout is gone (rows and
  // files). Never blocks start-up; a failure tries again next launch.
  await import('@/backup/restoreLeftovers')
    .then(({ sweepPhotosAtStart }) => sweepPhotosAtStart(placesRight))
    .catch((e: unknown) => repairFailed('restore leftovers', e));
  // History's paging index (Phase 3). Speed only — History is correct without it — so a failure
  // never blocks start-up. Not inside initTrackerSchema: that returns early once its version is
  // stored, so existing installs would never get the index.
  await ensureHistoryIndexes().catch((e: unknown) => repairFailed('history index', e));
  // Once: records an older version stored for a single (100 × 1 as 103.3) are put right. Never
  // blocks start-up; a failure tries again next launch.
  await enqueueWrite(async () => {
    const { fixSingleE1rmRecords } = await import('@/tracker/services/prRebuild');
    await fixSingleE1rmRecords();
  }).catch((e: unknown) => repairFailed('single record fix', e));
  // Once (13 Oct 2026 audit): a long set's 1-rep max stored with every rep counted (70 × 25 as
  // 128.3 over 100 × 5's 116.7) is put right — reps above 12 count as 12. Never blocks start-up.
  await enqueueWrite(async () => {
    const { fixLongSetE1rmRecords } = await import('@/tracker/services/prRebuild');
    await fixLongSetE1rmRecords();
  }).catch((e: unknown) => repairFailed('long-set record fix', e));
  // Once (16 Oct 2026, owner rule): a 1-rep-max record an older version stored for a LIGHTER set
  // (85 × 12 after 100 × 5) leaves the log, rebuilt by today's rule. Wave-2 review: after start-up
  // (off the first frame), queued; a failure tries again next launch.
  setTimeout(() => {
    void enqueueWrite(async () => {
      const { fixLighterSetE1rmRecords } = await import('@/tracker/services/prRebuild');
      await fixLighterSetE1rmRecords();
    }).catch((e: unknown) => console.warn('[ForgeErr] lighter-set record fix (tries again next launch)', e));
  }, LIGHTER_SET_FIX_DELAY_MS);
  // Audit Phase 4, once each (never blocks start-up; a failure tries again next launch):
  //  - IM-07: imported workouts' times become the real moment (they were clock time as UTC);
  //  - IM-02 / IM-03: folders copied from a Hevy link get their warm-ups and real order back.
  // Both queue their own writes (never nested inside another queued job).
  try {
    const { repairImportedClockTimes } = await import('@/tracker/services/importClockRepair');
    await repairImportedClockTimes();
  } catch (e) {
    repairFailed('imported times', e);
  }
  try {
    const { repairLinkFolders } = await import('@/tracker/services/linkFolderRepair');
    await repairLinkFolders();
  } catch (e) {
    repairFailed('linked folders', e);
  }
  // Phase 2: once per library version, link this member's exercises to the bundled library
  // and add the new ones (a fresh install gets the whole library at onboarding instead). A
  // failure never blocks the app — it retries next launch. (Not an upgrade step: the app
  // works without it, and the exercise reads do not depend on it.)
  const member = await hasMemberProfile().catch(() => false);
  if (member) await syncExerciseCatalog().catch(() => false);
  // R-1103 #2 (19 Dec 2026): an empty exercise list gets the bundled library, whatever way the member came in, so
  // "New routine" -> "Add exercise" and every other picker has exercises. Never blocks start-up.
  // F438 lab (owner whole run 50686836291, r917 uatr917l4): run before a profile existed, the fill made setup take its
  // slower path, which failed ("database is locked"), and "Verify later" opened "Kilograms or pounds?" instead of the
  // Gym tab. A phone with no profile yet gets the library from setup itself (completeOnboarding).
  if (member) await enqueueWrite(async () => {
    const [{ fillEmptyExerciseLibrary }, { getDb }] = await Promise.all([import('@/onboarding/db/catalog'), import('@/db')]);
    // One step: a list that is half full is never filled again.
    const added = await inOneStep(() => fillEmptyExerciseLibrary(getDb()));
    // Preview proof 19 Dec 2026: an info line, not [ForgeErr]: a fresh install starts with an empty list (the normal
    // path), and the device QA robot labels every [ForgeErr] line an app bug.
    if (added > 0) console.log(`[start] the exercise list was empty at start-up: ${added} exercises added`);
  }).catch((e: unknown) => console.warn('[ForgeErr] empty exercise list fill (tries again next launch)', e));
}

export const useOnboarding = create<OnboardingState>()((set, get) => ({
  status: 'loading',
  demo: false,
  busy: false,
  bootError: null,
  erasedNote: null,

  start: () => {
    startRun ??= (async () => {
      try {
        try {
          await openAndUpgrade();
        } catch (e) {
          // R-1051: a handle that lost its native link is opened once more, never shown as broken.
          // A throw here comes from the open or upgrade step, before any timer is set, so nothing runs twice.
          if (!isStaleDbHandle(e)) throw e;
          console.warn('[boot] the database link went stale; opening it again', e);
          await resetDb();
          await openAndUpgrade();
        }
        // R-1051: one read before the app is shown. A link that went stale after the open is
        // replaced here, while nothing else holds it; boot() itself never reopens (it also runs
        // after a restore, with screens open). A second failure lands on the error screen in boot().
        await hasMemberProfile().catch(async (e: unknown) => {
          if (!isStaleDbHandle(e)) return; // boot() reads again and shows the error screen
          console.warn('[boot] the database link went stale; opening it again', e);
          await reopenDb();
        });
      } catch (e) {
        // Logged so a phone test's JS-error scan sees it; the screen shows plain words.
        console.error('[boot] start-up failed:', e);
        set({ status: 'error', demo: false, bootError: bootFailureFrom(e) });
        return;
      }
      // R-1340: pounds that came with the saved copy show from this start, before any page. Never throws.
      await takeWaitingUnit();
      await get().boot();
    })().finally(() => {
      startRun = null;
    });
    return startRun;
  },

  retry: async () => {
    if (startRun) return startRun;
    retryRun ??= (async () => {
      set({ status: 'loading', bootError: null });
      await resetDb();
      await get().start();
    })().finally(() => {
      retryRun = null;
    });
    return retryRun;
  },

  boot: async () => {
    // R-632: a pop-up address an offline erase left is dropped now. Never waited for, never throws.
    void retryForgetPushAddress();
    try {
      const [profile, demo] = await Promise.all([hasMemberProfile(), isDemoData()]);
      set({ status: profile ? 'ready' : 'welcome', demo, bootError: null });
      // R-680: an erase that kept failing is finished now: its old files always, other steps only while the
      // phone is empty. Never waited for, never throws.
      void retryEraseLeft({ hasProfile: profile });
    } catch (e) {
      // NEVER fall back to 'welcome': a transient read failure on a device full of
      // real training would present a first-run screen over it. Show a retry
      // instead — the member's data is safe and untouched behind it.
      console.error('[boot] reading the database failed:', e);
      set({ status: 'error', demo: false, bootError: bootFailureFrom(e) });
    }
  },

  refreshDemoFlag: async () => {
    try {
      set({ demo: await isDemoData() });
    } catch {
      /* leave the last known value — this only drives a badge */
    }
  },

  complete: async (input) => {
    set({ busy: true });
    try {
      await completeOnboarding(input);
      // R-1340: the unit of a saved profile shows from the first page.
      if (input.units) useSettings.getState().setUnitSystem(input.units);
      // R-632 G5: the next start must not drop the new person's pop-up address for the last person.
      await forgetPushRetryNote();
      await resetInMemoryState('set-up');
      // R-782: the app's first screen may offer "connect your gym" (Android, no gym yet).
      markWelcomeDone();
      set({ status: 'ready', demo: false, busy: false });
    } catch (err) {
      set({ busy: false });
      if (err instanceof ExistingDataError) {
        // The boot check was wrong (a failed read, a race): nothing was written.
        // Recover by re-reading and letting the member into their own app.
        await useOnboarding.getState().boot();
        return;
      }
      throw err;
    }
  },

  loadDemo: async () => {
    set({ busy: true });
    try {
      await loadDemoData();
      await resetInMemoryState('demo');
      set({ status: 'ready', demo: true, busy: false });
    } catch (err) {
      set({ busy: false });
      throw err;
    }
  },

  erase: async (opts) => {
    set({ busy: true });
    try {
      const failed = [...((await eraseAllData()) ?? [])];
      await resetInMemoryState('erase');
      // R-1270: after the rest and the workout are gone, so no open workout can reach the watch after its "forget".
      // `resetInMemoryState` hides a workout that could not be closed: close it once more. Still open: no "forget" now
      // (its next change would go to the watch again); the step counts as failed, as each other one.
      const open = (): boolean => useActiveWorkout.getState().active;
      if (open()) await useActiveWorkout.getState().discard().catch((e: unknown) => console.warn('[ForgeErr] erase: the workout did not close', e));
      failed.push(...(open() ? ['watch'] : await eraseWatchCopy()));
      await clearPopUps();
      // v0.25.1: the body figure is the member's own choice — the next member on this phone
      // starts on the default figure, like a fresh install.
      try {
        useTrackerPrefs.getState().setBodyFigure('male');
      } catch (e) {
        console.warn('[ForgeErr] erase: body figure not reset', e);
      }
      if (failed.length > 0 && !opts?.lastTry) {
        // The database is empty, but something outside it stayed: stay put; the screen offers "Try again".
        set({ demo: false, busy: false, erasedNote: null });
        return failed;
      }
      // R-680: on the last try, what still stays is kept and finished at the next start.
      if (failed.length > 0) await keepEraseLeft(failed);
      await leaveFirst(opts?.beforeWelcome, failed);
      // R-704: the bar repeats the done line only when nothing stayed (a kept step has its own words).
      const line = failed.length === 0 ? opts?.doneLine : undefined;
      const erasedNote = line ? { line, until: Date.now() + ERASED_NOTE_MS } : null;
      set({ status: 'welcome', demo: false, busy: false, erasedNote });
      await showFreshLook();
      return failed;
    } catch (err) {
      set({ busy: false });
      throw err;
    }
  },

  welcomeAfterErase: async (beforeWelcome) => {
    await leaveFirst(beforeWelcome);
    set({ status: 'welcome', demo: false, busy: false });
    await showFreshLook();
  },
}));
