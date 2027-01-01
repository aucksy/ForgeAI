/**
 * R-1402 (openspec gym-feed, design D1.8): the calls of the page "Gym feed" (supabase/migrations/0239_gym_feed.sql). Every
 * call carries the owner or desk key; the server keeps each gym to its own feed, refuses a trainer (NOT_ALLOWED) and lets only
 * the owner stop a member or switch the feed (OWNER_ONLY).
 *
 * The menu asks once for each key if the page is there (`feedAccess`): a small question without posts. A server without 0239,
 * and a trainer, get no menu line and see no error. Any other failure is not remembered: the menu asks again when the
 * person comes back to the panel.
 */
import { isDemoLocked } from '../../lib/demoLock';
import { demoServer } from '../../lib/demoServerSlot';
import { feedFrom, stoppedFrom, type FeedAnswer, type FeedStopped } from '../logic/feedPanel';
import { isNoSuchFunction } from '../logic/workoutOffer';
import { call } from './api';

/** 'unknown' before the first answer; 'no': no 0239, or a trainer. */
export type FeedAccess = 'unknown' | 'no' | 'yes';

/** Before this day there is no post, so the answer stays small. */
const NO_POSTS: [string, string] = ['2000-01-01', '0'];

/** One answer for each key: the late answer of another branch or person never touches this one's. */
const known = new Map<string, FeedAccess>();
const listeners = new Set<() => void>();

function setAccess(key: string, a: FeedAccess): void {
  if (known.get(key) === a) return;
  known.set(key, a);
  for (const fn of [...listeners]) fn();
}

export function feedAccess(key: string | null): FeedAccess {
  if ((isDemoLocked() && !demoServer()) || !key) return 'no';
  return known.get(key) ?? 'unknown';
}

export function onFeedAccessChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

const refused = (e: unknown): boolean => /\bNOT_ALLOWED\b/.test(e instanceof Error ? e.message : String((e as { message?: unknown } | null)?.message ?? e));

/** The page, or what stands behind `before`. 'missing': no 0239 on this server; 'refused': a trainer. */
export async function getFeed(key: string, before: [string, string] | null = null): Promise<FeedAnswer | 'missing' | 'refused'> {
  try {
    const r = feedFrom(await call<unknown>('owner_feed', { p_key: key, p_before: before }));
    if (!r) throw new Error('unreadable answer');
    setAccess(key, 'yes');
    return r;
  } catch (e) {
    const missing = isNoSuchFunction(e);
    if (!missing && !refused(e)) throw e;
    setAccess(key, 'no');
    return missing ? 'missing' : 'refused';
  }
}

/** Is the page there for this key? The menu asks until there is an answer. */
export async function askFeedAccess(key: string): Promise<void> {
  await getFeed(key, NO_POSTS);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
/** false: the thing is gone; the page reads again. */
const there = (raw: unknown, field: string): boolean => isObj(raw) && isObj(raw[field]);

export async function answerReport(key: string, report: number, remove: boolean): Promise<boolean> {
  return there(await call<unknown>('owner_feed_report', { p_key: key, p_report: report, p_remove: remove }), 'report');
}

/** `show` false: remove it from the feed; true: put it back. */
export async function showPost(key: string, post: number, show: boolean): Promise<boolean> {
  return there(await call<unknown>('owner_feed_post', { p_key: key, p_post: post, p_show: show }), 'post');
}

/** The new list of stopped members; null: there is no such person any more. */
export async function stopMember(key: string, who: { gym: string; roster: string }, stop: boolean, reason: string | null): Promise<FeedStopped[] | null> {
  const r = await call<unknown>('owner_feed_stop', { p_key: key, p_gym: who.gym, p_roster: who.roster, p_stop: stop, p_reason: reason });
  return isObj(r) && Array.isArray(r.stopped) ? stoppedFrom(r.stopped) : null;
}

export async function switchFeed(key: string, on: boolean): Promise<void> {
  await call<unknown>('owner_feed_switch', { p_key: key, p_on: on });
}
