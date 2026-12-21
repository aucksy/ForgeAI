/**
 * Who is signed in on this device, for the whole panel (14 Oct 2026; Gym Panel step 1).
 *
 * The device keeps ONE key (in `forgeai.cloudGym.v1`): an old owner key, or since 0010 a person's
 * session key. When the key changes — sign in, sign out, start a gym online — CrmApp remounts the
 * whole panel on the new key, so no screen ever shows one gym's records under another gym's key.
 *
 * Going online sets the browser's own copy of the gym ASIDE (kept under a dated key, never
 * deleted), so signing out later lands on the welcome screen instead of resurrecting old local
 * records next to nothing.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { isDemoLocked } from '../../lib/demoLock';
import { STORAGE_KEY } from '../data/local';
import { CLOUD_GYM_KEY, clearCloudGym, readCloudGym, writeCloudGym, type CloudGym } from '../shop/cloudGym';
import { browserSavedCopy } from '../data/savedCopy';
import { clearBranchKeys } from '../branches/logic';
import { clearPushMarker } from '../logic/pushKeepAlive';
import { cleanOnSignOut } from '../logic/signOutClean';
import * as authApi from './api';
import { can, roleOf, type Action } from './permissions';
import { lostWords, SIGNED_OUT_WORDS, type Role, type SignedIn } from './signin';

/**
 * R-55: signing out (or losing the key) deletes this device's copy of the gym (savedCopy.ts). Step 3:
 * NOT what is still waiting to be sent (data/outbox.ts, filed by gym): an unsent payment is never
 * deleted; the next sign-in to the same gym on this device sends it. Staff & sign-in greys out
 * "Sign out" while anything is still waiting.
 */
function forgetOfflineCopy(): void {
  browserSavedCopy()?.clear().catch((e: unknown) => console.warn('[offline copy] not cleared', e));
}

/**
 * #41: the keys this device kept for the OTHER branches go too. Signing out signs each of them out
 * on the server (`signOutRest`); a lost key just forgets them (they may still work: harmless, since
 * only this device ever had them, and the owner's "Sign out everywhere" ends them).
 */
function forgetBranchKeys(current: string | null | undefined, signOutRest: boolean): void {
  const keys = Object.values(clearBranchKeys(safeStorage()));
  if (!signOutRest) return;
  for (const k of keys) if (k !== current) void authApi.signOut(k);
}

interface AuthContextValue {
  /** This device's cloud gym and key, or null for a browser-only gym. */
  session: CloudGym | null;
  /** A one-off message for the welcome screen (e.g. "you were signed out"). */
  notice: string | null;
  /** Keep a sign-in on this device. `online` false keeps the records in this browser for now. */
  adopt: (s: SignedIn, opts: { online: boolean; demo?: boolean }) => void;
  /** Sign this device out and forget its key. */
  signOut: () => Promise<void>;
  /** The key stopped working (removed, or signed out from another device). */
  lost: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** The signed-in person's role; a browser-only gym or an old owner key is the owner. */
export function useRole(): Role {
  return roleOf(useAuth().session);
}

/** `const allowed = useCan(); allowed('voidReceipt')` — what this device's person may do (permissions.ts). */
export function useCan(): (action: Action) => boolean {
  const role = useRole();
  return useCallback((action: Action) => can(role, action), [role]);
}

/** Move this browser's own copy of the gym aside, if it holds anything. Never deletes it. */
export function setAsideLocalGym(store: Storage | null = safeStorage()): void {
  if (!store) return;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (raw === null) return;
    if (hasRecords(raw)) store.setItem(`${STORAGE_KEY}-before-online-${Date.now()}`, raw);
    store.removeItem(STORAGE_KEY);
  } catch {
    // Storage blocked: nothing to set aside.
  }
}

function hasRecords(raw: string): boolean {
  try {
    const s = (JSON.parse(raw) as { snapshot?: Record<string, unknown[]> }).snapshot ?? {};
    return ['members', 'plans', 'payments', 'visits'].some((k) => Array.isArray(s[k]) && s[k].length > 0);
  } catch {
    return true; // unreadable: keep it, someone may want it
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<CloudGym | null>(() => readCloudGym());
  const [notice, setNotice] = useState<string | null>(null);

  // Another tab signed in, out, or put the records online: this tab follows at once instead of
  // showing (and saving into) a gym that is no longer this device's.
  useEffect(() => {
    // R-119: the demo gym follows nobody's sign-in; it is made-up data in this page only.
    if (isDemoLocked()) return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === CLOUD_GYM_KEY || e.key === null) window.location.reload();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const adopt = useCallback((s: SignedIn, opts: { online: boolean; demo?: boolean }) => {
    if (isDemoLocked()) return; // R-119: the demo never takes over, or sets aside, a real gym
    const gym: CloudGym = {
      gymId: s.gymId,
      ownerKey: s.sessionKey,
      joinCode: s.joinCode,
      name: s.name,
      demo: opts.demo === true,
      online: opts.online,
      person: s.person,
    };
    if (opts.online) setAsideLocalGym();
    writeCloudGym(gym);
    setNotice(null);
    setSession(gym);
  }, []);

  const signOut = useCallback(async () => {
    if (isDemoLocked()) return; // R-119: nothing in the demo signs the real gym out or empties its copy
    const key = readCloudGym()?.ownerKey;
    if (key) await authApi.signOut(key);
    forgetBranchKeys(key, true);
    // R-1097 1b (E22): a signed-out device is never saved for alerts again by the keep-alive.
    clearPushMarker();
    clearCloudGym();
    forgetOfflineCopy();
    cleanOnSignOut(); // R-850: the next person on this computer sees none of these help questions
    setNotice('You are signed out of this device.');
    setSession(null);
  }, []);

  const lost = useCallback(() => {
    if (isDemoLocked()) return; // R-119
    const key = readCloudGym()?.ownerKey ?? null;
    clearCloudGym();
    forgetOfflineCopy();
    cleanOnSignOut(); // R-850
    forgetBranchKeys(key, false);
    setSession(null);
    // Several polls can find the dead key at once: only the first one (with the key) sets the words.
    if (!key) return;
    setNotice(SIGNED_OUT_WORDS);
    // UAT U-A14: a person the owner REMOVED gets their own words (they can't come back with a code).
    void authApi.keyStatus(key).then((status) => {
      if (status === 'removed') setNotice((now) => (now === SIGNED_OUT_WORDS ? lostWords(status) : now));
    });
  }, []);

  const value = useMemo(() => ({ session, notice, adopt, signOut, lost }), [session, notice, adopt, signOut, lost]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
