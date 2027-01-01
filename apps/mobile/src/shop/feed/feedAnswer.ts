/**
 * F153 Gym feed: the server's answers read with care, and one answer put into the feed on the phone (design D1.4).
 * PURE. A broken answer gives null, so the screen keeps what it has. Inside a good answer one broken post, person or
 * photo is left out.
 */
import { addDays, weekStartISO } from '@/lib/date';
import { chartBuckets } from '@/tracker/engine/historyChart';

import {
  FEED_PAGE,
  type FeedAnswer,
  type FeedAsk,
  type FeedBlocked,
  type FeedClosedState,
  type FeedList,
  type FeedListRow,
  type FeedMe,
  type FeedNotice,
  type FeedOnAnswer,
  type FeedPerson,
  type FeedPersonAnswer,
  type FeedPhoto,
  type FeedPost,
  type FeedPostText,
  type FeedReportAnswer,
  type FeedSendAnswer,
  type FeedSendDone,
  type FeedSendResult,
  type FeedSum,
} from './feedTypes';
import type { RankPair } from './ranking';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const num = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};
/** A whole number, 0 or more; else null. */
export const whole = (v: unknown): number | null => {
  const n = num(v);
  return n != null && Number.isSafeInteger(n) && n >= 0 ? n : null;
};
/** The id of a person or a post: 1 or more. */
export const idOf = (v: unknown): number | null => whole(v) || null;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const ISO_MONTH = /^\d{4}-\d{2}$/;
const SERVER_NOW = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const WORKOUT_ID = /^[A-Za-z0-9_-]{1,64}$/;
const SHOW_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
/** A JPEG in base64 starts so (FF D8 FF); 12,288 bytes are 16,384 letters. */
const JPEG = /^\/9j\/[A-Za-z0-9+/]*={0,2}$/;
const PHOTO_MAX = 16_384;

const dayOf = (v: unknown): string | null => {
  const d = str(v).slice(0, 10);
  return ISO_DAY.test(d) ? d : null;
};
export const good = <T>(v: unknown, read: (x: unknown) => T | null): T[] => (Array.isArray(v) ? v.map(read).filter((x): x is T => x != null) : []);
/** The one object of an answer, also when the database wraps it in a list. */
export const answerOf = (raw: unknown): Record<string, unknown> | null => {
  const r = Array.isArray(raw) ? raw[0] : raw;
  return isObj(r) ? r : null;
};

const CLOSED_STATES: readonly FeedClosedState[] = ['hold', 'gym_off', 'no_list', 'verify', 'shared', 'not_on_list', 'minor', 'stopped', 'no_plan', 'ended'];
const isClosedState = (s: string): s is FeedClosedState => (CLOSED_STATES as readonly string[]).includes(s);

// ------------------------------------------------------------------ the parts of an answer

function meOf(v: unknown): FeedMe | null {
  if (!isObj(v)) return null;
  const person = idOf(v.person);
  if (person == null) return null;
  return {
    person,
    name: str(v.name) || 'A member',
    branch: str(v.branch) || null,
    photoV: idOf(v.photoV),
    line: str(v.line) || null,
    likesPush: v.likesPush !== false,
  };
}

function rowOf(v: unknown): FeedListRow | null {
  if (!Array.isArray(v)) return null;
  const id = idOf(v[0]);
  const ver = whole(v[1]);
  if (id == null || ver == null) return null;
  const likers = good(v[3], idOf);
  return { id, v: ver, likes: Math.max(whole(v[2]) ?? 0, likers.length), likers };
}

