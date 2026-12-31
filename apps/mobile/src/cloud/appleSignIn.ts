/**
 * R-1057 (night build 15 Dec 2026, D17): "Continue with Apple", iPhone only. Native Sign in with Apple
 * (expo-apple-authentication) gives an ID token; Supabase signs in with it:
 *
 *   raw nonce (expo-crypto, random)  ->  SHA256(raw) goes to Apple inside the request
 *   AppleAuthentication.signInAsync({ FULL_NAME, EMAIL, nonce: hashed })
 *   -> supabase.auth.signInWithIdToken({ provider: 'apple', token: identityToken, nonce: raw })
 *
 * Supabase hashes the raw nonce itself and compares it with the one inside Apple's token, so a stolen token cannot be
 * replayed. Apple gives the full name ONLY on the very first sign-in: it is saved to the server account at once
 * (auth.updateUser user data) before anything else, so a reinstall still knows it. Apple's user id is kept in this
 * phone's secure store: on every iPhone start the app asks Apple whether that sign-in is still allowed
 * (getCredentialStateAsync) and signs out ONLY on "revoked" or "not found" (an error, no internet or a simulator change
 * nothing). Then the same adoptSignIn rules as Google (whose workouts are on this phone).
 *
 * No Apple on Android (D17). The native modules are loaded lazily, so the pure rules below run in tests.
 */
import { Platform } from 'react-native';

import { onIphone } from '@/lib/onIphone';

import type { StoredAccount } from './accountMeta';

/** Apple's cancel code when she closes the sheet (expo-apple-authentication). */
export const APPLE_CANCEL_CODE = 'ERR_REQUEST_CANCELED';
/** Secure-store key for Apple's user id (kept on this phone only, for the start check). */
export const APPLE_USER_KEY = 'apple_user_id';

/** Apple's user id leaves this phone (every sign-out and account delete). Never throws; Android never had one. */
export async function forgetAppleUserKey(): Promise<void> {
  if (!onIphone()) return;
  try {
    const SecureStore = await import('expo-secure-store');
    await SecureStore.deleteItemAsync(APPLE_USER_KEY);
  } catch (e) {
    console.warn('[account] the Apple user id could not be removed', e);
  }
}

/** Apple's credential state names as numbers (AppleAuthenticationCredentialState). */
export const APPLE_STATE = { REVOKED: 0, AUTHORIZED: 1, NOT_FOUND: 2, TRANSFERRED: 3 } as const;

/** Sign out at start only when Apple says the sign-in was taken back or is unknown to it. PURE. */
export function appleSignOutNeeded(state: number | null | undefined): boolean {
  return state === APPLE_STATE.REVOKED || state === APPLE_STATE.NOT_FOUND;
}

/** Apple's full name (only given on the first sign-in) as account user data, or null when Apple gave none. PURE. */
export function appleNameData(
  fullName: { givenName?: string | null; familyName?: string | null } | null | undefined,
): { full_name: string; given_name: string; family_name: string } | null {
  const given = (fullName?.givenName ?? '').trim();
  const family = (fullName?.familyName ?? '').trim();
  if (!given && !family) return null;
  return { full_name: [given, family].filter(Boolean).join(' '), given_name: given, family_name: family };
}

/** A random raw nonce (32 hex characters from two random UUIDs). */
async function rawNonce(): Promise<string> {
  const Crypto = await import('expo-crypto');
  return (Crypto.randomUUID() + Crypto.randomUUID()).replace(/-/g, '');
}

/** The last Apple sign-in's first and last name on this run (Apple gives it once), for the join screen. */
let lastParts: { first: string | null; last: string | null } | null = null;
export function lastAppleNameParts(): { first: string | null; last: string | null } | null {
  return lastParts;
}

/** The name Apple gave in this run of the app, for the same Apple user. */
let keptName: { user: string; data: NonNullable<ReturnType<typeof appleNameData>> } | null = null;

/**
 * Sign in with Apple (iPhone). Returns the account, or null when she closed Apple's sheet. Every other failure throws
 * an AccountError with words to show.
 */
