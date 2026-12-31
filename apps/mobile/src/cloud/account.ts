/**
 * The ForgeAI member account: "Continue with Google" (tracker #43 A, owner 24 Oct 2026), so a
 * member's workouts can come back on a new phone (#50). Supabase Auth with Google's ID token:
 *
 *   GoogleSignin.signIn()  (@react-native-google-signin/google-signin 16, already in the app for
 *                           the Drive backup; Android Credential flow, no browser)
 *   → supabase.auth.signInWithIdToken({ provider: 'google', token: idToken })
 *
 * (Supabase's own guide for Expo / React Native, read 24 Oct 2026.) The ID token's audience is the
 * WEB client id (app.json extra.googleWebClientId, the same one Drive uses); the Android client
 * (the app's Play package id, tracker #57, + the release key's SHA-1) only has to exist in the same Google Cloud
 * project. Until the owner makes them (supabase/README.md "Member accounts"), the id is a
 * placeholder and nothing here shows or runs (`isAccountConfigured`).
 *
 * "Join with your gym code" (the gym's member key, no account) and "Use without an account" are
 * not touched: an account is an extra. Asking Google for sign-in only never asks for Drive: the
 * Drive backup asks for its own permission when the member links it.
 */
import Constants from 'expo-constants';
import { GoogleSignin, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';

import { getDb, getMeta, setMeta } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';

import {
  getStoredAccount,
  LAST_ACCOUNT_LOOK_KEY,
  LAST_USER_KEY,
  markSignIn,
  MERGE_PENDING_KEY,
  ownerDecision,
  parseSetupWeight,
  setStoredAccount,
  SETUP_WEIGHT_KEY,
  type SetupWeight,
  type StoredAccount,
} from './accountMeta';
import { ACCOUNT_WORDS, AccountError, copyFailureWords, otherPersonNoWorkouts } from './accountWords';
import { maskedAccount } from './accountLook';
import { forgetAppleUserKey } from './appleSignIn';
import { getSupabase } from './client';
import { GYM_LINK_AT_SIGN_OUT_KEY, GYM_LINK_OF_OTHER_KEY, GYM_NAME_FROM_COPY_KEY, NO_LINK, PROFILE_MET_KEY, UNIT_PICKED_KEY, UNIT_SENT_KEY, UNIT_WAITING_KEY } from './profileKeeps';
import { isAccountBuild, isCloudConfigured } from './config';
import { clearCopyTables, readState, wakeWaitingCopies } from './copyLocal';
import { forgetDriveConfigure } from './drive';
import { forgetSession } from './forgetSession';
import { googleNameParts, type NameParts } from './accountName';
import { signInStateOf, type SignInState } from './signInState';
import { onIphone } from '@/lib/onIphone';
import { UPGRADE_SEEN_KEY } from '@/onboarding/upgradeAsk';

const webClientId: string = (Constants.expoConfig?.extra as { googleWebClientId?: string } | undefined)?.googleWebClientId ?? '';
const iosClientId: string = (Constants.expoConfig?.extra as { googleIosClientId?: string } | undefined)?.googleIosClientId ?? '';

/** Shown and usable only when the build has the server and a real Google client id. */
export function isAccountConfigured(): boolean {
  return isAccountBuild();
}

/** The Google answer's ID token and name, whatever shape this google-signin version returns. */
type GoogleUser = { email?: string; name?: string | null; givenName?: string | null; familyName?: string | null };
function googleOf(res: unknown): { idToken: string | null; email: string | null; name: string | null; parts: NameParts } {
  const r = res as { data?: { idToken?: string | null; user?: GoogleUser }; idToken?: string | null; user?: GoogleUser } | null;
  const user = r?.data?.user ?? r?.user;
  return { idToken: r?.data?.idToken ?? r?.idToken ?? null, email: user?.email ?? null, name: user?.name ?? null, parts: googleNameParts(user) };
}

/** R-1011: the last Google sign-in's first and last name on this run (never stored), for the join screen. */
let lastNameParts: NameParts | null = null;
export function lastGoogleNameParts(): NameParts | null {
  return lastNameParts;
}

/**
 * Sign in. Returns the account, or null when the member closed Google's sheet. Every other failure
 * throws an AccountError with words to show (the reason itself only reaches the log).
 */
export async function signInWithGoogle(onPicked?: () => void): Promise<StoredAccount | null> {
  if (!isAccountConfigured()) throw new AccountError(ACCOUNT_WORDS.notInThisVersion, 'no googleWebClientId or Supabase config in this build');
  // Sign-in only (name and email): never Drive's permission. Drive sets its own again when used.
  // R-1057: Google sign-in on iPhone too, with its own iOS client id (app.json extra.googleIosClientId).
  GoogleSignin.configure({ webClientId, iosClientId: iosClientId || undefined, offlineAccess: false });
  forgetDriveConfigure();
  let res: unknown;
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    res = await GoogleSignin.signIn();
  } catch (e) {
    if (isErrorWithCode(e)) {
      if (e.code === statusCodes.SIGN_IN_CANCELLED) return null;
      if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) throw new AccountError(ACCOUNT_WORDS.noPlayServices, 'PLAY_SERVICES_NOT_AVAILABLE');
    }
    const code = (e as { code?: unknown })?.code;
    if (code === 'DEVELOPER_ERROR' || code === 10 || code === '10') {
      throw new AccountError(ACCOUNT_WORDS.notInThisVersion, 'DEVELOPER_ERROR: the Android OAuth client (this app’s package id + this build’s SHA-1) is missing in Google Cloud');
    }
    throw new AccountError(ACCOUNT_WORDS.couldNotSignIn, `google sign-in failed: ${String(code ?? '')} ${(e as { message?: string })?.message ?? ''}`);
  }
  if ((res as { type?: string })?.type === 'cancelled') return null;
  // R-1057 review fix: Google's account picker has returned; the screen's 15 s "could not connect" count starts now.
  onPicked?.();
  const g = googleOf(res);
  lastNameParts = g.parts;
  if (!g.idToken) throw new AccountError(ACCOUNT_WORDS.notInThisVersion, 'Google returned no ID token: googleWebClientId is not the project’s WEB client id');

  const { data, error } = await getSupabase().auth.signInWithIdToken({ provider: 'google', token: g.idToken });
  if (error || !data.user) {
    const msg = error?.message ?? 'no user';
    // "Provider is not enabled" / "Unacceptable audience": the owner's Supabase step is not done.
    const notReady = /provider|audience|not enabled/i.test(msg);
    throw new AccountError(notReady ? copyFailureWords('not-ready') : ACCOUNT_WORDS.couldNotSignIn, `supabase signInWithIdToken: ${msg}`);
  }
  return adoptSignIn({ userId: data.user.id, email: data.user.email ?? g.email, name: g.name, since: Date.now(), way: 'google' }, ACCOUNT_WORDS.otherPerson);
}

