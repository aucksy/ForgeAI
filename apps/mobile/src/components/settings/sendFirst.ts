/**
 * R-680: "Start over" first sends what is not in the account yet, then says what stays behind. Moved out of
 * DataCard.tsx as it was, so a test can run it (R-1132).
 */
import { copyNow, copyStatus, hasUnqueuedChanges } from '@/cloud/copySync';
import { phoneHasMediaNotInCopy } from '@/onboarding/eraseDevice';

/** R-680: how long Start over waits for the latest changes to reach the account before it asks. */
export const SEND_FIRST_MS = 15_000;

/** R-680: Start over first sends what is not in the account yet (at most SEND_FIRST_MS), then reads what is left. */
export async function sendFirst(): Promise<{ unsent: boolean; hasMedia: boolean }> {
  try {
    const late = await Promise.race([
      copyNow('before start over', { force: true }).then(() => false),
      new Promise<boolean>((r) => setTimeout(() => r(true), SEND_FIRST_MS)),
    ]);
    // R-1132 D2: a workout too long for the account never waits in the queue, but it is not saved either.
    const s = await copyStatus();
    // Nor is what no copy has queued yet: the copy did not end in time, or it failed before it could.
    const unsent = late || s.waiting > 0 || s.tooLong != null || (await hasUnqueuedChanges());
    return { unsent, hasMedia: await phoneHasMediaNotInCopy() };
  } catch (e) {
    // In doubt, the member is told: both lines show.
    console.warn('[ForgeErr] start over: could not check what is saved in the account', e);
    return { unsent: true, hasMedia: true };
  }
}
