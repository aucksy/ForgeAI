/**
 * R-942 device UAT link, QA builds only (the 'backupStopped' stand-in written into app.json by qa-device.yml):
 * mettleup://qa-backup?lost=1 marks this phone's account sign-in as lost (the 5 Dec bug) and forgets the Home
 * card's "Not now", so the "Your workouts are not being backed up" card can be photographed on a cloud phone
 * that has no account. It also stores a stand-in account (number ending 43) when none is stored, so Settings,
 * Backup and restore shows the same state a real member sees after the 5 Dec bug. lost=0 clears both.
 * R-1054 B: reinstall=1 also deletes the install mark, so the next launch is a phone restored from Android's backup
 * (a stored account, no sign-in, no mark): the restore screen "Welcome back" shows before Home. Store and GitHub release builds ignore it. Goes straight back to where
 * the member was (a Redirect stacks a second copy of the tabs, R-336).
 * R-1208: member=1 only stores the stand-in account when none is stored, for pages that need a signed-in member.
 */
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { getStoredAccount, NEEDS_SIGN_IN_KEY, setStoredAccount } from '@/cloud/accountMeta';
import { BACKUP_STOPPED_HIDE_KEY } from '@/cloud/backupStopped';
import { setMeta } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';
import { RESTORE_MARK_KEY } from '@/onboarding/restoreGate';

/** The stand-in account's id: only this link writes or clears it. */
const QA_USER = 'qa-lost-sign-in';

function hasBackupStandIn(): boolean {
  const list = (Constants.expoConfig?.extra as { qaStandIns?: unknown } | undefined)?.qaStandIns;
  return Array.isArray(list) && list.includes('backupStopped');
}

export default function QaBackup() {
  const router = useRouter();
  const params = useLocalSearchParams<{ lost?: string; reinstall?: string; member?: string }>();
  const lost = Array.isArray(params.lost) ? params.lost[0] : params.lost;
  const reinstall = Array.isArray(params.reinstall) ? params.reinstall[0] : params.reinstall;
  const member = Array.isArray(params.member) ? params.member[0] : params.member;
  useEffect(() => {
    void (async () => {
      if (hasBackupStandIn() && member === '1') {
        try {
          await enqueueWrite(async () => {
            if ((await getStoredAccount()) == null) await setStoredAccount({ userId: QA_USER, email: null, name: null, since: Date.now(), phoneEnd: '43' });
          });
          console.log('[QA] a stand-in member is signed in');
        } catch (e) {
          console.warn('[QA] the stand-in member could not be stored', e);
        }
      } else if (hasBackupStandIn()) {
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
          if (reinstall === '1') await SecureStore.deleteItemAsync(RESTORE_MARK_KEY);
          console.log(`[QA] backup stopped: lost=${lost === '1'} reinstall=${reinstall === '1'}`);
        } catch (e) {
          console.warn('[QA] the backup stopped link could not be applied', e);
        }
      }
      if (router.canGoBack()) router.back();
      else router.replace('/workout');
    })();
  }, [router, lost, reinstall, member]);
  return null;
}
