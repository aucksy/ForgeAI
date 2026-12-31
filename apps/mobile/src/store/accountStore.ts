/**
 * The ForgeAI member account as UI state (tracker #50/#43): who is signed in, how the copy is doing,
 * and the actions behind Settings → Backup → "Keep your workouts on ForgeAI" and the welcome
 * screen's "Continue with Google". The work itself is in src/cloud (account.ts, copySync.ts).
 *
 * Sign-in brings the copy back at once: the whole server copy is read, merged into the phone (no
 * duplicate workouts, the newest edit wins), and on a phone still on the welcome screen the
 * member's profile is made from it, so the app opens as theirs.
 *
 * R-680: on a phone that is still empty, while the account holds saved workouts, the member is asked first
 * ("Restore" or "Don't restore", cloud/restoreAsk.ts). Restore goes on as above; Don't restore brings nothing back
 * and the set-up starts from the beginning.
 */
import { create } from 'zustand';

import { AccountError, ACCOUNT_WORDS, appleLeftLine, bringBackFailureWords, copyFailureWords } from '@/cloud/accountWords';
import { getStoredAccount, markSignIn, MERGE_PENDING_KEY, type StoredAccount } from '@/cloud/accountMeta';
import type { NameParts } from '@/cloud/accountName';
import { wakeWaitingCopies } from '@/cloud/copyLocal';
import type { ServerItem } from '@/cloud/copyPlan';
import { deadAccountLook } from '@/cloud/deadAccountLook';
import {
  bringBackCopy,
  copySitting,
  copyNow,
  copyStatus,
  forgetCopyStamp,
  onCopyEnded,
  pullCopy,
  restoreMarks,
  setCopyPaused,
  settleBringBack,
  stopWatchingCloudCopy,
  watchCloudCopy,
  type CopyStatus,
} from '@/cloud/copySync';
import { setMeta } from '@/db';
import { unpackProfile, type ProfileRow } from '@/cloud/pack';
import { onIphone } from '@/lib/onIphone';
import type { OnboardingInput } from '@/onboarding/form';
import type { WelcomeBack } from '@/onboarding/signFirst';
import type { Goal } from '@/types/models';

export type SignInOutcome =
  | { kind: 'cancelled' }
  /** R-1057 S4: `refused` = this phone's workouts belong to another account; `other` = that account, masked (D7).
   * R-1132 `noWorkouts`: it holds their data, but no workout. */
  /** `signedIn`: the account is known; what failed came after it (F370). */
  | { kind: 'error'; words: string; signedIn?: boolean; refused?: boolean; noWorkouts?: boolean; other?: string | null; otherWay?: 'google' | 'apple' | 'phone' | null }
  /** Signed in. `broughtBack` workouts came back; `setUp`: the welcome steps are still to do. */
  | {
      kind: 'signed-in';
      broughtBack: number;
      setUp: boolean;
      name: string | null;
      note: string | null;
      /** R-1011: the workouts did not come back (the copy keeps "bring back first"); SignFirst stays and offers Try again. */
      copyFailed?: boolean;
      /** R-1011: Google's first and last name (Google sign-in only); R-1057: Apple's, when Apple gave it. */
      nameParts?: NameParts | null;
      /** D33/D34: the saved data names a gym: the welcome shows the join screen in welcome-back mode; the app is NOT open yet. */
      welcomeBack?: WelcomeBack | null;
    };

