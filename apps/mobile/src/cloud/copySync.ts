/**
 * The cloud copy, run (tracker #50, owner 24 Oct 2026). For a member signed in with "Continue with
 * Google", every saved workout — and routines, own exercises, rest lengths, body weight,
 * measurements, progress photo days and the profile — is also kept on ForgeAI's server, quietly in
 * the background:
 *
 *   scan    reads the phone, compares it with what was last copied (copyPlan.planScan), queues
 *           what changed. One job in the app's write queue, so it never overlaps a save or a wipe.
 *   drain   sends the queue 100 at a time; a failure waits and tries again (copyPlan.nextTryAt),
 *           so it works offline: nothing is lost, the queue just waits for the internet.
 *   bring back  (after sign-in on a new phone, or Settings → Backup → "Bring back my workouts")
 *           reads the whole copy and merges it in: no duplicate workouts, the newest edit wins.
 *
 * WHEN. After any saved change (debounced), when the app goes to the background, when it comes back,
 * when the internet comes back, and right after a finished workout; never during a workout. A phone
 * with no account (or a build without it) subscribes to nothing and makes no network call.
 *
 * BRING BACK FIRST. After a sign-in, a Drive restore or an undo replaced the data, the scan's safety
 * rule, or the server holding newer edits, MERGE_PENDING_KEY is set: the next copy brings the server
 * copy in before anything on the phone is sent, so an older phone never overwrites a newer copy.
 *
 * NEVER POORER (R-1132, C-46). A workout holding a detail this version cannot store is not sent back unless the member
 * edits it, and the first copy after an update that knows more details (pack.ts SET_DETAIL_VERSION) brings back first.
 * That one-time bring-back is for the details only: the phone is scanned before it (what waits is then known, also when
 * it fails), and it carries out no deletes of other phones. No bring-back returns what the member deleted here.
 *
 * RESTORE OR START FRESH (R-680). While the restore question is open (RESTORE_ASK_KEY) the copy does nothing. A
 * confirmed Start fresh (FRESH_PENDING_KEY) is sent before anything else and nothing else is sent until the server
 * answers it. A mark of another account is dropped, never acted on.
 *
 * ONE SITTING (R-1132). A copy that is still reading or sending belongs to one sign-in on one phone (copySitting). An
 * erase, a sign-out, a deleted account or a new sign-in ends it: it writes nothing and sends nothing more.
 *
 * UNIT AND GYM NAME (R-1340). The first time that the saved profile meets the one on this phone, her pounds wait for the
 * next start and the gym name counts as not typed here (gymNameFill.ts). A phone in pounds whose saved profile says kg
 * corrects it one time: it reads the saved PROFILE first and only that one, so nothing else on the phone can change.
 *
 * NEVER for demo data (isDemoData): the sample member's made-up weeks never reach the server.
 * Google Drive backup is separate and stays as an optional extra copy.
 */
import Constants from 'expo-constants';
import { AppState } from 'react-native';

import { isStorageFull } from '@/components/saveProblemStore';
import { getDb, getMeta, setMeta } from '@/db';
import { eraseMark } from '@/db/eraseMark';
import { inOneStep } from '@/db/oneStep';
import { enqueueWrite, onWriteDone } from '@/db/writeQueue';
import { readFreeBytes } from '@/lib/deviceBudget';
import { isDemoData } from '@/onboarding/db/dataActions';
import { dataStamp } from '@/tracker/db/dataStamp';

import {
  COPY_DETAIL_KEY,
  COPY_FULL_KEY,
  COPY_TOO_LONG_KEY,
  FRESH_PENDING_KEY,
  getStoredAccount,
  LAST_COPY_KEY,
  markSignIn,
  MERGE_PENDING_KEY,
  NEEDS_SIGN_IN_KEY,
  parseRestoreMark,
  parseSetupWeight,
  parseTooLong,
  RESTORE_ASK_KEY,
  type RestoreMark,
  SETUP_WEIGHT_KEY,
  type TooLong,
} from './accountMeta';
import type { CopyAnswer, CopyPage, PutAnswer } from './copyApi';
import { isAccountBuild } from './config';
import { nextTryAt, planBringBack, planScan, type MergePlan, type QueueOp, type ScanPlan, type SendFailure, type ServerItem } from './copyPlan';
import { joinLists, joinWithAccount, markListSent, noteChanges, readBook, saveBook } from './copyCounting';
import {
  applyExclusive,
  dueOps,
  forgetCopiedState,
  initCloudCopySchema,
  markFailed,
  markSent,
  queueSize,
  readLocalItems,
  readQueuedDeletes,
  readState,
  remember,
  wakeOfflineCopies,
  waitingReason,
  wakeWaitingCopies,
  writeScan,
  type ApplyResult,
  type QueuedRow,
} from './copyLocal';
import { COUNTING_ID, packCounting, packHash, SET_DETAIL_VERSION, unpackCounting, unpackProfile } from './pack';
import { GYM_NAME_FROM_COPY_KEY, PROFILE_MET_KEY, unitAfterBack, unitOf, UNIT_PICKED_KEY, UNIT_SENT_KEY, UNIT_WAITING_KEY } from './profileKeeps';
import { isKeptQaItem } from './qaGoogle';
import { profileUnit, settingNow, unitCorrectionOwed, writeProfileUnit } from './unitKeeper';

/** The calls the copy needs; the real ones load lazily (tests pass their own). */
export interface CopyApi {
  /** `userId`: whose rows these are; the real call goes only with that member's sign-in. */
  put: (ops: readonly QueueOp[], userId?: string) => Promise<CopyAnswer<PutAnswer>>;
  get: (afterKind: string, afterId: string, limit: number) => Promise<CopyAnswer<CopyPage>>;
  /** R-680 Start fresh (0125). Missing = the server cannot do it yet ('not-ready'). */
  startFresh?: (beforeMs: number, userId?: string) => Promise<CopyAnswer<{ trashed: number }>>;
}