function postOf(v: unknown): FeedPostText | null {
  if (!isObj(v)) return null;
  const id = idOf(v.id);
  const person = idOf(v.p);
  const ver = whole(v.v);
  const day = dayOf(v.day);
  if (id == null || person == null || ver == null || day == null) return null;
  const w = str(v.w).slice(0, 16);
  return {
    id,
    person,
    v: ver,
    day,
    name: str(v.n) || 'Workout',
    minutes: Math.max(0, Math.round(num(v.m) ?? 0)),
    kg: Math.max(0, num(v.k) ?? 0),
    records: whole(v.r) ?? 0,
    muscles: str(v.u),
    // Not trimmed: a tab at an end belongs to the text.
    body: typeof v.b === 'string' ? v.b : '',
    showAt: SHOW_AT.test(w) ? w : null,
  };
}

export function personOf(v: unknown): FeedPerson | null {
  if (!Array.isArray(v)) return null;
  const person = idOf(v[0]);
  if (person == null) return null;
  return { person, name: str(v[1]) || 'A member', branch: str(v[2]) || null, photoV: idOf(v[3]) };
}

export function photoOf(v: unknown): FeedPhoto | null {
  if (!Array.isArray(v)) return null;
  const person = idOf(v[0]);
  const ver = idOf(v[1]);
  // The database breaks base64 into lines.
  const data = typeof v[2] === 'string' ? v[2].replace(/\s+/g, '') : '';
  return person != null && ver != null && data.length <= PHOTO_MAX && JPEG.test(data) ? { person, v: ver, data } : null;
}

/** `[1, 5]` of the answer of `member_feed`; null = the member has no number yet. */
export function rankPairFrom(v: unknown): RankPair | null {
  if (!Array.isArray(v)) return null;
  const [place, of] = [idOf(v[0]), idOf(v[1])];
  return place && of && place <= of ? [place, of] : null;
}

/** The clock of the server in an answer ("2026-12-28T16:30:05Z") as ms; null for anything else. */
export function serverNow(v: unknown): number | null {
  const s = str(v);
  const t = SERVER_NOW.test(s) ? Date.parse(s) : NaN;
  return Number.isFinite(t) ? t : null;
}

const workoutId = (v: unknown): string | null => (typeof v === 'string' && WORKOUT_ID.test(v) ? v : null);

function noticeOf(v: unknown): FeedNotice | null {
  if (!isObj(v) || v.k !== 'removed' || (v.by !== 'gym' && v.by !== 'hq')) return null;
  const day = dayOf(v.day);
  return day ? { by: v.by, name: str(v.name) || 'Workout', day } : null;
}

// ------------------------------------------------------------------ the answers

/** The answer of `member_feed` (also of `member_feed_on`); null when it is broken. PURE. */
export function feedAnswerFrom(raw: unknown): FeedAnswer | null {
  const r = answerOf(raw);
  if (!r) return null;
  const state = str(r.state);
  const gym = str(r.gym) || 'your gym';
  if (isClosedState(state)) return { state, gym };
  if (state === 'off') return { state, gym, count: whole(r.count) ?? 0, name: str(r.name) || 'A member', branch: str(r.branch) || null };
  if (state !== 'on') return null;
  const me = meOf(r.me);
  if (!me || !Array.isArray(r.list) || !Array.isArray(r.posts) || !Array.isArray(r.people)) return null;
  return {
    state,
    me,
    gym,
    branches: Math.max(1, whole(r.branches) ?? 1),
    list: good(r.list, rowOf),
    posts: good(r.posts, postOf),
    people: good(r.people, personOf),
    photos: good(r.photos, photoOf),
    morePhotos: r.morePhotos === true,
    more: r.more === true,
    count: whole(r.count) ?? 0,
    notice: good(r.notice, noticeOf),
    now: serverNow(r.now),
    rank: 'rank' in r ? rankPairFrom(r.rank) : undefined,
    mine: isObj(r.mine) ? { posts: good(r.mine.posts, workoutId), kept: good(r.mine.kept, workoutId) } : null,
  };
}

