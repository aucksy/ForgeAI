/**
 * R-630 slice A, design note section 3a: the sheet before an age under 18 is saved, and what "Delete and continue"
 * starts. Shared by onboarding, Settings -> Profile and the first open after the update (3b). Words need the owner's
 * yes before release (R-630 HIM question 3).
 */
import { Platform } from 'react-native';

import { askConfirm } from '@/components/ui/confirmStore';
import { onIphone } from '@/lib/onIphone';
import { useGymShop } from '@/shop/gymStore';

import { getStoredAccount } from './accountMeta';
import { ACCOUNT_WORDS } from './accountWords';
import { under18SheetBody, type PhoneOs } from './ageRule';

/** This phone's platform, for the backup words (Google backup on Android, iCloud on iPhone). */
export const thisPhoneOs = (): PhoneOs => (Platform.OS === 'ios' ? 'ios' : 'android');

export const UNDER18_SHEET = {
  title: 'MettleUp is for people 18 and older',
  confirmLabel: 'Delete and continue',
  cancelLabel: 'Cancel',
} as const;

/** Ask the member. true = "Delete and continue". */
export async function askUnder18(): Promise<boolean> {
  // An Apple account on iPhone: Apple's own screen comes after the tap, so the question says so.
  const appleAccount = onIphone() && (await getStoredAccount())?.way === 'apple';
  const body = under18SheetBody(thisPhoneOs());
  return askConfirm({ ...UNDER18_SHEET, body: appleAccount ? `${body} ${ACCOUNT_WORDS.deleteAppleConfirmUnder18}` : body, destructive: true });
}

/** After "Delete and continue" and the age is saved: start the delete job. Never throws. */
export async function afterUnder18Confirmed(): Promise<void> {
  try {
    // G5 code review: from now on nothing more goes to the gym, not even the leaderboard (termsReask.ts).
    const { setUnder18Hold } = await import('@/shop/termsReask');
    setUnder18Hold(true);
    const { startUnder18Delete } = await import('./under18Run');
    await startUnder18Delete(useGymShop.getState().link ?? null);
  } catch (e) {
    console.warn('[under18] could not start the delete', e);
  }
}

/**
 * At every app open (root layout). A delete job not finished: try it again. No job but a stored age under 18
 * (typed before this update, or brought back by a restore): the same sheet (design note 3b). Cancel opens the age
 * to fix it; nothing is deleted. Until the member answers, nothing uploads (profileUnder18 stops every upload).
 */
export async function startUnder18Check(): Promise<void> {
  try {
    const { readUnder18Job, runUnder18Job } = await import('./under18Run');
    const link = useGymShop.getState().link ?? null;
    const job = await readUnder18Job();
    if (job) {
      if (job.gym === 'todo' || job.account === 'todo') await runUnder18Job(link);
      return;
    }
    const { profileUnder18 } = await import('./copySync');
    if (!(await profileUnder18())) return;
    if (await askUnder18()) await afterUnder18Confirmed();
    else {
      const { router } = await import('expo-router');
      router.push('/edit-profile');
    }
  } catch (e) {
    console.warn('[under18] start-up check failed', e);
  }
}