let apiForTests: CopyApi | null = null;
/** Tests only: talk to a stand-in server. */
export function setCopyApi(api: CopyApi | null): void {
  apiForTests = api;
}

async function copyApi(): Promise<CopyApi> {
  if (apiForTests) return apiForTests;
  const m = await import('./copyApi');
  return { put: m.apiCopyPut, get: m.apiCopyGet, startFresh: m.apiCopyStartFresh };
}

export const SEND_BATCH = 100;
export const PAGE = 500;
/** At most this many batches per drain (10,000 items): a first copy of years of history fits. */
const MAX_ROUNDS = 100;

// ------------------------------------------------------------------ the copy's own writes

/**
 * The copy's own queued writes. Each one's "saved" news is not a member's change, so it never
 * starts another copy (else every copy would cause one more full scan).
 */
let ownDone = 0;
/** Saved changes that were not the copy's own, counted (copyNow keeps its stamp only without one). */
let foreignSeen = 0;

function ownWrite<T>(fn: () => Promise<T>): Promise<T> {
  return enqueueWrite(async () => {
    const r = await fn();
    ownDone++; // only on success: a failed job tells "failed", not "saved"
    return r;
  });
}

function onSaved(): void {
  if (ownDone > 0) {
    ownDone--;
    return;
  }
  foreignSeen++;
  copySoon('saved');
}

/**
 * R-1132: this sign-in on this phone, or null when nobody is signed in. Another value later = the phone was erased, the
 * member signed out, or someone signed in (also the same member again): a copy that began before then stops.
 */
export async function copySitting(): Promise<string | null> {
  const mark = eraseMark();
  const a = await getStoredAccount();
  return a ? `${mark}|${a.since}|${a.userId}` : null;
}

/** A bring-back in more than one step is complete: the copy may send again. Not when its sitting ended meanwhile. */
export async function settleBringBack(sitting: string | null): Promise<void> {
  await ownWrite(async () => {
    if (sitting !== null && (await copySitting()) === sitting) await setMeta(MERGE_PENDING_KEY, '');
  });
}

// ------------------------------------------------------------------ scan

/** R-1132 (D-14): why the last scan failed (null = it worked). In memory only: each start of the app scans again. */
let scanFailed: 'full' | 'other' | null = null;
/**
 * Under this much free space a failed scan is told as "full". 30 MB: the app asks for the same spare room before it
 * restores a backup (backupRestore.ts RESTORE_SPARE_BYTES), and a scan writes less than a restore.
 */
const SCAN_ROOM_BYTES = 30 * 1024 * 1024;

/** Is the phone full? The error says so, or it hides the reason (a COMMIT that failed) and there is no room. */
export async function scanFailure(e: unknown): Promise<'full' | 'other'> {
  if (isStorageFull(e)) return 'full';
  const free = await readFreeBytes();
  return free !== null && free < SCAN_ROOM_BYTES ? 'full' : 'other';
}

export async function noteScanFailure(e: unknown): Promise<void> {
  scanFailed = await scanFailure(e);
}

/** Read the phone and queue what changed. Null when nobody is signed in or the data is the demo. */
export async function scanCopy(now: () => number = Date.now): Promise<ScanPlan | null> {
  let plan: ScanPlan | null;
  try {
    await initCloudCopySchema();
    plan = await ownWrite(async () => {
      if (!(await getStoredAccount())) return null;
      if (await isDemoData()) return null;
      // R-1132: a backup was restored while this scan waited for its turn: its older data never goes up as new. The
      // next copy brings the saved copy back first.
      if ((await getMeta(MERGE_PENDING_KEY)) === '1') return null;
      const db = getDb();
      // Before the records are read: without a book it takes the list's own record away.
      await noteChanges(db, now());
      const state = await readState(db);
      const p = planScan(await readLocalItems(db), state, now());
      // R-1340: lasting, because a restore or the safety rule below forgets the records.
      const profileKnown = state.some((s) => s.kind === 'u');
      if (profileKnown && (await getMeta(PROFILE_MET_KEY)) !== '1') await setMeta(PROFILE_MET_KEY, '1');
      if (p.ops.length > 0 || p.forget.length > 0 || p.needsMerge) {
        await inOneStep(async () => {
          await writeScan(db, p);
          // The safety rule fired: forget what was copied; the next copy brings the server's back first.
          if (p.needsMerge) {
            await forgetCopiedState(db);
            // R-1340: the saved profile is no news to this phone: its own unit stays.
            if (profileKnown) await setMeta(UNIT_PICKED_KEY, 'metric');
          }
        });
      }
      // R-1132 D2: Settings and "Start over" say so; never "saved" alone. In this job: an erase never finds it after it.
      const n = p.tooBig.length;
      const value = n > 0 ? JSON.stringify({ n, w: p.tooBig.filter((t) => t.kind === 'w').length } satisfies TooLong) : '';
      if (value !== ((await getMeta(COPY_TOO_LONG_KEY)) ?? '')) await setMeta(COPY_TOO_LONG_KEY, value);
      return p;
    });
  } catch (e) {
    await noteScanFailure(e);
    throw e;
  }
  // A scan that did not look (sample data, nobody signed in) says nothing.
  if (plan) scanFailed = null;
  if (plan?.held) console.warn(`[cloud copy] ${plan.held} changes and deletes held back (much of the copy would change at once); the server copy is brought back first`);
  for (const t of plan?.tooBig ?? []) console.warn(`[cloud copy] ${t.kind}:${t.id} is too big to copy (${t.size} characters); left on the phone only`);
  return plan;
}

/**
 * Audit FN-L4-phone-cloud-backup-ai-02 (F237, 25 Nov 2026): a profile under 18 saves nothing on MettleUp's server
 * (the privacy notice and terms say MettleUp is for people 18 and older). No profile, or no age: not blocked.
 */