export async function signInWithApple(onPicked?: () => void): Promise<StoredAccount | null> {
  const { ACCOUNT_WORDS, AccountError, copyFailureWords } = await import('./accountWords');
  if (Platform.OS !== 'ios') throw new AccountError(ACCOUNT_WORDS.couldNotSignIn, 'Apple sign-in is iPhone only (D17)');
  const { isAccountConfigured, adoptSignIn } = await import('./account');
  if (!isAccountConfigured()) throw new AccountError(ACCOUNT_WORDS.couldNotSignIn, 'no Supabase config in this build');
  const Apple = await import('expo-apple-authentication');
  const Crypto = await import('expo-crypto');
  const raw = await rawNonce();
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
  let cred: Awaited<ReturnType<typeof Apple.signInAsync>>;
  try {
    cred = await Apple.signInAsync({
      requestedScopes: [Apple.AppleAuthenticationScope.FULL_NAME, Apple.AppleAuthenticationScope.EMAIL],
      nonce: hashed,
    });
  } catch (e) {
    if ((e as { code?: unknown })?.code === APPLE_CANCEL_CODE) return null;
    throw new AccountError(ACCOUNT_WORDS.couldNotSignIn, `apple sign-in failed: ${(e as { message?: string })?.message ?? String(e)}`);
  }
  // R-1057 review fix: Apple's sheet has returned; the screen's 15 s "could not connect" count starts now.
  onPicked?.();
  if (!cred.identityToken) throw new AccountError(ACCOUNT_WORDS.couldNotSignIn, 'Apple returned no identity token');
  // Apple gives the name only once: kept before the request, so a second try after a lost answer still has it.
  const nameData = appleNameData(cred.fullName) ?? (keptName?.user === cred.user ? keptName.data : null);
  if (nameData) keptName = { user: cred.user, data: nameData };
  const { getSupabase } = await import('./client');
  const { data, error } = await getSupabase().auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken, nonce: raw });
  if (error || !data.user) {
    const msg = error?.message ?? 'no user';
    const notReady = /provider|audience|not enabled/i.test(msg);
    throw new AccountError(notReady ? copyFailureWords('not-ready') : ACCOUNT_WORDS.couldNotSignIn, `supabase signInWithIdToken apple: ${msg}`);
  }
  // Save it to the account first, so a reinstall knows it.
  lastParts = nameData ? { first: nameData.given_name || null, last: nameData.family_name || null } : null;
  if (nameData) {
    try {
      await getSupabase().auth.updateUser({ data: nameData });
    } catch (e) {
      console.warn('[account] could not save the Apple name to the account', e);
    }
  }
  const metaName = (data.user.user_metadata as { full_name?: unknown } | undefined)?.full_name;
  const name = nameData?.full_name ?? (typeof metaName === 'string' && metaName.trim() ? metaName.trim() : null);
  const adopted = await adoptSignIn(
    { userId: data.user.id, email: data.user.email ?? cred.email ?? null, name, since: Date.now(), way: 'apple' },
    ACCOUNT_WORDS.otherPerson,
  );
  // Only after the account was let in: a refused Apple ID of another person never stays on this phone.
  try {
    const SecureStore = await import('expo-secure-store');
    await SecureStore.setItemAsync(APPLE_USER_KEY, cred.user);
  } catch (e) {
    console.warn('[account] could not keep the Apple user id', e);
  }
  return adopted;
}

/**
 * iPhone start: is the Apple sign-in still allowed? Only for an account signed in with Apple. Signs out (workouts
 * stay on the phone) only on "revoked" or "not found"; anything else, including an error, changes nothing.
 * "Revoked" can also mean that her delete went through and its answer was lost. Then the phone must also forget whose
 * copy it holds, or her next sign-in is refused as "another person's workouts": so our server is asked first.
 * Returns true when nobody is signed in any more.
 */
export async function checkAppleSignInAtStart(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    const { getStoredAccount } = await import('./accountMeta');
    const account = await getStoredAccount();
    if (!account || account.way !== 'apple') return false;
    // Under 18: the link at Apple goes first, the delete can still wait for the internet, and it needs this sign-in.
    if ((await (await import('./under18Run')).readUnder18Job())?.account === 'todo') return false;
    const SecureStore = await import('expo-secure-store');
    const appleUser = await SecureStore.getItemAsync(APPLE_USER_KEY);
    if (!appleUser) return false;
    const Apple = await import('expo-apple-authentication');
    const state = await Apple.getCredentialStateAsync(appleUser);
    if (!appleSignOutNeeded(state)) return false;
    const { apiAccountState } = await import('./copyApi');
    const there = await apiAccountState(account.userId, 8000);
    if (!there.ok) {
      console.warn('[account] Apple took this sign-in back, but the account could not be looked up; asked again at the next start');
      return false;
    }
    if (there.data.state !== 'here') return (await import('./deadAccountLook')).lookForDeadAccount();
    const { signOutAccount } = await import('./account');
    await signOutAccount();
    // R-1132 (F462, D7b): nobody is signed in now: the account's Plus record goes at once, as after a sign-out in Settings.
    void import('@/plan/planSync')
      .then((m) => m.followOwnedAfterAccountChange())
      .catch((e: unknown) => console.warn('[account] could not check Plus after the sign-out', e));
    console.log('[account] Apple says this sign-in was taken back: signed out, workouts kept on this phone');
    return true;
  } catch (e) {
    console.warn('[account] the Apple sign-in check failed; nothing changes', e);
    return false;
  }
}
