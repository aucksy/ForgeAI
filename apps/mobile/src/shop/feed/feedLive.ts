/**
 * F153 Gym feed: the feed of this phone (feedStore.ts) put before the screens (feedNow.ts), and the questions to the server
 * (design D2.3). The only file that fills `useFeedNow` in a member's app; made-up answers of a test build (`sample`) stay.
 *
 *  - Feed opens or comes back: one question when the newest answer is over 5 minutes old, the call before it failed, or the
 *    member's own numbers are not those of that answer. A pull and "Try again" always ask. Nothing is asked in the background.
 *  - A failed call never empties the list. Posts whose answer is over 3 days old do not show.
 *  - The page "Ranking" follows the same rule with its own question. Its answer also gives the place of the row in Feed, so both
 *    show the same place; lists that do not agree with the row do not show and are asked again.
 *  - The own numbers go only while the member shares and the terms do not wait.
 *  - No gym, made-up workouts, under 18, a gym without the feed: no view, so no tab.
 */
import { toISO } from '@/lib/date';

import { beginGymJob, GymJobStopped } from '../gymJob';
import { useGymShop } from '../gymStore';
import { termsPaused, under18Held } from '../termsReask';
import { feedAskFrom, likedByMe, withLike, withLikes } from './feedAnswer';
import { apiFeed, apiRanking, type FeedCall, type FeedQuestion } from './feedApi';
import { feedFaces } from './feedFaces';
import { findPost, useFeedNow } from './feedNow';
import type { FeedView } from './FeedPart';
import { addNotices, feedForGym, feedStoreReady, takeAnswer, takeOlder, useFeedStore, type FeedStore } from './feedStore';
import { feedGym, feedIsDemo, feedSync } from './feedSync';
import type { FeedAnswer, FeedAsk, FeedNotice, FeedOnAnswer, FeedPersonAnswer, FeedPhoto, FeedPost } from './feedTypes';
import { NOT_IN_FEED, readPreview, type FeedPreview } from './feedPreview';
import { pairOf, type OwnNumbers } from './ranking';
import { readOwnNumbers } from './rankingOwn';

/** An answer is new for this long. */
export const FEED_FRESH_MS = 5 * 60_000;
/** Older posts do not show: gym mates may have deleted them since. */
export const FEED_KEPT_MS = 3 * 86_400_000;
/** The same question again while photos are missing. */
const PHOTO_CALLS = 3;

export type FeedFault = 'offline' | 'failed';
interface Live {
  /** A gym is joined and the workouts are the member's own. */
  may: boolean;
  /** A first page is on its way. */
  asking: boolean;
  /** Why the newest question got no answer. */
  fault: FeedFault | null;
  /** Under the final post: the older page. */
  below: 'loading' | FeedFault | null;
  /** The lists of the ranking are on their way. */
  rankAsking: boolean;
  rankFault: FeedFault | null;
  faces: Readonly<Record<string, string>>;
  /** The switch goes on, and the server has not said yes. */
  busy: boolean;
  switchFailed: boolean;
  /** A switch-off without internet: `show` = the member reads that the posts go later, `read` = "Got it". */
  offNote: 'none' | 'show' | 'read';
  preview: FeedPreview | null;
}
const NOTHING: Live = { may: false, asking: false, fault: null, below: null, rankAsking: false, rankFault: null, faces: {}, busy: false, switchFailed: false, offNote: 'none', preview: null };
let live = NOTHING;
const S = (): FeedStore => useFeedStore.getState();
const made = (): boolean => useFeedNow.getState().sample;
/** `at` is at most `ms` ago. A clock that was put back makes an answer old. */
const within = (at: number, ms: number, now: number): boolean => now >= at && now - at < ms;

/** What the part Feed shows. PURE. */
export function feedViewOf(s: FeedStore, x: Pick<Live, 'asking' | 'fault' | 'below'> & Partial<Pick<Live, 'busy' | 'switchFailed' | 'offNote' | 'preview'>>, now: number): FeedView {
  if (s.state === 'on' && s.list && s.answerAt != null && within(s.answerAt, FEED_KEPT_MS, now)) {
    const list = withLikes(s.older ?? s.list, s.likes);
    return { kind: 'on', list, notices: s.notices, offlineAt: x.fault === 'offline' ? s.answerAt : null, failed: x.fault === 'failed', below: x.below };
  }
  // The photo comes with task 2.11.
  if (s.state === 'off') {
    const waiting = s.offWaiting && x.offNote === 'show';
    return { kind: 'off', gym: s.gym ?? 'your gym', count: s.count, preview: x.preview?.post ?? null, photo: null, busy: x.busy === true, failed: x.switchFailed === true, waiting };
  }
  if (s.state != null && s.state !== 'on') return { kind: 'closed', state: s.state, wasOn: s.on === true };
  return { kind: x.fault && !x.asking ? x.fault : 'loading' };
}

