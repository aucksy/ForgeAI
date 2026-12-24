/**
 * R-1132: a job with the gym's answer belongs to the phone, the sign-in and the gym it began with. It starts here, and
 * calls the function it gets back right before each write: that one throws when the phone was erased, another account
 * signed in (or this one signed out), or the member left or changed the gym meanwhile. Then the job writes nothing.
 */
import { getStoredAccount } from '@/cloud/accountMeta';
import { eraseMark } from '@/db/eraseMark';

import { useGymShop } from './gymStore';

export class GymJobStopped extends Error {
  constructor() {
    super('the phone, the account or the gym changed while this was still running; nothing more was written');
    this.name = 'GymJobStopped';
  }
}

async function accountNow(): Promise<string | null> {
  try {
    return (await getStoredAccount())?.userId ?? null;
  } catch (e) {
    console.warn('[ForgeErr] gym job: the account could not be read', e);
    return null;
  }
}

/** `memberKey`: the gym link the job is for (a new join has a new key). */
export function beginGymJob(memberKey: string): () => Promise<void> {
  const mark = eraseMark();
  const began = accountNow();
  return async () => {
    // The account first: nothing may wait between the look at the mark and the link, and the caller's write.
    const same = (await began) === (await accountNow());
    if (!same || mark !== eraseMark() || useGymShop.getState().link?.memberKey !== memberKey) throw new GymJobStopped();
  };
}