interface AccountState {
  /** The account of this phone is known: read once, or written by a sign-in. Never goes back to false. */
  ready: boolean;
  /** F394: the newest read of the account failed and nothing is known yet (the welcome shows its two ways on). */
  failed: boolean;
  configured: boolean;
  account: StoredAccount | null;
  status: CopyStatus | null;
  busy: boolean;
  /** The last result to show under the card (a plain line), or null. */
  note: string | null;
  /**
   * F237: a phone sign-in on the welcome found a saved profile, and this phone has none yet. The welcome's own
   * paths (straight into the gym, "Set up the app") use it instead of new answers. Memory only.
   */
  welcomeProfile: OnboardingInput | null;
  /** F237: after the welcome set the app up from `welcomeProfile`, the saved profile in full (as Google's path). */
  takeSavedProfile: () => Promise<void>;
  /** Reads the account of this phone. May be called again ("Try again", Settings each time it opens). */
  init: () => Promise<void>;
  refreshStatus: () => Promise<void>;
  /** Google, Apple (R-1057, iPhone: `way: 'apple'`), or (F237) the number just proved on WhatsApp: `phone`. */
  /** onPicked: called once Google's or Apple's account picker has returned (R-1057: the screen's 15 s count starts then). */
  signIn: (opts?: { fromWelcome?: boolean; phone?: PhoneSignIn; way?: 'google' | 'apple'; onPicked?: () => void }) => Promise<SignInOutcome>;
  bringBack: () => Promise<string>;
  signOut: () => Promise<void>;
  /** The phone forgot an account that is gone on the server (cloud/account.forgetDeadAccount): nobody is signed in. */
  accountForgotten: () => void;
  deleteAccount: () => Promise<string>;
  /** The last delete left MettleUp's link at Apple (the erase shows how to remove it, DataCard.tsx). */
  lastDeleteAppleLeft: boolean;
}

/** F237: the WhatsApp proof, the first name typed and the 10 digits (only the last 2 are kept). */
export interface PhoneSignIn {
  proof: string;
  firstName: string;
  mobile10: string;
}

/** R-1132 (F462): nobody is signed in now: the account's Plus record goes at once. Never waits, never throws. */
function plusAfterSignOut(): void {
  void import('@/plan/planSync')
    .then((m) => m.followOwnedAfterAccountChange())
    .catch((e: unknown) => console.warn('[account] could not check Plus after the sign-out', e));
}

const GOALS: readonly Goal[] = ['muscle', 'fat_loss', 'strength', 'general'];
const LEVELS: readonly OnboardingInput['experience'][] = ['beginner', 'intermediate', 'advanced'];

/** The welcome screen's answers from a kept profile (no phone number, no body weight: never copied). PURE. */
export function onboardingFromProfile(p: ProfileRow): OnboardingInput {
  return {
    name: p.name,
    phoneE164: null,
    goal: GOALS.includes(p.goal as Goal) ? (p.goal as Goal) : 'general',
    experience: LEVELS.includes(p.experience as OnboardingInput['experience']) ? (p.experience as OnboardingInput['experience']) : 'beginner',
    age: p.age,
    heightCm: p.height_cm,
    gymName: p.gym_name,
    bodyWeightKg: null,
    targets: {
      calorieTarget: p.calorie_target,
      proteinTargetG: p.protein_target_g,
      carbsTargetG: p.carbs_target_g,
      fatTargetG: p.fat_target_g,
    },
    // R-1340: her pounds come with her. A saved kg says nothing: each older version saved it for everyone.
    ...(p.unit_system === 'imperial' ? { units: 'imperial' as const } : {}),
    // An older copy may have no gym name at all.
    ...((p.gym_name ?? '').trim() ? { gymNameFromCopy: p.gym_name } : {}),
  };
}

function profileIn(items: readonly ServerItem[]): ProfileRow | null {
  const u = items.find((s) => s.kind === 'u' && s.id === 'me' && s.data != null);
  return u?.data ? unpackProfile(u.data) : null;
}

/** The sign-in way the caller asked for: the WhatsApp proof, Apple (iPhone) or Google. Null = she closed the sheet. */
async function signInBy(opts: { phone?: PhoneSignIn; way?: 'google' | 'apple'; onPicked?: () => void }): Promise<StoredAccount | null> {
  const { signInWithGoogle, signInWithPhoneProof } = await import('@/cloud/account');
  if (opts.phone) return signInWithPhoneProof(opts.phone.proof, opts.phone.firstName, opts.phone.mobile10);
  if (opts.way === 'apple') return (await import('@/cloud/appleSignIn')).signInWithApple(opts.onPicked);
  return signInWithGoogle(opts.onPicked);
}

async function refreshScreens(): Promise<void> {
  const { useDashboard } = await import('@/store/dashboardStore');
  await useDashboard.getState().refresh().catch((e: unknown) => console.warn('[account] dashboard refresh after bring-back', e));
}

/** F394: each read of the account gets the next number. */
let readGen = 0;
/** The newest read, sign-in or sign-out that is in the store. The answer of an older read is ignored. */
let settledGen = 0;

