/**
 * R-630 slice A: runs the under-18 delete job (cloud/under18Job.ts) against the server. Kept apart from the pure job
 * so its tests load no native module. Called at "Delete and continue" and on every app open while the job is not done.
 */
import { getMeta, setMeta } from '@/db';
import { onIphone } from '@/lib/onIphone';
import type { GymLink } from '@/shop/types';

import { getStoredAccount, LAST_USER_KEY, MERGE_PENDING_KEY } from './accountMeta';
import { gymDeleteOutcome, jobRunning, jobState, newJob, parseJob, stepJob, UNDER18_JOB_KEY, type Under18Job } from './under18Job';

async function saveJob(job: Under18Job): Promise<void> {
  await setMeta(UNDER18_JOB_KEY, JSON.stringify(job));
}

/** The job now, or null when no under-18 delete was ever asked for. */
export async function readUnder18Job(): Promise<Under18Job | null> {
  return parseJob(await getMeta(UNDER18_JOB_KEY));
}

/** Start the job at "Delete and continue" (or keep the one already there), then try it once. */
export async function startUnder18Delete(link: GymLink | null): Promise<ReturnType<typeof jobState>> {
  const had = await readUnder18Job();
  // A phone that remembers whose copy it holds (LAST_USER_KEY) also needs the account delete, even signed out.
  const stored = await getStoredAccount();
  const knowsAccount = stored != null || !!(await getMeta(LAST_USER_KEY));
  const job = had && jobRunning(had) ? had : newJob(link != null, knowsAccount);
  // Saved at once: the sign-in read below can take 8 s, and an app closed in that time must still delete.
  const fresh = job !== had && job.account === 'todo';
  await saveJob(fresh && stored?.way === 'apple' ? { ...job, appleLeft: true } : job);
  // ios-store-review: an account with Sign in with Apple. Saved before Apple's sheet opens, so an app closed on the
  // sheet still says how to remove the link. Asked only here: a retry never opens the sheet.
  if (fresh && (await (await import('./appleRevoke')).isAppleAccount())) {
    await noteUnder18AppleLeft();
    await endAppleLink();
  }
  return runUnder18Job(link);
}

/**
 * iPhone, signed in: Apple asks her to confirm, and our server ends MettleUp's link at Apple. Whatever comes back, the
 * delete goes on. Never throws. The start check does not sign her out for this while the delete is still to do
 * (appleSignIn.ts checkAppleSignInAtStart).
 */
async function endAppleLink(): Promise<void> {
  try {
    if (!onIphone()) return;
    const { getSupabase } = await import('./client');
    const token = async (): Promise<string | null> => (await getSupabase().auth.getSession()).data.session?.access_token ?? null;
    const before = await token();
    if (!before) return;
    const { appleCode, workerRevoke } = await import('./appleRevoke');
    const asked = await appleCode();
    if (typeof asked === 'string') return;
    if (!(await workerRevoke(asked.code, (await token()) ?? before))) return;
    // Read again: another run may have moved the job on.
    const now = await readUnder18Job();
    if (now) await saveJob({ ...now, appleLeft: false });
  } catch (e) {
    console.warn('[under18] the link at Apple could not be ended', e);
  }
}

/** She signed in with Apple only to run the delete: that made a new link at Apple, and the done line says so. */
export async function noteUnder18AppleLeft(): Promise<void> {
  const job = await readUnder18Job();
  if (job) await saveJob({ ...job, appleLeft: true });
}

/** One try of what is still to do. Never throws. */
export async function runUnder18Job(link: GymLink | null): Promise<ReturnType<typeof jobState>> {
  const job = await readUnder18Job();
  if (!job) return 'deleted';
  const { apiGymUnder18Delete } = await import('@/shop/gymApi');
  const { apiUnder18Delete } = await import('./copyApi');
  const { hasLiveSignIn, signOutAccount } = await import('./account');
  const signedIn = (await getStoredAccount()) != null && (await hasLiveSignIn());
  const next = await stepJob(job, {
    gymDelete: async () => {
      // G5 code review: "no gym" counts only once the gym store has loaded; before that it may just be "not read yet",
      // so try again at the next open. A gym the store does know is used.
      const { useGymShop } = await import('@/shop/gymStore');
      const gym = link ?? useGymShop.getState().link;
      if (!gym) {
        // Left the gym since: the key is gone, and the leave already ended the sharing.
        return useGymShop.persist.hasHydrated() ? 'done' : 'offline';
      }
      return gymDeleteOutcome(await apiGymUnder18Delete(gym.memberKey));
    },
    accountDelete: signedIn
      ? async () => {
          const r = await apiUnder18Delete();
          if (r.ok) {
            // Either way this phone stops: the copy is gone, or the staff login is kept but nothing more is sent.
            const { clearCopyTables } = await import('./copyLocal');
            await clearCopyTables();
            await setMeta(LAST_USER_KEY, '');
            await setMeta(MERGE_PENDING_KEY, '');
            // R-1405: as "Delete my account": the workouts here never earn a second Plus for life.
            (await import('@/plan/memberPlanStore')).lifeGone();
            await signOutAccount();
            // R-1132 (F462, D7b): nobody is signed in now: the account's Plus record goes at once, as after a sign-out in Settings.
            void import('@/plan/planSync')
              .then((m) => m.followOwnedAfterAccountChange())
              .catch((e: unknown) => console.warn('[account] could not check Plus after the sign-out', e));
            return r.data;
          }
          if (r.failure === 'offline') return 'offline';
          if (r.failure === 'signed-out') return 'signedOut';
          return 'failed';
        }
      : null,
  });
  await saveJob(next);
  return jobState(next);
}