export async function profileUnder18(nowMs: number = Date.now()): Promise<boolean> {
  // R-630: the age grows from the day it was typed (cloud/ageRule.ts). A profile with no such day yet (a fresh
  // install, or a phone from before R-630) gets "now" stamped once, the safe side.
  try {
    const { isUnder18 } = await import('./ageRule');
    const db = getDb();
    const row = await db.getFirstAsync<{ id: string; age: number | null; age_set_at: number | null }>(
      'SELECT id, age, age_set_at FROM user_profile LIMIT 1',
    );
    if (!row) return false;
    let setAt = row.age_set_at;
    if (setAt == null) {
      setAt = nowMs;
      await db.runAsync('UPDATE user_profile SET age_set_at = ? WHERE id = ? AND age_set_at IS NULL', [setAt, row.id]);
    }
    return isUnder18(row.age, setAt, nowMs);
  } catch (e) {
    console.warn('[cloud copy] could not read the age', e);
    return false;
  }
}

// ------------------------------------------------------------------ drain

export interface DrainResult {
  sent: number;
  failure: SendFailure | null;
  left: number;
}

let draining: Promise<DrainResult> | null = null;

/** Send what is due. One drain at a time; a second call joins the running one. */
export function drainCopy(now: () => number = Date.now): Promise<DrainResult> {
  draining ??= drainOnce(now).finally(() => {
    draining = null;
  });
  return draining;
}

async function drainOnce(now: () => number): Promise<DrainResult> {
  await initCloudCopySchema();
  const result: DrainResult = { sent: 0, failure: null, left: 0 };
  const account = await getStoredAccount();
  const sitting = await copySitting();
  if (!account || !sitting) return result;
  if (await profileUnder18()) return result;
  // R-680: nothing is sent while the restore question is open or a Start fresh waits for the server.
  if (await heldForRestore()) return result;
  const api = await copyApi();
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const due = await dueOps(now(), SEND_BATCH);
    if (due.length === 0) break;
    const sent = await sendBatch(api, due, now, { sitting, userId: account.userId });
    result.sent += sent.sent;
    if (sent.stopped) break;
    if (sent.failure) {
      result.failure = sent.failure;
      break;
    }
  }
  if ((await copySitting()) !== sitting) {
    // R-1132: these lines are about a sitting that ended: nothing is noted for the next one.
    result.left = await queueSize();
    return result;
  }
  if (result.sent > 0) {
    await setMeta(LAST_COPY_KEY, String(now()));
    await setMeta(COPY_FULL_KEY, '');
    await markSignIn(false);
  }
  if (result.failure === 'signed-out') await markSignIn(true);
  if (result.failure === 'full') await setMeta(COPY_FULL_KEY, '1');
  result.left = await queueSize();
  return result;
}

const isCounting = (o: { kind: string; id: string }): boolean => o.kind === 'p' && o.id === COUNTING_ID;

/**
 * R-1330: the list of how library exercises count is joined with the account's before it is sent, so two phones never drop
 * each other's rows (copyCounting.ts joinLists). Gives the row to send, never with an older time than the account's; or why
 * the account's list could not be read; or 'stopped' when the sitting ended meanwhile, and then nothing is written.
 */
async function joinBeforeSend(api: CopyApi, due: QueuedRow, of: { sitting: string }): Promise<QueuedRow | SendFailure | 'stopped'> {
  // The first item after "p:coun" is "p:count", when the account has it.
  const r = await api.get('p', COUNTING_ID.slice(0, -1), 1);
  return ownWrite(async () => {
    if ((await copySitting()) !== of.sitting) return 'stopped';
    if (!r.ok) return r.failure;
    // An emptied or damaged list has no rows, but its time counts.
    const theirs = r.data.items.find(isCounting);
    const rows = (theirs?.data && unpackCounting(theirs.data)) || [];
    const db = getDb();
    const book = await readBook(db);
    const mine = joinLists((due.data && unpackCounting(due.data)) || [], book?.list ?? []);
    const list = joinWithAccount(mine, book ? book.unsent : mine.map((m) => m[1]), rows, theirs?.editedAt ?? 0);
    const data = packCounting(list);
    const editedAt = Math.max(due.editedAt, theirs?.editedAt ?? 0);
    // No book (a restore just forgot the copy records): sent all the same; the next look at the phone makes the book.
    if (book) {
      await db.withTransactionAsync(async () => {
        await saveBook(db, { ...book, list });
        await remember(db, [{ kind: due.kind, id: due.id, hash: packHash(data), editedAt }]);
      });
    }
    return { ...due, data, editedAt };
  });
}

/** One batch. A refused batch is sent one by one, so one damaged item never holds the rest back. */
async function sendBatch(
  api: CopyApi,
  batch: QueuedRow[],
  now: () => number,
  of: { sitting: string; userId: string },
): Promise<{ sent: number; failure: SendFailure | null; stopped?: true }> {
  // R-1132: rows read before an erase or a sign-out are not sent after it.
  if ((await copySitting()) !== of.sitting) return { sent: 0, failure: null, stopped: true };
  let due = batch;
  let send = batch;
  const counting = batch.find(isCounting);
  if (counting) {
    const joined = await joinBeforeSend(api, counting, of);
    if (joined === 'stopped') return { sent: 0, failure: null, stopped: true };
    if (typeof joined === 'string') {
      // R-1330: only the list waits; the rest of the batch goes as always.
      await notSent([counting], joined, now);
      due = batch.filter((o) => o !== counting);
      if (due.length === 0) return { sent: 0, failure: joined === 'refused' ? null : joined };
      send = due;
    } else {
      send = batch.map((o) => (o === counting ? joined : o));
    }
  }
  const r = await api.put(send, of.userId);
  if (r.ok) {
    // R-1330: another phone sent its list between our read and our send. Ours stays in the queue: a later copy reads, joins
    // and sends it again. It never asks for the full bring-back, which carries out deletes.
    const late = counting !== undefined && r.data.olderIds.some(isCounting) ? counting : null;
    const done = late ? due.filter((o) => o !== late) : due;
    const list = late ? undefined : send.find(isCounting);
    await ownWrite(async () => {
      await markSent(getDb(), done);
      if (list) await markListSent(getDb(), list.data);
    });
    if (late) await notSent([late], 'older', now);
    if (r.data.older > (late ? 1 : 0)) {
      // The server holds a newer edit of these (another phone): they come to this phone next time.
      const ids = r.data.olderIds.slice(0, 5).map((o) => `${o.kind}:${o.id}`).join(', ');
      console.warn(`[cloud copy] the server kept ${r.data.older} newer edit(s) (${ids}); brought to this phone on the next copy`);
      await setMeta(MERGE_PENDING_KEY, '1');
    }
    return { sent: done.length, failure: null };
  }
  if (r.failure === 'refused' && due.length > 1) {
    let sent = 0;
    for (const one of due) {
      const alone = await sendBatch(api, [one], now, of);
      sent += alone.sent;
      if (alone.stopped) return { sent, failure: null, stopped: true };
      if (alone.failure && alone.failure !== 'refused') return { sent, failure: alone.failure };
    }
    return { sent, failure: null };
  }
  const failure = r.failure;
  await notSent(due, failure, now);
  if (failure === 'refused') console.warn(`[cloud copy] ${due[0].kind}:${due[0].id} refused by the server; tried again in 6 hours`);
  return { sent: 0, failure: failure === 'refused' ? null : failure };
}

