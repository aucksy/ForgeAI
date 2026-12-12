/**
 * R-1022 (ADM-2): the owner's "Join online" switch (supabase 0162). Off: nobody can ask to join from the web page, the
 * member app or the join link, and free-trial bookings stop. Questions on the web page stay open. Both calls answer
 * 'missing' on a server without 0162: the switch then stays hidden with one plain line.
 */
import { isNoSuchFunction } from '../logic/workoutOffer';
import { call } from '../shop/api';

export interface JoinOnlineState {
  joinOnline: boolean;
  canEdit: boolean;
  /** Suspended, or the plan has no "add members": closed whatever the switch says. */
  blocked: boolean;
  hasOnlinePlan: boolean;
}

/** PURE. */
export function joinOnlineFrom(a: unknown): JoinOnlineState | null {
  if (!a || typeof a !== 'object') return null;
  const o = a as Record<string, unknown>;
  if (typeof o.joinOnline !== 'boolean') return null;
  return { joinOnline: o.joinOnline, canEdit: o.canEdit === true, blocked: o.blocked === true, hasOnlinePlan: o.hasOnlinePlan !== false };
}

/** The line under the switch: what people see now. PURE. */
export function joinOnlineLine(s: JoinOnlineState): string {
  if (!s.joinOnline) return 'Off: people cannot ask to join from your web page, the app or your join link. Free trial bookings stop too. Questions on your web page still reach you.';
  if (s.blocked) return 'On, but joining is closed for this gym right now. Talk to MettleUp support.';
  if (!s.hasOnlinePlan) return 'On, but none of your plans can be picked online yet. Open Plans to check them.';
  return 'On: people can ask to join from your web page, the app and your join link. You approve each request.';
}

/** PURE. */
export function joinOnlineErrorWords(err: unknown): string {
  const m = err instanceof Error ? err.message : typeof err === 'object' && err ? String((err as { message?: unknown }).message ?? '') : String(err);
  if (/OWNER_ONLY/.test(m)) return 'Only the owner can change this.';
  if (/BAD_KEY/.test(m)) return 'Sign in again, then try once more.';
  return 'Could not change Join online. Check the internet and try again.';
}

export async function fetchJoinOnline(key: string): Promise<JoinOnlineState | 'missing' | null> {
  try {
    return joinOnlineFrom(await call<unknown>('owner_join_online', { p_key: key }));
  } catch (e) {
    if (isNoSuchFunction(e)) return 'missing';
    throw e;
  }
}

export async function saveJoinOnline(key: string, on: boolean): Promise<void> {
  await call<unknown>('owner_set_join_online', { p_key: key, p_on: on });
}
