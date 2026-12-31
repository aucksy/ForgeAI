/**
 * The cloud copy's calls (supabase/migrations/0032_member_cloud.sql). Each answer is either the
 * data or a `SendFailure` (copyPlan.classifyCopyError); nothing here throws. The full error is
 * logged; the member only ever reads the words in accountWords.ts. No key or token is logged.
 *
 * Kept apart from the pure modules: the Supabase client is native-backed (AsyncStorage).
 */
import { isAuthRetryableFetchError } from '@supabase/supabase-js';

import { getSupabase } from '@/cloud/client';
import { renewalHasFault } from '@/cloud/renewal';
import { orStopped } from '@/lib/fetchTimeout';

import { classifyCopyError, type QueueOp, type SendFailure, type ServerItem } from './copyPlan';
import { ITEM_KINDS, PACK_VERSION, type ItemKind } from './pack';

export type CopyAnswer<T> = { ok: true; data: T } | { ok: false; failure: SendFailure };

const READ_MS = 20_000;
const WRITE_MS = 30_000;

/** `userId` (R-1132): send with this member's own sign-in only; when another one is on the phone now, nothing goes. */
async function rpc(fn: string, args: Record<string, unknown> | undefined, timeoutMs: number, userId?: string): Promise<CopyAnswer<unknown> & { message?: string }> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  let waitsForSignIn = true;
  try {
    // orStopped: the client waits for the renewal of the sign-in before it looks at the stop signal (R-1142).
    const { data, error } = await orStopped(getSupabase().auth.getSession(), ac.signal);
    waitsForSignIn = false;
    if (!data.session && error && isAuthRetryableFetchError(error)) {
      // The sign-in is still here, only its renewal did not work. Sent without it, the server would say "sign in again".
      console.warn(`[cloud copy] ${fn} not sent: the sign-in could not be renewed yet`);
      // R-1302: a status = our server answered with an error; none (0) = no answer came.
      return { ok: false, failure: (error.status ?? 0) >= 100 ? 'server' : 'offline' };
    }
    // No sign-in at all: the call goes on as before and the server refuses it ('signed-out').
    const session = userId ? data.session : null;
    if (session && session.user.id !== userId) {
      console.warn(`[cloud copy] ${fn} not sent: the sign-in changed`);
      return { ok: false, failure: 'signed-out' };
    }
    let call = getSupabase().rpc(fn, args).abortSignal(ac.signal);
    // The sign-in that was just checked, also when it changes before the request leaves.
    if (session) call = call.setHeader('Authorization', `Bearer ${session.access_token}`);
    const res = await orStopped(call, ac.signal);
    if (res.error) {
      const failure = classifyCopyError({ ...res.error, status: res.status });
      console.warn(`[cloud copy] ${fn} refused (${failure}): ${res.error.code ?? ''} ${res.error.message ?? ''}`);
      return { ok: false, failure, message: typeof res.error.message === 'string' ? res.error.message : '' };
    }
    return { ok: true, data: res.data };
  } catch (e) {
    console.warn(`[cloud copy] ${fn} did not get an answer`, e);
    // R-1302: stopped while the sign-in was tried again and again, because our server answered each try with an error.
    return { ok: false, failure: waitsForSignIn && renewalHasFault() ? 'server' : 'offline' };
  } finally {
    clearTimeout(timer);
  }
}

/** What the server said to a batch: how many it kept, and which it refused as older than its own. */
export interface PutAnswer {
  saved: number;
  older: number;
  /** The items the server already holds a NEWER edit of (0032 returns them; empty from an older 0032). */
  olderIds: { kind: ItemKind; id: string }[];
}

/** Send up to 200 writes; the server keeps each unless it already holds a newer edit. */
export async function apiCopyPut(ops: readonly QueueOp[], userId?: string): Promise<CopyAnswer<PutAnswer>> {
  const items = ops.map((o) => ({ k: o.kind, i: o.id, v: PACK_VERSION, d: o.data, e: o.editedAt }));
  const r = await rpc('member_copy_put', { p_items: items }, WRITE_MS, userId);
  if (!r.ok) return r;
  return { ok: true, data: putAnswerOf(r.data) };
}

