/**
 * R-942 device UAT link, QA builds only (the 'backupStopped' stand-in written into app.json by qa-device.yml):
 * mettleup://qa-backup?lost=1 marks this phone's account sign-in as lost (the 5 Dec bug) and forgets the Home
 * card's "Not now", so the "Your workouts are not being backed up" card can be photographed on a cloud phone
 * that has no account. lost=0 clears it. Store and GitHub release builds ignore it. Goes straight back to where
 * the member was (a Redirect stacks a second copy of the tabs, R-336).
 */
import Constants from 'expo-constants';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { NEEDS_SIGN_IN_KEY } from '@/cloud/accountMeta';
import { BACKUP_STOPPED_HIDE_KEY } from '@/cloud/backupStopped';
import { setMeta } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';

function hasBackupStandIn(): boolean {
  const list = (Constants.expoConfig?.extra as { qaStandIns?: unknown } | undefined)?.qaStandIns;
  return Array.isArray(list) && list.includes('backupStopped');
}

export default function QaBackup() {
  const router = useRouter();
  const params = useLocalSearchParams<{ lost?: string }>();
  const lost = Array.isArray(params.lost) ? params.lost[0] : params.lost;
  useEffect(() => {
    void (async () => {
      if (hasBackupStandIn()) {
        try {
          await enqueueWrite(async () => {
            await setMeta(NEEDS_SIGN_IN_KEY, lost === '1' ? '1' : '');
            await setMeta(BACKUP_STOPPED_HIDE_KEY, '');
          });
          console.log(`[QA] backup stopped: lost=${lost === '1'}`);
        } catch (e) {
          console.warn('[QA] the backup stopped link could not be applied', e);
        }
      }
      if (router.canGoBack()) router.back();
      else router.replace('/workout');
    })();
  }, [router, lost]);
  return null;
}