/**
 * F237 (owner, 25 Nov 2026, R-627): sign in with the number the member just proved on WhatsApp. The Edge Function
 * "phone-account" checks the proof and answers with a one-time sign-in token for this number's account (made on its
 * first use; see supabase/migrations/0099). The proof is only looked at, so the same proof still joins the gym.
 * Then the same rules as Google: whose copy is on this phone, bring the server copy back first.
 * Throws an AccountError with words to show; never shows the made-up e-mail.
 */
export async function signInWithPhoneProof(proof: string, firstName: string, mobile10: string): Promise<StoredAccount> {
  if (!isAccountConfigured()) throw new AccountError(ACCOUNT_WORDS.notInThisVersion, 'no Supabase config in this build');
  const { phoneAccountAnswerFrom, phoneAccountProblemWords, phoneEnd, PHONE_ACCOUNT_WORDS } = await import('./phoneAccount');
  let raw: unknown = null;
  try {
    const { data, error } = await getSupabase().functions.invoke('phone-account', { body: { proof, name: firstName } });
    if (error) {
      // A non-2xx answer still carries the reason in its body.
      const ctx = (error as { context?: { json?: () => Promise<unknown> } }).context;
      raw = ctx?.json
        ? await ctx.json().catch((e2: unknown) => {
            console.warn('[account] the phone-account answer could not be read', e2);
            return null;
          })
        : null;
      if (!raw) throw new AccountError(phoneAccountProblemWords('offline'), `phone-account: ${error.message}`);
    } else {
      raw = data;
    }
  } catch (e) {
    if (e instanceof AccountError) throw e;
    throw new AccountError(phoneAccountProblemWords('offline'), `phone-account call failed: ${e instanceof Error ? e.message : String(e)}`);
  }
  const a = phoneAccountAnswerFrom(raw);
  if (!a.ok) throw new AccountError(phoneAccountProblemWords(a.problem), `phone-account refused: ${a.problem}`);
  const { data, error } = await getSupabase().auth.verifyOtp({ token_hash: a.tokenHash, type: 'magiclink' });
  if (error || !data.user) {
    throw new AccountError(phoneAccountProblemWords('server'), `verifyOtp: ${error?.message ?? 'no user'}`);
  }
  console.log(`[account] signed in with the phone number${a.fresh ? ' (new account)' : ''}`);
  return adoptSignIn(
    { userId: data.user.id, email: null, name: firstName || null, since: Date.now(), phoneEnd: phoneEnd(mobile10), way: 'phone' },
    PHONE_ACCOUNT_WORDS.otherPerson,
  );
}