/** These wait for their next try. The server without 0032 yet: wait hours, not seconds. A refused item: the longest wait. */
async function notSent(rows: readonly QueuedRow[], why: SendFailure | 'older', now: () => number): Promise<void> {
  const wait = (n: number): number => nextTryAt(why === 'not-ready' || why === 'refused' ? Math.max(n, 6) : n, now());
  await ownWrite(() => markFailed(getDb(), rows, why, wait));
}

// ------------------------------------------------------------------ bring back

export type BringBack = { ok: true; result: ApplyResult & { keptLocal: number; onServer: number } } | { ok: false; failure: SendFailure | 'demo' };

/** R-1132: why the last read of the whole copy failed: no internet, or a fault of our server (R-1302). This run only; Settings names it while a bring-back waits. */
let readFailure: 'offline' | 'server' | null = null;

/** The whole copy, a page at a time (paged on the rows the server sent, readable or not). */
export async function pullCopy(): Promise<CopyAnswer<ServerItem[]>> {
  const api = await copyApi();
  const all: ServerItem[] = [];
  let afterKind = '';
  let afterId = '';
  for (let page = 0; page < 200; page++) {
    const r = await api.get(afterKind, afterId, PAGE);
    if (!r.ok) {
      readFailure = r.failure === 'offline' || r.failure === 'server' ? r.failure : null;
      return r;
    }
    all.push(...r.data.items);
    if (r.data.rows < PAGE || !r.data.last) break;
    afterKind = r.data.last.kind;
    afterId = r.data.last.id;
  }
  readFailure = null;
  return { ok: true, data: all };
}

/**
 * R-1132: the set-up weight that another account's sign-in found here (accountMeta.ts SETUP_WEIGHT_KEY). This account
 * has a profile online: the weight goes before the two are joined, so it is never sent. No profile online: it stays.
 * A weight that the member changed since then stays too. Only with the account really read, inside the queued job.
 */
async function dropOtherSetupWeight(server: readonly ServerItem[]): Promise<void> {
  const raw = await getMeta(SETUP_WEIGHT_KEY);
  if (!raw) return;
  const note = parseSetupWeight(raw);
  const hasProfile = server.some((s) => s.kind === 'u' && s.data != null);
  await getDb().withTransactionAsync(async () => {
    if (note && hasProfile && note.user === (await getStoredAccount())?.userId) {
      await getDb().runAsync('DELETE FROM body_weight WHERE date_iso = ? AND weight_kg = ?', [note.day, note.kg]);
    }
    await setMeta(SETUP_WEIGHT_KEY, '');
  });
}

/**
 * Bring the server copy into this phone (see the file note). The caller clears MERGE_PENDING_KEY
 * when this worked; the next scan then sends what the phone has that is newer.
 *
 * `detailOnly` (R-1132 D3, the one time after an app update): the server's empty rows are left out, so nothing on this
 * phone is deleted because of another phone (a "Start fresh" there leaves only empty rows).
 * `profileOnly` (R-1340): only the saved profile goes into the merge; workouts and all the rest are not even looked at.
 * `settles`: this is the whole bring-back: MERGE_PENDING_KEY goes in the same job, so one asked for later stays.
 * `sitting`: with `pulled`, the copySitting() from before that read. The merge writes nothing when it is not the same now.
 * `idle` (R-1330): looks again for a running workout just before it writes; then nothing is written and the pending mark
 * stays, so the copy after the workout does it. The counting of an exercise never changes in the middle of a workout.
 */
