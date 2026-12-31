/**
 * R-942 device UAT link, QA builds only (the 'backupStopped' stand-in written into app.json by qa-device.yml):
 * mettleup://qa-backup?lost=1 marks this phone's account sign-in as lost (the 5 Dec bug) and forgets the Home
 * card's "Not now", so the "Your workouts are not being backed up" card can be photographed on a cloud phone
 * that has no account. It also stores a stand-in account (number ending 43) when none is stored, so Settings,
 * Backup and restore shows the same state a real member sees after the 5 Dec bug. lost=0 clears both.
 * R-1343 (F490): after=<seconds> goes back to the page at once and writes the mark that many seconds later, so the page
 * can be seen changing while it is open. With `after`, lost=0 clears only the mark and keeps the stand-in account.
 * "Not now" is forgotten before the mark is written: the card reads both in the moment of the mark.
 * way=apple (ios-store-review): the stand-in is an account made with Sign in with Apple, for its delete question.
 * R-1054 B: reinstall=1 also deletes the install mark, so the next launch is a phone restored from Android's backup
 * (a stored account, no sign-in, no mark): the restore screen "Welcome back" shows before Home. Store and GitHub release builds ignore it. Goes straight back to where
 * the member was (a Redirect stacks a second copy of the tabs, R-336).
 * R-1132: room=write makes one big write and logs what a full phone answers; room=show puts the line about a full
 * phone into Settings, Backup and restore (the copy waits, or its next scan would take the line away before the
 * picture). A link with no `room` starts the copy again.
 * R-1330: count=1 brings one made-up workout back from a stand-in account, as on a new phone (oldCopyOnNewPhone), and
 * opens "Your workouts" of its day. Only on a phone without demo data and without an account.
 * R-1405: token=<one-time sign-in> (and end=<2 digits>) signs in for real with a phone number, only in a build on its own
 * small server (cloud/ownServer.ts). The token is what the Edge Function phone-account answers; qa/life_server.py makes it
 * with the same database function, because that machine has no WhatsApp and no Edge Functions. The rest is the app's own.
 * R-1208: member=1 only stores the stand-in account when none is stored, for pages that need a signed-in member.
 */
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { getStoredAccount, markSignIn, setStoredAccount } from '@/cloud/accountMeta';
import { BACKUP_STOPPED_HIDE_KEY } from '@/cloud/backupStopped';
import { clearCopyTables } from '@/cloud/copyLocal';
import type { ServerItem } from '@/cloud/copyPlan';
import { bringBackCopy, haltCopyAndWait, noteScanFailure, scanFailure, setCopyApi, setCopyPaused } from '@/cloud/copySync';
import { onOwnServer } from '@/cloud/ownServer';
import { COUNTING_ID, packCounting, packWorkout } from '@/cloud/pack';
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

/** R-1330: the day of the made-up workout, and the exercise: two dumbbells in the library, "as typed" for this member. */
const COUNT_DAY = '2026-10-01';
const COUNT_REF = 'c:dumbbell_curl';

/** What the stand-in account holds: Dumbbell Curl 24 kg x 10 with no counting of its own, and the list that says "as typed". */
function countItems(): ServerItem[] {
  const startedAt = new Date(2026, 9, 1, 18, 0).getTime();
  const endedAt = startedAt + 30 * 60_000;
  const workout = packWorkout(
    {
      id: 'qa-count-1', date_iso: COUNT_DAY, started_at: startedAt, ended_at: endedAt, day_type: 'pull', notes: null, source: 'manual',
      easy_week: null, title: 'QA arm day', routine_id: null,
    },
    [
      {
        exercise_id: COUNT_REF, set_number: 1, weight_kg: 24, reps: 10, is_warmup: 0, rpe: null, set_type: null, note: null, superset_group: null,
        duration_sec: null, distance_m: null, load_mode: null, card_index: null,
      },
    ],
    (ref) => ref,
  );
  // In the server's order: by kind, then by id.
  return [
    { kind: 'p', id: COUNTING_ID, v: 1, data: packCounting([[startedAt, COUNT_REF, 'one']]), editedAt: endedAt },
    { kind: 'w', id: 'qa-count-1', v: 1, data: workout, editedAt: endedAt },
  ];
}