/** R-1057 S4: the detail of the refusal "another person's workouts are on this phone" (accountStore reads it). */
export const REFUSED_OTHER_PERSON = 'refused-other-person';

/**
 * After the server sign-in: whose copy records are on this phone, then keep the account. Refused = signed out.
 * Exported for Apple (appleSignIn.ts), which follows the same rules.
 */
export async function adoptSignIn(account: StoredAccount, otherPersonWords: string): Promise<StoredAccount> {
  // Whose copy records are on this phone (kept across a sign-out; gone with an erase)?
  const last = (await getMeta(LAST_USER_KEY)) || null;
  // R-1132: a phone with someone's own data, not only workouts, asks before another account is used.
  const { countOwnWorkouts, holdsOwnData } = await import('@/onboarding/db/dataActions');
  const decision = ownerDecision(last, account.userId, await holdsOwnData());
  if (decision === 'refuse') {
    // Someone else's own data is on this phone: it stays theirs, the member chooses (sign in as them, or erase).
    try {
      await forgetSession();
    } catch (e) {
      console.warn('[account] could not forget the refused sign-in', e);
    }
    if ((await countOwnWorkouts()) === 0) throw new AccountError(otherPersonNoWorkouts(otherPersonWords), REFUSED_OTHER_PERSON);
    throw new AccountError(otherPersonWords, REFUSED_OTHER_PERSON);
  }
  if (decision === 'clear') {
    await clearCopyTables();
    if (last) {
      await noteSetupWeight(last, account.userId);
      await forgetUnitAndGymOf();
    }
  }
  // Bring the server copy back before anything on the phone is sent (cleared only by a bring-back that works).
  await setMeta(MERGE_PENDING_KEY, '1');
  await setMeta(LAST_USER_KEY, account.userId);
  await setStoredAccount(account);
  if (await getMeta(GYM_LINK_AT_SIGN_OUT_KEY)) await setMeta(GYM_LINK_AT_SIGN_OUT_KEY, '');
  // R-1057 S4: remember who signed in here (masked), so a later refused sign-in can offer "Sign in as <masked>".
  if (account.way) {
    const masked = maskedAccount({ way: account.way, email: account.email, phoneEnd: account.phoneEnd ?? null });
    await setMeta(LAST_ACCOUNT_LOOK_KEY, JSON.stringify({ way: account.way, masked }));
  }
  await markSignIn(false);
  // R-1058 S2: this phone has signed in once: the once-only upgrade ask ("Not now") never shows on it.
  await setMeta(UPGRADE_SEEN_KEY, String(Date.now()));
  // R-942: changes that failed while signed out are due now, not after their wait (up to 6 hours).
  await wakeWaitingCopies().catch((e: unknown) => console.warn('[account] could not wake the waiting changes', e));
  // R-1058 S17: the free month's first day on this phone goes to the account now (privacy notice: at sign-in).
  void import('@/plan/planSync')
    .then((m) => m.followPlanDayAfterSignIn())
    .catch((e: unknown) => console.warn('[account] could not send the free month start', e));
  // R-1132 (F462): another person's Plus on this phone goes now, not at the next hourly check.
  void import('@/plan/planSync')
    .then((m) => m.followOwnedAfterAccountChange())
    .catch((e: unknown) => console.warn('[account] could not check Plus after the sign-in', e));
  return account;
}

