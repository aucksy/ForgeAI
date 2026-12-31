/**
 * F153 Gym feed: the feed on this phone (design D2.2): the newest first answer with at most 40 posts, what waits to be sent, and
 * which own workouts have a post or are kept private. Nothing here talks to the server: feedSync.ts makes the calls and puts
 * the answers here.
 *
 *  - A fresh first answer replaces the kept posts whole: what is hidden, blocked or deleted is gone here too. An older page lives
 *    only in the open page (`older`) and is never saved.
 *  - Another gym, leaving, under 18, an erase and the deletion of the account empty everything, the photos too (`forgetFeed`).
 *    A switch-off (`switchedOff`) keeps: `offWaiting` (else a switch-off without internet never reaches the server), `visited`,
 *    `kept` (else a hidden workout would count again after the switch is on again), and the reports that wait to be sent.
 *  - `epoch` goes up each time the feed is emptied or switched: an answer to an older question changes nothing.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { addFeedPage, gonePost, putFeedAnswer, withLikes } from './feedAnswer';
import { feedFaces } from './feedFaces';
import { cleanSelf, NO_SELF, selfAfterOff, type FeedSelf } from './feedSelf';
import { FEED_PAGE, type FeedAnswer, type FeedList, type FeedNotice, type FeedOnAnswer, type FeedPersonAnswer, type FeedReport, type FeedState } from './feedTypes';
import type { OwnNumbers, Ranking, RankPair } from './ranking';

export const FEED_STORAGE_KEY = 'mettleup-gym-feed';
/** The most items that wait to be sent, and the most own workouts kept private that the phone remembers. */
export const FEED_OUTBOX_MAX = 50;
export const FEED_KEPT_MAX = 300;
/** The most likes of one call. */
export const FEED_LIKES_MAX = 40;
/** A post counts in "posted" for the 30 days of the ranking; some days more never hurt. */
const POSTED_DAYS = 35;
const DAY_MS = 86_400_000;
/** The most reports that wait to be sent, and the most reported posts that the phone remembers. */
export const FEED_REPORTS_MAX = 20;
export const FEED_REPORTED_MAX = 200;

export type FeedOp = 'put' | 'edit' | 'drop' | 'keep' | 'show';

/** One thing that the server must still hear about an own workout. The text of the post is made at the moment of the send. */
export interface FeedOut {
  op: FeedOp;
  /** The workout. */
  id: string;
  /** Its day, "2026-12-28". */
  day: string;
  /** When it was put here (ms). */
  at: number;
}

/** An own workout that has a post. */
export interface FeedPosted {
  /** When gym mates see it, Indian time ("2026-12-28T22:00"); null = they see it. */
  showAt: string | null;
  /** When the phone heard of it (ms). */
  at: number;
}

export interface FeedBlob {
  gymId: string | null;
  /** The switch: null = not known (a new phone, a restore). */
  on: boolean | null;
  state: FeedState | null;
  /** When the newest answer came (ms). */
  answerAt: number | null;
  /** The posts and people of the newest first answer; null while the feed is not open. */
  list: FeedList | null;
  /** For the switch card, while the state is `off`. */
  count: number;
  name: string | null;
  branch: string | null;
  /** The gym's name in the newest answer. */
  gym: string | null;
  /**
   * The moment of the switch on this phone (ms). null = switched on elsewhere, and this phone has not asked yet which own
   * workouts are kept private: nothing but a drop or a keep goes before that. 0 = it has asked.
   */
  onAt: number | null;
  /** Lines about removed posts: the server tells them one time, so they stay until "Got it". */
  notices: FeedNotice[];
  visited: boolean;
  /** Likes that wait to be sent, by post: true = like, false = taken back. */
  likes: Record<string, boolean>;
  outbox: FeedOut[];
  posted: Record<string, FeedPosted>;
  /** Own workouts that the member keeps private, newest first. */
  kept: string[];
  /** The post of a workout in `kept`, when the phone knew it: it never shows, also when the server has not heard of the "Hide". */
  hiddenPosts: Record<string, number>;
  /** Reports that wait to be sent. */
  reports: FeedReport[];
  /** Posts that this member reported, newest first: they never show here again. */
  reported: number[];
  /** The `base` that the server has. */
  baseSent: string | null;
  /** The server's clock minus this phone's clock (ms). */
  clock: number;
  /** The member switched off, and the server has not heard it. */
  offWaiting: boolean;
  /** What the server must still hear about the own card. */
  self: FeedSelf;
  /** The own place of the newest first answer; undefined = not known. */
  rank?: RankPair | null;
  /** The own numbers that it was asked with. */
  ownSent: OwnNumbers | null;
}

