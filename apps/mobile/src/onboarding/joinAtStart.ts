/**
 * join-one-journey A3: what the app opens by itself at its first screen when no gym link and no check-in poster waits.
 * The rules are pure (connectGym.findGymAskDue); this reads the phone and hands back the page, app/_layout.tsx opens it.
 */
import { getStoredAccount } from '@/cloud/accountMeta';
import { useGymShop } from '@/shop/gymStore';

import { findGymAskDue, findGymPath } from './connectGym';
import { clearFindGymAsk, hasSignInPassed, readFindGymAsk, saveFindGymAsk } from './findGymAsk';
import { readPendingGym } from './pendingGym';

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

/** The page to open now, or null. Never throws. */
export async function joinPathAtStart(i: JoinAtStart): Promise<string | null> {
  try {
    if (i.onJoinPage) return null;
    // Unknown is not "in no gym": the gym link is read back first.
    if (!useGymShop.persist.hasHydrated()) await useGymShop.persist.rehydrate();
    const inGym = useGymShop.getState().link != null;
    return (await findGymNow(i, inGym)) ? findGymPath('iphonecode') : null;
  } catch (e) {
    console.warn('[join at start] could not read what waits', e);
    return null;
  }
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