/** A sign-in or a sign-out wrote the account: it is known now, and a read that began before it never writes over it. */
function accountKnown(account: StoredAccount | null): { ready: true; failed: false; account: StoredAccount | null } {
  settledGen = ++readGen;
  // join-one-journey B2: she signed out, or another account signed in: the number that the last person verified goes.
  const before = useAccount.getState().account;
  if (before && before.userId !== account?.userId) {
    import('@/shop/findGymApi')
      .then((m) => m.forgetFound())
      .catch((e: unknown) => console.warn('[account] the verified number could not be forgotten', e));
  }
  return { ready: true, failed: false, account };
}

export const useAccount = create<AccountState>()((set, get) => ({
  ready: false,
  failed: false,
  configured: false,
  account: null,
  status: null,
  busy: false,
  note: null,
  welcomeProfile: null,
  lastDeleteAppleLeft: false,

  takeSavedProfile: async () => {
    set({ welcomeProfile: null });
    setCopyPaused(true);
    try {
      // The profile was skipped by the first bring-back (none on the phone yet); now it is applied in full, so the
      // next copy never sends the shorter one over it (review, 25 Nov 2026).
      const again = await bringBackCopy(Date.now, undefined, { settles: true });
      if (!again.ok) await setMeta(MERGE_PENDING_KEY, '1');
    } catch (e) {
      console.warn('[account] the saved profile could not be applied; tried again before the next copy', e);
      await setMeta(MERGE_PENDING_KEY, '1').catch((e2: unknown) => console.warn('[account] could not mark the bring-back as pending', e2));
    } finally {
      setCopyPaused(false);
    }
  },

  init: async () => {
    const gen = ++readGen;
    if (get().failed) set({ failed: false });
    let configured = false;
    let account: StoredAccount | null = null;
    try {
      const { isAccountConfigured } = await import('@/cloud/account');
      configured = isAccountConfigured();
      account = configured ? await getStoredAccount() : null;
    } catch (e) {
      // F394: `ready` stayed false for good and the welcome kept its spinner. Every caller logs the error.
      if (gen === readGen && !get().ready) set({ failed: true });
      throw e;
    }
    if (gen < settledGen) return;
    settledGen = gen;
    set({ ready: true, failed: false, configured, account });
    if (account) await get().refreshStatus();
  },

  refreshStatus: async () => {
    try {
      set({ status: await copyStatus() });
    } catch (e) {
      console.warn('[account] could not read the copy status', e);
    }
  },

  signIn: async (opts = {}) => {
    if (get().busy) return { kind: 'cancelled' };
    set({ busy: true, note: null });
    // F475: a look for a dead account that runs now ends first, else its last step takes this sign-in away.
    const look = deadAccountLook();
    if (look) await look;
    // The background copy waits until the server copy is in (it would send this phone's state first).
    setCopyPaused(true);
    let copyAfter = false;
    try {
      // Audit FN-L4-phone-cloud-backup-ai-02: nothing of a member under 18 goes to MettleUp's server.
      const { profileUnder18 } = await import('@/cloud/copySync');
      if (await profileUnder18()) {
        // R-630 (design note 3a): "Sign in once" is allowed only to run the under-18 delete, which then signs out.
        // Nothing is brought back and nothing is sent: the copy stays paused and is never watched here.
        const { noteUnder18AppleLeft, readUnder18Job, runUnder18Job } = await import('@/cloud/under18Run');
        const job = await readUnder18Job();
        if (job?.account === 'todo') {
          const account = await signInBy(opts);
          if (!account) return { kind: 'cancelled' };
          if (opts.way === 'apple') await noteUnder18AppleLeft();
          const { useGymShop } = await import('@/shop/gymStore');
          const state = await runUnder18Job(useGymShop.getState().link ?? null);
          const { under18DeleteWords } = await import('@/cloud/ageRule');
          const { STAFF_LOGIN_WORDS } = await import('@/cloud/under18Job');
          const { thisPhoneOs } = await import('@/cloud/under18Ask');
          const words = state === 'staff' ? STAFF_LOGIN_WORDS : under18DeleteWords(state, thisPhoneOs(), (await readUnder18Job())?.appleLeft === true);
          // Signed out again when the delete went through; still signed in (and sending nothing) when it must retry.
          const { getStoredAccount } = await import('@/cloud/accountMeta');
          const left = await getStoredAccount();
          set({ ...accountKnown(left), note: words });
          return { kind: 'error', words };
        }
        const { PHONE_ACCOUNT_WORDS } = await import('@/cloud/phoneAccount');
        set({ note: PHONE_ACCOUNT_WORDS.under18 });
        return { kind: 'error', words: PHONE_ACCOUNT_WORDS.under18 };
      }
      const account = await signInBy(opts);
      if (!account) return { kind: 'cancelled' };
      const { lastGoogleNameParts } = await import('@/cloud/account');
      const { lastAppleNameParts } = await import('@/cloud/appleSignIn');
      const googleParts = (): NameParts | null => {
        if (opts.phone) return null;
        if (opts.way === 'apple') {
          const a = lastAppleNameParts();
          return a ? { first: a.first, last: a.last, full: [a.first, a.last].filter(Boolean).join(' ') || null } : null;
        }
        return lastGoogleNameParts();
      };
      set({ ...accountKnown(account), configured: true });
      // R-680: a restore mark left by another account is dropped now, never acted on for this one.
      await restoreMarks(account.userId);
      watchCloudCopy();
      forgetCopyStamp();
      copyAfter = true;
      // R-1132: this sign-in on this phone. An erase or a sign-out from here on ends it: nothing more is written.
      const sitting = await copySitting();
      const ended = async (): Promise<boolean> => sitting === null || (await copySitting()) !== sitting;
      const pulled = await pullCopy();
      if (await ended()) return { kind: 'cancelled' };
      if (!pulled.ok) {
        // Signed in; the bring-back is still pending, so the copy tries it again before sending anything.
        const note = bringBackFailureWords(pulled.failure);
        set({ note });
        return { kind: 'signed-in', broughtBack: 0, setUp: Boolean(opts.fromWelcome), name: account.name, note, copyFailed: true, nameParts: googleParts() };
      }
      // R-680: an empty phone asks before anything comes back (the copy stays paused while the member decides).
      const { askRestoreIfNeeded } = await import('@/cloud/restoreAsk');
      if ((await askRestoreIfNeeded(account.userId, pulled.data, account.name ?? null)) === 'fresh') {
        const { hasMemberProfile } = await import('@/onboarding/db/dataActions');
        await refreshScreens();
        return { kind: 'signed-in', broughtBack: 0, setUp: !(await hasMemberProfile()), name: account.name, note: null, nameParts: googleParts() };
      }
      const first = await bringBackCopy(Date.now, pulled.data, { sitting });
      if (await ended()) return { kind: 'cancelled' };
      if (!first.ok) {
        const note = bringBackFailureWords(first.failure);
        set({ note });
        return { kind: 'signed-in', broughtBack: 0, setUp: Boolean(opts.fromWelcome), name: account.name, note, copyFailed: true, nameParts: googleParts() };
      }
      let broughtBack = first.result.workouts;
      let setUp = false;
      let profileWaits = false;
      if (opts.fromWelcome) {
        const { hasMemberProfile } = await import('@/onboarding/db/dataActions');
        const profile = profileIn(pulled.data);
        const { useGymShop } = await import('@/shop/gymStore');
        const { welcomeBackFrom, saveWelcomeBack } = await import('@/onboarding/welcomeBackMark');
        const back = !(await hasMemberProfile()) ? welcomeBackFrom(profile, broughtBack, useGymShop.getState().link?.joinCode ?? null) : null;
        if (back && profile) {
          // D33/D34: her saved data names a gym. The app does NOT open yet: the welcome shows the join screen in
          // welcome-back mode, and finishWelcomeBack() sets the app up when she leaves it. The bring-back stays
          // pending, so nothing on this phone is sent before the saved profile is applied in full.
          await saveWelcomeBack({ back, profile: onboardingFromProfile(profile) });
          await refreshScreens();
          const note = ACCOUNT_WORDS.broughtBack(broughtBack);
          set({ note });
          return { kind: 'signed-in', broughtBack, setUp: false, name: account.name, note, nameParts: googleParts(), welcomeBack: back };
        }
        if (!(await hasMemberProfile()) && profile) {
          // The app opens as theirs: the welcome screen's own path, then the kept profile in full.
          const { useOnboarding } = await import('@/onboarding/store/onboardingStore');
          await useOnboarding.getState().complete(onboardingFromProfile(profile));
          // R-782: a member brought back from their copy is not new: no "connect your gym" screen.
          (await import('@/onboarding/connectGym')).takeWelcomeDone();
          const again = await bringBackCopy(Date.now, pulled.data, { sitting });
          if (again.ok) broughtBack += again.result.workouts;
        } else if (!profile) {
          setUp = !(await hasMemberProfile());
        }
      } else if (opts.phone) {
        // F237: the welcome goes on to the gym; it uses the saved profile when it sets the app up.
        const { hasMemberProfile } = await import('@/onboarding/db/dataActions');
        const profile = profileIn(pulled.data);
        if (profile && !(await hasMemberProfile())) {
          // R-1299: only the memory holds it now. "Bring back first" stays until takeSavedProfile (or, after a closed app,
          // the first copy after the setup), so new answers never go up over the saved profile.
          profileWaits = true;
          set({ welcomeProfile: onboardingFromProfile(profile) });
        }
      }
      // The server copy is in: from now on the phone's newer edits may go up.
      if (!profileWaits) await settleBringBack(sitting);
      await refreshScreens();
      const note = setUp && broughtBack === 0 ? ACCOUNT_WORDS.welcomeNothing : ACCOUNT_WORDS.broughtBack(broughtBack);
      set({ note });
      return { kind: 'signed-in', broughtBack, setUp, name: account.name, note, nameParts: googleParts() };
    } catch (e) {
      const words = e instanceof AccountError ? e.message : ACCOUNT_WORDS.couldNotSignIn;
      console.warn('[account] sign-in failed:', e instanceof AccountError ? e.detail : e);
      set({ note: words });
      const { REFUSED_OTHER_PERSON } = await import('@/cloud/account');
      if (e instanceof AccountError && e.detail === REFUSED_OTHER_PERSON) {
        // R-1057 S4: offer the account whose workouts are on this phone (masked), then the erase.
        const { getMeta } = await import('@/db');
        const { LAST_ACCOUNT_LOOK_KEY, parseAccountLook } = await import('@/cloud/accountMeta');
        const look = parseAccountLook(await getMeta(LAST_ACCOUNT_LOOK_KEY).catch((e2: unknown) => {
            console.warn('[account] could not read the last account look', e2);
            return null;
          }));
        const { countOwnWorkouts } = await import('@/onboarding/db/dataActions');
        const noWorkouts = await countOwnWorkouts().then((n) => n === 0, (e2: unknown) => {
          console.warn('[account] could not count the workouts here', e2);
          return false;
        });
        return { kind: 'error', words, noWorkouts, refused: true, other: look?.masked ?? null, otherWay: look?.way ?? null };
      }
      return { kind: 'error', words, signedIn: copyAfter && get().account != null };
    } finally {
      setCopyPaused(false);
      set({ busy: false });
      if (copyAfter) void copyNow('signed in', { force: true });
      void get().refreshStatus();
    }
  },

  bringBack: async () => {
    if (get().busy) return '';
    const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
    if (useActiveWorkout.getState().active) {
      set({ note: ACCOUNT_WORDS.finishWorkoutFirst });
      return ACCOUNT_WORDS.finishWorkoutFirst;
    }
    set({ busy: true, note: null });
    const look = deadAccountLook();
    if (look) await look;
    setCopyPaused(true);
    let ok = false;
    try {
      forgetCopyStamp();
      const r = await bringBackCopy(Date.now, undefined, { settles: true, idle: true });
      // R-1330: a workout started while the copy was read: nothing was written.
      const inWorkout = !r.ok && useActiveWorkout.getState().active;
      const note = r.ok ? ACCOUNT_WORDS.broughtBack(r.result.workouts) : inWorkout ? ACCOUNT_WORDS.finishWorkoutFirst : bringBackFailureWords(r.failure);
      if (r.ok) {
        ok = true;
        // F490: the server gave her saved copy, so the sign-in works: no "Sign in again" beside "3 workouts brought back".
        await markSignIn(false).catch((e: unknown) => console.warn('[account] the sign-in mark could not be cleared', e));
        // R-942: everything waiting goes now (it may have waited hours after a sign-in came back).
        await wakeWaitingCopies().catch((e: unknown) => console.warn('[account] could not wake the waiting changes', e));
        await refreshScreens();
      }
      set({ note });
      return note;
    } catch (e) {
      console.warn('[account] bring-back failed', e);
      const note = ACCOUNT_WORDS.bringBackFailed;
      set({ note });
      return note;
    } finally {
      setCopyPaused(false);
      set({ busy: false });
      if (ok) void copyNow('brought back', { force: true });
      void get().refreshStatus();
    }
  },

  signOut: async () => {
    set({ busy: true });
    try {
      stopWatchingCloudCopy();
      const { signOutAccount } = await import('@/cloud/account');
      await signOutAccount();
      plusAfterSignOut();
      set({ ...accountKnown(null), status: null, note: null });
    } catch (e) {
      console.warn('[account] sign-out failed', e);
      set({ note: ACCOUNT_WORDS.signOutFailed });
    } finally {
      set({ busy: false });
    }
  },

  accountForgotten: () => {
    // Not a sign-out (accountKnown): the same person goes on, so the number that she types or verifies now stays.
    settledGen = ++readGen;
    // Nobody is signed in now, as after a sign-out: the Plus record of the account that is gone goes too (R-1132, F462).
    plusAfterSignOut();
    set({ ready: true, failed: false, account: null, status: null, note: null });
  },

  deleteAccount: async () => {
    // Review (25 Nov): never while a sign-in is running (its end starts a copy).
    if (get().busy) return '';
    set({ busy: true, note: null, lastDeleteAppleLeft: false });
    const look = deadAccountLook();
    if (look) await look;
    try {
      const { deleteAccount } = await import('@/cloud/account');
      const { what, appleLeft } = await deleteAccount();
      stopWatchingCloudCopy();
      plusAfterSignOut();
      const done = what === 'kept' ? ACCOUNT_WORDS.deletedKeptSignIn : ACCOUNT_WORDS.deleted;
      const words = appleLeft ? `${done} ${appleLeftLine(onIphone())}` : done;
      set({ ...accountKnown(null), status: null, note: words, lastDeleteAppleLeft: appleLeft });
      return words;
    } catch (e) {
      const words = e instanceof AccountError ? e.message : copyFailureWords('offline');
      console.warn('[account] delete failed:', e instanceof AccountError ? e.detail : e);
      set({ note: words });
      return words;
    } finally {
      set({ busy: false });
    }
  },
}));

