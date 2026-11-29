/**
 * R-630 slice B (design note 3d): the calls behind shop/termsReask.ts. At every open (after the under-18 check): send a
 * tick the server has not confirmed, learn from the account whether another phone already ticked, open or keep the
 * sharing pause, and open the "terms changed" sheet when needed. Nothing here throws.
 */
import { getMeta, setMeta } from '@/db';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';

import { useGymShop } from './gymStore';
import { AGREED_KEY, agreementKept, agreementRecord, TERMS_AGREED_VERSION } from './joinTerms';
import { applyJoinSharing, type SharingChoice } from './joinSharing';
import { parsePendingTick, pendingTickRecord, reaskNeeded, setTermsPaused, setUnder18Hold, TICK_PENDING_KEY, tickPartsToSend } from './termsReask';
import type { GymLink } from './types';

async function gymLinkNow(): Promise<GymLink | null> {
  const s = useGymShop;
  if (!s.persist.hasHydrated()) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => resolve(), 5000);
      const unsub = s.persist.onFinishHydration(() => {
        clearTimeout(timer);
        unsub();
        resolve();
      });
    });
  }
  return s.getState().link ?? null;
}

async function signedInNow(): Promise<boolean> {
  try {
    const { getStoredAccount } = await import('@/cloud/accountMeta');
    if ((await getStoredAccount()) == null) return false;
    const { hasLiveSignIn } = await import('@/cloud/account');
    return await hasLiveSignIn();
  } catch (e) {
    console.warn('[terms] could not read the sign-in', e);
    return false;
  }
}

/**
 * The pause just opened: the pop-up code is saved now (its other triggers are a gym change, the switch, and coming
 * back to the app). The trainer summary and machine use go at their next run, as before.
 */
function resumeSharing(): void {
  void import('./pushToken')
    .then((m) => m.syncPushToken())
    .catch((e: unknown) => console.warn('[terms] could not resume the pop-up code', e));
}

/** Send the parts of a kept tick the server has not confirmed (the gym member record, the account). Never throws. */
export async function sendPendingTick(): Promise<void> {
  try {
    const p = parsePendingTick(await getMeta(TICK_PENDING_KEY));
    if (!p) return;
    const link = await gymLinkNow();
    const signedIn = await signedInNow();
    const parts = tickPartsToSend(p, { memberId: link?.memberId ?? null, signedIn });
    const next = { ...p };
    if (parts.gym && link) {
      const { apiTermsTick } = await import('./gymApi');
      const r = await apiTermsTick(link.memberKey, p.v, p.how);
      if (r.ok) next.gymSent = link.memberId;
      else console.warn('[terms] the gym did not keep the tick yet', 'missing' in r ? 'no 0110 on the server' : r.error.kind);
    }
    if (parts.account) {
      const { apiAccountTermsTick } = await import('@/cloud/copyApi');
      const r = await apiAccountTermsTick(p.v, p.how);
      if (r.ok) next.accountSent = true;
      else console.warn('[terms] the account did not keep the tick yet', r.failure);
    }
    if (next.gymSent !== p.gymSent || next.accountSent !== p.accountSent) await setMeta(TICK_PENDING_KEY, pendingTickRecord(next));
  } catch (e) {
    console.warn('[terms] sending the tick failed', e);
  }
}

/** At every open, after the under-18 check. Opens the sheet when the member must tick again. Never throws. */
export async function startTermsCheck(): Promise<void> {
  try {
    const { profileUnder18 } = await import('@/cloud/copySync');
    const under18 = await profileUnder18();
    setUnder18Hold(under18);
    if (under18) return; // the under-18 sheet and delete come first; nothing is shared, then or after
    await sendPendingTick();
    const link = await gymLinkNow();
    const signedIn = await signedInNow();
    let kept = await getMeta(AGREED_KEY).catch((e: unknown) => {
      console.warn('[terms] could not read the kept tick', e);
      return null;
    });
    let accountVersion: string | null = null;
    if (signedIn && !agreementKept(kept)) {
      const { apiAccountTerms } = await import('@/cloud/copyApi');
      const r = await apiAccountTerms();
      if (r.ok) accountVersion = r.data;
      if (accountVersion === TERMS_AGREED_VERSION && link == null) {
        // Ticked on another phone of the same account, and this phone is in no gym: kept here too. In a gym the sheet
        // asks instead (G5 code review point 10), so nothing this phone's gym gets is lifted without the member's choice.
        kept = agreementRecord(Date.now());
        await setMeta(AGREED_KEY, kept);
        await setMeta(TICK_PENDING_KEY, pendingTickRecord({ v: TERMS_AGREED_VERSION, how: 'reask', gymSent: null, accountSent: true }));
        await sendPendingTick();
      }
    }
    const ask = reaskNeeded({ kept, inGym: link != null, signedIn, accountVersion });
    setTermsPaused(ask && link != null);
    if (!(ask && link != null)) resumeSharing();
    if (!ask) return;
    const { router } = await import('expo-router');
    router.push('/terms-changed');
  } catch (e) {
    // The pause stays on (the safe side); the next open asks again.
    console.warn('[terms] start-up check failed', e);
  }
}

/** "Agree and continue" on the sheet: the tick, the sharing choice (in a gym), and the server copy. Never throws. */
export async function agreeFromReask(choice: SharingChoice | null): Promise<void> {
  try {
    // G5 code review: the member's choice first, so nothing they said no to goes out once the pause opens.
    if (choice) applyJoinSharing(choice, usePhonePrefs.getState());
    const { saveTermsAgreed } = await import('./useTermsAgreement');
    await saveTermsAgreed(true, 'reask');
    resumeSharing();
    await sendPendingTick();
  } catch (e) {
    console.warn('[terms] saving the tick from the sheet failed', e);
  }
}
