/**
 * join-one-journey A3 and A4: what the app opens by itself at its first screen when no gym link and no check-in poster
 * waits: first the join that the phone closed while WhatsApp was open (both phones), then a closed check of "Find your
 * gym" (both phones), then the iPhone's one "Find your gym". The rules are gymFirstApi.appHeldWaiting and connectGym.findGymAskDue; this reads the phone and hands back the
 * page, app/_layout.tsx opens it.
 */
import { getStoredAccount } from '@/cloud/accountMeta';
import { readFindCheck } from '@/shop/findGymCheck';
import { useGymShop } from '@/shop/gymStore';
import { setPendingInvite } from '@/shop/pendingInvite';

import { findGymAskDue, findGymPath } from './connectGym';
import { clearFindGymAsk, hasSignInPassed, readFindGymAsk, saveFindGymAsk } from './findGymAsk';
import { appHeldWaiting, forgetSavedHeld } from './gymFirstApi';
import type { HeldJoin } from './joinQuiet';
import { readPendingGym, savePendingGym } from './pendingGym';

export interface JoinAtStart {
  iphone: boolean;
  /** The welcome showed in this run, whatever the way out. */
  fromWelcome: boolean;
  /** A gym link or a check-in poster reached the app in this run: that gym is known, so nobody is asked for it. */
  onLink: boolean;
  /** "Skip for now", "Verify later" or welcome back (gymFirstApi.takeLandOnGym). */
  landed: boolean;
  verified: boolean;
  /** A page of a join is open already (installReferrer.isJoinPage): nothing opens over it. */
  onJoinPage: boolean;
}

/** Is there an account on this phone? An unreadable one counts as none. */
async function hasAccount(): Promise<boolean> {
  try {
    return (await getStoredAccount()) != null;
  } catch (e) {
    console.warn('[join at start] could not read the account; treated as signed out', e);
    return false;
  }
}

/** Does a running check of "Find your gym" wait for this account? */
async function findCheckWaits(): Promise<boolean> {
  try {
    return (await readFindCheck((await getStoredAccount())?.userId ?? null)) != null;
    // unread-ok: a check that cannot be read does not open by itself; "Find my gym" stays in the Gym tab.
  } catch (e) {
    console.warn('[join at start] could not read a closed check', e);
    return false;
  }
}

/** The page to open now, or null. Never throws. */
export async function joinPathAtStart(i: JoinAtStart): Promise<string | null> {
  try {
    if (i.onJoinPage) return null;
    // Unknown is not "in no gym": the gym link is read back first.
    if (!useGymShop.persist.hasHydrated()) await useGymShop.persist.rehydrate();
    const link = useGymShop.getState().link;
    const inGym = link != null;
    const held = await appHeldWaiting(link?.joinCode ?? null);
    if (held?.kind === 'open') return held.path;
    if (held) {
      await rememberHeld(held.held);
      return null;
    }
    // M4: the phone closed the app while she was in WhatsApp for "Find your gym": the page opens again and goes on.
    if (!inGym && !i.onLink && (await findCheckWaits())) return findGymPath();
    return (await findGymNow(i, inGym)) ? findGymPath('iphonecode') : null;
  } catch (e) {
    console.warn('[join at start] could not read what waits', e);
    return null;
  }
}

/**
 * A4: the check of the closed join is over (the message was never sent): no screen opens. The Gym tab shows "Join {gym}"
 * with the typed name; that card needs an account, so without one the gym's code waits like a tapped link.
 */
async function rememberHeld(h: HeldJoin): Promise<void> {
  if (await hasAccount()) await savePendingGym({ joinCode: h.code, gymName: h.gymName, first: h.first, last: h.last });
  else setPendingInvite(h.code, 'link');
  await forgetSavedHeld();
}

/** A3: "Find your gym" once for each account with no gym; the ask is saved before the page opens. */
async function findGymNow(i: JoinAtStart, inGym: boolean): Promise<boolean> {
  if (!i.iphone) return false;
  const savedAskAt = await readFindGymAsk();
  if (inGym) {
    if (savedAskAt != null) await clearFindGymAsk();
    return false;
  }
  const nowMs = Date.now();
  const signedIn = hasSignInPassed() || (await hasAccount());
  const { fromWelcome, landed, verified } = i;
  if (!findGymAskDue({ iphone: i.iphone, fromWelcome, signedIn, inGym, codeWaiting: i.onLink, landed, verified, savedAskAt, nowMs })) return false;
  // A remembered gym ("Join {gym}" on the Gym tab) is known already.
  if (await readPendingGym(false)) return false;
  if (savedAskAt == null) await saveFindGymAsk(nowMs);
  return true;
}