/**
 * R-680: the app was killed while the restore question was open, and the member tapped Restore at the next start. The
 * same as a sign-in's bring-back: read the copy, bring it back, set the app up from the saved profile when this phone
 * has none, then bring back again (the profile in full). A failure leaves MERGE_PENDING set, so the copy tries the
 * bring-back again before sending anything.
 */
export async function finishRestoreAfterRelaunch(): Promise<void> {
  setCopyPaused(true);
  try {
    forgetCopyStamp();
    const sitting = await copySitting();
    const pulled = await pullCopy();
    if (!pulled.ok) {
      console.warn(`[account] restore after a restart: the copy could not be read (${pulled.failure}); tried again later`);
      return;
    }
    const first = await bringBackCopy(Date.now, pulled.data, { sitting });
    if (!first.ok) {
      console.warn(`[account] restore after a restart: nothing came back (${first.failure}); tried again later`);
      return;
    }
    // R-1132: erased, signed out or signed in anew since the read began: no profile is made from it.
    if (sitting === null || (await copySitting()) !== sitting) return;
    const { hasMemberProfile } = await import('@/onboarding/db/dataActions');
    const profile = profileIn(pulled.data);
    if (profile && !(await hasMemberProfile())) {
      const { useOnboarding } = await import('@/onboarding/store/onboardingStore');
      await useOnboarding.getState().complete(onboardingFromProfile(profile));
      // R-782: a member brought back from their copy is not new: no "connect your gym" screen.
      (await import('@/onboarding/connectGym')).takeWelcomeDone();
      await bringBackCopy(Date.now, pulled.data, { sitting });
    }
    await settleBringBack(sitting);
    await refreshScreens();
  } catch (e) {
    console.warn('[account] restore after a restart failed; the bring-back is tried again before the next copy', e);
  } finally {
    setCopyPaused(false);
    void copyNow('restored after a restart', { force: true });
    void useAccount.getState().refreshStatus();
  }
}

/** While Settings shows the backup line: it is read again at the end of each copy. Returns "stop following". */
export function followCopyStatus(): () => void {
  return onCopyEnded(() => void useAccount.getState().refreshStatus());
}