/** The answer of `member_feed_person`; null when it is broken. PURE. */
export function feedPersonFrom(raw: unknown): FeedPersonAnswer | null {
  const r = answerOf(raw);
  if (!r) return null;
  if (r.state === 'closed') return { state: 'closed' };
  if (!isObj(r.person) || !Array.isArray(r.list) || !Array.isArray(r.posts)) return null;
  const p = r.person;
  const person = personOf([p.person, p.name, p.branch, p.photoV]);
  if (!person) return null;
  const months = good(r.months, (x): [string, number] | null => {
    const n = Array.isArray(x) ? whole(x[1]) : null;
    return Array.isArray(x) && ISO_MONTH.test(str(x[0])) && n ? [str(x[0]), n] : null;
  });
  return {
    state: 'on',
    person: { ...person, line: str(p.line) || null },
    sum: str(r.sum) || null,
    months: Object.fromEntries(months),
    list: good(r.list, rowOf),
    posts: good(r.posts, postOf),
    people: good(r.people, personOf),
    photos: good(r.photos, photoOf),
    more: r.more === true,
  };
}

/** The answer of `member_feed_me`: how gym mates see the member now; null when it is broken. PURE. */
export function feedMeFrom(raw: unknown): FeedMe | null {
  const r = answerOf(raw);
  return r ? meOf(r.me) : null;
}

const RESULTS: readonly FeedSendResult[] = ['ok', 'kept', 'old', 'many', 'refused', 'none'];

/** The answer of `member_feed_like`: the posts that are not there any more; null when it is broken. PURE. */
export function feedLikeFrom(raw: unknown): number[] | null {
  const r = answerOf(raw);
  return r && Array.isArray(r.gone) ? good(r.gone, idOf) : null;
}

/** The answer of `member_feed_send`: one line for each item; null when it is broken. PURE. */
export function feedSendFrom(raw: unknown): FeedSendAnswer | null {
  const r = answerOf(raw);
  if (!r || !Array.isArray(r.done)) return null;
  const done = good(r.done, (x): FeedSendDone | null => {
    if (!Array.isArray(x)) return null;
    const id = str(x[0]);
    const result = RESULTS.find((k) => k === x[1]);
    const showAt = str(x[4]).slice(0, 16);
    return id && result ? { id, result, post: idOf(x[2]), v: whole(x[3]), showAt: SHOW_AT.test(showAt) ? showAt : null } : null;
  });
  return { done, now: serverNow(r.now) };
}

/** The answer of `member_feed_report`; null when it is broken. PURE. */
export function feedReportFrom(raw: unknown): FeedReportAnswer | null {
  const r = answerOf(raw);
  return (['saved', 'already', 'gone'] as const).find((k) => r?.[k] === true) ?? null;
}

/** The list of `member_feed_unblock`; null when it is broken. PURE. */
export function feedBlockedFrom(raw: unknown): FeedBlocked[] | null {
  const r = answerOf(raw);
  if (!r || !Array.isArray(r.blocked)) return null;
  return good(r.blocked, (v): FeedBlocked | null => {
    const block = Array.isArray(v) ? idOf(v[0]) : null;
    return block != null && Array.isArray(v) ? { block, name: str(v[1]) || 'A member' } : null;
  });
}

/** The answer of `member_feed_block`; null when it is broken. PURE. */
export function feedBlockFrom(raw: unknown): FeedBlocked[] | 'gone' | null {
  return answerOf(raw)?.gone === true ? 'gone' : feedBlockedFrom(raw);
}

// ------------------------------------------------------------------ an answer goes into the list

/**
 * The posts of the server's list, in its order. The content comes from the answer, else from the phone when it has the
 * same version. A post with no content is left out; the next question asks for it again. PURE.
 */
export function postsOf(have: readonly FeedPostText[], answer: { list: readonly FeedListRow[]; posts: readonly FeedPostText[] }): FeedPost[] {
  const kept = new Map(have.filter((p) => !p.gone).map((p) => [p.id, p]));
  const sent = new Map(answer.posts.map((p) => [p.id, p]));
  const out: FeedPost[] = [];
  for (const row of answer.list) {
    const old = kept.get(row.id);
    const text = sent.get(row.id) ?? (old && old.v === row.v ? old : undefined);
    if (text) out.push({ ...text, likes: row.likes, likers: row.likers });
  }
  return out;
}