const sameOwn = (a: OwnNumbers, b: OwnNumbers | null): boolean => b != null && a.w === b.w && a.kg === b.kg;

/** The lists of the page say the same place as the row in Feed, asked with the same own numbers. PURE. */
export function rankingAgrees(s: Pick<FeedStore, 'ranking' | 'rank' | 'ownSent'>): boolean {
  if (!s.ranking) return false;
  const { own, lists } = s.ranking;
  if (own == null || s.ownSent == null) return own == null && s.ownSent == null;
  const [a, b] = [pairOf(lists), s.rank];
  return sameOwn(own, s.ownSent) && (a && b ? a[0] === b[0] && a[1] === b[1] : a === b);
}

function show(): void {
  if (made()) return;
  const s = S();
  const link = useGymShop.getState().link;
  const here = live.may && link != null && !under18Held();
  // Another gym was joined a moment ago: nothing of the gym before shows.
  const view = !here ? null : s.gymId === link.gymId ? feedViewOf(s, live, Date.now()) : ({ kind: 'loading' } as const);
  const on = view?.kind === 'on';
  const r = on && s.ranking && within(s.ranking.at, FEED_KEPT_MS, Date.now()) && (rankingAgrees(s) || live.rankFault === 'offline') ? s.ranking : null;
  useFeedNow.setState((n) => ({
    view,
    // Not in the feed: the name and the branch that gym mates would see, for the switch card.
    me: on ? view.list.me : view?.kind === 'off' ? { person: NOT_IN_FEED, name: s.name ?? '', branch: s.branch, photoV: null, line: null, likesPush: false } : null,
    persons: on ? n.persons : {},
    faces: live.faces,
    visited: s.visited,
    // Asked without the own numbers (terms wait, a new phone): the server's "no place" says nothing.
    rank: on && s.ownSent ? s.rank : undefined,
    ranking: r?.lists ?? null,
    rankingAt: r?.at ?? null,
    rankingFault: live.rankAsking && !r ? null : live.rankFault,
  }));
}
function set(next: Partial<Live>): void {
  live = { ...live, ...next };
  show();
}
useFeedStore.subscribe(show);
useGymShop.subscribe(show);

/** The gym that the feed may ask, with the feed of this gym on the phone; null = none. The screens get what the phone has. */
async function look(): Promise<{ key: string } | null> {
  await feedStoreReady();
  const gym = await feedGym();
  const may = gym != null && !(await feedIsDemo());
  if (gym && may && S().gymId !== gym.gymId) {
    live = NOTHING;
    await feedForGym(gym.gymId);
  }
  await feedFaces.held();
  set({ may, faces: feedFaces.uris() });
  void freshPreview();
  return gym && may && !under18Held() && S().gymId === gym.gymId ? { key: gym.key } : null;
}

/** The workout of the preview, read anew while the switch is off. Never throws. */
export async function freshPreview(): Promise<FeedPreview | null> {
  const s = S();
  if (s.state !== 'off' || !live.may) return null;
  let preview: FeedPreview | null = null;
  try {
    preview = await readPreview(toISO(new Date(Date.now() + s.clock)), s.kept);
  } catch (e) {
    console.warn('[feed] the preview was not read', e);
  }
  if (S().gymId === s.gymId && S().state === 'off') set({ preview });
  return preview;
}

/** For feedSwitch.ts, the only one that turns the switch. */
export function setSwitch(next: Partial<Pick<Live, 'busy' | 'switchFailed' | 'offNote' | 'fault'>>): void {
  set(next);
}
export const switchBusy = (): boolean => live.busy;

/** The kept feed on the screens; no call. Never throws. */
export async function showFeed(): Promise<void> {
  try {
    if (!made()) await look();
  } catch (e) {
    console.warn('[feed] the kept feed was not read', e);
  }
}

/** The own numbers for a question; null = they may not go, or cannot be read. */
async function ownToSend(): Promise<OwnNumbers | null> {
  if (S().on !== true || termsPaused()) return null;
  try {
    return await readOwnNumbers();
  } catch (e) {
    console.warn('[feed] the own numbers were not read', e);
    return null;
  }
}
const faultOf = (r: Extract<FeedCall<unknown>, { ok: false }>): FeedFault => (r.why === 'offline' ? 'offline' : 'failed');

/** Runs one piece of work with the server; a phone, a sign-in or a gym that changed meanwhile ends it without a word. */
async function job(fn: () => Promise<void>, failed: () => void): Promise<void> {
  try {
    await fn();
  } catch (e) {
    if (!(e instanceof GymJobStopped)) {
      console.warn('[feed] the feed was not read', e);
      failed();
    }
  }
}