export async function bringBackCopy(now: () => number = Date.now, pulled?: ServerItem[], opts: { detailOnly?: boolean; profileOnly?: boolean; settles?: boolean; sitting?: string | null; idle?: boolean } = {}): Promise<BringBack> {
  await initCloudCopySchema();
  if (await isDemoData()) return { ok: false, failure: 'demo' };
  // R-680: the saved copy never comes back while the member decides, or after Start fresh before the server moved it.
  if (await heldForRestore()) return { ok: false, failure: 'not-ready' };
  const sitting = opts.sitting !== undefined ? opts.sitting : await copySitting();
  // 'not-ready', never 'signed-out': that one would leave a "Sign in again" on an empty phone.
  const ended: BringBack = { ok: false, failure: 'not-ready' };
  // A made-up item of a test build has no account behind it (qaGoogle.ts); nothing else goes on without a sign-in.
  if (sitting === null && !isKeptQaItem(pulled, Constants.expoConfig?.extra)) return ended;
  let server = pulled;
  if (!server) {
    const r = await pullCopy();
    if (!r.ok) return (await copySitting()) === sitting ? r : ended;
    server = r.data;
  }
  if ((await copySitting()) !== sitting) return ended;
  const items = opts.profileOnly ? server.filter((s) => s.kind === 'u' && s.data != null) : opts.detailOnly ? server.filter((s) => s.data != null) : server;
  // A phone still on the welcome screen has no exercise library yet (start-up adds it with the
  // profile): add it first, so the sets come back onto the real library rows, with their types.
  const lib = await getDb().getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM exercises WHERE catalog_key IS NOT NULL');
  if ((lib?.n ?? 0) === 0 && items.some((s) => s.data != null && (s.kind === 'w' || s.kind === 'r' || s.kind === 'p'))) {
    const { syncExerciseCatalog } = await import('@/tracker/catalog/catalogSync');
    await syncExerciseCatalog({ force: true, demo: false });
  }
  // R-1340: the unit and the gym name of the saved profile. Read before the job: the wait never holds other saves up.
  const packed = opts.detailOnly ? null : (items.find((s) => s.kind === 'u' && s.data != null)?.data ?? null);
  const saved = packed ? unpackProfile(packed) : null;
  const setting = opts.detailOnly || (!saved && !opts.profileOnly) || (await profileUnit()) === null ? null : await settingNow();
  let firstMeeting = false;
  let plan: MergePlan | null = null;
  const workoutNow = opts.idle ? (await import('@/tracker/store/activeWorkoutStore')).useActiveWorkout : null;
  // R-1132 (C-67): a close of the app before the records are worked out: they are worked out after the next start.
  const { holdRecordsRebuild, rebuildRecordsSoon } = await import('@/tracker/services/prRebuild');
  const recordsDone = await holdRecordsRebuild();
  let wrote = false;
  const applied = await ownWrite(async () => {
    // R-1132: a copy that is still reading stops when the phone is erased or the sign-in changes.
    if ((await copySitting()) !== sitting) return null;
    if (workoutNow?.getState().active) return 'workout' as const;
    const db = getDb();
    if (!opts.detailOnly && !opts.profileOnly) await dropOtherSetupWeight(server);
    // R-1330: a change made here since the last look gets its time before the two lists are joined. Not with `profileOnly`.
    if (!opts.profileOnly) await noteChanges(db, now());
    // Read here, inside the job: a delete made while the copy was being read counts too.
    const local = await readLocalItems(db);
    const state = await readState(db);
    plan = planBringBack(items, local, state, await readQueuedDeletes(db), packHash, now());
    const profileHere = local.some((l) => l.kind === 'u');
    const metBefore = state.some((s) => s.kind === 'u');
    const profileComes = plan.apply.some((a) => a.kind === 'u');
    const unitBefore = await profileUnit();
    // Before the profile comes in: an app that stops right after it still knows that she did not type this gym name.
    firstMeeting = saved !== null && profileHere && !metBefore && !opts.profileOnly;
    // After a restored backup they met before: the saved name can be one that she typed here.
    if (firstMeeting && profileComes && (await getMeta(PROFILE_MET_KEY)) !== '1') await setMeta(GYM_NAME_FROM_COPY_KEY, saved?.gym_name ?? '');
    if (firstMeeting) await setMeta(PROFILE_MET_KEY, '1');
    const done = await applyExclusive(plan, { profileOnly: opts.profileOnly });
    wrote = true;
    if (!opts.detailOnly && profileHere) {
      const chosenElsewhere = metBefore && profileComes && unitBefore === 'imperial' && unitOf(saved?.unit_system) === 'metric';
      await keepUnitOfThisPhone({ saved: saved?.unit_system, setting, firstMeeting, chosenElsewhere });
    }
    if (opts.profileOnly) return done;
    // R-1132 D3: this phone now holds every set detail this version knows.
    await setMeta(COPY_DETAIL_KEY, String(SET_DETAIL_VERSION));
    // R-1299: a saved profile has no place on a phone that is not set up yet. "Bring back first" stays, so the answers of
    // the setup never go up over it: the first copy after the setup brings it in.
    const profileWaits = items.some((s) => s.kind === 'u' && s.data != null) && !local.some((l) => l.kind === 'u');
    if (opts.settles && !profileWaits) await setMeta(MERGE_PENDING_KEY, '');
    return done;
  }).catch(async (e: unknown) => {
    // Nothing came in: the note goes. The sets are in and only a mark failed: it stays, the next copy finds them here already.
    await recordsDone(!wrote);
    throw e;
  });
  if (!applied) {
    console.warn('[cloud copy] the sign-in on this phone ended while the saved copy was read; nothing was written');
    await recordsDone();
    return ended;
  }
  if (applied === 'workout') {
    console.warn('[cloud copy] a workout started while the saved copy was read; nothing was written, it comes back after the workout');
    await recordsDone();
    return ended;
  }
  if (applied.exerciseIds.length > 0) {
    // Records are worked out from the sets that came back (the frozen record log). R-764: a failed rebuild
    // waits in the outbox and is tried again (logged); never throws.
    await rebuildRecordsSoon(applied.exerciseIds, (job) => ownWrite(job));
  }
  await recordsDone();
  if (firstMeeting) {
    // R-1340: she may have joined a gym here before her saved profile came: Profile names the gym that she is in.
    const { applyGymName, deviceGymNameDeps } = await import('@/onboarding/gymNameFill');
    const { useGymShop } = await import('@/shop/gymStore');
    const link = (): ReturnType<typeof useGymShop.getState>['link'] => useGymShop.getState().link;
    await applyGymName(deviceGymNameDeps(() => link()?.gymName, () => link()?.memberId));
  }
  const keptLocal = (plan as MergePlan | null)?.keptLocal ?? 0;
  // R-1405: workouts came back: the count of 4 for Plus for life may be reached now. Never holds the bring-back up.
  if (applied.workouts > 0) {
    void import('@/plan/planSync')
      .then((m) => m.followPlusLife('broughtBack'))
      .catch((e: unknown) => console.warn('[copy] could not ask for Plus for life', e));
  }
  return { ok: true, result: { ...applied, keptLocal, onServer: items.filter((s) => s.data != null).length } };
}