/** member_copy_put's answer as the app's shape. PURE. */
export function putAnswerOf(raw: unknown): PutAnswer {
  const d = (raw ?? {}) as { saved?: unknown; older?: unknown; olderIds?: unknown };
  const olderIds: PutAnswer['olderIds'] = [];
  for (const x of Array.isArray(d.olderIds) ? (d.olderIds as unknown[]) : []) {
    const o = x as { k?: unknown; i?: unknown } | null;
    if (o && typeof o.k === 'string' && ITEM_KINDS.includes(o.k as ItemKind) && typeof o.i === 'string') olderIds.push({ kind: o.k as ItemKind, id: o.i });
  }
  return { saved: Number(d.saved) || 0, older: Number(d.older) || 0, olderIds };
}

/** One page of the copy: the readable items, how many rows the server sent, and the last row's place. */
export interface CopyPage {
  items: ServerItem[];
  rows: number;
  last: { kind: string; id: string } | null;
}

/** One page of the member's copy, in (kind, id) order after the given place. */
export async function apiCopyGet(afterKind: string, afterId: string, limit: number): Promise<CopyAnswer<CopyPage>> {
  const r = await rpc('member_copy_get', { p_after_kind: afterKind, p_after_id: afterId, p_limit: limit }, READ_MS);
  if (!r.ok) return r;
  return { ok: true, data: copyPageOf(r.data) };
}

/**
 * The server's rows as the app's shape. An unreadable row is left out of `items` (and logged), but
 * still counts in `rows` and moves `last`, so paging never stops early on it. PURE.
 */
export function copyPageOf(raw: unknown): CopyPage {
  const page: CopyPage = { items: [], rows: 0, last: null };
  if (!Array.isArray(raw)) return page;
  for (const x of raw as unknown[]) {
    page.rows++;
    const o = x as { k?: unknown; i?: unknown; v?: unknown; d?: unknown; e?: unknown } | null;
    if (o && typeof o.k === 'string' && typeof o.i === 'string') page.last = { kind: o.k, id: o.i };
    const e = Number(o?.e);
    if (!o || typeof o.k !== 'string' || !ITEM_KINDS.includes(o.k as ItemKind) || typeof o.i !== 'string' || !Number.isFinite(e)) {
      console.warn('[cloud copy] a row of the copy could not be read; left out');
      continue;
    }
    page.items.push({ kind: o.k as ItemKind, id: o.i, v: Number(o.v) || 1, data: typeof o.d === 'string' ? o.d : null, editedAt: e });
  }
  return page;
}

/**
 * R-680 "Don't restore" (0125): the saved items last edited at or before the tap move to a 7-day trash and become
 * deleted markers. Sending it twice is safe (the second call finds only markers). 'not-ready' = no 0125 yet.
 */
export async function apiCopyStartFresh(beforeMs: number, userId?: string): Promise<CopyAnswer<{ trashed: number }>> {
  const r = await rpc('member_copy_start_fresh', { p_before_ms: Math.floor(beforeMs) }, WRITE_MS, userId);
  if (!r.ok) return { ok: false, failure: r.failure };
  return { ok: true, data: { trashed: Number((r.data as { trashed?: unknown } | null)?.trashed) || 0 } };
}

export async function apiCopyCount(): Promise<CopyAnswer<{ items: number; workouts: number }>> {
  const r = await rpc('member_copy_count', undefined, READ_MS);
  if (!r.ok) return r;
  const d = (r.data ?? {}) as { items?: unknown; workouts?: unknown };
  return { ok: true, data: { items: Number(d.items) || 0, workouts: Number(d.workouts) || 0 } };
}