interface PhotoAnswer {
  photos: FeedPhoto[];
  morePhotos: boolean;
  notice?: FeedNotice[];
}
const facesHeld = async (): Promise<FeedAsk['faces']> => feedAskFrom(null, await feedFaces.held()).faces;

/** The rest of the photos of an answer. The list on the screen stays as it is. */
async function restOfPhotos(still: () => Promise<void>, epoch: number, first: boolean, next: (faces: FeedAsk['faces']) => Promise<PhotoAnswer | null>): Promise<void> {
  let more = first;
  for (let i = 0; i < PHOTO_CALLS && more; i += 1) {
    const a = await next(await facesHeld());
    await still();
    if (!a || S().epoch !== epoch) return;
    // The server tells a removed post one time, in whichever answer comes first.
    addNotices(a.notice ?? []);
    await feedFaces.save(a.photos);
    set({ faces: feedFaces.uris() });
    more = a.morePhotos;
  }
}
const morePosts = (key: string, question: () => FeedQuestion) => async (faces: FeedAsk['faces']): Promise<FeedOnAnswer | null> => {
  const r = await apiFeed(key, { ...question(), faces });
  return r.ok && r.data.state === 'on' ? r.data : null;
};

async function ask(always: boolean): Promise<void> {
  const gym = await look();
  if (!gym) return;
  // The server must hear of the switch-off first; until then no answer counts.
  if (S().offWaiting) {
    await feedSync.wake();
    if (S().offWaiting) return live.offNote === 'none' ? set({ offNote: 'show' }) : undefined;
  }
  const still = beginGymJob(gym.key);
  // A second time only when the first answer said that the member shares: now the own numbers may go.
  for (let i = 0; i < 2; i += 1) {
    const own = await ownToSend();
    // The switch is on its way; it asks when it has its answer.
    if (live.busy) return;
    const s = S();
    const asked = Date.now();
    const known = !live.fault && s.answerAt != null && within(s.answerAt, FEED_FRESH_MS, asked) && (own == null || sameOwn(own, s.ownSent));
    if (known && !(always && i === 0)) return;
    set({ asking: true });
    const question = (): FeedQuestion => ({ ...feedAskFrom(S().list, []), ...(own ? { own } : {}) });
    const r = await apiFeed(gym.key, { ...question(), faces: await facesHeld() });
    await still();
    if (!r.ok && r.why !== 'missing') return set({ asking: false, fault: faultOf(r) });
    // A server without the feed: as a gym that switched it off, so no tab, also at the next start.
    const a: FeedAnswer = r.ok ? r.data : { state: 'gym_off', gym: s.gym ?? '' };
    const taken = await takeAnswer(a, s.epoch, { at: Date.now(), asked, own });
    set({ asking: false, fault: null, below: null, faces: feedFaces.uris() });
    if (taken && a.state === 'off') void freshPreview();
    if (!taken || a.state !== 'on') return;
    void job(() => restOfPhotos(still, s.epoch, a.morePhotos, morePosts(gym.key, question)), () => undefined);
  }
}

/** The lists of the page "Ranking". While it is not known whether the member shares, that is asked first. */
async function askLists(always: boolean): Promise<void> {
  const open = (): boolean => feedViewOf(S(), live, Date.now()).kind === 'on';
  const gym = await look();
  if (!gym) return;
  if (!open()) await ask(always);
  if (S().offWaiting || !open()) return;
  const still = beginGymJob(gym.key);
  const own = await ownToSend();
  const { ranking: have, epoch } = S();
  const known = have && !live.rankFault && within(have.at, FEED_FRESH_MS, Date.now()) && (own == null || sameOwn(own, have.own)) && rankingAgrees(S());
  if (known && !always) return;
  set({ rankAsking: true });
  const call = async (faces: FeedAsk['faces']) => apiRanking(gym.key, { faces, ...(own ? { own } : {}) });
  const r = await call(await facesHeld());
  await still();
  if (!r.ok) return set({ rankAsking: false, rankFault: faultOf(r) });
  const a = r.data;
  if (a.state !== 'on') {
    // Switched off on another phone, a plan that ended: the page and Feed say so.
    await takeAnswer(a, epoch, { at: Date.now() });
    return set({ rankAsking: false, rankFault: null, faces: feedFaces.uris() });
  }
  if (S().epoch !== epoch) return;
  const lists = { ...a.ranking, photos: [], morePhotos: false };
  // The row in Feed gets the place of the newer answer. Asked without the own numbers, "no place" says nothing.
  useFeedStore.setState({ ranking: { lists, at: Date.now(), own }, rank: own ? pairOf(lists) : undefined, ownSent: own });
  set({ rankAsking: false, rankFault: null });
  await feedFaces.tidy(Object.values(lists.people));
  if (S().epoch === epoch) await feedFaces.save(a.ranking.photos);
  set({ faces: feedFaces.uris() });
  const more = async (faces: FeedAsk['faces']): Promise<PhotoAnswer | null> => {
    const next = await call(faces);
    return next.ok && next.data.state === 'on' ? next.data.ranking : null;
  };
  void job(() => restOfPhotos(still, epoch, a.ranking.morePhotos, more), () => undefined);
}