/**
 * R-1340, inside the bring-back's job, after the saved profile is in.
 *   Her saved profile says pounds and this phone never met it before: the setting takes pounds at the next start, so a
 *   number that she types now stays in the unit that she sees. A phone that met it keeps its own unit.
 *   This phone uses pounds: the profile says so from now on, one time. `chosenElsewhere` = the saved profile knew the
 *   pounds of this phone and says kg now: a real choice on another phone, so it stays.
 */
async function keepUnitOfThisPhone(o: { saved: string | null | undefined; setting: 'metric' | 'imperial' | null; firstMeeting: boolean; chosenElsewhere: boolean }): Promise<void> {
  // One step: a close of the app in the middle never leaves the mark without the unit (C-67).
  await inOneStep(async () => {
    if (o.firstMeeting && unitAfterBack({ saved: o.saved, setting: o.setting, picked: (await getMeta(UNIT_PICKED_KEY)) === 'metric' })) {
      await setMeta(UNIT_WAITING_KEY, 'imperial');
    }
    // Pounds that still wait for a start go too, when she chose kg after them.
    if (o.chosenElsewhere && (await getMeta(UNIT_WAITING_KEY)) === 'imperial') await setMeta(UNIT_WAITING_KEY, '');
    if ((await getMeta(UNIT_SENT_KEY)) === '1') return;
    if (o.setting !== 'imperial' && (await getMeta(UNIT_WAITING_KEY)) !== 'imperial') return;
    if (!o.chosenElsewhere) await writeProfileUnit('imperial');
    await setMeta(UNIT_SENT_KEY, '1');
  });
}

/**
 * R-1340: the one-time correction of the saved unit (unitKeeper.unitCorrectionOwed). The profile is ONE item for the
 * server, so the saved one comes in first: a newer name or target of another phone stays. True = the phone reads again.
 */
async function correctSavedUnit(why: string, sitting: string): Promise<boolean> {
  if (!(await unitCorrectionOwed())) return false;
  // What changed here is queued before it, as for the details above.
  await scanCopy();
  if ((await getMeta(MERGE_PENDING_KEY)) === '1') return false;
  const r = await (await copyApi()).get('u', '', 1);
  const back = r.ok ? await bringBackCopy(Date.now, r.data.items, { profileOnly: true, sitting }) : r;
  if (!back.ok) {
    // The card about a stopped backup shows now, not at the next change that she saves (R-1343).
    if (back.failure === 'signed-out') await markSignIn(true);
    console.warn(`[cloud copy] ${why}: the saved unit was not corrected (${back.failure}); the next copy tries again`);
    return false;
  }
  if (back.result.other > 0) {
    const { useDashboard } = await import('@/store/dashboardStore');
    await useDashboard.getState().refresh().catch((e: unknown) => console.warn('[cloud copy] refresh after the profile came in', e));
  }
  return true;
}

// ------------------------------------------------------------------ when

const DEBOUNCE_MS = 8000;
let timer: ReturnType<typeof setTimeout> | null = null;
let lastStamp: string | null = null;
let running = false;
let paused = false;

/** While the account screens sign in and bring the copy back, the background copy waits. */
export function setCopyPaused(p: boolean): void {
  paused = p;
}

/**
 * Audit FN-B-run-phone-cloud-backup-ai-a-01 (S1): before "Delete my account", stop the copy and WAIT for a copy
 * that is already sending, so no batch lands on the server after the delete. The copy stays paused until
 * `setCopyPaused(false)` (after the delete, when nobody is signed in, it sends nothing anyway).
 */
export async function haltCopyAndWait(maxMs = 60_000): Promise<boolean> {
  paused = true;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  const until = Date.now() + maxMs;
  while ((running || draining) && Date.now() < until) {
    if (draining) {
      // Never past the limit: a send on a very slow network can hang for minutes.
      let limit: ReturnType<typeof setTimeout> | undefined;
      const ended = draining.catch((e: unknown) => console.warn('[cloud copy] the running copy failed while waiting for it', e));
      await Promise.race([ended, new Promise<void>((r) => (limit = setTimeout(r, until - Date.now())))]);
      clearTimeout(limit);
    } else await new Promise((r) => setTimeout(r, 50));
  }
  if (!running && !draining) return true;
  console.warn('[cloud copy] a copy was still running when the wait ended');
  return false;
}

let current: Promise<void> | null = null;
const endedListeners = new Set<() => void>();
/** R-1132: called each time a copy has ended (Settings reads its line again). Returns "stop listening". */
export function onCopyEnded(cb: () => void): () => void {
  endedListeners.add(cb);
  return () => void endedListeners.delete(cb);
}

/**
 * Bring back first when one is pending, then scan (when anything changed since the last scan, or
 * `force`) and send. Never throws. Never during a workout. A call while a copy is running waits for
 * that copy to end (R-680: "copy now, then look" always sees the copy done).
 */
export function copyNow(why: string, opts: { force?: boolean } = {}): Promise<void> {
  if (paused) return Promise.resolve();
  current ??= copyOnce(why, opts).finally(() => {
    current = null;
    for (const cb of [...endedListeners]) {
      try {
        cb();
      } catch (e) {
        console.warn('[cloud copy] a listener to the end of a copy failed', e);
      }
    }
  });
  return current;
}