export const EMPTY_FEED: FeedBlob = {
  gymId: null, on: null, state: null, answerAt: null, list: null, count: 0, name: null, branch: null, gym: null, onAt: null, notices: [], visited: false,
  likes: {}, outbox: [], posted: {}, kept: [], hiddenPosts: {}, reports: [], reported: [], baseSent: null, clock: 0, offWaiting: false, self: NO_SELF, rank: undefined, ownSent: null,
};

export interface FeedStore extends FeedBlob {
  /** The feed with the older pages under it, only while the page is open. Never saved. */
  older: FeedList | null;
  /** Likes that the server took in this run, with the phone's clock (ms): an answer to a question from before does not have them. */
  settled: readonly { likes: Record<string, boolean>; at: number }[];
  /** The lists of the page "Ranking", only in this run of the app. `own`: the own numbers of the question. Never saved. */
  ranking: { lists: Ranking; at: number; own: OwnNumbers | null; /** When the question went out (ms). */ asked?: number } | null;
  /**
   * People whom the member blocked in this run: `at` null = the server has not said yes. An answer to a question from before
   * `at` can still have them; they do not show.
   */
  away: readonly { person: number; at: number | null }[];
  /** When a block was made or taken back at the server (ms): an answer to a question from before is old. */
  changedAt: number;
  /** When the question of the newest first answer went out (ms). */
  askedAt: number;
  /** The profiles of this run, by person. */
  profiles: Readonly<Record<string, { answer: FeedPersonAnswer; at: number; asked: number }>>;
  /** Never saved. */
  epoch: number;
}

/** Never saved, and gone with each emptying. */
const PAGE_ONLY: Omit<FeedStore, keyof FeedBlob | 'epoch'> = { older: null, settled: [], ranking: null, away: [], changedAt: 0, askedAt: 0, profiles: {} };

// ------------------------------------------------------------------ PURE

/** At most 50 items: the oldest news about a post goes first. What takes away (drop, keep) goes only when nothing else is left. */
export function cappedOutbox(items: readonly FeedOut[]): FeedOut[] {
  const out = [...items];
  while (out.length > FEED_OUTBOX_MAX) {
    const i = out.findIndex((x) => x.op !== 'drop' && x.op !== 'keep');
    out.splice(Math.max(i, 0), 1);
  }
  return out;
}

/** The own workouts kept private with these on top, at most 300. */
export function keptWith(kept: readonly string[], ids: readonly string[]): string[] {
  return [...new Set([...ids, ...kept])].slice(0, FEED_KEPT_MAX);
}

/** What is left of the feed after the switch went off. The switch card still says who would share, and how many do. */
export function afterSwitchOff(s: FeedBlob, offWaiting: boolean): FeedBlob {
  const count = Math.max(0, s.on === true ? s.count - 1 : s.count);
  return { ...EMPTY_FEED, gymId: s.gymId, on: false, state: 'off', gym: s.gym, count, name: s.name, branch: s.branch, clock: s.clock, visited: s.visited, kept: s.kept, reports: s.reports, reported: s.reported, offWaiting, self: selfAfterOff(s) };
}

/**
 * `posted` from the answer to `mine: true` (a new phone). The server does not say which of them wait. So a workout of a day on
 * which an own post still waits counts as waiting too, and so does one whose day this phone does not know: a number may come
 * later than its post, never earlier.
 */
function minePosted(a: FeedOnAnswer, dayOf: ReadonlyMap<string, string>, at: number): Record<string, FeedPosted> {
  const waits = a.posts.filter((p) => p.person === a.me.person && p.showAt != null);
  const latest = waits.reduce<string | null>((m, p) => (m == null || p.showAt! > m ? p.showAt : m), null);
  return Object.fromEntries(
    (a.mine?.posts ?? []).map((id): [string, FeedPosted] => {
      const day = dayOf.get(id);
      return [id, { at, showAt: waits.length > 0 && (day == null || waits.some((p) => p.day === day)) ? latest : null }];
    }),
  );
}

export interface AnswerFacts {
  /** The phone's clock at the answer (ms). */
  at: number;
  /** The own numbers of the question. */
  own?: OwnNumbers | null;
  /** The day of each own workout of the past weeks, for the answer to `mine: true`. */
  dayOf?: ReadonlyMap<string, string>;
  /** The phone's clock when the question went out (ms). */
  asked?: number;
}