const byPerson = (people: readonly FeedPerson[]): Record<string, FeedPerson> => Object.fromEntries(people.map((p) => [String(p.person), p]));

/** A fresh first answer replaces the whole feed on the phone: what is gone there is gone here. PURE. */
export function putFeedAnswer(have: FeedList | null, a: FeedOnAnswer): FeedList {
  return { me: a.me, gym: a.gym, branches: a.branches, count: a.count, more: a.more, posts: postsOf(have?.posts ?? [], a), people: byPerson(a.people) };
}

/** An older page goes under the open feed; a post that is there already is not added twice. PURE. */
export function addFeedPage(have: FeedList, a: Pick<FeedOnAnswer, 'list' | 'posts' | 'people' | 'more'>): FeedList {
  const there = new Set(have.posts.map((p) => p.id));
  return {
    ...have,
    more: a.more,
    posts: [...have.posts, ...postsOf([], a).filter((p) => !there.has(p.id))],
    people: { ...have.people, ...byPerson(a.people) },
  };
}

/** The question for the server: what the phone has already; `older` asks for the page under the final post. PURE. */
export function feedAskFrom(have: Pick<FeedList, 'posts'> | null, faces: readonly [person: number, v: number][], older = false): FeedAsk {
  const posts = have?.posts ?? [];
  const end = posts[posts.length - 1];
  const ask: FeedAsk = {
    posts: older ? [] : posts.filter((p) => !p.gone).slice(0, FEED_PAGE).map((p): [number, number] => [p.id, p.v]),
    faces: faces.slice(0, 200).map(([p, v]): [number, number] => [p, v]),
  };
  return older && end ? { before: [end.day, end.id], ...ask } : ask;
}

/** Does this member like the post? PURE. */
export function likedByMe(post: Pick<FeedPost, 'likers'>, me: Pick<FeedMe, 'person'>): boolean {
  return post.likers.includes(me.person);
}

/** The post with this member's like on or off; the same one when it is so already. PURE. */
export function withLike<T extends Pick<FeedPost, 'likes' | 'likers'>>(row: T, me: number, on: boolean): T {
  if (row.likers.includes(me) === on) return row;
  return { ...row, likes: Math.max(0, row.likes + (on ? 1 : -1)), likers: on ? [...row.likers, me] : row.likers.filter((x) => x !== me) };
}

/** The feed with likes put on or taken off, by post. The same one when nothing changes. PURE. */
export function withLikes(list: FeedList, likes: Readonly<Record<string, boolean>>): FeedList;
export function withLikes(list: FeedList | null, likes: Readonly<Record<string, boolean>>): FeedList | null;
export function withLikes(list: FeedList | null, likes: Readonly<Record<string, boolean>>): FeedList | null {
  if (!list || !list.posts.some((p) => String(p.id) in likes)) return list;
  const me = list.me.person;
  return { ...list, posts: list.posts.map((p) => (String(p.id) in likes ? withLike(p, me, likes[String(p.id)] === true) : p)) };
}

/** The likes of a post without these people. PURE. */
export function likesWithout<T extends Pick<FeedPost, 'likes' | 'likers'>>(row: T, people: ReadonlySet<number>): T {
  const likers = row.likers.filter((x) => !people.has(x));
  return likers.length === row.likers.length ? row : { ...row, likers, likes: Math.max(likers.length, row.likes - (row.likers.length - likers.length)) };
}