async function copyOnce(why: string, opts: { force?: boolean }): Promise<void> {
  running = true;
  let sitting: string | null = null;
  try {
    sitting = await copySitting();
    if (!sitting) return;
    // Audit FN-L4-phone-cloud-backup-ai-02: nothing of a member under 18 is saved on MettleUp's server.
    if (await profileUnder18()) return;
    // Never during a workout: a scan reads the whole history inside the write queue, and the
    // workout's own saves must not wait behind it. The finish screen copies right after.
    const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
    if (useActiveWorkout.getState().active) return;
    // R-680: while the restore question is open nothing happens; a confirmed Start fresh goes first.
    if (!(await restoreGoesFirst(why))) return;
    const before = foreignSeen;
    let force = opts.force === true;
    // R-1132 D3: the first copy of an app that knows more set details: the saved copy comes back one time first. What
    // changed here is queued before it (not sent yet), so Settings and "Start over" know what waits when it fails. Not
    // with a merge pending: the copy records may be forgotten then, and old data would be queued as new.
    const oldDetail = (await getMeta(COPY_DETAIL_KEY)) !== String(SET_DETAIL_VERSION);
    if (oldDetail && (await getMeta(MERGE_PENDING_KEY)) !== '1') await scanCopy();
    // Read after that scan: its safety rule may have asked for the full bring-back.
    const mergePending = (await getMeta(MERGE_PENDING_KEY)) === '1';
    if (mergePending || oldDetail) {
      // Nothing on the phone is sent as new until the server's copy is in (a sign-in, a restore, ...).
      const back = await bringBackCopy(Date.now, undefined, { detailOnly: !mergePending, settles: mergePending, sitting, idle: true });
      if (!back.ok) {
        if (back.failure === 'signed-out') await markSignIn(true);
        console.warn(`[cloud copy] ${why}: bring-back first did not work (${back.failure}); nothing sent, tried again later`);
        return;
      }
      // The server answered: the sign-in works (perhaps nothing is left to send, which would clear this).
      if ((await getMeta(NEEDS_SIGN_IN_KEY)) === '1') await markSignIn(false);
      force = true;
      if (back.result.workouts + back.result.other + back.result.removed > 0) {
        const { useDashboard } = await import('@/store/dashboardStore');
        await useDashboard.getState().refresh().catch((e: unknown) => console.warn('[cloud copy] refresh after bring-back', e));
      }
      if ((await getMeta(MERGE_PENDING_KEY)) === '1') {
        // A backup was restored while the details were read: its full bring-back is still to come, before anything is sent.
        // R-1299: or the saved profile waits for the setup.
        console.warn(`[cloud copy] ${why}: a full bring-back is asked for meanwhile; nothing sent, the next copy does it`);
        return;
      }
    }
    if (await correctSavedUnit(why, sitting)) force = true;
    const stamp = await dataStamp().catch((e: unknown): string | null => {
      console.warn('[cloud copy] could not tell what changed; reading everything', e);
      return null;
    });
    // After a look that failed too (R-1132): nothing new on the phone must not leave "in a moment" standing.
    if (force || stamp === null || stamp !== lastStamp || scanFailed) await scanCopy();
    await drainCopy();
    // The copy's own writes moved the stamp: keep the stamp as it is NOW, unless a member's change
    // was saved meanwhile (then the next copy reads again).
    lastStamp =
      foreignSeen === before
        ? await dataStamp().catch((e: unknown): string | null => {
            console.warn('[cloud copy] could not read the stamp after copying', e);
            return null;
          })
        : null;
  } catch (e) {
    console.warn(`[cloud copy] ${why}: failed; tried again later`, e);
  } finally {
    running = false;
    // R-1132: someone signed in while this copy still ran; their own copy joined this one, so it starts now.
    const after = await copySitting().catch((e: unknown) => {
      console.warn('[copy] who is signed in could not be read after the copy', e);
      return null;
    });
    if (sitting && after && after !== sitting) copySoon('signed in meanwhile', 1000, { force: true });
  }
}

// ------------------------------------------------------------------ R-680: restore or start fresh

/**
 * This account's restore marks (see accountMeta). A mark of another account (signed out, or someone else signed in
 * since) or an unreadable one is dropped and logged, never acted on: a waiting Start fresh never empties a different
 * account's copy.
 */
export async function restoreMarks(userId: string): Promise<{ ask: RestoreMark | null; fresh: RestoreMark | null }> {
  const out: { ask: RestoreMark | null; fresh: RestoreMark | null } = { ask: null, fresh: null };
  for (const [key, slot] of [
    [RESTORE_ASK_KEY, 'ask'],
    [FRESH_PENDING_KEY, 'fresh'],
  ] as const) {
    const raw = await getMeta(key);
    if (!raw) continue;
    const mark = parseRestoreMark(raw);
    if (mark && mark.user === userId && (slot === 'ask' ? mark.n > 0 : mark.at > 0)) {
      out[slot] = mark;
      continue;
    }
    console.warn(`[cloud copy] a ${key} mark of another account (or unreadable) was dropped`);
    await setMeta(key, '');
  }
  return out;
}

/** Is the copy held: the restore question open, or a Start fresh not yet answered by the server? */
async function heldForRestore(): Promise<boolean> {
  const account = await getStoredAccount();
  if (!account) return false;
  const marks = await restoreMarks(account.userId);
  return marks.ask !== null || marks.fresh !== null;
}

/** The copy may go on: no question open, and a waiting Start fresh (if any) was answered by the server. */
async function restoreGoesFirst(why: string): Promise<boolean> {
  const account = await getStoredAccount();
  if (!account) return false;
  const sitting = await copySitting();
  const marks = await restoreMarks(account.userId);
  if (marks.ask) return false;
  if (!marks.fresh) return true;
  const api = await copyApi();
  const r: CopyAnswer<{ trashed: number }> = api.startFresh ? await api.startFresh(marks.fresh.at, account.userId) : { ok: false, failure: 'not-ready' };
  if (!r.ok) {
    console.warn(`[cloud copy] ${why}: start fresh not ready (${r.failure}); nothing sent, tried again later`);
    return false;
  }
  if ((await copySitting()) !== sitting) return false;
  console.log(`[cloud copy] start fresh: ${r.data.trashed} saved item(s) moved to the 7-day trash`);
  // R-1132 D3: nothing to bring back now. A bring-back would find only the empty rows Start fresh left on the server,
  // and those would delete today's body weight, just typed in on this phone.
  await setMeta(COPY_DETAIL_KEY, String(SET_DETAIL_VERSION));
  await setMeta(FRESH_PENDING_KEY, '');
  return true;
}