/** The feed on the phone after a first answer. */
export function withAnswer(s: FeedBlob, a: FeedAnswer, f: AnswerFacts): FeedBlob {
  // The member switched off and the server has not heard it: no answer opens the feed again.
  if (s.offWaiting) return s;
  if (a.state === 'off') return { ...afterSwitchOff(s, false), answerAt: f.at, gym: a.gym, count: a.count, name: a.name, branch: a.branch };
  if (a.state !== 'on') {
    // Closed: nobody's posts stay here. The switch, and what waits to be sent, stay as they are.
    return { ...s, state: a.state, answerAt: f.at, gym: a.gym, list: null, rank: undefined, ownSent: null };
  }
  const list = putFeedAnswer(s.list, a);
  const fresh = Object.entries(s.posted).filter(([, p]) => f.at - p.at < POSTED_DAYS * DAY_MS);
  return {
    ...s,
    on: true,
    state: 'on',
    answerAt: f.at,
    gym: a.gym,
    count: a.count,
    name: a.me.name,
    branch: a.me.branch,
    list: { ...list, posts: list.posts.slice(0, FEED_PAGE) },
    notices: [...s.notices, ...a.notice].slice(-10),
    clock: a.now == null ? s.clock : a.now - f.at,
    rank: a.rank,
    ownSent: f.own ?? null,
    // What this phone knows itself is more exact than `mine`.
    posted: { ...minePosted(a, f.dayOf ?? new Map(), f.at), ...Object.fromEntries(fresh) },
    kept: a.mine ? keptWith(s.kept, a.mine.kept) : s.kept,
    // Switched on just now, here or on another phone: the answer says it all.
    self: s.on === false ? NO_SELF : s.self,
  };
}

