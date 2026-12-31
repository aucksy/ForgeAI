/**
 * F153 Gym feed: what the server must still hear about the member's own card: the photo, the bio, and the two switches of
 * "Gym feed settings" (design D2.3). Only that something changed is kept, never the photo or the bio. PURE.
 */
import type { FeedList, FeedMe } from './feedTypes';

export interface FeedSelf {
  /** The photo, or the choice about it, changed: a number that goes up with each change; 0 = the server has it. */
  photo: number;
  /** The bio changed: as `photo`. */
  line: number;
  /** "Tell me about likes" as the member set it; null = the server has it. */
  likes: boolean | null;
  /** "Show my photo" where the server's answer cannot say it: on without a photo, or changed a moment ago. null = as the answer. */
  show: boolean | null;
  /** The word filter refused the bio: the feed has none until it changes. */
  refused: boolean;
  /** When the server took the newest change (the phone's clock, ms): an answer to a question from before does not have it. */
  at: number;
}

export const NO_SELF: FeedSelf = { photo: 0, line: 0, likes: null, show: null, refused: false, at: 0 };

/** "Show my photo": null = this phone does not know it. */
export function showsPhoto(s: { self: FeedSelf; list: FeedList | null }): boolean | null {
  return s.self.show ?? (s.list ? s.list.me.photoV != null : null);
}

/** After a switch-off only the "no" to the photo is kept: the next yes may stand at a place that has no switch for it. */
export function selfAfterOff(s: { self: FeedSelf; list: FeedList | null }): FeedSelf {
  return { ...NO_SELF, show: showsPhoto(s) === false ? false : null };
}

/** The list with the two switches as the member set them. `photoV` 0 = the photo may show, and the feed has none. */
export function withSelf(l: FeedList, x: FeedSelf): FeedList {
  if (x.show == null && x.likes == null) return l;
  const me: FeedMe = { ...l.me, photoV: x.show == null ? l.me.photoV : x.show ? (l.me.photoV ?? 0) : null, likesPush: x.likes ?? l.me.likesPush };
  return { ...l, me };
}

/** The saved copy, read with care. */
export function cleanSelf(raw: unknown): FeedSelf {
  if (typeof raw !== 'object' || raw === null) return NO_SELF;
  const r = raw as Record<string, unknown>;
  const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const yes = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);
  return { photo: n(r.photo), line: n(r.line), likes: yes(r.likes), show: yes(r.show), refused: r.refused === true, at: n(r.at) };
}