/**
 * Delete the member's copy, and the account itself unless it is also a gym's sign-in (0032 keeps an
 * owner's, a trainer's or an older gym-sync member's account and deletes only the copy: 'kept').
 */
export async function apiAccountDelete(): Promise<CopyAnswer<'deleted' | 'kept'>> {
  const r = await rpc('member_account_delete', undefined, WRITE_MS);
  if (!r.ok) return r;
  const d = (r.data ?? {}) as { account?: unknown };
  return { ok: true, data: d.account === 'kept' ? 'kept' : 'deleted' };
}

/**
 * R-630: the under-18 delete of the member's own MettleUp account (0101): copy, summary, profile, sign-in.
 * 'staff' = this sign-in is also a gym owner's or trainer's login, which is never removed (only the copy is kept off).
 */
export async function apiUnder18Delete(): Promise<CopyAnswer<'deleted' | 'staff'>> {
  const r = await rpc('member_under18_delete', undefined, WRITE_MS);
  if (!r.ok) {
    // An owner's or trainer's login: never removed, so never retried. Not 'offline'.
    if (/STAFF_LOGIN/.test(r.message ?? '')) return { ok: true, data: 'staff' };
    return { ok: false, failure: r.failure };
  }
  return { ok: true, data: 'deleted' };
}

/** R-630 slice B: the terms tick on the signed-in MettleUp account (0110). */
export async function apiAccountTermsTick(version: string, how: string): Promise<CopyAnswer<true>> {
  const r = await rpc('member_account_terms_tick', { p_version: version, p_how: how }, WRITE_MS);
  return r.ok ? { ok: true, data: true } : { ok: false, failure: r.failure };
}

/** R-630 slice B: the newest terms version this account ticked on any phone (0110); null when none. */
export async function apiAccountTerms(): Promise<CopyAnswer<string | null>> {
  const r = await rpc('member_account_terms', undefined, READ_MS);
  if (!r.ok) return { ok: false, failure: r.failure };
  const v = (r.data as { version?: unknown } | null)?.version;
  return { ok: true, data: typeof v === 'string' ? v : null };
}

export async function apiAppLimits(): Promise<CopyAnswer<unknown>> {
  // Short: it is read in the background, and a slow answer only means the kept one is used.
  return rpc('app_limits', undefined, 8000);
}

/** What the server says about an account (0175 member_account_state). `at` = when its test gym reset it (milliseconds). */
export type AccountState = { state: 'here' } | { state: 'gone' } | { state: 'reset'; at: number };

/** Short: a button waits for it, and no answer only means that nothing changes. */
export const ACCOUNT_STATE_MS = 3000;

/**
 * join-one-journey F474, F475: is this stored account still on the server? Also for a phone whose sign-in is lost.
 * Only the exact answers count: a server without 0175 is 'not-ready', and anything odd is 'refused'. The limit also
 * holds while the client renews an old sign-in. Never throws.
 */
export async function apiAccountState(userId: string, limitMs: number = ACCOUNT_STATE_MS): Promise<CopyAnswer<AccountState>> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const late = new Promise<CopyAnswer<unknown>>((resolve) => {
    timer = setTimeout(() => resolve({ ok: false, failure: 'offline' }), limitMs);
  });
  try {
    const r = await Promise.race([rpc('member_account_state', { p_user: userId }, limitMs), late]);
    if (!r.ok) return { ok: false, failure: r.failure };
    const d = r.data as { state?: unknown; at?: unknown } | null | undefined;
    if (d?.state === 'here') return { ok: true, data: { state: 'here' } };
    if (d?.state === 'gone') return { ok: true, data: { state: 'gone' } };
    if (d?.state === 'reset' && typeof d.at === 'number' && Number.isFinite(d.at)) return { ok: true, data: { state: 'reset', at: d.at } };
    console.warn('[ForgeErr] account: the answer about the stored account could not be read');
    return { ok: false, failure: 'refused' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
