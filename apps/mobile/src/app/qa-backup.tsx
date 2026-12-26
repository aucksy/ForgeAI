/**
 * R-942 device UAT link, QA builds only (the 'backupStopped' stand-in written into app.json by qa-device.yml):
 * mettleup://qa-backup?lost=1 marks this phone's account sign-in as lost (the 5 Dec bug) and forgets the Home
 * card's "Not now", so the "Your workouts are not being backed up" card can be photographed on a cloud phone
 * that has no account. It also stores a stand-in account (number ending 43) when none is stored, so Settings,
 * Backup and restore shows the same state a real member sees after the 5 Dec bug. lost=0 clears both.
 * R-1343 (F490): after=<seconds> goes back to the page at once and writes the mark that many seconds later, so the page
 * can be seen changing while it is open. With `after`, lost=0 clears only the mark and keeps the stand-in account.
 * "Not now" is forgotten before the mark is written: the card reads both in the moment of the mark.
 * R-1054 B: reinstall=1 also deletes the install mark, so the next launch is a phone restored from Android's backup
 * (a stored account, no sign-in, no mark): the restore screen "Welcome back" shows before Home. Store and GitHub release builds ignore it. Goes straight back to where
 * the member was (a Redirect stacks a second copy of the tabs, R-336).
 * R-1132: room=write makes one big write and logs what a full phone answers; room=show puts the line about a full
 * phone into Settings, Backup and restore (the copy waits, or its next scan would take the line away before the
 * picture). A link with no `room` starts the copy again.
 */
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { getStoredAccount, markSignIn, setStoredAccount } from '@/cloud/accountMeta';
import { BACKUP_STOPPED_HIDE_KEY } from '@/cloud/backupStopped';
import { haltCopyAndWait, noteScanFailure, scanFailure, setCopyPaused } from '@/cloud/copySync';
import { setMeta } from '@/db';
import { inOneStep } from '@/db/oneStep';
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
  const params = useLocalSearchParams<{ lost?: string; reinstall?: string; room?: string; after?: string }>();
  const lost = Array.isArray(params.lost) ? params.lost[0] : params.lost;
  const reinstall = Array.isArray(params.reinstall) ? params.reinstall[0] : params.reinstall;
  const room = Array.isArray(params.room) ? params.room[0] : params.room;
  const after = Number((Array.isArray(params.after) ? params.after[0] : params.after) ?? '');
  useEffect(() => {
    void (async () => {
      if (hasBackupStandIn() && room === 'write') {
        try {
          await enqueueWrite(() => inOneStep(() => setMeta('qa_room', 'x'.repeat(2_000_000))));
          await enqueueWrite(() => setMeta('qa_room', ''));
          console.log('[QA] full phone: no error');
        } catch (e) {
          console.log(`[QA] full phone: ${await scanFailure(e)} (${e instanceof Error ? e.message : String(e)})`);
        }
      } else if (hasBackupStandIn() && room === 'show') {
        try {
          await haltCopyAndWait();
          await enqueueWrite(async () => {
            await markSignIn(false);
            if ((await getStoredAccount()) == null) await setStoredAccount({ userId: QA_USER, email: null, name: null, since: Date.now(), phoneEnd: '43' });
          });
          await noteScanFailure(new Error('database or disk is full'));
          console.log('[QA] full phone: shown');
        } catch (e) {
          console.warn('[QA] the full phone link could not be applied', e);
        }
      } else if (hasBackupStandIn()) {
        const waits = Number.isFinite(after) && after > 0;
        const apply = async (): Promise<void> => {
          try {
            setCopyPaused(false);
            await enqueueWrite(async () => {
              await setMeta(BACKUP_STOPPED_HIDE_KEY, '');
              const stored = await getStoredAccount();
              if (lost === '1' && stored == null) {
                await setStoredAccount({ userId: QA_USER, email: null, name: null, since: Date.now(), phoneEnd: '43' });
              } else if (lost !== '1' && !waits && stored?.userId === QA_USER) {
                await setStoredAccount(null);
              }
              await markSignIn(lost === '1');
            });
            if (reinstall === '1') await SecureStore.deleteItemAsync(RESTORE_MARK_KEY);
            console.log(`[QA] backup stopped: lost=${lost === '1'} reinstall=${reinstall === '1'}`);
          } catch (e) {
            console.warn('[QA] the backup stopped link could not be applied', e);
          }
        };
        if (waits) setTimeout(() => void apply(), after * 1000);
        else await apply();
      }
      if (router.canGoBack()) router.back();
      else router.replace('/workout');
    })();
  }, [router, lost, reinstall, room, after]);
  return null;
}