/** R-1405: the app's own phone sign-in; only the answer of the Edge Function comes from the link. */
async function signInOnOwnServer(token: string, end: string): Promise<void> {
  // Loaded only here: every other use of this page starts no cloud client (cloud/session.ts, the offline firewall).
  const { getSupabase } = await import('@/cloud/client');
  const { useAccount } = await import('@/store/accountStore');
  const server = getSupabase();
  Object.defineProperty(server, 'functions', {
    configurable: true,
    value: { invoke: async () => ({ data: { ok: true, token_hash: token, fresh: false }, error: null }) },
  });
  try {
    const r = await useAccount.getState().signIn({ phone: { proof: 'own-server', firstName: 'QA', mobile10: `98765001${end}` } });
    console.log(`[QA] sign-in on the own server: ${r.kind}`);
  } finally {
    Reflect.deleteProperty(server, 'functions');
  }
}

/**
 * R-1330: bring the stand-in account's workout back, then take the account and every copy record away again. The day to
 * look at, or null when it did not work (demo data, or an account is already on this phone). Exported for its test.
 */
export async function oldCopyOnNewPhone(): Promise<string | null> {
  if ((await getStoredAccount()) != null) {
    console.warn('[QA] count: this phone already has an account; nothing was done');
    return null;
  }
  const items = countItems();
  try {
    setCopyApi({
      put: async (ops) => ({ ok: true, data: { saved: ops.length, older: 0, olderIds: [] } }),
      // One page: everything the first time, nothing after it.
      get: async (afterKind) => {
        const page = afterKind === '' ? items : [];
        const last = page[page.length - 1];
        return { ok: true, data: { items: page, rows: page.length, last: last ? { kind: last.kind, id: last.id } : null } };
      },
    });
    await enqueueWrite(() => setStoredAccount({ userId: QA_USER, email: null, name: null, since: Date.now(), phoneEnd: '43' }));
    const back = await bringBackCopy();
    console.log(`[QA] count: ${back.ok ? `${back.result.workouts} workout came back` : `did not come back (${back.failure})`}`);
    return back.ok && back.result.workouts > 0 ? COUNT_DAY : null;
  } finally {
    setCopyApi(null);
    await enqueueWrite(() => setStoredAccount(null));
    await clearCopyTables();
  }
}

export default function QaBackup() {
  const router = useRouter();
  const params = useLocalSearchParams<{ lost?: string; reinstall?: string; room?: string; after?: string; count?: string; member?: string; token?: string; end?: string; way?: string }>();
  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  const end = Array.isArray(params.end) ? params.end[0] : params.end;
  const lost = Array.isArray(params.lost) ? params.lost[0] : params.lost;
  const reinstall = Array.isArray(params.reinstall) ? params.reinstall[0] : params.reinstall;
  const room = Array.isArray(params.room) ? params.room[0] : params.room;
  const after = Number((Array.isArray(params.after) ? params.after[0] : params.after) ?? '');
  const count = Array.isArray(params.count) ? params.count[0] : params.count;
  const member = Array.isArray(params.member) ? params.member[0] : params.member;
  const way = Array.isArray(params.way) ? params.way[0] : params.way;
  useEffect(() => {
    void (async () => {
      if (hasBackupStandIn() && onOwnServer() && token) {
        // Not waited for: the sign-in goes on over the tabs, as from Settings.
        void signInOnOwnServer(token, end ?? '00').catch((e: unknown) => console.warn('[QA] the sign-in on the own server failed', e));
      } else if (hasBackupStandIn() && member === '1') {
        try {
          await enqueueWrite(async () => {
            if ((await getStoredAccount()) == null) await setStoredAccount({ userId: QA_USER, email: null, name: null, since: Date.now(), phoneEnd: '43' });
          });
          console.log('[QA] a stand-in member is signed in');
        } catch (e) {
          console.warn('[QA] the stand-in member could not be stored', e);
        }
      } else if (hasBackupStandIn() && count === '1') {
        try {
          const day = await oldCopyOnNewPhone();
          if (day) {
            router.replace({ pathname: '/history', params: { from: day, to: day } });
            return;
          }
        } catch (e) {
          console.warn('[QA] the count link could not be applied', e);
        }
      } else if (hasBackupStandIn() && room === 'write') {
        try {
          // 40 MB: SQLite's own log file keeps the room it had before, so a small write still fits on a full phone (run 52141462290).
          await enqueueWrite(() => inOneStep(() => setMeta('qa_room', 'x'.repeat(40_000_000))));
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
                await setStoredAccount({ userId: QA_USER, email: null, name: null, since: Date.now(), ...(way === 'apple' ? { way: 'apple' as const } : { phoneEnd: '43' }) });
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
  }, [router, lost, reinstall, room, after, count, member, token, end, way]);
  return null;
}
