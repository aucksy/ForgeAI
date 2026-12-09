/**
 * R-942 device UAT link, QA builds only (the 'backupStopped' stand-in written into app.json by qa-device.yml):
 * mettleup://qa-backup?lost=1 marks this phone's account sign-in as lost (the 5 Dec bug) and forgets the Home
 * card's "Not now", so the "Your workouts are not being backed up" card can be photographed on a cloud phone
 * that has no account. It also stores a stand-in account (number ending 43) when none is stored, so Settings,
 * Backup and restore shows the same state a real member sees after the 5 Dec bug. lost=0 clears both. Store and GitHub release builds ignore it. Goes straight back to where
 * the member was (a Redirect stacks a second copy of the tabs, R-336).
 */
import Constants from 'expo-constants';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { getStoredAccount, NEEDS_SIGN_IN_KEY, setStoredAccount } from '@/cloud/accountMeta';
import { BACKUP_STOPPED_HIDE_KEY } from '@/cloud/backupStopped';
import { setMeta } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';

/** The stand-in account's id: only this link writes or clears it. */
const QA_USER = 'qa-lost-sign-in';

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
            const stored = await getStoredAccount();
            if (lost === '1' && stored == null) {
              await setStoredAccount({ userId: QA_USER, email: null, name: null, since: Date.now(), phoneEnd: '43' });
            } else if (lost !== '1' && stored?.userId === QA_USER) {
              await setStoredAccount(null);
            }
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
