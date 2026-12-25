/**
 * R-1153 (F327): the phone's own backup keeps small copies of the profile photo and, when the member chose it, of the
 * progress photos. A restore or its undo changes those photos, so the copies follow. The member's result never waits
 * for this. Never throws.
 */
import { refreshPhotoBackup } from '@/tracker/services/photoBackup';
import { renewProfileCopy } from '@/tracker/services/profilePhoto';

export async function renewPhotoCopies(): Promise<void> {
  await renewProfileCopy();
  await refreshPhotoBackup();
}