/**
 * R-1340: each account starts with its own unit and gym: kg and an empty gym name, and a saved profile fills both. A gym that
 * was joined after the sign-out belongs to the new account: its name goes into Profile.
 * Safe to run twice: an app that stops in the middle does it again at the next sign-in.
 */
async function forgetUnitAndGymOf(): Promise<void> {
  const { isDemoData } = await import('@/onboarding/db/dataActions');
  const { useSettings } = await import('@/store/settingsStore');
  const { useGymShop } = await import('@/shop/gymStore');
  const link = (): ReturnType<typeof useGymShop.getState>['link'] => useGymShop.getState().link;
  useSettings.getState().setUnitSystem('metric');
  const sample = await enqueueWrite(async () => {
    const demo = await isDemoData();
    const noted = await getMeta(GYM_LINK_AT_SIGN_OUT_KEY);
    const ofOther = noted ? (noted === NO_LINK ? '' : noted) : (link()?.memberId ?? '');
    await getDb().withTransactionAsync(async () => {
      await setMeta(UNIT_PICKED_KEY, '');
      await setMeta(UNIT_WAITING_KEY, '');
      await setMeta(UNIT_SENT_KEY, '');
      await setMeta(GYM_NAME_FROM_COPY_KEY, '');
      await setMeta(PROFILE_MET_KEY, '');
      await setMeta(GYM_LINK_OF_OTHER_KEY, ofOther);
      // An account with no saved profile takes the row of this phone at its first copy: the row changes too.
      if (!demo) await getDb().runAsync("UPDATE user_profile SET unit_system = 'metric', gym_name = ''");
    });
    return demo;
  });
  if (sample) return;
  const { applyGymName, deviceGymNameDeps } = await import('@/onboarding/gymNameFill');
  await applyGymName(deviceGymNameDeps(() => link()?.gymName, () => link()?.memberId));
}

/** R-1340: whose gym link is on this phone at a sign-out (forgetUnitAndGymOf). Never stops the sign-out. */
async function noteGymAtSignOut(): Promise<void> {
  try {
    if (!(await getStoredAccount())) return;
    const { useGymShop } = await import('@/shop/gymStore');
    await setMeta(GYM_LINK_AT_SIGN_OUT_KEY, useGymShop.getState().link?.memberId ?? NO_LINK);
  } catch (e) {
    console.warn('[account] the gym of this phone was not noted at the sign-out', e);
  }
}

/**
 * R-1132: another account is let in on a phone that holds only the set-up answers of `last`. Its one body weight is
 * noted here; the bring-back takes it away once it has read that the new account has a profile online (copySync.ts).
 * The account whose set-up it was comes back first: nothing is taken away.
 */
