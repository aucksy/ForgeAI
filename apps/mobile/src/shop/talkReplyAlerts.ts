/**
 * R-764 (D-46) row 7: a gym reply in "Message your gym" whose push was lost still pops up.
 *
 * The push (kind gym_reply, deploy/hq) was the only way a member heard of a reply with the app closed. Now the
 * 15-minute background check (noticeAlertsRun.runNoticeCheck) also reads the red count (threads with an unread
 * reply) and pops up ONE line when it grew since the last look:
 *  - the first look on this phone (or for another member) is silent: it only keeps the count;
 *  - never while the app is on screen (the badge shows it there);
 *  - a real gym_reply push moves the mark too (the fresh count, or one more when the count cannot be read), so
 *    the later check never pops the same reply again;
 *  - a count that drops (read in the app) is kept lower, so the next reply pops.
 * The mark is the count already popped for, never the badge on screen. Android only (the background job and the
 * push task are Android only). Never throws.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { GymLink } from './types';

/** { memberId, unread }: the unread count this phone already popped up (or stayed quiet) for. */
export const TALK_ALERTED_KEY = 'mettleup-talk-alerted';
/** "Message your gym" (the reply's own push opens the same page). */
export const TALK_ROUTE = '/shop/message';

export interface TalkMark {
  memberId: string;
  unread: number;
}

/** The background look: pop up or not, and the mark to keep. PURE. */
export function planTalkAlert(prev: TalkMark | null, memberId: string, unreadNow: number, inFront: boolean): { pop: boolean; keep: TalkMark } {
  const unread = Math.max(0, Math.floor(unreadNow));
  const keep = { memberId, unread };
  const known = prev != null && prev.memberId === memberId;
  return { pop: known && !inFront && unread > prev.unread, keep };
}

/** A real reply push arrived: the mark takes the fresh count, or one more when it cannot be read. PURE. */
export function planTalkAfterPush(prev: TalkMark | null, memberId: string, refreshed: number | null): TalkMark {
  if (refreshed != null) return { memberId, unread: Math.max(0, Math.floor(refreshed)) };
  const before = prev && prev.memberId === memberId ? prev.unread : 0;
  return { memberId, unread: before + 1 };
}

/** The pop-up's words: the gym's name, one plain line, a tap that opens "Message your gym". PURE. */
export function talkAlertText(gymName: string): { title: string; body: string; route: string } {
  return { title: gymName.trim() || 'Your gym', body: 'Your gym replied to your message. Tap to read it.', route: TALK_ROUTE };
}

/** Is this push the gym's reply in "Message your gym" (push kind gym_reply)? Same walk as pushPlan. PURE. */
export function isTalkReplyPush(raw: unknown): boolean {
  const seen = new Set<unknown>();
  const queue: unknown[] = [raw];
  while (queue.length > 0) {
    let r: unknown = queue.shift();
    if (typeof r === 'string') {
      try {
        r = JSON.parse(r) as unknown;
      } catch {
        continue;
      }
    }
    if (!r || typeof r !== 'object' || seen.has(r)) continue;
    seen.add(r);
    const o = r as Record<string, unknown>;
    if (o.push === 'gym_reply') return true;
    for (const k of ['data', 'body', 'dataString', 'content', 'request', 'notification']) {
      if (k in o) queue.push(o[k]);
    }
  }
  return false;
}

function parseMark(raw: string | null): TalkMark | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<TalkMark>;
    if (typeof v.memberId === 'string' && typeof v.unread === 'number' && Number.isFinite(v.unread)) return { memberId: v.memberId, unread: v.unread };
  } catch {
    // a broken mark: a first look
  }
  return null;
}

let chain: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn);
  chain = run.catch(() => undefined);
  return run;
}

async function readMark(): Promise<TalkMark | null> {
  return parseMark(await AsyncStorage.getItem(TALK_ALERTED_KEY));
}

async function writeMark(m: TalkMark): Promise<void> {
  await AsyncStorage.setItem(TALK_ALERTED_KEY, JSON.stringify(m));
}

/**
 * The count for this member from the server's answer now; null without a real answer (offline, timeout, no 0069).
 * Never the count kept from before (an offline read keeps the old badge, which could set the mark too low and pop
 * the same reply twice). A real answer also updates the badge.
 */
async function freshCount(link: GymLink): Promise<number | null> {
  const { apiTalkUnread } = await import('./gymApi');
  const r = await apiTalkUnread(link.memberKey);
  if (!r.ok) return null;
  const { useGymTalk } = await import('./gymTalkStore');
  const s = useGymTalk.getState();
  if (s.memberId !== link.memberId || s.unread !== r.data || s.mode !== 'live') useGymTalk.setState({ memberId: link.memberId, unread: r.data, mode: 'live' });
  return r.data;
}

/**
 * The background check: read the count and plan. Returns the pop-up to show (or null); the caller shows it on the
 * gym channel. The mark is kept first: a crash after this can only lose a pop-up, never repeat one. Never throws.
 */
export async function checkTalkAlert(link: GymLink, inFront: boolean): Promise<{ title: string; body: string; route: string } | null> {
  try {
    const now = await freshCount(link);
    if (now === null) return null;
    return await serial(async () => {
      const plan = planTalkAlert(await readMark(), link.memberId, now, inFront);
      await writeMark(plan.keep);
      return plan.pop ? talkAlertText(link.gymName) : null;
    });
  } catch (e) {
    console.warn('[ForgeErr] gym reply pop-up: the check', e);
    return null;
  }
}

/** A real gym_reply push arrived for this member: move the mark so the check never pops it again. Never throws. */
export async function afterTalkReplyPush(link: GymLink): Promise<void> {
  try {
    const refreshed = await freshCount(link).catch(() => null);
    await serial(async () => writeMark(planTalkAfterPush(await readMark(), link.memberId, refreshed)));
  } catch (e) {
    console.warn('[ForgeErr] gym reply pop-up: after the push', e);
  }
}

/** The count dropped (read in the app): keep the mark lower, so the next reply pops. Never throws. */
export async function lowerTalkMark(memberId: string, unread: number): Promise<void> {
  try {
    await serial(async () => {
      const m = await readMark();
      if (m && m.memberId === memberId && unread < m.unread) await writeMark({ memberId, unread: Math.max(0, Math.floor(unread)) });
    });
  } catch (e) {
    console.warn('[ForgeErr] gym reply pop-up: keeping the count', e);
  }
}

let following = false;
/** Root layout, once (Android): every count the app reads that is lower than the mark lowers it. */
export function followTalkCount(): void {
  if (following) return;
  following = true;
  void import('./gymTalkStore')
    .then(({ useGymTalk }) => {
      useGymTalk.subscribe((s) => {
        if (s.memberId && s.mode === 'live') void lowerTalkMark(s.memberId, s.unread);
      });
    })
    .catch((e: unknown) => console.warn('[ForgeErr] gym reply pop-up: following the count', e));
}