/** The feed without these people (their posts, likes and names) and without these posts. The same one when there is nothing to take out. PURE. */
export function feedWithout(list: FeedList | null, people: ReadonlySet<number>, posts: ReadonlySet<number>): FeedList | null {
  if (!list || (people.size === 0 && posts.size === 0)) return list;
  const known = Object.entries(list.people);
  const left = known.filter(([, p]) => !people.has(p.person));
  return {
    ...list,
    posts: list.posts.filter((p) => !people.has(p.person) && !posts.has(p.id)).map((p) => likesWithout(p, people)),
    people: Object.fromEntries(left),
    count: Math.max(1, list.count - (known.length - left.length)),
  };
}

/** What stays of a post that is not there any more: its place. PURE. */
export function gonePost(p: FeedPost): FeedPost {
  return { ...p, gone: true, v: 0, name: '', minutes: 0, kg: 0, records: 0, muscles: '', body: '', likes: 0, likers: [] };
}

/** The names of the others who like a post, as far as the phone knows them. PURE. */
export function likerNames(post: Pick<FeedPost, 'likers'>, people: Readonly<Record<string, FeedPerson>>, me: Pick<FeedMe, 'person'>): string[] {
  return post.likers.flatMap((id) => {
    const name = id === me.person ? undefined : people[String(id)]?.name;
    return name ? [name] : [];
  });
}

// ------------------------------------------------------------------ the numbers of a gym mate's page

const SUM_MAX = 500;
const SUM_WEEKS = 14;
const SUM_HEAD = /^\d{1,6},\d{1,5},\d{1,6}$/;
const SUM_WEEK = /^\d{1,3},\d{1,6},\d{1,8}(\.\d{1,2})?,\d{1,7}$/;

/**
 * The text `sum` of a post: "<workouts>,<weeks in a row>,<records>;<first Monday>;<workouts>,<minutes>,<kg>,<reps>;...",
 * at most 14 weeks, one after the other. The bars are the weeks of `today`, filled by their Monday: an old text moves to
 * the left, and a week that is not in it is 0. null for no text or a broken one. PURE.
 */
export function sumFrom(sum: string | null, today: string): FeedSum | null {
  if (!sum || sum.length > SUM_MAX) return null;
  const [head, first, ...weeks] = sum.split(';');
  if (!head || !first || !SUM_HEAD.test(head) || !ISO_DAY.test(first) || weekStartISO(first) !== first) return null;
  // An empty week may be written as nothing at all.
  if (weeks.length > SUM_WEEKS || weeks.some((w) => w !== '' && !SUM_WEEK.test(w))) return null;
  const [workouts = 0, streak = 0, records = 0] = head.split(',').map(Number);
  const bars = chartBuckets('weeks', today, null);
  const at = new Map(bars.map((b) => [b.start, b]));
  let newest = '';
  weeks.forEach((w, i) => {
    const [n = 0, minutes = 0, kg = 0, reps = 0] = w.split(',').map(Number);
    const monday = addDays(first, 7 * i);
    if (n > 0) newest = monday;
    const bar = at.get(monday);
    if (bar) Object.assign(bar, { workouts: n, durationSec: minutes * 60, volumeKg: kg, reps });
  });
  return { workouts, streak: newest >= addDays(weekStartISO(today), -7) ? streak : 0, records, bars };
}

// ------------------------------------------------------------------ when gym mates see a new post

const HOUR = 3_600_000;
const INDIA = 5.5 * HOUR;
const SHOW_HOURS = [10, 15, 22] as const;

/**
 * When gym mates see a post that is saved now, by the server's rule (`_feed_show_at`): the first of 10:00, 15:00 and
 * 22:00 in India that is at least 1 hour away. "2026-12-28T22:00" in Indian time, as `showAt` of a post. PURE.
 */
export function feedShowAt(savedMs: number): string {
  const t = savedMs + HOUR + INDIA;
  const midnight = Math.floor(t / (24 * HOUR)) * 24 * HOUR;
  const hour = SHOW_HOURS.find((h) => midnight + h * HOUR >= t);
  const show = midnight + (hour ?? 24 + SHOW_HOURS[0]) * HOUR;
  return new Date(show).toISOString().slice(0, 16);
}