async function noteSetupWeight(last: string, next: string): Promise<void> {
  const { isDemoData } = await import('@/onboarding/db/dataActions');
  const rows = await getDb().getAllAsync<{ date_iso: string; weight_kg: number }>('SELECT date_iso, weight_kg FROM body_weight LIMIT 2');
  const one = rows.length === 1 && !(await isDemoData()) ? rows[0] : null;
  // Still the weight of an earlier note (that account's bring-back never worked): still the set-up of the same account.
  const before = parseSetupWeight(await getMeta(SETUP_WEIGHT_KEY));
  const of = one && before && before.day === one.date_iso && before.kg === one.weight_kg ? before.of : last;
  const note: SetupWeight | null = one && of !== next ? { user: next, of, day: one.date_iso, kg: one.weight_kg } : null;
  await setMeta(SETUP_WEIGHT_KEY, note ? JSON.stringify(note) : '');
}

/**
 * Is the server sign-in still there (it renews itself while the app is open)? R-942 G5 review: 'unknown' when the
 * renewal failed only for no internet (the sign-in stays stored), so the start check never cries "signed out" offline.
 */
export async function signInState(): Promise<SignInState> {
  if (!isCloudConfigured()) return 'none';
  try {
    const { data, error } = await getSupabase().auth.getSession();
    return signInStateOf({ session: data.session, error }, isAuthRetryableFetchError);
  } catch (e) {
    console.warn('[account] could not read the sign-in', e);
    return 'unknown';
  }
}

export async function hasLiveSignIn(): Promise<boolean> {
  return (await signInState()) === 'live';
}

/**
 * Sign out on this phone: the workouts stay; the copy simply stops. Works offline (the local sign-in
 * is forgotten even when the server cannot be told). Google itself is signed out too, unless the
 * Drive backup still uses that Google account.
 *
 * What this phone copied (and what still waits to be sent) is KEPT, with whose it is: signing in
 * again as the same person carries on with the newest edits winning; another person's sign-in
 * empties it first (signInWithGoogle).
 */
export async function signOutAccount(): Promise<void> {
  // R-1132: with or without the internet. Fails only when the phone's own storage does: then nobody is told "signed out".
  // The account goes before the wait for the server: an app closed in that wait never says "Sign in again" at the next start.
  await forgetSession(async () => {
    await noteGymAtSignOut();
    await setStoredAccount(null);
    await markSignIn(false);
    await forgetAppleUserKey();
  });
  if ((await getMeta('drive_linked')) !== '1') {
    try {
      await GoogleSignin.signOut();
    } catch (e) {
      console.warn('[account] Google sign-out failed', e);
    }
  }
}

/**
 * The phone half of "Delete my account": the records of the copy, whose copy it was, and the sign-in go. Workouts, the
 * profile and settings stay. ONLY after the server said that the account is deleted, reset or gone (deleteAccount,
 * forgetDeadAccount); never after a failed call. The caller stops the copy first.
 */
export async function forgetAccountHere(): Promise<void> {
  await clearCopyTables();
  await setMeta(LAST_USER_KEY, '');
  await setMeta(MERGE_PENDING_KEY, '');
  // R-1340: the next account does not know this phone's unit, and has not met its profile.
  await setMeta(UNIT_SENT_KEY, '');
  await setMeta(PROFILE_MET_KEY, '');
  // R-1405: before the sign-out drops the gift: this phone's old workouts never earn a second one.
  await import('@/plan/memberPlanStore')
    .then((m) => m.lifeGone())
    .catch((e: unknown) => console.warn('[account] could not close Plus for life', e));
  await signOutAccount();
}

/** How long a running copy may take to stop before forgetDeadAccount leaves everything as it is. */
const DEAD_HALT_MS = 5000;

/**
 * join-one-journey F475: a member "started again" by the gym has no account any more, but the phone still stores it, so
 * a later WhatsApp verify would stop and she would get no backup. Asks the server about the stored account; forgets it
 * only on a clear 'reset' or 'gone' for the account that is still stored. Offline, too slow, an error, a server without
 * the function, an odd answer, or a sign-in at work: nothing changes. True = forgotten. Never throws.
 */
