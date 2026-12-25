/**
 * R-1334: the two Hindi help videos ("how to join your gym", "how to start a workout"), the PURE half: what the
 * address answers, where the join video stands, when the workout video stands, and the words. The links come from
 * MettleUp's own address, so a new video needs no app release; no link means no row. The phone opens only a link that
 * passes the trainer's video rule (videoUrlOk: https and YouTube).
 */
import type { MembershipAnswer } from '@/shop/membership';
import { isNoPlanYet } from '@/shop/planRequest';
import { videoUrlOk } from '@/shop/trainerVideo';

export const HELP_VIDEOS_URL = 'https://app.mettleup.fit/api/videos';

export type HelpVideoKind = 'join' | 'workout';
export interface HelpVideoLinks {
  join: string;
  workout: string;
}
export const NO_VIDEOS: HelpVideoLinks = { join: '', workout: '' };

/** null = a broken answer (not an object, or a value that is missing or not text). A bad link becomes ''. PURE. */
export function readHelpVideos(raw: unknown): HelpVideoLinks | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const { join, workout } = raw as Record<string, unknown>;
  if (typeof join !== 'string' || typeof workout !== 'string') return null;
  return { join: videoUrlOk(join) ? join : '', workout: videoUrlOk(workout) ? workout : '' };
}

/** The verify page (verifyShows, and the view of its "not on the list" card): is there a step the video explains? PURE. */
export function joinVideoOnVerify(shows: string, view: string | null): boolean {
  return shows === 'form' || (shows === 'notOnList' && (view === 'card' || view === 'declined'));
}

/** The "My membership" card: she is not verified, not found or has no plan yet, and nothing waits at the desk. PURE. */
export function joinVideoOnMembership(a: MembershipAnswer): boolean {
  if (a.ok) return isNoPlanYet(a);
  if (a.problem === 'NO_PHONE' || a.problem === 'NAME_MISMATCH') return true;
  if (a.problem !== 'NOT_ON_ROSTER') return false;
  if (a.joinWaiting || a.deskAsk) return false;
  return a.deskAskDeclined === true || !a.joinDeclined;
}

/** Which words the join row has. */
export type JoinWords = 'join' | 'notOnList';

/** 'notOnList' for NOT_ON_ROSTER, plain or with deskAskDeclined; else 'join'. PURE. */
export function joinWordsOnMembership(a: MembershipAnswer): JoinWords {
  return !a.ok && a.problem === 'NOT_ON_ROSTER' && joinVideoOnMembership(a) ? 'notOnList' : 'join';
}

/** The Workout tab: 'show', 'hide', or 'wait' (draw nothing, read again). PURE. */
export function firstWorkoutStep(i: { active: boolean; total: number; pending: boolean }): 'show' | 'hide' | 'wait' {
  if (i.active) return 'wait';
  if (i.total > 0) return 'hide';
  return i.pending ? 'wait' : 'show';
}

/** The first page (SignFirst): what the phone kept, and the ask that fills an empty phone. */
export interface FirstPage {
  standIn: boolean;
  /** The phone's own copy when the page opened; null = none was ever kept. */
  saved: HelpVideoLinks | 'reading' | null;
  ask: 'none' | 'running' | 'ended';
  /** The join link that the ask brought, or ''. */
  link: string;
}

/**
 * The first page's row: 'show', 'place' (the same row, invisible, so the buttons over it never move) or 'nothing'.
 * A kept copy decides alone; only a phone with none keeps a place for the answer. PURE.
 */
export function firstPageRow(p: FirstPage): 'show' | 'place' | 'nothing' {
  if (p.saved === 'reading') return p.standIn ? 'nothing' : 'place';
  if (p.saved) return p.saved.join ? 'show' : 'nothing';
  if (p.standIn || p.ask === 'none') return 'nothing';
  return p.ask === 'ended' && p.link ? 'show' : 'place';
}

export const HELP_VIDEO_WORDS: Record<JoinWords | 'workout', { title: string; sub: string }> = {
  join: { title: 'जिम कैसे जॉइन करें', sub: 'How to join your gym. Hindi video, opens YouTube' },
  /** The same join video, on each card titled "Your number is not on the list". */
  notOnList: { title: 'नंबर लिस्ट में नहीं है? वीडियो देखें', sub: 'What to do when your number is not on the list. Hindi video, opens YouTube' },
  workout: { title: 'वर्कआउट कैसे शुरू करें', sub: 'How to start a workout and make a routine. Hindi video, opens YouTube' },
};
export const HELP_VIDEOS_HEADING = 'हिंदी में वीडियो';
export const HELP_VIDEOS_LINE = 'Videos in Hindi';
/** The grey line of "Help and feedback" in Settings. */
export const HELP_VIDEOS_SETTINGS_LINE = 'हिंदी वीडियो · Videos in Hindi';