/** Feed and the ranking ask one after the other: both give the own place, and the newer answer must come last. */
let line: Promise<void> = Promise.resolve();
const inLine = (fn: () => Promise<void>): Promise<void> => (line = line.then(fn, fn));

let running: Promise<void> | null = null;
/** Feed opens or comes back (`always` false), a pull or "Try again" (true). One at a time; who comes meanwhile waits for it. */
export function askFeed(always: boolean): Promise<void> {
  if (made()) return Promise.resolve();
  // Feed was left or the app was away: an old fault of the switch is no news.
  if (!always && live.switchFailed) set({ switchFailed: false });
  running ??= inLine(() => job(() => ask(always), () => set({ fault: 'failed' }))).finally(() => {
    running = null;
    if (live.asking) set({ asking: false });
  });
  return running;
}

/** A question that goes out after this moment, also when one is out already. */
export async function askAfresh(always: boolean): Promise<void> {
  if (running) await running;
  return askFeed(always);
}

let runningLists: Promise<void> | null = null;
/** The page "Ranking" opens or comes back, a pull or "Try again": as `askFeed`. */
export function askRanking(always: boolean): Promise<void> {
  if (made()) return Promise.resolve();
  runningLists ??= inLine(() => job(() => askLists(always), () => set({ rankFault: 'failed' }))).finally(() => {
    runningLists = null;
    if (live.asking || live.rankAsking) set({ asking: false, rankAsking: false });
  });
  return runningLists;
}

/** The 40 posts under the final one. */
export async function olderFeed(): Promise<void> {
  const have = S().older ?? S().list;
  if (made() || live.below === 'loading' || S().state !== 'on' || !have?.more) return;
  set({ below: 'loading' });
  await job(
    async () => {
      const gym = await look();
      if (!gym) return;
      const still = beginGymJob(gym.key);
      const { epoch, answerAt } = S();
      const before = feedAskFrom(have, await feedFaces.held(), true);
      const r = await apiFeed(gym.key, before);
      await still();
      // A fresh first page came meanwhile: this one does not follow its final post.
      if (S().epoch !== epoch || S().answerAt !== answerAt) return;
      if (!r.ok) return set({ below: faultOf(r) });
      const a = r.data;
      if (a.state !== 'on') {
        await takeAnswer(a, epoch, { at: Date.now() });
        return;
      }
      takeOlder(a, epoch);
      await feedFaces.tidy(a.people);
      if (S().epoch === epoch) await feedFaces.save(a.photos);
      set({ below: null, faces: feedFaces.uris() });
      void job(() => restOfPhotos(still, epoch, a.morePhotos, morePosts(gym.key, () => ({ ...before, posts: a.list.map((p): [number, number] => [p.id, p.v]) }))), () => undefined);
    },
    () => set({ below: 'failed' }),
  );
  if (live.below === 'loading') set({ below: null });
}

/** The part Feed is closed: the older pages go. */
export function closeOlder(): void {
  if (S().older) useFeedStore.setState({ older: null });
  if (live.below) set({ below: null });
}

/** "Got it" on the line about a removed post. */
export function noticeRead(n: number): void {
  if (!made()) useFeedStore.setState((s) => ({ notices: s.notices.filter((_, i) => i !== n) }));
}

/** The member saw Feed: no dot any more, also after the next start. */
export function feedVisited(): void {
  if (made()) useFeedNow.setState({ visited: true });
  else if (!S().visited) useFeedStore.setState({ visited: true });
}

const personLiked = (a: FeedPersonAnswer, id: number, me: number, on: boolean): FeedPersonAnswer => (a.state === 'on' ? { ...a, list: a.list.map((r) => (r.id === id ? withLike(r, me, on) : r)) } : a);

/** A tap on the thumbs up: on every page at once, and at the server after the final tap. */
export function turnLike(post: Pick<FeedPost, 'id'>): void {
  const now = useFeedNow.getState();
  const shown = findPost(now, post.id);
  const me = now.me?.person;
  if (me == null || !shown) return;
  const on = !likedByMe(shown, { person: me });
  useFeedNow.setState((s) => ({
    view: s.view?.kind === 'on' ? { ...s.view, list: withLikes(s.view.list, { [String(post.id)]: on }) } : s.view,
    persons: Object.fromEntries(Object.entries(s.persons).map(([k, a]) => [k, personLiked(a, post.id, me, on)])),
  }));
  if (!made()) feedSync.like(post.id, on);
}
