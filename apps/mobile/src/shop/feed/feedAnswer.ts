/**
 * F153 Gym feed: the server's answers read with care, and one answer put into the feed on the phone (design D1.4).
 * PURE. A broken answer gives null, so the screen keeps what it has. Inside a good answer one broken post, person or
 * photo is left out.
 */
import { addDays, weekStartISO } from '@/lib/date';
import { chartBuckets } from '@/tracker/engine/historyChart';

import {
  FEED_PAGE,
  FEED_WEEKS,
  type FeedAnswer,
  type FeedAsk,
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
  type FeedSendDone,
  type FeedSendResult,
  type FeedSum,
  type FeedWeek,
  type FeedWeeks,
} from './feedTypes';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const num = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};
/** A whole number, 0 or more; else null. */
const whole = (v: unknown): number | null => {
  const n = num(v);
  return n != null && Number.isSafeInteger(n) && n >= 0 ? n : null;
};
/** The id of a person or a post: 1 or more. */
const idOf = (v: unknown): number | null => whole(v) || null;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const SHOW_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
/** A JPEG in base64 starts so (FF D8 FF); 12,288 bytes are 16,384 letters. */
const JPEG = /^\/9j\/[A-Za-z0-9+/]*={0,2}$/;
const PHOTO_MAX = 16_384;

const dayOf = (v: unknown): string | null => {
  const d = str(v).slice(0, 10);
  return ISO_DAY.test(d) ? d : null;
};
const good = <T>(v: unknown, read: (x: unknown) => T | null): T[] => (Array.isArray(v) ? v.map(read).filter((x): x is T => x != null) : []);
/** The one object of an answer, also when the database wraps it in a list. */
const answerOf = (raw: unknown): Record<string, unknown> | null => {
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

function personOf(v: unknown): FeedPerson | null {
  if (!Array.isArray(v)) return null;
  const person = idOf(v[0]);
  if (person == null) return null;
  return { person, name: str(v[1]) || 'A member', branch: str(v[2]) || null, photoV: idOf(v[3]), since: dayOf(v[4]) };
}

function photoOf(v: unknown): FeedPhoto | null {
  if (!Array.isArray(v)) return null;
  const person = idOf(v[0]);
  const ver = idOf(v[1]);
  // The database breaks base64 into lines.
  const data = typeof v[2] === 'string' ? v[2].replace(/\s+/g, '') : '';
  return person != null && ver != null && data.length <= PHOTO_MAX && JPEG.test(data) ? { person, v: ver, data } : null;
}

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
  };
}

/** The answer of `member_feed_person`; null when it is broken. PURE. */
export function feedPersonFrom(raw: unknown): FeedPersonAnswer | null {
  const r = answerOf(raw);
  if (!r) return null;
  if (r.state === 'closed') return { state: 'closed' };
  if (!isObj(r.person) || !Array.isArray(r.list) || !Array.isArray(r.posts)) return null;
  const p = r.person;
  const person = personOf([p.person, p.name, p.branch, p.photoV, p.since]);
  if (!person) return null;
  const weeks = Array.isArray(r.weeks)
    ? good(r.weeks, (x): [string, number] | null => {
        const day = Array.isArray(x) ? dayOf(x[0]) : null;
        return day && Array.isArray(x) ? [day, Math.max(0, num(x[1]) ?? 0)] : null;
      })
    : null;
  return {
    state: 'on',
    person: { ...person, line: str(p.line) || null },
    weeks,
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

/** The answer of `member_feed_send`: one line for each item; null when it is broken. PURE. */
export function feedSendFrom(raw: unknown): FeedSendDone[] | null {
  const r = answerOf(raw);
  if (!r || !Array.isArray(r.done)) return null;
  return good(r.done, (x): FeedSendDone | null => {
    if (!Array.isArray(x)) return null;
    const id = str(x[0]);
    const result = RESULTS.find((k) => k === x[1]);
    return id && result ? { id, result, post: idOf(x[2]), v: whole(x[3]) } : null;
  });
}

// ------------------------------------------------------------------ an answer goes into the list

/**
 * The posts of the server's list, in its order. The content comes from the answer, else from the phone when it has the
 * same version. A post with no content is left out; the next question asks for it again. PURE.
 */
export function postsOf(have: readonly FeedPostText[], answer: { list: readonly FeedListRow[]; posts: readonly FeedPostText[] }): FeedPost[] {
  const kept = new Map(have.map((p) => [p.id, p]));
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
    posts: older ? [] : posts.slice(0, FEED_PAGE).map((p): [number, number] => [p.id, p.v]),
    faces: faces.slice(0, 200).map(([p, v]): [number, number] => [p, v]),
  };
  return older && end ? { before: [end.day, end.id], ...ask } : ask;
}

/** Does this member like the post? PURE. */
export function likedByMe(post: Pick<FeedPost, 'likers'>, me: Pick<FeedMe, 'person'>): boolean {
  return post.likers.includes(me.person);
}

/** The names of those who like a post, as far as the phone knows them. PURE. */
export function likerNames(post: Pick<FeedPost, 'likers'>, people: Readonly<Record<string, FeedPerson>>, me: Pick<FeedMe, 'person' | 'name'>): string[] {
  return post.likers.map((id) => (id === me.person ? me.name : people[String(id)]?.name)).filter((n): n is string => !!n);
}

/** One row of the feed: a day heading (words: `FEED_WORDS.dayHeading`) or a post. */
export type FeedRow = { kind: 'day'; key: string; day: string } | { kind: 'post'; key: string; post: FeedPost };

/** The rows of the feed: a day heading before the first post of each day. PURE. */
export function feedRows(posts: readonly FeedPost[]): FeedRow[] {
  const out: FeedRow[] = [];
  let day = '';
  for (const post of posts) {
    if (post.day !== day) {
      day = post.day;
      out.push({ kind: 'day', key: `day-${day}`, day });
    }
    out.push({ kind: 'post', key: `post-${post.id}`, post });
  }
  return out;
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

// ------------------------------------------------------------------ the 12 weeks of a profile

/**
 * The numbers of a profile. `days`: day and minutes of each visible post of the past 12 weeks (`weeks` of the answer),
 * `since`: the day of the switch. The count is always the sum of what the 12 bars hold. PURE.
 */
export function profileWeeks(days: readonly [day: string, minutes: number][], since: string | null, today: string): FeedWeeks {
  const monday = weekStartISO(today);
  const first = addDays(monday, -7 * (FEED_WEEKS - 1));
  const on = since ? weekStartISO(since) : null;
  const weeks: FeedWeek[] = [];
  const at = new Map<string, FeedWeek>();
  for (let i = 0; i < FEED_WEEKS; i++) {
    const from = addDays(first, 7 * i);
    const week = { from, minutes: 0, shared: on == null || from >= on };
    weeks.push(week);
    at.set(from, week);
  }
  let workouts = 0;
  for (const [day, minutes] of days) {
    const week = at.get(weekStartISO(day));
    if (!week) continue;
    workouts += 1;
    week.minutes += minutes;
    // The first post may be some days older than the switch: its week was shared too.
    week.shared = true;
  }
  return { workouts, weeks, since: since && since > first ? since : null };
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