export async function forgetDeadAccount(): Promise<boolean> {
  try {
    const { useAccount } = await import('@/store/accountStore');
    const asked = await getStoredAccount();
    if (!asked || useAccount.getState().busy) return false;
    const { apiAccountState } = await import('./copyApi');
    const r = await apiAccountState(asked.userId);
    if (!r.ok || (r.data.state !== 'gone' && r.data.state !== 'reset')) return false;
    const { haltCopyAndWait, setCopyPaused, stopWatchingCloudCopy, watchCloudCopy } = await import('./copySync');
    // The account that is stored now must be the one that the server spoke about.
    const same = async (): Promise<boolean> => !useAccount.getState().busy && (await getStoredAccount())?.userId === asked.userId;
    if (!(await same())) return false;
    stopWatchingCloudCopy();
    let forgotten = false;
    try {
      if ((await haltCopyAndWait(DEAD_HALT_MS)) && (await same())) {
        await forgetAccountHere();
        forgotten = true;
        useAccount.getState().accountForgotten();
        console.log(`[account] the stored account is ${r.data.state} on the server; the phone forgot it`);
      }
    } finally {
      setCopyPaused(false);
      if (!forgotten) watchCloudCopy();
    }
    return forgotten;
  } catch (e) {
    console.warn('[ForgeErr] account: the stored account could not be looked up or forgotten', e);
    return false;
  }
}

export interface AccountDeleted {
  what: 'deleted' | 'kept';
  /** The account signs in with Apple, and MettleUp's link at Apple is still there: she is told how to remove it. */
  appleLeft: boolean;
}

/**
 * Delete the server copy and the account (Google Play's "Delete my account"). The phone's workouts
 * stay. 'kept': the account is also a gym's sign-in (an owner's, a trainer's, an older gym-sync
 * member's), so the server deleted only the copy and kept the sign-in.
 *
 * Apple 5.1.1(v): an account with Sign in with Apple also ends its link at Apple. On iPhone Apple asks her to confirm
 * and gives a one-time code; our panel server deletes FIRST and then tells Apple, so a failed delete never ends the
 * link. Only a closed Apple sheet or a failed delete stops the delete.
 */
export async function deleteAccount(): Promise<AccountDeleted> {
  const { copySitting, haltCopyAndWait, setCopyPaused, stopWatchingCloudCopy, watchCloudCopy } = await import('./copySync');
  const sitting = await copySitting();
  // Not deleted: the copy carries on as before.
  const resume = (): void => {
    setCopyPaused(false);
    watchCloudCopy();
  };
  // Audit S1 (FN-B-run-phone-cloud-backup-ai-a-01): no copy may still be sending when the server deletes, or its
  // last batches would be saved again after the delete.
  stopWatchingCloudCopy();
  if (!(await haltCopyAndWait())) {
    resume();
    throw new AccountError(copyFailureWords('offline'), 'delete: a running copy did not finish in time');
  }
  let done: AccountDeleted;
  try {
    // Apple's sheet can stay open for minutes: a copy, or another sign-in, may have started behind it.
    const stillSame = async (): Promise<boolean> => (await haltCopyAndWait()) && (await copySitting()) === sitting;
    done = await deleteOnServer(stillSame);
  } catch (e) {
    resume();
    throw e;
  }
  try {
    // The copy is gone on the server: this phone's record of it means nothing now.
    await forgetAccountHere();
  } finally {
    // Signed out now: a copy finds nobody signed in and sends nothing.
    setCopyPaused(false);
  }
  // R-1208: the gym's values of check-in by location go with the account; the gym link itself stays on the phone.
  await import('@/shop/nearCheckInRun')
    .then((m) => m.forgetNearCheckIn({ nobody: true }))
    .catch((e: unknown) => console.warn('[account] check-in by location could not be forgotten', e));
  return done;
}

/** The key of the sign-in on this phone (renewed when it is old), or null when there is none. */
async function signInToken(): Promise<string | null> {
  try {
    return (await getSupabase().auth.getSession()).data.session?.access_token ?? null;
  } catch (e) {
    console.warn('[account] the sign-in could not be read for the delete', e);
    return null;
  }
}