/** After a sign-in or a bring-back: the next copy reads everything again. */
export function forgetCopyStamp(): void {
  lastStamp = null;
}

/** A change was saved: copy in a few seconds (many saves close together copy once). */
export function copySoon(why: string, ms = DEBOUNCE_MS, opts: { force?: boolean } = {}): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void copyNow(why, opts);
  }, ms);
}

let watcher: { stop: () => void } | null = null;

/**
 * Watch for changes, leaving the app, coming back and the internet coming back (once; after a
 * sign-in, or at start for a phone already signed in). `stopWatchingCloudCopy` undoes it.
 */
export function watchCloudCopy(): void {
  if (watcher) return;
  let stopped = false;
  const offs: (() => void)[] = [onWriteDone(onSaved)];
  void (async () => {
    if (stopped) return;
    // R-942: at start the sign-in decides. None while an account is stored (a restored or new phone, or a key that
    // could not be read) = "Sign in again" at once, not after a failed copy. A live one = waiting changes go now.
    try {
      if (await getStoredAccount()) {
        const { signInState } = await import('./account');
        const state = await signInState();
        if (state === 'live') {
          // R-942 G5 review: a "Sign in again" left from an earlier start with no internet goes once the sign-in works.
          await markSignIn(false);
          await ownWrite(() => wakeWaitingCopies());
          copySoon('app start', 2000);
        } else if (state === 'none') {
          await markSignIn(true);
          console.warn('[cloud copy] an account is stored but this phone holds no sign-in; asking to sign in again');
        } else {
          // No internet to renew the sign-in: it is still stored, so nothing is said now; the next copy decides.
          console.log('[cloud copy] the sign-in could not be checked (no internet?); the next copy decides');
          copySoon('app start, sign-in not checked', 2000);
        }
      }
    } catch (e) {
      console.warn('[cloud copy] the start check failed', e);
    }
    if (stopped) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') void copyNow('leaving the app', { force: true });
      else if (s === 'active') copySoon('back in the app', 1000);
    });
    offs.push(() => sub.remove());
    const NetInfo = (await import('@react-native-community/netinfo')).default;
    if (stopped) return;
    // R-764 (D-46): when the internet comes BACK, items that failed only for no internet go now,
    // not after their longer wait. At most once a minute (a flapping signal must not loop).
    let reachable = false;
    let lastWake = 0;
    offs.push(
      NetInfo.addEventListener((state) => {
        const now = state.isInternetReachable === true;
        const cameBack = now && !reachable;
        reachable = now;
        if (!now) return;
        if (cameBack && Date.now() - lastWake >= 60_000) {
          lastWake = Date.now();
          void ownWrite(() => wakeOfflineCopies())
            .catch((e: unknown) => console.warn('[ForgeErr] cloud copy: could not wake the offline items', e))
            .then(() => copySoon('internet back', 1500));
          return;
        }
        copySoon('internet back', 1500);
      }),
    );
  })().catch((e: unknown) => console.warn('[cloud copy] could not start watching', e));
  watcher = {
    stop: () => {
      stopped = true;
      for (const off of offs.splice(0)) off();
      if (timer) clearTimeout(timer);
      timer = null;
    },
  };
  copySoon('start', 3000, { force: true });
}

export function stopWatchingCloudCopy(): void {
  watcher?.stop();
  watcher = null;
}

/**
 * From the root layout. Watches ONLY on a build with the member account and a phone signed in to it:
 * every other phone subscribes to nothing (no internet listener, no change listener). Returns the stop.
 */
export function startCloudCopy(): () => void {
  let cancelled = false;
  void (async () => {
    if (!isAccountBuild()) return;
    if (!(await getStoredAccount())) return;
    if (!cancelled) watchCloudCopy();
  })().catch((e: unknown) => console.warn('[cloud copy] could not check the account at start', e));
  return () => {
    cancelled = true;
    stopWatchingCloudCopy();
  };
}

/** What Settings shows. */
export interface CopyStatus {
  waiting: number;
  lastAt: number | null;
  needsSignIn: boolean;
  full: boolean;
  /** R-942: why the oldest waiting change waits (null = not tried yet). */
  reason: 'offline' | 'signed-out' | 'server' | 'refused' | null;
  /** R-1132 D2: too long for the account, so on this phone only (null = none). */
  tooLong: TooLong | null;
  /** R-1132: the saved copy must come back before anything here is sent, so nothing says "saved" yet (null = no). */
  mergePending: 'offline' | 'server' | 'soon' | null;
  /** R-1132 (D-14): the last look at this phone failed, so what changed is not known ('full': no storage left). */
  scanFailed: 'full' | 'other' | null;
}

/**
 * R-1132: does this phone hold something that is surely or possibly not in the account and is not in the queue either?
 * A bring-back that is still to come, or a change no scan has seen yet (the copy failed, waits for "Start fresh", or was
 * already past its scan). For "Start over"; reads only.
 */
export async function hasUnqueuedChanges(): Promise<boolean> {
  await initCloudCopySchema();
  if (!(await getStoredAccount()) || (await isDemoData())) return false;
  if ((await getMeta(MERGE_PENDING_KEY)) === '1') return true;
  const db = getDb();
  const p = planScan(await readLocalItems(db), await readState(db), Date.now());
  return p.ops.length > 0 || p.needsMerge;
}

export async function copyStatus(): Promise<CopyStatus> {
  await initCloudCopySchema();
  const last = Number((await getMeta(LAST_COPY_KEY)) ?? '');
  return {
    waiting: await queueSize(),
    lastAt: Number.isFinite(last) && last > 0 ? last : null,
    needsSignIn: (await getMeta(NEEDS_SIGN_IN_KEY)) === '1',
    full: (await getMeta(COPY_FULL_KEY)) === '1',
    reason: await waitingReason(),
    tooLong: parseTooLong(await getMeta(COPY_TOO_LONG_KEY)),
    mergePending: (await getMeta(MERGE_PENDING_KEY)) !== '1' ? null : (readFailure ?? 'soon'),
    scanFailed,
  };
}