/** The feed after the server took these likes. `gone`: posts that are not there any more; one line stands in their place. */
export function afterLikes(s: FeedStore, sent: Readonly<Record<string, boolean>>, gone: readonly number[], at: number): Partial<FeedStore> {
  const put = (l: FeedList | null): FeedList | null => {
    const next = withLikes(l, sent);
    return next && next.posts.some((p) => gone.includes(p.id)) ? { ...next, posts: next.posts.map((p) => (gone.includes(p.id) ? gonePost(p) : p)) } : next;
  };
  return {
    list: put(s.list),
    older: put(s.older),
    // A tap during the call has its own call.
    likes: Object.fromEntries(Object.entries(s.likes).filter(([id, on]) => sent[id] !== on && !gone.includes(Number(id)))),
    settled: [...s.settled, { likes: { ...sent }, at }].slice(-20),
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const REASONS: readonly string[] = ['rude', 'photo', 'pretend', 'other'];
const isReport = (v: unknown): v is FeedReport => isObj(v) && (v.kind === 'post' || v.kind === 'person') && typeof v.id === 'number' && REASONS.includes(String(v.reason)) && typeof v.at === 'number';
const OPS: readonly string[] = ['put', 'edit', 'drop', 'keep', 'show'];
const isOut = (v: unknown): v is FeedOut => isObj(v) && OPS.includes(String(v.op)) && typeof v.id === 'string' && typeof v.day === 'string' && typeof v.at === 'number';

/** The saved copy, read with care: a part that is broken starts empty, and what takes away is never lost with it. */
export function cleanFeedBlob(raw: unknown): FeedBlob {
  if (!isObj(raw)) return EMPTY_FEED;
  const r = raw as Partial<FeedBlob> & Record<string, unknown>;
  const list = isObj(r.list) && isObj(r.list.me) && isObj(r.list.people) && Array.isArray(r.list.posts) ? r.list : null;
  const record = <T>(v: unknown): Record<string, T> => (isObj(v) ? (v as Record<string, T>) : {});
  const own = isObj(r.ownSent) && typeof r.ownSent.w === 'number' && typeof r.ownSent.kg === 'number' ? r.ownSent : null;
  const text = (v: unknown): string | null => (typeof v === 'string' ? v : null);
  const n = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  return {
    gymId: text(r.gymId),
    on: typeof r.on === 'boolean' ? r.on : null,
    state: (text(r.state) as FeedState | null) ?? null,
    // Without the posts the kept answer is no answer.
    answerAt: r.state === 'on' && !list ? null : n(r.answerAt),
    list,
    count: n(r.count) ?? 0,
    name: text(r.name),
    branch: text(r.branch),
    gym: text(r.gym),
    onAt: n(r.onAt),
    notices: Array.isArray(r.notices) ? r.notices : [],
    visited: r.visited === true,
    likes: record<boolean>(r.likes),
    outbox: Array.isArray(r.outbox) ? r.outbox.filter(isOut) : [],
    posted: record<FeedPosted>(r.posted),
    kept: Array.isArray(r.kept) ? r.kept.filter((x): x is string => typeof x === 'string') : [],
    hiddenPosts: Object.fromEntries(Object.entries(record<unknown>(r.hiddenPosts)).filter((x): x is [string, number] => typeof x[1] === 'number')),
    reports: Array.isArray(r.reports) ? r.reports.filter(isReport) : [],
    reported: Array.isArray(r.reported) ? r.reported.filter((x): x is number => typeof x === 'number') : [],
    baseSent: text(r.baseSent),
    clock: n(r.clock) ?? 0,
    offWaiting: r.offWaiting === true,
    self: cleanSelf(r.self),
    rank: Array.isArray(r.rank) || r.rank === null ? r.rank : undefined,
    ownSent: own,
  };
}

// ------------------------------------------------------------------ the store

const toBlob = ({ older: _older, settled: _settled, ranking: _ranking, away: _away, changedAt: _changedAt, askedAt: _askedAt, profiles: _profiles, epoch: _epoch, ...blob }: FeedStore): FeedBlob => blob;

export const useFeedStore = create<FeedStore>()(
  persist((): FeedStore => ({ ...EMPTY_FEED, ...PAGE_ONLY, epoch: 0 }), {
    name: FEED_STORAGE_KEY,
    version: 1,
    storage: createJSONStorage(() => AsyncStorage),
    partialize: toBlob,
    merge: (saved, now) => ({ ...now, ...cleanFeedBlob(saved) }),
  }),
);

/** True once the saved copy was read. Nothing is written before: the saved copy would come over it. */
export function feedStoreReady(): Promise<boolean> {
  const { persist: p } = useFeedStore;
  if (p.hasHydrated()) return Promise.resolve(true);
  return new Promise((resolve) => {
    const end = (ok: boolean): void => {
      clearTimeout(timer);
      stop();
      resolve(ok);
    };
    const stop = p.onFinishHydration(() => end(true));
    const timer = setTimeout(() => end(false), 5000);
  });
}

/**
 * A first answer of `member_feed` or `member_feed_on`. `epoch`: the store's number when the question went out. false = the feed
 * was emptied, switched, or belongs to another gym by now: nothing was changed, and the photos of the answer are not kept.
 */
export async function takeAnswer(a: FeedAnswer, epoch: number, facts: AnswerFacts): Promise<boolean> {
  const s = useFeedStore.getState();
  if (s.epoch !== epoch || s.offWaiting) return false;
  const next = withAnswer(toBlob(s), a, facts);
  const { asked } = facts;
  if (asked != null) for (const x of s.settled) if (x.at >= asked) next.list = withLikes(next.list, x.likes);
  if (asked != null && next.list && s.list && s.self.at >= asked) next.list = { ...next.list, me: s.list.me };
  // Off or closed: a question that is still out may not open the feed again.
  useFeedStore.setState({ ...next, older: null, askedAt: asked ?? 0, ...(a.state === 'on' ? {} : { ...PAGE_ONLY, epoch: epoch + 1 }) });
  if (a.state !== 'on') await feedFaces.empty();
  else {
    await feedFaces.tidy([...a.people, a.me]);
    if (useFeedStore.getState().epoch === epoch) await feedFaces.save(a.photos);
  }
  return true;
}

/** An older page goes under the open list. It is never saved; a line about a removed post is (the server tells it one time). */
export function takeOlder(a: FeedOnAnswer, epoch: number): boolean {
  const s = useFeedStore.getState();
  const have = s.older ?? s.list;
  if (s.epoch !== epoch || !have) return false;
  useFeedStore.setState({ older: addFeedPage(have, a) });
  addNotices(a.notice);
  return true;
}

export function addNotices(more: readonly FeedNotice[]): void {
  if (more.length > 0) useFeedStore.setState((s) => ({ notices: [...s.notices, ...more].slice(-10) }));
}

/** The switch went off on this phone. `waiting`: the server must still hear it. */
export async function switchedOff(waiting: boolean): Promise<void> {
  const s = useFeedStore.getState();
  useFeedStore.setState({ ...afterSwitchOff(toBlob(s), waiting), ...PAGE_ONLY, epoch: s.epoch + 1 });
  await feedFaces.empty();
}

/** Everything goes, the photos too: leaving, under 18, an erase, the deletion of the account. Never throws. */
export async function forgetFeed(): Promise<void> {
  try {
    // An early call must not be undone by the saved copy that is still being read.
    await feedStoreReady();
    useFeedStore.setState({ ...EMPTY_FEED, ...PAGE_ONLY, epoch: useFeedStore.getState().epoch + 1 });
  } catch (e) {
    console.warn('[feed] the kept feed was not emptied', e);
  }
  await feedFaces.empty();
}

/** The feed of this gym: what the phone holds of another gym goes first. */
export async function feedForGym(gymId: string): Promise<void> {
  await feedStoreReady();
  if (useFeedStore.getState().gymId === gymId) return;
  await forgetFeed();
  useFeedStore.setState({ gymId });
}