/** After a delete with no clear answer: how often the server is asked, and for how long after the sending. */
const LOST_ASK_EVERY_MS = 5000;
const LOST_ASK_UNTIL_MS = 40_000;

/**
 * No clear answer to a delete that was sent at `sentAt`. Our server finishes it also when the phone has left, which can take
 * 36 s, so "still here" is asked again. A login that a gym also uses stays: then nothing is online of what this phone had
 * sent. The state is asked once more after that, because the account can go between the two questions. Null = not deleted, or
 * not known.
 */
async function endOfLostDelete(userId: string | null, sentAt: number): Promise<'deleted' | 'kept' | null> {
  if (!userId) return null;
  const { apiAccountState, apiCopyCount } = await import('./copyApi');
  const state = async (): Promise<string | null> => {
    const r = await apiAccountState(userId, 8000);
    return r.ok ? r.data.state : null;
  };
  const hadSent = (await readState()).length > 0;
  for (;;) {
    let now = await state();
    if (now === 'here') {
      const online = hadSent ? await apiCopyCount() : null;
      if (online?.ok && online.data.items === 0) {
        now = await state();
        if (now === 'here') return 'kept';
      }
    }
    if (now === 'gone' || now === 'reset') return 'deleted';
    if (Date.now() + LOST_ASK_EVERY_MS > sentAt + LOST_ASK_UNTIL_MS) return null;
    await new Promise<void>((go) => setTimeout(go, LOST_ASK_EVERY_MS));
  }
}

/** The server half of deleteAccount. `stillSame`: the copy is stopped and she is still the one who confirmed. */
async function deleteOnServer(stillSame: () => Promise<boolean>): Promise<AccountDeleted> {
  const { apiAccountDelete, apiAccountState } = await import('./copyApi');
  const { appleCode, isAppleAccount, workerDelete } = await import('./appleRevoke');
  const userId = (await getStoredAccount())?.userId ?? null;
  // An earlier delete can have gone through with its answer lost: then the server refuses this sign-in. Told as "not
  // deleted", her next sign-in here would be refused as "another person's workouts". So the server is asked.
  const isGone = async (): Promise<boolean> => {
    if (!userId) return false;
    const r = await apiAccountState(userId, 8000);
    return r.ok && r.data.state !== 'here';
  };
  const apple = await isAppleAccount();
  const token = apple && onIphone() ? await signInToken() : null;
  if (token) {
    const asked = await appleCode();
    if (asked === 'closed') throw new AccountError(ACCOUNT_WORDS.appleClosed, 'delete: Apple sheet closed');
    if (!(await stillSame())) throw new AccountError(copyFailureWords('offline'), 'delete: a copy or another sign-in started behind Apple’s sheet');
    if (asked !== 'error') {
      const key = (await signInToken()) ?? token;
      const sentAt = Date.now();
      const r = await workerDelete(asked.code, key);
      if (r.kind === 'done') return { what: r.what, appleLeft: !r.revoked };
      if (r.kind === 'unknown') {
        const what = await endOfLostDelete(userId, sentAt);
        if (what) return { what, appleLeft: true };
      }
      if (r.kind !== 'off') {
        const failure = r.kind === 'failed' ? r.failure : 'offline';
        if (failure === 'signed-out' && (await isGone())) return { what: 'deleted', appleLeft: true };
        throw new AccountError(copyFailureWords(failure), `delete-apple: ${r.kind} ${failure}`);
      }
    }
  }
  const r = await apiAccountDelete();
  if (r.ok) return { what: r.data, appleLeft: apple };
  const noSignIn = apple && onIphone() && !token;
  if ((r.failure === 'signed-out' || noSignIn) && (await isGone())) return { what: 'deleted', appleLeft: apple };
  throw new AccountError(copyFailureWords(r.failure), `member_account_delete: ${r.failure}`);
}
